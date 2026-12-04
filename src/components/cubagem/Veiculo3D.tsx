import { Suspense, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, DoubleSide, Plane, Vector3 } from "three";
import { SkeletonUtils } from "three-stdlib";
import { obterTexturaPbr } from "@/lib/cubagem/texturasPbr";
import type { ModoRaioX3D } from "@/lib/cubagem/simuladorStore";

export interface Veiculo3DProps {
  /** Dimensões internas do compartimento em metros (escala da cena) */
  largura: number;
  altura: number;
  comprimento: number;
  modoRaioX: ModoRaioX3D;
  transparencia: number;
  planoCorteAtivo?: boolean;
  planoCorte?: number;
  portasAbertas?: boolean;
  modeloGlbUrl?: string | null;
  posicao?: [number, number, number];
  valido?: boolean;
}

function ModeloGlbImportado({ url, comprimento }: { url: string; comprimento: number }) {
  const { scene } = useGLTF(url);
  const clone = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    const box = new Box3().setFromObject(c);
    const tamanho = new Vector3();
    const centro = new Vector3();
    box.getSize(tamanho);
    box.getCenter(centro);
    const maior = Math.max(tamanho.x, tamanho.y, tamanho.z, 0.001);
    const fator = (comprimento * 1.25) / maior;
    c.scale.setScalar(fator);
    c.position.set(-centro.x * fator, -box.min.y * fator, -centro.z * fator);
    c.traverse((obj: any) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene, comprimento]);
  return <primitive object={clone} />;
}

function RodaDupla({ x, y, z, raio, dupla }: { x: number; y: number; z: number; raio: number; dupla: boolean }) {
  const offsets = dupla ? [-0.14, 0.14] : [0];
  return (
    <group position={[x, y, z]}>
      {offsets.map((ox, i) => (
        <group key={i} position={[ox, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          {/* Pneu */}
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[raio, raio, 0.24, 24]} />
            <meshStandardMaterial color="#181a1f" roughness={0.88} metalness={0.05} />
          </mesh>
          {/* Roda / aro metálico */}
          <mesh>
            <cylinderGeometry args={[raio * 0.56, raio * 0.56, 0.255, 20]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.85} />
          </mesh>
          {/* Cubo central */}
          <mesh>
            <cylinderGeometry args={[raio * 0.22, raio * 0.22, 0.27, 14]} />
            <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function alturaPisoVeiculo(alturaBau: number): number {
  return Math.max(0.55, Math.min(1.05, alturaBau * 0.34));
}

export function Veiculo3D({
  largura: w,
  altura: h,
  comprimento: d,
  modoRaioX,
  transparencia,
  planoCorteAtivo = false,
  planoCorte = 100,
  portasAbertas = true,
  modeloGlbUrl = null,
  posicao = [0, 0, 0],
  valido = true,
}: Veiculo3DProps) {
  const pisoBau = useMemo(() => obterTexturaPbr("piso_bau"), []);
  const chapaBau = useMemo(() => obterTexturaPbr("chapa_bau"), []);
  const refletiva = useMemo(() => obterTexturaPbr("refletiva"), []);

  const pisoY = alturaPisoVeiculo(h);
  const raioRoda = Math.min(pisoY * 0.44, 0.46);
  const esp = 0.045;

  // Plano de corte longitudinal 3D (corta da traseira em direção à cabine)
  const clippingPlanes = useMemo(() => {
    if (!planoCorteAtivo) return [];
    const zCorte = -d / 2 + (d * planoCorte) / 100;
    return [new Plane(new Vector3(0, 0, -1), zCorte)];
  }, [planoCorteAtivo, planoCorte, d]);

  const opacidadeParede = useMemo(() => {
    if (!valido) return 0.16;
    if (modoRaioX === "somente_piso") return 0;
    if (modoRaioX === "fechado") return Math.max(0.08, 1 - transparencia / 100);
    if (modoRaioX === "transparente") return Math.min(0.14, Math.max(0.04, 1 - transparencia / 100));
    if (modoRaioX === "estrutura") return 0.06;
    return Math.max(0.05, Math.min(0.95, 1 - transparencia / 100));
  }, [modoRaioX, transparencia, valido]);

  const transparente = opacidadeParede < 0.98;
  const mostrarTeto = modoRaioX !== "sem_teto" && modoRaioX !== "somente_piso" && modoRaioX !== "estrutura";
  const mostrarLaterais = modoRaioX !== "sem_laterais" && modoRaioX !== "somente_piso";
  const mostrarEstrutura = modoRaioX !== "somente_piso";
  const mostrarCabineEChassi = modoRaioX !== "somente_piso";

  // Quantidade de eixos traseiros proporcional ao comprimento do baú
  const eixosTraseirosZ = useMemo(() => {
    if (d >= 7.5) return [d * 0.12, d * 0.25, d * 0.38];
    if (d >= 4.8) return [d * 0.18, d * 0.33];
    return [d * 0.26];
  }, [d]);

  const cabineComp = Math.min(1.85, Math.max(1.25, d * 0.24));
  const cabineLarg = Math.min(w * 0.94, 2.25);
  const cabineAlt = Math.min(h * 0.92, 2.05);
  const cabineZ = -d / 2 - cabineComp / 2 - 0.18;
  const eixoDianteiroZ = cabineZ + cabineComp * 0.08;

  const numColunas = Math.max(4, Math.min(10, Math.round(d / 1.1)));
  const colunasZ = useMemo(
    () => Array.from({ length: numColunas + 1 }, (_, i) => -d / 2 + (d * i) / numColunas),
    [d, numColunas],
  );

  if (modeloGlbUrl) {
    return (
      <group position={posicao}>
        <Suspense fallback={null}>
          <ModeloGlbImportado url={modeloGlbUrl} comprimento={d} />
        </Suspense>
      </group>
    );
  }

  return (
    <group position={posicao}>
      {/* 1. PISO DA CARROCERIA (sempre visível e opaco) */}
      <mesh position={[0, pisoY - esp / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + esp * 2, esp, d + esp * 2]} />
        <meshStandardMaterial
          map={pisoBau.map}
          bumpMap={pisoBau.bumpMap}
          bumpScale={0.015}
          roughness={0.82}
          metalness={0.04}
        />
      </mesh>
      {/* Moldura metálica inferior do piso */}
      <mesh position={[0, pisoY - esp - 0.035, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + esp * 2.4, 0.07, d + esp * 2.4]} />
        <meshStandardMaterial color="#374151" roughness={0.45} metalness={0.72} />
      </mesh>

      {/* 2. ESTRUTURA METÁLICA DO BAÚ */}
      {mostrarEstrutura && (
        <group>
          {/* Longarinas superiores */}
          {[-w / 2 - esp * 0.4, w / 2 + esp * 0.4].map((x) => (
            <mesh key={x} position={[x, pisoY + h, 0]}>
              <boxGeometry args={[0.055, 0.06, d + esp * 2]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.8} clippingPlanes={clippingPlanes} />
            </mesh>
          ))}
          {/* Colunas verticais e travessas de teto */}
          {colunasZ.map((z, idx) => (
            <group key={idx} position={[0, 0, z]}>
              {[-w / 2 - esp * 0.4, w / 2 + esp * 0.4].map((x) => (
                <mesh key={x} position={[x, pisoY + h / 2, 0]}>
                  <boxGeometry args={[0.045, h, 0.045]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.38} metalness={0.78} clippingPlanes={clippingPlanes} />
                </mesh>
              ))}
              <mesh position={[0, pisoY + h, 0]}>
                <boxGeometry args={[w + esp * 1.4, 0.045, 0.045]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.38} metalness={0.78} clippingPlanes={clippingPlanes} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* 3. PAREDES LATERAIS E FRONTAL */}
      {mostrarLaterais && opacidadeParede > 0.02 && (
        <group>
          {/* Parede esquerda */}
          <mesh position={[-w / 2 - esp / 2, pisoY + h / 2, 0]} castShadow={!transparente}>
            <boxGeometry args={[esp, h, d]} />
            <meshPhysicalMaterial
              map={chapaBau.map}
              bumpMap={chapaBau.bumpMap}
              bumpScale={0.01}
              color="#e5e9ef"
              roughness={0.38}
              metalness={0.22}
              transparent={transparente}
              opacity={opacidadeParede}
              depthWrite={!transparente}
              side={DoubleSide}
              clippingPlanes={clippingPlanes}
            />
          </mesh>
          {/* Parede direita */}
          <mesh position={[w / 2 + esp / 2, pisoY + h / 2, 0]} castShadow={!transparente}>
            <boxGeometry args={[esp, h, d]} />
            <meshPhysicalMaterial
              map={chapaBau.map}
              bumpMap={chapaBau.bumpMap}
              bumpScale={0.01}
              color="#e5e9ef"
              roughness={0.38}
              metalness={0.22}
              transparent={transparente}
              opacity={opacidadeParede}
              depthWrite={!transparente}
              side={DoubleSide}
              clippingPlanes={clippingPlanes}
            />
          </mesh>
          {/* Parede frontal (encosto da cabine) */}
          <mesh position={[0, pisoY + h / 2, -d / 2 - esp / 2]} castShadow={!transparente}>
            <boxGeometry args={[w + esp * 2, h, esp]} />
            <meshPhysicalMaterial
              map={chapaBau.map}
              color="#dde2e9"
              roughness={0.42}
              metalness={0.25}
              transparent={transparente}
              opacity={Math.min(1, opacidadeParede + 0.15)}
              depthWrite={!transparente}
              clippingPlanes={clippingPlanes}
            />
          </mesh>
        </group>
      )}

      {/* 4. TETO */}
      {mostrarTeto && opacidadeParede > 0.02 && (
        <mesh position={[0, pisoY + h + esp / 2, 0]} castShadow={!transparente}>
          <boxGeometry args={[w + esp * 2, esp, d + esp * 2]} />
          <meshPhysicalMaterial
            color="#eef2f6"
            roughness={0.4}
            metalness={0.18}
            transparent={transparente}
            opacity={opacidadeParede}
            depthWrite={!transparente}
            clippingPlanes={clippingPlanes}
          />
        </mesh>
      )}

      {/* 5. PORTAS TRASEIRAS ARTICULADAS */}
      {mostrarEstrutura && (
        <group position={[0, pisoY + h / 2, d / 2 + esp / 2]}>
          {/* Porta esquerda */}
          <group position={[-w / 2, 0, 0]} rotation={[0, portasAbertas && modoRaioX !== "fechado" ? -Math.PI * 0.78 : 0, 0]}>
            <mesh position={[w / 4, 0, 0]} castShadow={!transparente}>
              <boxGeometry args={[w / 2 - 0.015, h, esp]} />
              <meshStandardMaterial
                map={chapaBau.map}
                color="#dfe4ea"
                roughness={0.36}
                metalness={0.28}
                transparent={transparente}
                opacity={modoRaioX === "fechado" ? opacidadeParede : Math.max(0.28, opacidadeParede)}
                depthWrite={!transparente}
              />
            </mesh>
            {/* Barra de trava metálica */}
            <mesh position={[w * 0.42, 0, esp * 0.65]}>
              <cylinderGeometry args={[0.014, 0.014, h * 0.92, 10]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.85} />
            </mesh>
          </group>
          {/* Porta direita */}
          <group position={[w / 2, 0, 0]} rotation={[0, portasAbertas && modoRaioX !== "fechado" ? Math.PI * 0.78 : 0, 0]}>
            <mesh position={[-w / 4, 0, 0]} castShadow={!transparente}>
              <boxGeometry args={[w / 2 - 0.015, h, esp]} />
              <meshStandardMaterial
                map={chapaBau.map}
                color="#dfe4ea"
                roughness={0.36}
                metalness={0.28}
                transparent={transparente}
                opacity={modoRaioX === "fechado" ? opacidadeParede : Math.max(0.28, opacidadeParede)}
                depthWrite={!transparente}
              />
            </mesh>
            <mesh position={[-w * 0.42, 0, esp * 0.65]}>
              <cylinderGeometry args={[0.014, 0.014, h * 0.92, 10]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.85} />
            </mesh>
          </group>
        </group>
      )}

      {/* 6. FAIXAS REFLETIVAS LATERAIS E TRASEIRAS */}
      {mostrarCabineEChassi && (
        <group>
          {[-w / 2 - esp * 1.25, w / 2 + esp * 1.25].map((x) => (
            <mesh key={x} position={[x, pisoY - 0.02, 0]}>
              <boxGeometry args={[0.012, 0.055, d * 0.96]} />
              <meshStandardMaterial map={refletiva.map} roughness={0.25} metalness={0.15} />
            </mesh>
          ))}
          {/* Para-choque traseiro homologado + faixa refletiva */}
          <group position={[0, Math.max(0.32, pisoY * 0.42), d / 2 + 0.14]}>
            <mesh castShadow>
              <boxGeometry args={[w * 0.92, 0.11, 0.08]} />
              <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.65} />
            </mesh>
            <mesh position={[0, 0, 0.044]}>
              <boxGeometry args={[w * 0.9, 0.08, 0.01]} />
              <meshStandardMaterial map={refletiva.map} roughness={0.2} />
            </mesh>
            {/* Suportes do para-choque */}
            {[-w * 0.34, w * 0.34].map((x) => (
              <mesh key={x} position={[x, (pisoY - Math.max(0.32, pisoY * 0.42)) / 2, -0.05]}>
                <boxGeometry args={[0.07, pisoY * 0.55, 0.07]} />
                <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.7} />
              </mesh>
            ))}
          </group>
        </group>
      )}

      {/* 7. CHASSIS, EIXOS, RODAS, PNEUS E CABINE */}
      {mostrarCabineEChassi && (
        <group>
          {/* Longarinas do chassis */}
          {[-w * 0.28, w * 0.28].map((x) => (
            <mesh key={x} position={[x, pisoY - 0.2, -cabineComp * 0.45]} castShadow>
              <boxGeometry args={[0.11, 0.22, d + cabineComp * 0.95]} />
              <meshStandardMaterial color="#1e242c" roughness={0.58} metalness={0.65} />
            </mesh>
          ))}
          {/* Protetor lateral / tanque */}
          <mesh position={[-w * 0.38, pisoY - 0.28, -d * 0.18]} castShadow>
            <boxGeometry args={[0.32, 0.34, Math.min(1.4, d * 0.25)]} />
            <meshStandardMaterial color="#64748b" roughness={0.35} metalness={0.75} />
          </mesh>
          <mesh position={[w * 0.38, pisoY - 0.28, -d * 0.18]} castShadow>
            <boxGeometry args={[0.32, 0.26, Math.min(1.1, d * 0.2)]} />
            <meshStandardMaterial color="#272e38" roughness={0.55} metalness={0.5} />
          </mesh>

          {/* Eixos e rodas traseiras */}
          {eixosTraseirosZ.map((z, idx) => (
            <group key={idx}>
              <mesh position={[0, raioRoda, z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.06, 0.06, w * 0.86, 12]} />
                <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.7} />
              </mesh>
              <RodaDupla x={-w * 0.42} y={raioRoda} z={z} raio={raioRoda} dupla />
              <RodaDupla x={w * 0.42} y={raioRoda} z={z} raio={raioRoda} dupla />
            </group>
          ))}

          {/* Eixo dianteiro */}
          <mesh position={[0, raioRoda, eixoDianteiroZ]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.055, 0.055, cabineLarg * 0.9, 12]} />
            <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.7} />
          </mesh>
          <RodaDupla x={-cabineLarg * 0.46} y={raioRoda} z={eixoDianteiroZ} raio={raioRoda} dupla={false} />
          <RodaDupla x={cabineLarg * 0.46} y={raioRoda} z={eixoDianteiroZ} raio={raioRoda} dupla={false} />

          {/* CABINE DO VEÍCULO */}
          <group position={[0, pisoY - 0.15, cabineZ]}>
            {/* Corpo principal da cabine */}
            <mesh position={[0, cabineAlt * 0.48, 0]} castShadow receiveShadow>
              <boxGeometry args={[cabineLarg, cabineAlt * 0.96, cabineComp]} />
              <meshPhysicalMaterial color="#e6ebf0" roughness={0.28} metalness={0.18} clearcoat={0.55} clearcoatRoughness={0.22} />
            </mesh>
            {/* Defletor aerodinâmico no teto da cabine */}
            <mesh position={[0, cabineAlt + 0.14, cabineComp * 0.1]} castShadow>
              <boxGeometry args={[cabineLarg * 0.92, 0.28, cabineComp * 0.72]} />
              <meshStandardMaterial color="#dce2e8" roughness={0.32} metalness={0.2} />
            </mesh>
            {/* Para-brisa escuro reflexivo */}
            <mesh position={[0, cabineAlt * 0.66, -cabineComp / 2 - 0.015]}>
              <boxGeometry args={[cabineLarg * 0.86, cabineAlt * 0.36, 0.03]} />
              <meshPhysicalMaterial color="#0f172a" roughness={0.08} metalness={0.25} clearcoat={1} />
            </mesh>
            {/* Vidros laterais da cabine */}
            {[-cabineLarg / 2 - 0.012, cabineLarg / 2 + 0.012].map((x) => (
              <mesh key={x} position={[x, cabineAlt * 0.66, -cabineComp * 0.08]}>
                <boxGeometry args={[0.024, cabineAlt * 0.34, cabineComp * 0.56]} />
                <meshPhysicalMaterial color="#0f172a" roughness={0.1} metalness={0.2} clearcoat={0.9} />
              </mesh>
            ))}
            {/* Grade frontal */}
            <mesh position={[0, cabineAlt * 0.3, -cabineComp / 2 - 0.02]}>
              <boxGeometry args={[cabineLarg * 0.74, cabineAlt * 0.28, 0.04]} />
              <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.6} />
            </mesh>
            {/* Para-choque dianteiro */}
            <mesh position={[0, 0.02, -cabineComp / 2 - 0.07]} castShadow>
              <boxGeometry args={[cabineLarg * 1.04, 0.28, 0.16]} />
              <meshStandardMaterial color="#272e38" roughness={0.5} metalness={0.45} />
            </mesh>
            {/* Faróis dianteiros */}
            {[-cabineLarg * 0.36, cabineLarg * 0.36].map((x) => (
              <mesh key={x} position={[x, 0.08, -cabineComp / 2 - 0.155]}>
                <boxGeometry args={[0.26, 0.12, 0.02]} />
                <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={0.85} />
              </mesh>
            ))}
            {/* Retrovisores externos */}
            {[-cabineLarg / 2 - 0.14, cabineLarg / 2 + 0.14].map((x) => (
              <group key={x} position={[x, cabineAlt * 0.68, -cabineComp * 0.28]}>
                <mesh>
                  <boxGeometry args={[0.06, 0.32, 0.09]} />
                  <meshStandardMaterial color="#181c22" roughness={0.5} metalness={0.4} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      )}
    </group>
  );
}
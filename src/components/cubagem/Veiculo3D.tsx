import { Suspense, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3, DoubleSide, Plane, Vector3 } from "three";
import { SkeletonUtils } from "three-stdlib";
import { obterTexturaPbr } from "@/lib/cubagem/texturasPbr";
import type { ModoRaioX3D } from "@/lib/cubagem/simuladorStore";
import { CabineEChassi3D } from "./CabineEChassi3D";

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
  const numColunas = Math.max(5, Math.min(12, Math.round(d / 1.05)));
  const colunasZ = useMemo(
    () => Array.from({ length: numColunas + 1 }, (_, i) => -d / 2 + (d * i) / numColunas),
    [d, numColunas],
  );
  const trilhosInternosY = [pisoY + h * 0.34, pisoY + h * 0.68];
  const dobradicasY = [-h * 0.38, -h * 0.13, h * 0.13, h * 0.38];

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
          {/* Longarinas superiores e inferiores em alumínio extrudado */}
          {[-w / 2 - esp * 0.55, w / 2 + esp * 0.55].map((x) => (
            <group key={x}>
              <mesh position={[x, pisoY + h + 0.015, 0]}>
                <boxGeometry args={[0.065, 0.075, d + esp * 2.2]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.82} clippingPlanes={clippingPlanes} />
              </mesh>
              <mesh position={[x, pisoY - 0.015, 0]}>
                <boxGeometry args={[0.065, 0.075, d + esp * 2.2]} />
                <meshStandardMaterial color="#b8c2ce" roughness={0.34} metalness={0.8} clippingPlanes={clippingPlanes} />
              </mesh>
            </group>
          ))}
          {/* Pórtico traseiro reforçado */}
          <mesh position={[0, pisoY + h + 0.02, d / 2 + esp * 0.5]}>
            <boxGeometry args={[w + esp * 2.4, 0.08, 0.065]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.82} />
          </mesh>
          {/* Colunas verticais e travessas de teto */}
          {colunasZ.map((z, idx) => (
            <group key={idx} position={[0, 0, z]}>
              {[-w / 2 - esp * 0.55, w / 2 + esp * 0.55].map((x) => (
                <mesh key={x} position={[x, pisoY + h / 2, 0]}>
                  <boxGeometry args={[0.042, h, 0.042]} />
                  <meshStandardMaterial color="#b8c3cf" roughness={0.35} metalness={0.78} clippingPlanes={clippingPlanes} />
                </mesh>
              ))}
              <mesh position={[0, pisoY + h, 0]}>
                <boxGeometry args={[w + esp * 1.4, 0.045, 0.045]} />
                <meshStandardMaterial color="#b8c3cf" roughness={0.35} metalness={0.78} clippingPlanes={clippingPlanes} />
              </mesh>
            </group>
          ))}
          {/* Trilhos internos de amarração (E-track) nas duas paredes internas */}
          {mostrarLaterais &&
            !transparente &&
            [-1, 1].map((lado) =>
              trilhosInternosY.map((ty, idx) => (
                <mesh key={`${lado}-${idx}`} position={[lado * (w / 2 - 0.012), ty, 0]}>
                  <boxGeometry args={[0.022, 0.065, d * 0.94]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.38} metalness={0.78} clippingPlanes={clippingPlanes} />
                </mesh>
              )),
            )}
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
              color={transparente ? "#cbd5e1" : "#eceff3"}
              roughness={transparente ? 0.14 : 0.34}
              metalness={transparente ? 0.1 : 0.18}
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
              color={transparente ? "#cbd5e1" : "#eceff3"}
              roughness={transparente ? 0.14 : 0.34}
              metalness={transparente ? 0.1 : 0.18}
              transparent={transparente}
              opacity={opacidadeParede}
              depthWrite={!transparente}
              side={DoubleSide}
              clippingPlanes={clippingPlanes}
            />
          </mesh>
          {/* Frisos verticais externos de divisão dos painéis de alumínio */}
          {!transparente &&
            colunasZ.slice(1, -1).map((z, idx) =>
              [-w / 2 - esp - 0.004, w / 2 + esp + 0.004].map((x) => (
                <mesh key={`${idx}-${x}`} position={[x, pisoY + h / 2, z]}>
                  <boxGeometry args={[0.008, h * 0.98, 0.018]} />
                  <meshStandardMaterial color="#8c96a4" roughness={0.45} metalness={0.65} clippingPlanes={clippingPlanes} />
                </mesh>
              )),
            )}
          {/* Parede frontal (encosto da cabine) */}
          <mesh position={[0, pisoY + h / 2, -d / 2 - esp / 2]} castShadow={!transparente}>
            <boxGeometry args={[w + esp * 2, h, esp]} />
            <meshPhysicalMaterial
              map={chapaBau.map}
              color="#e4e8ee"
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
          {([-1, 1] as const).map((lado) => {
            const aberta = portasAbertas && modoRaioX !== "fechado";
            // Em modo opaco abre 265° colada na lateral; em raio-X abre 255° mostrando dobradiças e varões
            const angulo = aberta ? lado * Math.PI * (transparente ? 1.42 : 1.48) : 0;
            const larguraFolha = w / 2 - 0.012;
            const centroX = -lado * (larguraFolha / 2);
            return (
              <group key={lado} position={[lado * (w / 2), 0, 0]} rotation={[0, angulo, 0]}>
                <mesh position={[centroX, 0, 0]} castShadow={!transparente}>
                  <boxGeometry args={[larguraFolha, h, esp]} />
                  <meshStandardMaterial
                    map={chapaBau.map}
                    color={transparente ? "#cbd5e1" : "#e6eaef"}
                    roughness={0.34}
                    metalness={0.24}
                    transparent={transparente}
                    opacity={modoRaioX === "fechado" ? opacidadeParede : transparente ? Math.max(0.14, opacidadeParede) : 1}
                    depthWrite={!transparente}
                  />
                </mesh>
                {/* Dobradiças metálicas */}
                {dobradicasY.map((dy, idx) => (
                  <mesh key={idx} position={[-lado * 0.05, dy, esp * 0.62]}>
                    <boxGeometry args={[0.12, 0.055, 0.025]} />
                    <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.86} />
                  </mesh>
                ))}
                {/* Varão vertical de trava + alavanca */}
                <mesh position={[-lado * (larguraFolha * 0.72), 0, esp * 0.72]}>
                  <cylinderGeometry args={[0.015, 0.015, h * 0.94, 10]} />
                  <meshStandardMaterial color="#d8e0e8" roughness={0.24} metalness={0.9} />
                </mesh>
                <mesh position={[-lado * (larguraFolha * 0.64), -h * 0.14, esp * 0.85]}>
                  <boxGeometry args={[0.16, 0.035, 0.022]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.85} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {/* 6. FAIXAS REFLETIVAS LATERAIS CONTÍNUAS */}
      {mostrarCabineEChassi && (
        <group>
          {[-w / 2 - esp * 1.32, w / 2 + esp * 1.32].map((x) => (
            <mesh key={x} position={[x, pisoY - 0.02, 0]}>
              <boxGeometry args={[0.014, 0.06, d * 0.98]} />
              <meshStandardMaterial map={refletiva.map} roughness={0.25} metalness={0.15} />
            </mesh>
          ))}
        </group>
      )}

      {/* 7. CHASSIS, EIXOS, RODAS, PNEUS, LANTERNAS, PARA-CHOQUE E CABINE */}
      {mostrarCabineEChassi && (
        <CabineEChassi3D
          largura={w}
          altura={h}
          comprimento={d}
          pisoY={pisoY}
          raioRoda={raioRoda}
          refletivaMap={refletiva.map}
        />
      )}
    </group>
  );
}
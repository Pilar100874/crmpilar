import { useMemo } from "react";
import type { Texture } from "three";
import { CabineFrente3D } from "./CabineFrente3D";

interface CabineEChassi3DProps {
  largura: number;
  altura: number;
  comprimento: number;
  pisoY: number;
  raioRoda: number;
  refletivaMap?: Texture;
}

const PARAFUSOS_ANGULOS = Array.from({ length: 8 }, (_, i) => (i * Math.PI * 2) / 8);

function RodaRealista({ x, y, z, raio, dupla, lado }: { x: number; y: number; z: number; raio: number; dupla: boolean; lado: -1 | 1 }) {
  const offsets = dupla ? [-0.145, 0.145] : [0];
  const larguraPneu = 0.25;
  return (
    <group position={[x, y, z]}>
      {offsets.map((ox, i) => {
        const externa = !dupla || (lado < 0 ? i === 0 : i === 1);
        const faceDir = lado;
        return (
          <group key={i} position={[ox, 0, 0]}>
            {/* Banda de rodagem do pneu */}
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
              <cylinderGeometry args={[raio, raio, larguraPneu, 28]} />
              <meshStandardMaterial color="#16181c" roughness={0.86} metalness={0.04} />
            </mesh>
            {/* Ombros arredondados do pneu */}
            {[-larguraPneu * 0.42, larguraPneu * 0.42].map((sx, idx) => (
              <mesh key={idx} position={[sx, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[raio * 0.84, raio * 0.155, 10, 28]} />
                <meshStandardMaterial color="#1b1e23" roughness={0.82} metalness={0.05} />
              </mesh>
            ))}
            {/* Aro metálico / roda de alumínio */}
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[raio * 0.56, raio * 0.56, larguraPneu + 0.014, 24]} />
              <meshStandardMaterial color="#cfd6de" roughness={0.22} metalness={0.88} />
            </mesh>
            {/* Prato interno rebaixado da roda */}
            <mesh position={[faceDir * (larguraPneu * 0.34), 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[raio * 0.45, raio * 0.48, 0.08, 20]} />
              <meshStandardMaterial color="#8f9aa6" roughness={0.32} metalness={0.84} />
            </mesh>
            {/* Cubo central e coroa de parafusos na face externa */}
            {externa && (
              <group position={[faceDir * (larguraPneu * 0.49), 0, 0]}>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[raio * 0.19, raio * 0.22, 0.07, 16]} />
                  <meshStandardMaterial color="#2b313a" roughness={0.42} metalness={0.75} />
                </mesh>
                {PARAFUSOS_ANGULOS.map((ang, idx) => (
                  <mesh
                    key={idx}
                    position={[faceDir * 0.01, Math.cos(ang) * raio * 0.31, Math.sin(ang) * raio * 0.31]}
                    rotation={[0, 0, Math.PI / 2]}
                  >
                    <cylinderGeometry args={[0.015, 0.015, 0.035, 6]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.9} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function CabineEChassi3D({
  largura: w,
  altura: h,
  comprimento: d,
  pisoY,
  raioRoda,
  refletivaMap,
}: CabineEChassi3DProps) {
  const ehCarreta = d >= 7.5;
  const eixosTraseirosZ = useMemo(() => {
    if (ehCarreta) return [d * 0.14, d * 0.26, d * 0.38];
    if (d >= 4.8) return [d * 0.18, d * 0.34];
    return [d * 0.25];
  }, [d, ehCarreta]);

  const eixosCavaloZ = useMemo(
    () => (ehCarreta ? [-d * 0.43, -d * 0.31] : []),
    [d, ehCarreta],
  );

  const cabineComp = Math.min(2.05, Math.max(1.42, d * 0.24));
  const cabineLarg = Math.min(w * 0.94, 2.3);
  const cabineAlt = Math.min(h * 0.9, 2.08);
  const cabineZ = -d / 2 - cabineComp / 2 - (ehCarreta ? 0.22 : 0.14);
  const eixoDianteiroZ = cabineZ + cabineComp * 0.06;

  const zInicioProtetor = ehCarreta ? -d * 0.22 : -d * 0.4;
  const zFimProtetor = eixosTraseirosZ[0]! - raioRoda * 1.45;
  const compProtetor = Math.max(0.6, zFimProtetor - zInicioProtetor);
  const zCentroProtetor = (zInicioProtetor + zFimProtetor) / 2;
  const ultimoEixoZ = eixosTraseirosZ[eixosTraseirosZ.length - 1]!;
  const alturaParachoque = Math.max(0.32, pisoY * 0.42);

  return (
    <group>
      {/* Longarinas principais do chassi */}
      {[-w * 0.28, w * 0.28].map((x) => (
        <mesh key={x} position={[x, pisoY - 0.19, -cabineComp * 0.42]} castShadow>
          <boxGeometry args={[0.11, 0.22, d + cabineComp * 0.96]} />
          <meshStandardMaterial color="#181c22" roughness={0.58} metalness={0.65} />
        </mesh>
      ))}

      {/* Tanque de combustível cilíndrico em alumínio escovado + cintas */}
      <group position={[-w * 0.39, pisoY - 0.34, ehCarreta ? -d / 2 - 0.05 : -d * 0.22]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.21, 0.21, Math.min(1.25, d * 0.24), 22]} />
          <meshStandardMaterial color="#c8d0da" roughness={0.26} metalness={0.86} />
        </mesh>
        {[-0.28, 0.28].map((tz) => (
          <mesh key={tz} position={[0, 0, tz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.218, 0.218, 0.045, 22]} />
            <meshStandardMaterial color="#1b1f26" roughness={0.65} metalness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Caixa de bateria / ferramentas no lado oposto */}
      <mesh position={[w * 0.39, pisoY - 0.3, -d * 0.22]} castShadow>
        <boxGeometry args={[0.3, 0.28, Math.min(0.95, d * 0.18)]} />
        <meshStandardMaterial color="#20252d" roughness={0.55} metalness={0.48} />
      </mesh>

      {/* Protetor lateral homologado (barras duplas de alumínio entre eixos) */}
      {compProtetor > 0.7 &&
        [-1, 1].map((lado) => (
          <group key={lado} position={[lado * (w * 0.485), pisoY - 0.36, zCentroProtetor]}>
            {[-0.1, 0.1].map((dy) => (
              <mesh key={dy} position={[0, dy, 0]} castShadow>
                <boxGeometry args={[0.032, 0.085, compProtetor]} />
                <meshStandardMaterial color="#cfd6df" roughness={0.32} metalness={0.8} />
              </mesh>
            ))}
            {[-compProtetor * 0.35, 0, compProtetor * 0.35].map((dz, idx) => (
              <mesh key={idx} position={[-lado * 0.08, 0.12, dz]}>
                <boxGeometry args={[0.16, 0.34, 0.04]} />
                <meshStandardMaterial color="#222730" roughness={0.6} metalness={0.65} />
              </mesh>
            ))}
          </group>
        ))}

      {/* Estepe sob o chassi */}
      <mesh position={[0, pisoY - 0.36, ultimoEixoZ - raioRoda * 1.65]} castShadow>
        <cylinderGeometry args={[raioRoda * 0.88, raioRoda * 0.88, 0.22, 22]} />
        <meshStandardMaterial color="#181a1f" roughness={0.88} metalness={0.05} />
      </mesh>

      {/* Eixos de tração do cavalo mecânico (carreta) */}
      {eixosCavaloZ.map((z, idx) => (
        <group key={`cav-${idx}`}>
          <mesh position={[0, raioRoda, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.065, 0.065, w * 0.86, 14]} />
            <meshStandardMaterial color="#1d222a" roughness={0.6} metalness={0.7} />
          </mesh>
          <mesh position={[0, raioRoda, z]}>
            <sphereGeometry args={[0.14, 14, 12]} />
            <meshStandardMaterial color="#20262f" roughness={0.55} metalness={0.7} />
          </mesh>
          <RodaRealista x={-w * 0.41} y={raioRoda} z={z} raio={raioRoda} dupla lado={-1} />
          <RodaRealista x={w * 0.41} y={raioRoda} z={z} raio={raioRoda} dupla lado={1} />
        </group>
      ))}

      {/* Eixos traseiros + para-barros */}
      {eixosTraseirosZ.map((z, idx) => (
        <group key={`tras-${idx}`}>
          <mesh position={[0, raioRoda, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.065, 0.065, w * 0.86, 14]} />
            <meshStandardMaterial color="#1d222a" roughness={0.6} metalness={0.7} />
          </mesh>
          <mesh position={[0, raioRoda, z]}>
            <sphereGeometry args={[0.13, 14, 12]} />
            <meshStandardMaterial color="#20262f" roughness={0.55} metalness={0.7} />
          </mesh>
          <RodaRealista x={-w * 0.41} y={raioRoda} z={z} raio={raioRoda} dupla lado={-1} />
          <RodaRealista x={w * 0.41} y={raioRoda} z={z} raio={raioRoda} dupla lado={1} />
        </group>
      ))}

      {/* Para-barros traseiros (lameiros pretos atrás do último eixo) */}
      {[-w * 0.41, w * 0.41].map((x) => (
        <mesh key={x} position={[x, raioRoda * 0.72, ultimoEixoZ + raioRoda + 0.07]} castShadow>
          <boxGeometry args={[0.56, raioRoda * 1.15, 0.025]} />
          <meshStandardMaterial color="#15181d" roughness={0.9} metalness={0.05} />
        </mesh>
      ))}

      {/* Eixo dianteiro */}
      <mesh position={[0, raioRoda, eixoDianteiroZ]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.055, cabineLarg * 0.9, 14]} />
        <meshStandardMaterial color="#1d222a" roughness={0.6} metalness={0.7} />
      </mesh>
      <RodaRealista x={-cabineLarg * 0.46} y={raioRoda} z={eixoDianteiroZ} raio={raioRoda} dupla={false} lado={-1} />
      <RodaRealista x={cabineLarg * 0.46} y={raioRoda} z={eixoDianteiroZ} raio={raioRoda} dupla={false} lado={1} />

      {/* Barra de lanternas traseiras + placa */}
      <group position={[0, pisoY - 0.14, d / 2 + 0.04]}>
        <mesh>
          <boxGeometry args={[w * 0.96, 0.12, 0.05]} />
          <meshStandardMaterial color="#171b21" roughness={0.55} metalness={0.5} />
        </mesh>
        {/* Placa branca central */}
        <mesh position={[0, 0, 0.028]}>
          <boxGeometry args={[0.38, 0.1, 0.01]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.35} />
        </mesh>
        {/* Lanternas esquerda e direita (seta âmbar, freio vermelho, ré branca) */}
        {[-1, 1].map((lado) => (
          <group key={lado} position={[lado * (w * 0.36), 0, 0.03]}>
            <mesh position={[lado * 0.1, 0, 0]}>
              <boxGeometry args={[0.1, 0.07, 0.016]} />
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.45} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[0.11, 0.07, 0.016]} />
              <meshStandardMaterial color="#dc2626" emissive="#b91c1c" emissiveIntensity={0.55} roughness={0.2} />
            </mesh>
            <mesh position={[-lado * 0.09, 0, 0]}>
              <boxGeometry args={[0.07, 0.07, 0.016]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.18} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Para-choque traseiro homologado com faixa refletiva e mãos-francesas */}
      <group position={[0, alturaParachoque, d / 2 + 0.15]}>
        <mesh castShadow>
          <boxGeometry args={[w * 0.94, 0.11, 0.085]} />
          <meshStandardMaterial color="#1a1f26" roughness={0.48} metalness={0.68} />
        </mesh>
        <mesh position={[0, 0, 0.046]}>
          <boxGeometry args={[w * 0.92, 0.085, 0.01]} />
          <meshStandardMaterial map={refletivaMap} roughness={0.2} metalness={0.1} />
        </mesh>
        {[-w * 0.32, w * 0.32].map((x) => (
          <group key={x}>
            <mesh position={[x, (pisoY - alturaParachoque) / 2 - 0.04, -0.06]}>
              <boxGeometry args={[0.065, pisoY - alturaParachoque + 0.02, 0.065]} />
              <meshStandardMaterial color="#181c22" roughness={0.55} metalness={0.7} />
            </mesh>
            <mesh position={[x * 0.78, (pisoY - alturaParachoque) / 2 - 0.04, -0.06]} rotation={[0, 0, x < 0 ? -0.35 : 0.35]}>
              <boxGeometry args={[0.05, pisoY - alturaParachoque, 0.05]} />
              <meshStandardMaterial color="#181c22" roughness={0.55} metalness={0.7} />
            </mesh>
          </group>
        ))}
      </group>

      {/* CABINE MODERNA */}
      <CabineFrente3D
        largura={cabineLarg}
        altura={cabineAlt}
        comprimento={cabineComp}
        alturaBau={h}
        ehCarreta={ehCarreta}
        posicao={[0, pisoY - 0.22, cabineZ]}
      />
    </group>
  );
}
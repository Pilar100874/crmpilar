import { useMemo } from "react";
import { DoubleSide, type Plane, type Texture } from "three";
import type { ModoRaioX3D } from "@/lib/cubagem/simuladorStore";
import type { TipoCarroceria3D, TipoPiso3D } from "@/lib/cubagem/bibliotecaVeiculos3D";

interface CarroceriaModular3DProps {
  largura: number;
  altura: number;
  comprimento: number;
  pisoY: number;
  tipoCarroceria: TipoCarroceria3D;
  tipoPiso: TipoPiso3D;
  modoRaioX: ModoRaioX3D;
  opacidadeParede: number;
  portasAbertas: boolean;
  clippingPlanes: Plane[];
  pisoMap: Texture;
  pisoBump: Texture;
  chapaMap: Texture;
  chapaBump: Texture;
  refletivaMap: Texture;
}

/**
 * Carroceria modular nas dimensões internas exatas do motor de otimização:
 * - Baú: paredes e teto independentes (transparência, ocultação e raio-X) + portas articuladas
 * - Aberta: piso madeira/metal + grades laterais modulares + proteção frontal da carga
 * - Sider: colunas móveis + teto fixo + lonas laterais independentes com cintas/fivelas
 */
export function CarroceriaModular3D({
  largura: w,
  altura: h,
  comprimento: d,
  pisoY,
  tipoCarroceria,
  tipoPiso,
  modoRaioX,
  opacidadeParede,
  portasAbertas,
  clippingPlanes,
  pisoMap,
  pisoBump,
  chapaMap,
  chapaBump,
  refletivaMap,
}: CarroceriaModular3DProps) {
  const esp = 0.045;
  const transparente = opacidadeParede < 0.98;
  const mostrarTeto = modoRaioX !== "sem_teto" && modoRaioX !== "somente_piso" && modoRaioX !== "estrutura";
  const mostrarLaterais = modoRaioX !== "sem_laterais" && modoRaioX !== "somente_piso";
  const mostrarEstrutura = modoRaioX !== "somente_piso";

  const numColunas = Math.max(4, Math.min(12, Math.round(d / 1.15)));
  const colunasZ = useMemo(
    () => Array.from({ length: numColunas + 1 }, (_, i) => -d / 2 + (d * i) / numColunas),
    [d, numColunas],
  );
  const dobradicasY = [-h * 0.36, -h * 0.12, h * 0.12, h * 0.36];
  const alturaGrade = Math.min(0.85, Math.max(0.48, h * 0.38));

  return (
    <group>
      {/* 1. PISO (Madeira naval ou Metal xadrez) */}
      <mesh position={[0, pisoY - esp / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + esp * 2, esp, d + esp * 2]} />
        {tipoPiso === "metal" ? (
          <meshStandardMaterial color="#4b5563" roughness={0.44} metalness={0.78} />
        ) : (
          <meshStandardMaterial map={pisoMap} bumpMap={pisoBump} bumpScale={0.016} roughness={0.82} metalness={0.04} />
        )}
      </mesh>
      <mesh position={[0, pisoY - esp - 0.035, 0]} castShadow receiveShadow>
        <boxGeometry args={[w + esp * 2.4, 0.07, d + esp * 2.4]} />
        <meshStandardMaterial color="#374151" roughness={0.45} metalness={0.72} />
      </mesh>

      {/* Faixas refletivas laterais contínuas */}
      {mostrarEstrutura &&
        [-w / 2 - esp * 1.32, w / 2 + esp * 1.32].map((x) => (
          <mesh key={x} position={[x, pisoY - 0.02, 0]}>
            <boxGeometry args={[0.014, 0.06, d * 0.98]} />
            <meshStandardMaterial map={refletivaMap} roughness={0.25} metalness={0.15} />
          </mesh>
        ))}

      {/* 2. CARROCERIA ABERTA (Grades laterais, fueiros e proteção frontal da carga) */}
      {tipoCarroceria === "aberta" && mostrarEstrutura && (
        <group>
          {/* Proteção frontal reforçada da carga (guarda-corpo atrás da cabine) */}
          <group position={[0, pisoY, -d / 2 - esp / 2]}>
            {/* Colunas laterais da proteção frontal */}
            {[-w / 2, w / 2].map((x) => (
              <mesh key={x} position={[x, h * 0.44, 0]} castShadow>
                <boxGeometry args={[0.065, h * 0.88, 0.065]} />
                <meshStandardMaterial color="#1f2937" roughness={0.48} metalness={0.72} />
              </mesh>
            ))}
            {/* Travessas horizontais da grade frontal */}
            {[0.18, 0.38, 0.58, 0.78, 0.88].map((f, idx) => (
              <mesh key={idx} position={[0, h * f, 0]} castShadow>
                <boxGeometry args={[w + 0.08, 0.055, 0.055]} />
                <meshStandardMaterial color="#334155" roughness={0.44} metalness={0.75} />
              </mesh>
            ))}
            {/* Painel inferior fechado de aço/madeira */}
            <mesh position={[0, alturaGrade * 0.5, 0]} castShadow>
              <boxGeometry args={[w + esp, alturaGrade, 0.04]} />
              <meshStandardMaterial color="#27313d" roughness={0.55} metalness={0.55} />
            </mesh>
          </group>

          {/* Grades laterais (tampas com réguas + fueiros verticais) */}
          {mostrarLaterais && opacidadeParede > 0.02 && (
            <group>
              {[-1, 1].map((lado) => (
                <group key={lado} position={[lado * (w / 2 + esp / 2), pisoY, 0]}>
                  {/* Painel da grade lateral */}
                  <mesh position={[0, alturaGrade / 2, 0]} castShadow={!transparente}>
                    <boxGeometry args={[esp * 0.9, alturaGrade, d]} />
                    <meshPhysicalMaterial
                      map={tipoPiso === "madeira" ? pisoMap : chapaMap}
                      color={tipoPiso === "madeira" ? "#8c5a32" : "#64748b"}
                      roughness={tipoPiso === "madeira" ? 0.78 : 0.42}
                      metalness={tipoPiso === "madeira" ? 0.08 : 0.65}
                      transparent={transparente}
                      opacity={Math.max(0.22, opacidadeParede)}
                      depthWrite={!transparente}
                      clippingPlanes={clippingPlanes}
                    />
                  </mesh>
                  {/* Régua superior metálica de reforço */}
                  <mesh position={[0, alturaGrade + 0.02, 0]}>
                    <boxGeometry args={[0.055, 0.045, d + 0.06]} />
                    <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.75} clippingPlanes={clippingPlanes} />
                  </mesh>
                  {/* Fueiros / divisórias metálicas verticais */}
                  {colunasZ.map((z, idx) => (
                    <mesh key={idx} position={[lado * 0.022, alturaGrade / 2, z]}>
                      <boxGeometry args={[0.032, alturaGrade + 0.04, 0.048]} />
                      <meshStandardMaterial color="#1e293b" roughness={0.48} metalness={0.72} clippingPlanes={clippingPlanes} />
                    </mesh>
                  ))}
                </group>
              ))}
            </group>
          )}

          {/* Tampa traseira articulada (fica fechada apenas se modoRaioX === fechado) */}
          <group
            position={[0, pisoY, d / 2 + esp / 2]}
            rotation={[portasAbertas && modoRaioX !== "fechado" ? Math.PI * 0.55 : 0, 0, 0]}
          >
            <mesh position={[0, alturaGrade / 2, 0]} castShadow>
              <boxGeometry args={[w + esp, alturaGrade, esp * 0.9]} />
              <meshStandardMaterial
                color={tipoPiso === "madeira" ? "#8c5a32" : "#64748b"}
                roughness={0.68}
                metalness={tipoPiso === "madeira" ? 0.1 : 0.65}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* 3. BAÚ OU SIDER (Estrutura, paredes/lonas independentes, teto e portas traseiras) */}
      {tipoCarroceria !== "aberta" && (
        <>
          {mostrarEstrutura && (
            <group>
              {/* Longarinas superiores e inferiores em alumínio */}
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
              <mesh position={[0, pisoY + h + 0.02, d / 2 + esp * 0.5]}>
                <boxGeometry args={[w + esp * 2.4, 0.08, 0.065]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.82} />
              </mesh>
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
            </group>
          )}

          {/* Paredes laterais (Baú metálico ou Lona Sider com fivelas) */}
          {mostrarLaterais && opacidadeParede > 0.02 && (
            <group>
              {[-1, 1].map((lado) => (
                <group key={lado}>
                  <mesh position={[lado * (w / 2 + esp / 2), pisoY + h / 2, 0]} castShadow={!transparente}>
                    <boxGeometry args={[esp * (tipoCarroceria === "sider" ? 0.55 : 1), h, d]} />
                    <meshPhysicalMaterial
                      map={tipoCarroceria === "sider" ? undefined : chapaMap}
                      bumpMap={tipoCarroceria === "sider" ? undefined : chapaBump}
                      bumpScale={0.01}
                      color={
                        tipoCarroceria === "sider"
                          ? transparente
                            ? "#60a5fa"
                            : "#1d4ed8"
                          : transparente
                            ? "#cbd5e1"
                            : "#eceff3"
                      }
                      roughness={tipoCarroceria === "sider" ? 0.62 : transparente ? 0.14 : 0.34}
                      metalness={tipoCarroceria === "sider" ? 0.08 : transparente ? 0.1 : 0.18}
                      transparent={transparente}
                      opacity={opacidadeParede}
                      depthWrite={!transparente}
                      side={DoubleSide}
                      clippingPlanes={clippingPlanes}
                    />
                  </mesh>
                  {/* Fivelas e cintas de tensionamento exclusivas do Sider */}
                  {tipoCarroceria === "sider" &&
                    colunasZ.slice(1, -1).map((z, idx) => (
                      <mesh key={idx} position={[lado * (w / 2 + esp * 0.72), pisoY + 0.14, z]}>
                        <boxGeometry args={[0.022, 0.24, 0.055]} />
                        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.8} clippingPlanes={clippingPlanes} />
                      </mesh>
                    ))}
                </group>
              ))}
              {/* Parede frontal do baú/sider */}
              <mesh position={[0, pisoY + h / 2, -d / 2 - esp / 2]} castShadow={!transparente}>
                <boxGeometry args={[w + esp * 2, h, esp]} />
                <meshPhysicalMaterial
                  map={chapaMap}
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

          {/* Teto independente */}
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

          {/* Portas traseiras articuladas */}
          {mostrarEstrutura && (
            <group position={[0, pisoY + h / 2, d / 2 + esp / 2]}>
              {([-1, 1] as const).map((lado) => {
                const aberta = portasAbertas && modoRaioX !== "fechado";
                const angulo = aberta ? lado * Math.PI * (transparente ? 1.42 : 1.48) : 0;
                const larguraFolha = w / 2 - 0.012;
                const centroX = -lado * (larguraFolha / 2);
                return (
                  <group key={lado} position={[lado * (w / 2), 0, 0]} rotation={[0, angulo, 0]}>
                    <mesh position={[centroX, 0, 0]} castShadow={!transparente}>
                      <boxGeometry args={[larguraFolha, h, esp]} />
                      <meshStandardMaterial
                        map={chapaMap}
                        color={transparente ? "#cbd5e1" : "#e6eaef"}
                        roughness={0.34}
                        metalness={0.24}
                        transparent={transparente}
                        opacity={modoRaioX === "fechado" ? opacidadeParede : transparente ? Math.max(0.14, opacidadeParede) : 1}
                        depthWrite={!transparente}
                      />
                    </mesh>
                    {dobradicasY.map((dy, idx) => (
                      <mesh key={idx} position={[-lado * 0.05, dy, esp * 0.62]}>
                        <boxGeometry args={[0.12, 0.055, 0.025]} />
                        <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.86} />
                      </mesh>
                    ))}
                    <mesh position={[-lado * (larguraFolha * 0.72), 0, esp * 0.72]}>
                      <cylinderGeometry args={[0.015, 0.015, h * 0.94, 10]} />
                      <meshStandardMaterial color="#d8e0e8" roughness={0.24} metalness={0.9} />
                    </mesh>
                  </group>
                );
              })}
            </group>
          )}
        </>
      )}
    </group>
  );
}
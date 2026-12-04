import { Text } from "@react-three/drei";

interface CentroLogisticoPiso3DProps {
  bauLargura: number;
  bauComprimento: number;
}

/**
 * Demarcações no piso do centro logístico:
 * - Rua/via de circulação com faixas tracejadas, bordas amarelas e faixa de pedestres
 * - Vaga de carregamento ajustada ao porte real do veículo
 * - Área de expedição ao lado direito (+X) dividida em baias de demarcação de pedidos
 * - Balizadores metálicos amarelos de proteção
 */
export function CentroLogisticoPiso3D({ bauLargura, bauComprimento }: CentroLogisticoPiso3DProps) {
  const vagaMeiaLarg = Math.max(bauLargura / 2 + 0.65, 1.85);
  const vagaComp = Math.max(bauComprimento + 4.4, 9.2);
  const vagaCentroZ = -0.7;

  // Área de demarcação de pedidos ao lado direito (+X), alinhada com calcularPosicoesEspera
  const stagingInicioX = bauLargura / 2 + 0.9;
  const stagingLargura = 5.4;
  const stagingCentroX = stagingInicioX + stagingLargura / 2;
  const stagingComp = Math.max(bauComprimento * 1.12, 6.4);
  const qtdBaiasPedido = bauComprimento >= 10 ? 4 : 3;
  const compBaia = stagingComp / qtdBaiasPedido;

  // Via de circulação (rua do pátio) passando à frente/atrás da área de carregamento
  const ruaZ = Math.max(vagaComp / 2 + 3.6, 9.5);
  const larguraRua = 6.2;
  const tracosRua = [-22, -17, -12, -7, -2, 3, 8, 13, 18, 23];

  return (
    <group position={[0, 0.005, 0]}>
      {/* Pista asfaltada da rua de circulação no pátio */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, ruaZ]} receiveShadow>
        <planeGeometry args={[68, larguraRua]} />
        <meshStandardMaterial color="#1f242c" roughness={0.9} metalness={0.04} />
      </mesh>

      {/* Bordas amarelas contínuas da rua */}
      {[-larguraRua / 2 + 0.22, larguraRua / 2 - 0.22].map((dz) => (
        <mesh key={dz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, ruaZ + dz]}>
          <planeGeometry args={[68, 0.14]} />
          <meshStandardMaterial color="#facc15" roughness={0.55} />
        </mesh>
      ))}

      {/* Faixa central tracejada branca da rua */}
      {tracosRua.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.001, ruaZ]}>
          <planeGeometry args={[2.5, 0.14]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
        </mesh>
      ))}

      {/* Faixa de pedestres atravessando a rua do pátio */}
      <group position={[-vagaMeiaLarg - 4.2, 0.002, ruaZ]}>
        {[-2.1, -1.26, -0.42, 0.42, 1.26, 2.1].map((dz) => (
          <mesh key={dz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, dz]}>
            <planeGeometry args={[2.2, 0.46]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
          </mesh>
        ))}
      </group>

      {/* Corredor seguro de pedestres à esquerda do pátio */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-vagaMeiaLarg - 4.2, -0.001, 0]}>
        <planeGeometry args={[1.6, Math.max(vagaComp + 4, 14)]} />
        <meshStandardMaterial color="#1e3a2f" roughness={0.82} />
      </mesh>
      {[-0.82, 0.82].map((dx) => (
        <mesh key={dx} rotation={[-Math.PI / 2, 0, 0]} position={[-vagaMeiaLarg - 4.2 + dx, 0.001, 0]}>
          <planeGeometry args={[0.1, Math.max(vagaComp + 4, 14)]} />
          <meshStandardMaterial color="#facc15" roughness={0.55} />
        </mesh>
      ))}

      {/* Vaga / baia demarcada para o veículo */}
      <group position={[0, 0, vagaCentroZ]}>
        {[-vagaMeiaLarg, vagaMeiaLarg].map((x) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.001, 0]}>
            <planeGeometry args={[0.14, vagaComp]} />
            <meshStandardMaterial color="#facc15" roughness={0.52} />
          </mesh>
        ))}
        {[-vagaComp / 2, vagaComp / 2].map((z) => (
          <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, z]}>
            <planeGeometry args={[vagaMeiaLarg * 2 + 0.14, 0.14]} />
            <meshStandardMaterial color="#facc15" roughness={0.52} />
          </mesh>
        ))}
        {/* Rótulo pintado no piso da baia */}
        <Text
          position={[0, 0.008, vagaComp / 2 + 0.65]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.44}
          color="#facc15"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          BAIA DE CARREGAMENTO
        </Text>
      </group>

      {/* Área de expedição / demarcação de pedidos ao lado direito (+X) */}
      <group position={[stagingCentroX, 0, 0]}>
        {/* Base destacada de expedição */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
          <planeGeometry args={[stagingLargura, stagingComp]} />
          <meshStandardMaterial color="#252e3a" roughness={0.86} />
        </mesh>

        {/* Borda externa amarela da área de pedidos */}
        {[-stagingLargura / 2, stagingLargura / 2].map((x) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.002, 0]}>
            <planeGeometry args={[0.12, stagingComp]} />
            <meshStandardMaterial color="#facc15" roughness={0.52} />
          </mesh>
        ))}
        {[-stagingComp / 2, stagingComp / 2].map((z) => (
          <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, z]}>
            <planeGeometry args={[stagingLargura + 0.12, 0.12]} />
            <meshStandardMaterial color="#facc15" roughness={0.52} />
          </mesh>
        ))}

        {/* Divisórias internas e numeração de cada baia de pedido */}
        {Array.from({ length: qtdBaiasPedido }).map((_, idx) => {
          const zInicio = -stagingComp / 2 + idx * compBaia;
          const zCentro = zInicio + compBaia / 2;
          return (
            <group key={idx}>
              {idx > 0 && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, zInicio]}>
                  <planeGeometry args={[stagingLargura - 0.16, 0.08]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
                </mesh>
              )}
              <Text
                position={[stagingLargura / 2 - 0.55, 0.008, zCentro]}
                rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
                fontSize={0.34}
                color="#cbd5e1"
                anchorX="center"
                anchorY="middle"
                fontWeight={700}
              >
                {`PEDIDO 0${idx + 1}`}
              </Text>
            </group>
          );
        })}

        {/* Título da zona de expedição no piso */}
        <Text
          position={[0, 0.008, stagingComp / 2 + 0.55]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.38}
          color="#e2e8f0"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          ÁREA DE PEDIDOS · EXPEDIÇÃO
        </Text>
      </group>

      {/* Balizadores amarelos de segurança nos cantos da área de expedição */}
      {[
        [stagingInicioX - 0.05, stagingComp / 2 + 0.05],
        [stagingInicioX - 0.05, -stagingComp / 2 - 0.05],
        [stagingInicioX + stagingLargura + 0.05, stagingComp / 2 + 0.05],
        [stagingInicioX + stagingLargura + 0.05, -stagingComp / 2 - 0.05],
      ].map(([bx, bz], i) => (
        <group key={i} position={[bx, 0, bz]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.085, 0.84, 14]} />
            <meshStandardMaterial color="#eab308" roughness={0.42} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.68, 0]}>
            <cylinderGeometry args={[0.078, 0.078, 0.14, 14]} />
            <meshStandardMaterial color="#111827" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
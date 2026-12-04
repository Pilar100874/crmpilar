import { Billboard, Text } from "@react-three/drei";
import type { ResumoPesoPorMetro } from "@/lib/cubagem/coresModos";

interface DistribuicaoPesoMetros3DProps {
  resumo: ResumoPesoPorMetro;
  bauLargura: number;
  bauAltura: number;
  bauComprimento: number;
  pisoY: number;
  escala: number;
  offsetX?: number;
}

function formatarKg(valor: number): string {
  return `${Math.round(valor).toLocaleString("pt-BR")} kg`;
}

/**
 * Renderiza no espaço 3D a distribuição de peso a cada 1 metro ao longo do baú:
 * - Faixas coloridas translúcidas no piso do baú (verde = leve, amarelo = médio, vermelho = pesado)
 * - Divisórias transversais a cada 1 metro
 * - Setas/marcadores acima do teto do baú apontando o peso exato de cada metro, sempre legíveis
 */
export function DistribuicaoPesoMetros3D({
  resumo,
  bauLargura,
  bauAltura,
  bauComprimento,
  pisoY,
  escala,
  offsetX = 0,
}: DistribuicaoPesoMetros3DProps) {
  const { faixas } = resumo;
  if (faixas.length === 0) return null;

  const yTopoBau = pisoY + bauAltura;
  const yPlaca = yTopoBau + 0.62;
  const alturaHaste = 0.36;

  return (
    <group position={[offsetX, 0, 0]}>
      {faixas.map((f, idx) => {
        const compM = (f.fimCm - f.inicioCm) * escala;
        const zInicio = f.inicioCm * escala - bauComprimento / 2;
        const zCentro = zInicio + compM / 2;
        const ultimo = idx === faixas.length - 1;
        // Alterna levemente a altura em baús longos para evitar sobreposição entre placas vizinhas
        const yOffset = faixas.length > 6 && idx % 2 === 1 ? 0.32 : 0;

        return (
          <group key={f.indice}>
            {/* Faixa colorida no piso do compartimento para este metro */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, pisoY + 0.008, zCentro]}>
              <planeGeometry args={[Math.max(0.1, bauLargura - 0.06), Math.max(0.05, compM - 0.03)]} />
              <meshBasicMaterial color={f.cor} transparent opacity={f.pesoKg > 0 ? 0.34 : 0.14} depthWrite={false} />
            </mesh>

            {/* Linha divisória transversal no piso marcando cada 1 metro */}
            {idx > 0 && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, pisoY + 0.012, zInicio]}>
                <planeGeometry args={[bauLargura + 0.08, 0.03]} />
                <meshBasicMaterial color="#e2e8f0" transparent opacity={0.85} depthWrite={false} />
              </mesh>
            )}

            {/* Haste vertical saindo do topo do baú até a placa */}
            <mesh position={[0, yTopoBau + (alturaHaste + yOffset) / 2 + 0.08, zCentro]}>
              <boxGeometry args={[0.024, alturaHaste + yOffset, 0.024]} />
              <meshBasicMaterial color={f.cor} />
            </mesh>

            {/* Ponta apontando para baixo no centro de cada faixa de 1 m */}
            <mesh position={[0, yTopoBau + 0.06, zCentro]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.075, 0.14, 6]} />
              <meshBasicMaterial color={f.cor} />
            </mesh>

            {/* Placa sempre voltada para a câmera indicando o metro e o peso */}
            <Billboard position={[0, yPlaca + yOffset, zCentro]}>
              <mesh position={[0, 0, -0.01]} renderOrder={10}>
                <planeGeometry args={[1.05, 0.46]} />
                <meshBasicMaterial color="#0f172a" transparent opacity={0.94} depthTest={false} />
              </mesh>
              {/* Barra superior colorida indicando a intensidade do peso */}
              <mesh position={[0, 0.205, 0]} renderOrder={11}>
                <planeGeometry args={[1.05, 0.05]} />
                <meshBasicMaterial color={f.cor} depthTest={false} />
              </mesh>
              <Text
                position={[0, 0.085, 0.005]}
                fontSize={0.105}
                color="#cbd5e1"
                anchorX="center"
                anchorY="middle"
                fontWeight={600}
                renderOrder={12}
                material-depthTest={false}
              >
                {idx === 0 ? `${f.rotulo} · Frente` : ultimo ? `${f.rotulo} · Porta` : f.rotulo}
              </Text>
              <Text
                position={[0, -0.085, 0.005]}
                fontSize={0.155}
                color="#f8fafc"
                anchorX="center"
                anchorY="middle"
                fontWeight={700}
                renderOrder={12}
                material-depthTest={false}
              >
                {formatarKg(f.pesoKg)}
              </Text>
            </Billboard>
          </group>
        );
      })}
    </group>
  );
}
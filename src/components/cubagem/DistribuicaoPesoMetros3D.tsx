import { Billboard, Text } from "@react-three/drei";
import type { ResumoPesoPorMetro } from "@/lib/cubagem/coresModos";

interface DistribuicaoPesoMetros3DProps {
  resumo: ResumoPesoPorMetro;
  bauLargura: number;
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
 * - Setas/marcadores na lateral esquerda (-X) apontando o peso exato de cada metro
 */
export function DistribuicaoPesoMetros3D({
  resumo,
  bauLargura,
  bauComprimento,
  pisoY,
  escala,
  offsetX = 0,
}: DistribuicaoPesoMetros3DProps) {
  const { faixas } = resumo;
  if (faixas.length === 0) return null;

  const xBordaEsq = -bauLargura / 2;
  const xPlaca = xBordaEsq - 1.15;
  const yPlaca = pisoY + 0.55;

  return (
    <group position={[offsetX, 0, 0]}>
      {faixas.map((f, idx) => {
        const compM = (f.fimCm - f.inicioCm) * escala;
        const zInicio = f.inicioCm * escala - bauComprimento / 2;
        const zCentro = zInicio + compM / 2;
        const compHaste = Math.abs(xPlaca - xBordaEsq) - 0.12;
        const ultimo = idx === faixas.length - 1;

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

            {/* Haste apontadora saindo da lateral esquerda do baú para a placa */}
            <mesh position={[xBordaEsq - compHaste / 2 - 0.06, pisoY + 0.06, zCentro]}>
              <boxGeometry args={[compHaste, 0.022, 0.022]} />
              <meshBasicMaterial color={f.cor} />
            </mesh>

            {/* Ponta apontando para o centro da faixa de 1m na borda do baú */}
            <mesh position={[xBordaEsq - 0.05, pisoY + 0.06, zCentro]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.06, 0.12, 6]} />
              <meshBasicMaterial color={f.cor} />
            </mesh>

            {/* Suporte vertical até a placa legível */}
            <mesh position={[xPlaca, pisoY + 0.24, zCentro]}>
              <boxGeometry args={[0.022, 0.36, 0.022]} />
              <meshBasicMaterial color={f.cor} />
            </mesh>

            {/* Placa sempre voltada para a câmera indicando o metro e o peso */}
            <Billboard position={[xPlaca, yPlaca, zCentro]}>
              <mesh position={[0, 0, -0.01]}>
                <planeGeometry args={[0.96, 0.42]} />
                <meshBasicMaterial color="#0f172a" transparent opacity={0.92} />
              </mesh>
              {/* Barra superior colorida indicando a intensidade do peso */}
              <mesh position={[0, 0.19, 0]}>
                <planeGeometry args={[0.96, 0.045]} />
                <meshBasicMaterial color={f.cor} />
              </mesh>
              <Text
                position={[0, 0.08, 0.005]}
                fontSize={0.1}
                color="#cbd5e1"
                anchorX="center"
                anchorY="middle"
                fontWeight={600}
              >
                {idx === 0 ? `${f.rotulo} · Frente` : ultimo ? `${f.rotulo} · Porta` : f.rotulo}
              </Text>
              <Text
                position={[0, -0.08, 0.005]}
                fontSize={0.145}
                color="#f8fafc"
                anchorX="center"
                anchorY="middle"
                fontWeight={700}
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
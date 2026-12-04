import { useMemo } from "react";
import { ContactShadows, Environment, Lightformer, Text } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { obterTexturaPbr } from "@/lib/cubagem/texturasPbr";
import type { QualidadeGrafica3D } from "@/lib/cubagem/simuladorStore";

interface GalpaoIndustrial3DProps {
  qualidade: QualidadeGrafica3D;
  compacto?: boolean;
}

const DOCAS = [
  { id: "01", x: -10.5 },
  { id: "02", x: -3.5 },
  { id: "03", x: 3.5 },
  { id: "04", x: 10.5 },
];

export function GalpaoIndustrial3D({ qualidade, compacto = false }: GalpaoIndustrial3DProps) {
  const concreto = useMemo(() => obterTexturaPbr("concreto"), []);
  const sombraTamanho = qualidade === "ultra" ? 2048 : qualidade === "alto" ? 1536 : 1024;
  const mostrarPos = qualidade === "alto" || qualidade === "ultra";

  return (
    <>
      <color attach="background" args={["#0b0d10"]} />
      <fog attach="fog" args={["#0b0d10", compacto ? 18 : 26, compacto ? 48 : 68]} />

      {/* Iluminação industrial equilibrada */}
      <ambientLight intensity={0.42} color="#dbe4f0" />
      <hemisphereLight args={["#cfd8e6", "#161a20", 0.65]} />
      <directionalLight
        position={[10, 16, 12]}
        intensity={1.65}
        color="#f8fafc"
        castShadow={qualidade !== "baixo"}
        shadow-mapSize={[sombraTamanho, sombraTamanho]}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-10, 9, -8]} intensity={0.55} color="#94a3b8" />

      {/* HDRI local sem CDN externo */}
      <Environment resolution={qualidade === "baixo" ? 64 : 128}>
        <Lightformer intensity={2.2} color="#eef2f6" position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[18, 4, 1]} />
        <Lightformer intensity={1.4} color="#cbd5e1" position={[-12, 5, 4]} rotation={[0, Math.PI / 2, 0]} scale={[14, 2.5, 1]} />
        <Lightformer intensity={1.2} color="#e2e8f0" position={[12, 5, -4]} rotation={[0, -Math.PI / 2, 0]} scale={[14, 2.5, 1]} />
        <Lightformer intensity={0.7} color="#64748b" position={[0, 3, 14]} scale={[16, 3, 1]} />
      </Environment>

      {/* Piso de concreto industrial */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
        <planeGeometry args={[64, 64]} />
        <meshStandardMaterial
          map={concreto.map}
          roughnessMap={concreto.roughnessMap}
          bumpMap={concreto.bumpMap}
          bumpScale={0.015}
          roughness={0.78}
          metalness={0.08}
        />
      </mesh>

      {/* Faixas amarelas de circulação e demarcação de vaga */}
      <group position={[0, 0.004, 0]}>
        {[-3.4, -3.18, 3.18, 3.4].map((x, idx) => (
          <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, 1.5]}>
            <planeGeometry args={[0.1, 22]} />
            <meshStandardMaterial color="#eab308" roughness={0.62} />
          </mesh>
        ))}
        {!compacto && (
          <>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12.5]}>
              <planeGeometry args={[28, 0.14]} />
              <meshStandardMaterial color="#eab308" roughness={0.62} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12.82]}>
              <planeGeometry args={[28, 0.14]} />
              <meshStandardMaterial color="#eab308" roughness={0.62} />
            </mesh>
          </>
        )}
      </group>

      {/* Galpão industrial de fundo com docas numeradas e iluminação linear */}
      {!compacto && (
        <group position={[0, 0, -14.5]}>
          {/* Parede principal escura */}
          <mesh position={[0, 5.2, -0.4]} receiveShadow>
            <boxGeometry args={[42, 10.4, 0.4]} />
            <meshStandardMaterial color="#12161c" roughness={0.86} metalness={0.18} />
          </mesh>
          {/* Plataforma de doca */}
          <mesh position={[0, 0.55, 0.35]} receiveShadow>
            <boxGeometry args={[40, 1.1, 1.3]} />
            <meshStandardMaterial color="#1e242c" roughness={0.88} />
          </mesh>
          {/* Pilares metálicos */}
          {[-14, -7, 0, 7, 14].map((x) => (
            <mesh key={x} position={[x, 5.2, 0.05]}>
              <boxGeometry args={[0.36, 10.4, 0.55]} />
              <meshStandardMaterial color="#252c36" roughness={0.55} metalness={0.5} />
            </mesh>
          ))}
          {/* Portões industriais numerados */}
          {DOCAS.map((doca) => (
            <group key={doca.id} position={[doca.x, 0, 0]}>
              <mesh position={[0, 3.1, -0.1]}>
                <boxGeometry args={[3.4, 4.1, 0.16]} />
                <meshStandardMaterial color="#1a2028" roughness={0.52} metalness={0.45} />
              </mesh>
              {/* Moldura do portão */}
              <mesh position={[0, 5.22, -0.02]}>
                <boxGeometry args={[3.6, 0.14, 0.25]} />
                <meshStandardMaterial color="#333c48" roughness={0.5} metalness={0.5} />
              </mesh>
              {/* Batentes de borracha da doca */}
              {[-1.55, 1.55].map((bx) => (
                <mesh key={bx} position={[bx, 0.85, 0.98]}>
                  <boxGeometry args={[0.24, 0.55, 0.18]} />
                  <meshStandardMaterial color="#111317" roughness={0.92} />
                </mesh>
              ))}
              {/* Placa numerada da doca */}
              <mesh position={[0, 5.95, 0.02]}>
                <boxGeometry args={[1.05, 0.52, 0.06]} />
                <meshStandardMaterial color="#e5e7eb" roughness={0.35} />
              </mesh>
              <Text position={[0, 5.95, 0.06]} fontSize={0.32} color="#0b0d10" anchorX="center" anchorY="middle" fontWeight={700}>
                {doca.id}
              </Text>
            </group>
          ))}
          {/* Iluminação linear no teto do galpão */}
          {[-10.5, -3.5, 3.5, 10.5].map((x) => (
            <group key={x} position={[x, 8.6, 4.5]}>
              <mesh>
                <boxGeometry args={[4.4, 0.09, 0.24]} />
                <meshStandardMaterial color="#272e38" roughness={0.4} metalness={0.6} />
              </mesh>
              <mesh position={[0, -0.055, 0]}>
                <boxGeometry args={[4.2, 0.03, 0.16]} />
                <meshStandardMaterial color="#f8fafc" emissive="#e2e8f0" emissiveIntensity={1.25} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {qualidade !== "baixo" && (
        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.45}
          scale={compacto ? 12 : 28}
          blur={2.1}
          far={8}
          frames={1}
        />
      )}

      {mostrarPos && (
        <EffectComposer multisampling={qualidade === "ultra" ? 4 : 0}>
          <Bloom mipmapBlur luminanceThreshold={1.15} intensity={0.18} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
}
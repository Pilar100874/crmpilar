import { useEffect, useMemo, useState } from "react";
import { ContactShadows, Environment, Lightformer, Text } from "@react-three/drei";
import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { obterTexturaPbr } from "@/lib/cubagem/texturasPbr";
import type { QualidadeGrafica3D } from "@/lib/cubagem/simuladorStore";
import type { PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";
import { CentroLogisticoPiso3D } from "./CentroLogisticoPiso3D";

interface GalpaoIndustrial3DProps {
  qualidade: QualidadeGrafica3D;
  compacto?: boolean;
  /** Fundo preto/estúdio escuro somente para a área 3D do veículo */
  estudioEscuro?: boolean;
  /** Cenário completo de centro logístico com rua, faixas e demarcação de pedidos no piso */
  centroLogistico?: boolean;
  bauLargura?: number;
  bauComprimento?: number;
  posicoesEspera?: PosicaoCarga[];
  escala?: number;
  offsetX?: number;
}

const DOCAS = [
  { id: "01", x: -10.5 },
  { id: "02", x: -3.5 },
  { id: "03", x: 3.5 },
  { id: "04", x: 10.5 },
];

function useTemaEscuro() {
  const [escuro, setEscuro] = useState(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark"),
  );
  useEffect(() => {
    if (typeof document === "undefined") return;
    const el = document.documentElement;
    const atualizar = () => setEscuro(el.classList.contains("dark"));
    atualizar();
    const obs = new MutationObserver(atualizar);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return escuro;
}

export function GalpaoIndustrial3D({
  qualidade,
  compacto = false,
  estudioEscuro = false,
  centroLogistico = false,
  bauLargura = 2.4,
  bauComprimento = 6.5,
  posicoesEspera = [],
  escala = 0.01,
  offsetX = 0,
}: GalpaoIndustrial3DProps) {
  const concreto = useMemo(() => obterTexturaPbr("concreto"), []);
  const sombraTamanho = qualidade === "ultra" ? 2048 : qualidade === "alto" ? 1536 : 1024;
  const mostrarPos = qualidade === "alto" || qualidade === "ultra";
  const escuro = useTemaEscuro();

  if (estudioEscuro && !centroLogistico) {
    return (
      <>
        <color attach="background" args={["#101318"]} />
        <fog attach="fog" args={["#101318", compacto ? 13 : 18, compacto ? 32 : 46]} />

        {/* Iluminação de estúdio automotivo com contraste limpo */}
        <ambientLight intensity={0.42} color="#e8eef7" />
        <hemisphereLight args={["#dbe4f0", "#161a20", 0.72]} />
        <directionalLight
          position={[11, 17, 13]}
          intensity={1.95}
          color="#ffffff"
          castShadow={qualidade !== "baixo"}
          shadow-mapSize={[sombraTamanho, sombraTamanho]}
          shadow-camera-near={1}
          shadow-camera-far={48}
          shadow-camera-left={-18}
          shadow-camera-right={18}
          shadow-camera-top={18}
          shadow-camera-bottom={-18}
          shadow-bias={-0.00035}
        />
        <directionalLight position={[-11, 10, -9]} intensity={0.75} color="#cbd5e1" />
        <directionalLight position={[0, 6, 14]} intensity={0.45} color="#e2e8f0" />

        {/* Softboxes de estúdio para reflexos realistas na pintura, alumínio e rodas */}
        <Environment resolution={qualidade === "baixo" ? 64 : 128}>
          <Lightformer intensity={2.8} color="#ffffff" position={[0, 11, 1]} rotation={[Math.PI / 2, 0, 0]} scale={[20, 5, 1]} />
          <Lightformer intensity={1.7} color="#e2e8f0" position={[-13, 6, 3]} rotation={[0, Math.PI / 2, 0]} scale={[16, 3.2, 1]} />
          <Lightformer intensity={1.5} color="#f1f5f9" position={[13, 6, -3]} rotation={[0, -Math.PI / 2, 0]} scale={[16, 3.2, 1]} />
          <Lightformer intensity={0.9} color="#94a3b8" position={[0, 4, 15]} scale={[14, 3, 1]} />
        </Environment>

        {/* Piso liso de estúdio escuro com leve brilho acetinado */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 0]} receiveShadow>
          <planeGeometry args={[90, 90]} />
          <meshStandardMaterial color="#1a1f26" roughness={0.72} metalness={0.08} />
        </mesh>

        {qualidade !== "baixo" && (
          <ContactShadows
            position={[0, 0.002, 0]}
            opacity={0.68}
            color="#000000"
            scale={compacto ? 14 : 30}
            blur={1.9}
            far={7}
            frames={1}
          />
        )}

        {mostrarPos && (
          <EffectComposer multisampling={qualidade === "ultra" ? 4 : 0}>
            <Bloom mipmapBlur luminanceThreshold={1.2} intensity={0.14} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        )}
      </>
    );
  }

  const usarPaletaNoturna = escuro || centroLogistico;
  const paleta = usarPaletaNoturna
    ? {
        fundo: "#141a22",
        hemiCeu: "#cfd8e6",
        hemiSolo: "#1e2733",
        parede: "#1f2937",
        doca: "#293545",
        pilar: "#334155",
        portao: "#243040",
        moldura: "#3f4e63",
        batente: "#111827",
        placa: "#e5e7eb",
        textoPlaca: "#0f172a",
        luminaria: "#2b3646",
      }
    : {
        fundo: "#eef2f6",
        hemiCeu: "#ffffff",
        hemiSolo: "#cbd5e1",
        parede: "#dce3ec",
        doca: "#cbd5e1",
        pilar: "#94a3b8",
        portao: "#cfd8e3",
        moldura: "#94a3b8",
        batente: "#475569",
        placa: "#ffffff",
        textoPlaca: "#1e293b",
        luminaria: "#94a3b8",
      };

  return (
    <>
      <color attach="background" args={[paleta.fundo]} />
      <fog attach="fog" args={[paleta.fundo, compacto ? 18 : 30, compacto ? 48 : 76]} />

      {/* Iluminação industrial equilibrada */}
      <ambientLight intensity={usarPaletaNoturna ? 0.5 : 0.68} color="#eef4fb" />
      <hemisphereLight args={[paleta.hemiCeu, paleta.hemiSolo, usarPaletaNoturna ? 0.72 : 0.85]} />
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
        <planeGeometry args={[76, 76]} />
        <meshStandardMaterial
          color={usarPaletaNoturna ? "#cfd6df" : "#d6dde6"}
          map={usarPaletaNoturna ? concreto.map : undefined}
          roughnessMap={concreto.roughnessMap}
          bumpMap={concreto.bumpMap}
          bumpScale={0.015}
          roughness={0.78}
          metalness={0.08}
        />
      </mesh>

      {centroLogistico ? (
        <CentroLogisticoPiso3D
          bauLargura={bauLargura}
          bauComprimento={bauComprimento}
          posicoes={posicoesEspera}
          escala={escala}
          offsetX={offsetX}
        />
      ) : (
        /* Faixas amarelas de circulação e demarcação de vaga */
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
      )}

      {/* Galpão industrial de fundo com docas numeradas e iluminação linear */}
      {!compacto && (
        <group position={[0, 0, -Math.max(14.5, bauComprimento / 2 + 7.5)]}>
          {/* Parede principal */}
          <mesh position={[0, 5.2, -0.4]} receiveShadow>
            <boxGeometry args={[42, 10.4, 0.4]} />
            <meshStandardMaterial color={paleta.parede} roughness={0.86} metalness={0.12} />
          </mesh>
          {/* Plataforma de doca */}
          <mesh position={[0, 0.55, 0.35]} receiveShadow>
            <boxGeometry args={[40, 1.1, 1.3]} />
            <meshStandardMaterial color={paleta.doca} roughness={0.88} />
          </mesh>
          {/* Pilares metálicos */}
          {[-14, -7, 0, 7, 14].map((x) => (
            <mesh key={x} position={[x, 5.2, 0.05]}>
              <boxGeometry args={[0.36, 10.4, 0.55]} />
              <meshStandardMaterial color={paleta.pilar} roughness={0.55} metalness={0.35} />
            </mesh>
          ))}
          {/* Portões industriais numerados */}
          {DOCAS.map((doca) => (
            <group key={doca.id} position={[doca.x, 0, 0]}>
              <mesh position={[0, 3.1, -0.1]}>
                <boxGeometry args={[3.4, 4.1, 0.16]} />
                <meshStandardMaterial color={paleta.portao} roughness={0.52} metalness={0.35} />
              </mesh>
              {/* Moldura do portão */}
              <mesh position={[0, 5.22, -0.02]}>
                <boxGeometry args={[3.6, 0.14, 0.25]} />
                <meshStandardMaterial color={paleta.moldura} roughness={0.5} metalness={0.4} />
              </mesh>
              {/* Batentes de borracha da doca */}
              {[-1.55, 1.55].map((bx) => (
                <mesh key={bx} position={[bx, 0.85, 0.98]}>
                  <boxGeometry args={[0.24, 0.55, 0.18]} />
                  <meshStandardMaterial color={paleta.batente} roughness={0.92} />
                </mesh>
              ))}
              {/* Placa numerada da doca */}
              <mesh position={[0, 5.95, 0.02]}>
                <boxGeometry args={[1.05, 0.52, 0.06]} />
                <meshStandardMaterial color={paleta.placa} roughness={0.35} />
              </mesh>
              <Text position={[0, 5.95, 0.06]} fontSize={0.32} color={paleta.textoPlaca} anchorX="center" anchorY="middle" fontWeight={700}>
                {doca.id}
              </Text>
            </group>
          ))}
          {/* Iluminação linear no teto do galpão */}
          {[-10.5, -3.5, 3.5, 10.5].map((x) => (
            <group key={x} position={[x, 8.6, 4.5]}>
              <mesh>
                <boxGeometry args={[4.4, 0.09, 0.24]} />
                <meshStandardMaterial color={paleta.luminaria} roughness={0.4} metalness={0.5} />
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
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { Vector3 } from "three";
import type { TipoProjecao3D, VistaCamera3D } from "@/lib/cubagem/simuladorStore";
import { cn } from "@/lib/utils";

interface CameraControladorProps {
  vista: VistaCamera3D;
  projecao: TipoProjecao3D;
  reinicio: number;
  alvo: [number, number, number];
  distancia?: number;
  estatico?: boolean;
  permitirRotacaoEstatica?: boolean;
}

export function CameraControlador3D({ vista, projecao, reinicio, alvo, distancia = 9.5, estatico = false, permitirRotacaoEstatica = false }: CameraControladorProps) {
  const controlesRef = useRef<any>(null);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const animando = useRef(false);
  const fatorEnquadramento = size.width < 640 ? 1.2 : size.width < 1024 ? 1.08 : 1;
  const distanciaEfetiva = distancia * fatorEnquadramento;
  const posAlvo = useRef(new Vector3(distanciaEfetiva * 0.72, distanciaEfetiva * 0.48, distanciaEfetiva * 0.78));
  const targetAlvo = useRef(new Vector3(...alvo));

  useEffect(() => {
    const mapa: Record<VistaCamera3D, [number, number, number]> = {
      isometrica: [distanciaEfetiva * 0.76, distanciaEfetiva * 0.46, distanciaEfetiva * 0.78],
      frontal: [0, alvo[1] + distanciaEfetiva * 0.15, -distanciaEfetiva * 1.15],
      traseira: [0, alvo[1] + distanciaEfetiva * 0.18, distanciaEfetiva * 1.15],
      lateral: [distanciaEfetiva * 1.18, alvo[1] + distanciaEfetiva * 0.14, 0.01],
      superior: [0.01, distanciaEfetiva * 1.35, 0.01],
    };
    const [x, y, z] = mapa[vista];
    posAlvo.current.set(alvo[0] + x, y, alvo[2] + z);
    targetAlvo.current.set(...alvo);
    if (estatico) {
      camera.position.copy(posAlvo.current);
      camera.lookAt(targetAlvo.current);
      animando.current = false;
      return;
    }
    animando.current = true;
  }, [vista, reinicio, projecao, alvo[0], alvo[1], alvo[2], distanciaEfetiva, estatico, camera]);

  useFrame((_, delta) => {
    if (!animando.current) return;
    invalidate();
    const dt = Math.min(delta, 0.05);
    const fator = 1 - Math.exp(-7 * dt);
    camera.position.lerp(posAlvo.current, fator);
    if (controlesRef.current) {
      controlesRef.current.target.lerp(targetAlvo.current, fator);
      controlesRef.current.update();
    } else {
      camera.lookAt(targetAlvo.current);
    }
    if (camera.position.distanceTo(posAlvo.current) < 0.04) {
      camera.position.copy(posAlvo.current);
      if (controlesRef.current) {
        controlesRef.current.target.copy(targetAlvo.current);
        controlesRef.current.update();
      }
      animando.current = false;
    }
  });

  return (
    <>
      {projecao === "ortografica" ? (
        <OrthographicCamera makeDefault position={[distanciaEfetiva * 0.76, distanciaEfetiva * 0.46, distanciaEfetiva * 0.78]} zoom={size.width < 640 ? 42 : 52} near={0.05} far={140} />
      ) : (
        <PerspectiveCamera makeDefault position={[distanciaEfetiva * 0.76, distanciaEfetiva * 0.46, distanciaEfetiva * 0.78]} fov={38} near={0.05} far={140} />
      )}
      {(!estatico || permitirRotacaoEstatica) && <OrbitControls
        ref={controlesRef}
        makeDefault
        target={alvo}
        enableDamping
        dampingFactor={0.08}
        enablePan={!estatico}
        enableZoom={!estatico}
        minDistance={2.2}
        maxDistance={Math.max(34, distanciaEfetiva * 2.5)}
        maxPolarAngle={Math.PI / 2.02}
        onStart={() => {
          animando.current = false;
        }}
      />}
    </>
  );
}

interface CuboNavegacaoProps {
  vista: VistaCamera3D;
  onSelecionarVista: (vista: VistaCamera3D) => void;
  className?: string;
}

const FACES_CUBO: { vista: VistaCamera3D; sigla: string; titulo: string; pos: string }[] = [
  { vista: "superior", sigla: "SUP", titulo: "Vista superior", pos: "col-start-2 row-start-1" },
  { vista: "lateral", sigla: "LAT", titulo: "Vista lateral", pos: "col-start-1 row-start-2" },
  { vista: "isometrica", sigla: "ISO", titulo: "Vista isométrica", pos: "col-start-2 row-start-2" },
  { vista: "traseira", sigla: "TRAS", titulo: "Vista traseira", pos: "col-start-3 row-start-2" },
  { vista: "frontal", sigla: "FRT", titulo: "Vista frontal", pos: "col-start-2 row-start-3" },
];

export function CuboNavegacao3D({ vista, onSelecionarVista, className }: CuboNavegacaoProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-sim-border bg-sim-panel/90 p-1.5 backdrop-blur-sm shadow-lg",
        className,
      )}
      aria-label="Cubo de navegação 3D"
    >
      <div className="grid grid-cols-3 grid-rows-3 gap-1">
        {FACES_CUBO.map((f) => (
          <button
            key={f.vista}
            type="button"
            title={f.titulo}
            onClick={() => onSelecionarVista(f.vista)}
            className={cn(
              "flex h-6 w-8 items-center justify-center rounded text-[10px] font-semibold tracking-tight transition-colors",
              f.pos,
              vista === f.vista
                ? "bg-primary text-primary-foreground"
                : "bg-sim-bg/80 text-sim-muted hover:bg-sim-border hover:text-sim-text",
            )}
          >
            {f.sigla}
          </button>
        ))}
      </div>
    </div>
  );
}

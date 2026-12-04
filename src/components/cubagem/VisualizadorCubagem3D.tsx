import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Edges, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { useTheme } from "next-themes";
import { Box, Expand, Minimize, RotateCcw, View } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { numeroPositivo, type NumeroInformado } from "@/lib/cubagem/calculosCubagem";
import { cn } from "@/lib/utils";
import { Color, InstancedMesh, Object3D } from "three";
import type { PosicaoCarga } from "@/lib/cubagem/planejamentoCarga";

export type VistaCubagem = "isometrica" | "frontal" | "lateral" | "superior";

interface VisualizadorCubagem3DProps {
  comprimento?: NumeroInformado;
  largura?: NumeroInformado;
  altura?: NumeroInformado;
  diametro?: NumeroInformado;
  formato?: string;
  modo?: "produto" | "veiculo";
  tipoAgrupamento?: string;
  titulo?: string;
  className?: string;
  posicoes?: PosicaoCarga[];
  selecionado?: string;
  onSelecionar?: (linhaId: string) => void;
}

interface DimensoesCena {
  w: number;
  h: number;
  d: number;
  valido: boolean;
  cilindro: boolean;
}

class LimiteErro3D extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() { return { erro: true }; }
  render() {
    if (this.state.erro) {
      return <div className="flex h-full min-h-64 items-center justify-center p-6 text-center text-sm text-muted-foreground">Não foi possível abrir a visualização 3D neste navegador. As medidas e os cálculos continuam disponíveis.</div>;
    }
    return this.props.children;
  }
}

function tokenCor(token: string): string {
  const valor = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return `hsl(${valor.split(/\s+/).join(", ")})`;
}

function usePaletaCena() {
  const { resolvedTheme } = useTheme();
  return useMemo(() => ({
    background: tokenCor("--background"),
    surface: tokenCor("--cargo-surface"),
    edge: tokenCor("--cargo-edge"),
    metal: tokenCor("--cargo-metal"),
    floor: tokenCor("--cargo-floor"),
    primary: tokenCor("--primary"),
    foreground: tokenCor("--foreground"),
    border: tokenCor("--border"),
  }), [resolvedTheme]);
}

function normalizarDimensoes(props: VisualizadorCubagem3DProps): DimensoesCena {
  const consolidado = props.tipoAgrupamento === "caixa" || props.tipoAgrupamento === "palete";
  const cilindro = props.modo !== "veiculo" && !consolidado && props.formato === "cilindrico";
  const comprimento = numeroPositivo(props.comprimento);
  const largura = cilindro ? numeroPositivo(props.diametro) : numeroPositivo(props.largura);
  const altura = numeroPositivo(props.altura);
  const diametro = numeroPositivo(props.diametro);
  const profundidade = cilindro ? diametro : comprimento;
  const valido = largura !== null && altura !== null && profundidade !== null;
  const wReal = largura ?? 100;
  const hReal = altura ?? 100;
  const dReal = profundidade ?? 100;
  const maximo = Math.max(wReal, hReal, dReal);
  const escala = (props.modo === "veiculo" ? 4.8 : 3.2) / maximo;
  return { w: wReal * escala, h: hReal * escala, d: dReal * escala, valido, cilindro };
}

function Caixa({ dimensoes, palete, transparente, paleta }: { dimensoes: DimensoesCena; palete: boolean; transparente: boolean; paleta: ReturnType<typeof usePaletaCena> }) {
  const { w, h, d } = dimensoes;
  const basePalete = palete ? Math.min(h * 0.14, 0.35) : 0;
  const alturaCarga = h - basePalete;
  return (
    <group>
      {palete && (
        <group position={[0, basePalete / 2, 0]}>
          {[-0.4, -0.2, 0, 0.2, 0.4].map(fator => (
            <mesh key={fator} position={[w * fator, 0, 0]} castShadow>
              <boxGeometry args={[w * 0.15, basePalete * 0.45, d]} />
              <meshStandardMaterial color={paleta.edge} roughness={0.9} />
            </mesh>
          ))}
          {[-0.36, 0, 0.36].map(fator => (
            <mesh key={fator} position={[0, -basePalete * 0.25, d * fator]} castShadow>
              <boxGeometry args={[w, basePalete * 0.35, d * 0.12]} />
              <meshStandardMaterial color={paleta.surface} roughness={0.95} />
            </mesh>
          ))}
        </group>
      )}
      <mesh position={[0, basePalete + alturaCarga / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, alturaCarga, d]} />
        <meshStandardMaterial color={paleta.surface} roughness={0.78} transparent={transparente || !dimensoes.valido} opacity={transparente ? 0.12 : dimensoes.valido ? 1 : 0.35} depthWrite={!transparente} />
        <Edges color={paleta.edge} linewidth={1.2} />
      </mesh>
      {!transparente && (
        <>
          <mesh position={[0, h + 0.006, 0]}>
            <boxGeometry args={[Math.max(w * 0.13, 0.015), 0.012, d * 1.002]} />
            <meshStandardMaterial color={paleta.primary} roughness={0.65} />
          </mesh>
          <mesh position={[0, basePalete + alturaCarga / 2, d / 2 + 0.006]}>
            <boxGeometry args={[Math.max(w * 0.13, 0.015), alturaCarga, 0.012]} />
            <meshStandardMaterial color={paleta.primary} roughness={0.65} />
          </mesh>
        </>
      )}
    </group>
  );
}

function Cilindro({ dimensoes, paleta }: { dimensoes: DimensoesCena; paleta: ReturnType<typeof usePaletaCena> }) {
  const { w, h } = dimensoes;
  const raio = w / 2;
  return (
    <group position={[0, h / 2, 0]}>
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[raio, raio, h, 48]} />
        <meshStandardMaterial color={paleta.surface} roughness={0.65} metalness={0.08} transparent={!dimensoes.valido} opacity={dimensoes.valido ? 1 : 0.35} />
        <Edges color={paleta.edge} />
      </mesh>
      {[-h * 0.42, h * 0.42].map(y => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[raio * 1.005, Math.max(raio * 0.025, 0.008), 8, 48]} />
          <meshStandardMaterial color={paleta.primary} metalness={0.2} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

function CompartimentoVeiculo({ dimensoes, paleta }: { dimensoes: DimensoesCena; paleta: ReturnType<typeof usePaletaCena> }) {
  const { w, h, d } = dimensoes;
  const espessura = Math.max(Math.min(w, h, d) * 0.018, 0.025);
  return (
    <group>
      <mesh position={[0, espessura / 2, 0]} receiveShadow>
        <boxGeometry args={[w, espessura, d]} />
        <meshStandardMaterial color={paleta.floor} roughness={0.82} />
        <Edges color={paleta.foreground} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={paleta.metal} transparent opacity={dimensoes.valido ? 0.1 : 0.05} depthWrite={false} side={2} />
        <Edges color={paleta.foreground} linewidth={1.3} />
      </mesh>
      <mesh position={[0, h / 2, -d / 2]}>
        <boxGeometry args={[w, h, espessura]} />
        <meshStandardMaterial color={paleta.metal} transparent opacity={0.24} depthWrite={false} />
      </mesh>
      <mesh position={[-w / 2, h / 2, 0]}>
        <boxGeometry args={[espessura, h, d]} />
        <meshStandardMaterial color={paleta.metal} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh position={[0, h + espessura * 1.5, -d / 2]}>
        <boxGeometry args={[w * 0.35, espessura * 2, espessura * 2]} />
        <meshStandardMaterial color={paleta.primary} />
      </mesh>
    </group>
  );
}

function ControleCamera({ vista, reinicio, alvoY, controles }: { vista: VistaCubagem; reinicio: number; alvoY: number; controles: React.MutableRefObject<any> }) {
  const camera = useThree(estado => estado.camera);
  const invalidate = useThree(estado => estado.invalidate);
  useEffect(() => {
    const posicoes: Record<VistaCubagem, [number, number, number]> = {
      isometrica: [5.4, 4.2, 6.2],
      frontal: [0, 1.8, 7.5],
      lateral: [7.5, 1.8, 0],
      superior: [0.01, 8, 0.01],
    };
    camera.position.set(...posicoes[vista]);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, alvoY, 0);
    if (controles.current) {
      controles.current.target.set(0, alvoY, 0);
      controles.current.update();
    }
    invalidate();
  }, [vista, reinicio, alvoY, camera, controles, invalidate]);
  return null;
}

function SinalPronto({ aoDesenhar }: { aoDesenhar: () => void }) {
  const desenhado = useRef(false);
  useFrame(() => {
    if (!desenhado.current) {
      desenhado.current = true;
      aoDesenhar();
    }
  });
  return null;
}

function VolumesInstanciados({ props, paleta }: { props: VisualizadorCubagem3DProps & { dimensoes: DimensoesCena }; paleta: ReturnType<typeof usePaletaCena> }) {
  const caixa = useRef<InstancedMesh>(null);
  const cilindro = useRef<InstancedMesh>(null);
  const grupos = useMemo(() => [
    (props.posicoes ?? []).filter(p => p.formato !== "cilindrico"),
    (props.posicoes ?? []).filter(p => p.formato === "cilindrico"),
  ], [props.posicoes]);
  const escala = props.dimensoes.w / (Number(props.largura) || 100);
  useEffect(() => {
    [caixa.current, cilindro.current].forEach((mesh, tipo) => {
      if (!mesh) return;
      const objeto = new Object3D();
      grupos[tipo].forEach((p, i) => {
        objeto.position.set((p.x + p.largura / 2) * escala - props.dimensoes.w / 2, (p.y + p.altura / 2) * escala + 0.025, (p.z + p.comprimento / 2) * escala - props.dimensoes.d / 2);
        objeto.scale.set(p.largura * escala * 0.975, p.altura * escala * 0.995, p.comprimento * escala * 0.975);
        objeto.updateMatrix(); mesh.setMatrixAt(i, objeto.matrix);
        mesh.setColorAt(i, new Color(p.linhaId === props.selecionado ? paleta.primary : paleta.surface));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [grupos, escala, props.dimensoes.w, props.dimensoes.d, props.selecionado, paleta]);
  return <>
    {grupos.map((grupo, tipo) => grupo.length > 0 && <instancedMesh key={`${tipo}-${grupo.length}`} ref={tipo === 0 ? caixa : cilindro} args={[undefined, undefined, grupo.length]} onClick={e => { e.stopPropagation(); const p = e.instanceId === undefined ? undefined : grupo[e.instanceId]; if (p) props.onSelecionar?.(p.linhaId); }}>
      {tipo === 0 ? <boxGeometry args={[1, 1, 1]} /> : <cylinderGeometry args={[0.5, 0.5, 1, 32]} />}
      <meshStandardMaterial roughness={0.75} />
    </instancedMesh>)}
  </>;
}

function Cena(props: VisualizadorCubagem3DProps & { dimensoes: DimensoesCena; vista: VistaCubagem; reinicio: number; controles: React.MutableRefObject<any>; aoDesenhar: () => void }) {
  const paleta = usePaletaCena();
  const palete = props.tipoAgrupamento === "palete";
  return (
    <>
      <color attach="background" args={[paleta.background]} />
      <ambientLight intensity={0.65} />
      <hemisphereLight args={[paleta.background, paleta.floor, 0.8]} />
      <directionalLight position={[4, 8, 5]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
      <Environment resolution={128}>
        <Lightformer intensity={1.8} position={[0, 5, 0]} scale={[8, 8, 1]} />
        <Lightformer intensity={0.8} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} />
      </Environment>
      <gridHelper args={[16, 16, paleta.border, paleta.border]} position={[0, -0.012, 0]} />
      {props.modo === "veiculo" ? (
        <CompartimentoVeiculo dimensoes={props.dimensoes} paleta={paleta} />
      ) : props.dimensoes.cilindro ? (
        <Cilindro dimensoes={props.dimensoes} paleta={paleta} />
      ) : (
        <Caixa dimensoes={props.dimensoes} palete={palete} transparente={false} paleta={paleta} />
      )}
      {props.posicoes && <VolumesInstanciados props={props} paleta={paleta} />}
      <ContactShadows position={[0, -0.015, 0]} opacity={0.28} scale={12} blur={2.2} far={6} frames={1} />
      <OrbitControls ref={props.controles} makeDefault enableDamping={false} minDistance={2.2} maxDistance={16} maxPolarAngle={Math.PI / 2.01} />
      <ControleCamera vista={props.vista} reinicio={props.reinicio} alvoY={props.dimensoes.h * 0.38} controles={props.controles} />
      <SinalPronto aoDesenhar={props.aoDesenhar} />
    </>
  );
}

export function VisualizadorCubagem3D(props: VisualizadorCubagem3DProps) {
  const [vista, setVista] = useState<VistaCubagem>("isometrica");
  const [reinicio, setReinicio] = useState(0);
  const [pronto, setPronto] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const controles = useRef<any>(null);
  const dimensoes = useMemo(() => normalizarDimensoes(props), [props.comprimento, props.largura, props.altura, props.diametro, props.formato, props.modo, props.tipoAgrupamento]);

  useEffect(() => {
    const mudou = () => setTelaCheia(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, []);

  const alternarTelaCheia = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await container.current?.requestFullscreen();
  };

  const vistas: { valor: VistaCubagem; nome: string }[] = [
    { valor: "isometrica", nome: "Isométrica" },
    { valor: "frontal", nome: "Frontal" },
    { valor: "lateral", nome: "Lateral" },
    { valor: "superior", nome: "Superior" },
  ];

  return (
    <div ref={container} className={cn("overflow-hidden rounded-lg border bg-background", props.className)} data-scene-ready={pronto ? "true" : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium"><Box className="h-4 w-4 shrink-0 text-primary" /><span className="truncate">{props.titulo || "Prévia dimensional"}</span></div>
        <Badge variant={dimensoes.valido ? "secondary" : "outline"}>{dimensoes.valido ? "Em escala proporcional" : "Aguardando medidas"}</Badge>
      </div>
      <div className="relative h-[320px] sm:h-[390px]">
        <LimiteErro3D>
          <Canvas frameloop="always" shadows="percentage" dpr={[1, 1.5]} camera={{ position: [5.4, 4.2, 6.2], fov: 40, near: 0.01, far: 100 }} gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}>
            <Cena {...props} dimensoes={dimensoes} vista={vista} reinicio={reinicio} controles={controles} aoDesenhar={() => setPronto(true)} />
          </Canvas>
        </LimiteErro3D>
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm">Arraste para girar · Role para aproximar</div>
      </div>
      <div className="flex flex-wrap gap-1.5 border-t bg-card p-2">
        {vistas.map(item => <Button key={item.valor} type="button" size="sm" variant={vista === item.valor ? "default" : "outline"} className="h-8 flex-1 whitespace-nowrap px-2 text-xs" onClick={() => setVista(item.valor)}><View className="mr-1 h-3.5 w-3.5" />{item.nome}</Button>)}
        <Button type="button" size="icon" variant="outline" className="h-8 w-8 shrink-0" title="Restaurar visualização" onClick={() => { setVista("isometrica"); setReinicio(valor => valor + 1); }}><RotateCcw className="h-4 w-4" /></Button>
        <Button type="button" size="icon" variant="outline" className="h-8 w-8 shrink-0" title={telaCheia ? "Sair da tela cheia" : "Tela cheia"} onClick={alternarTelaCheia}>{telaCheia ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}</Button>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Grid, Html, OrbitControls } from "@react-three/drei";
import { Color, InstancedMesh, Object3D } from "three";
import { MapPin, RotateCcw, Scan, View } from "lucide-react";
import { Button } from "@/components/ui/button";
import { codigoLocalizacao, geometriaModulo, geometriaPosicao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import {
  AvisoRecuperacaoCanvas3D,
  LimiteErroCanvas3D,
  MonitorContextoCanvas3D,
  useRecuperacaoCanvas3D,
} from "@/components/cubagem/RecuperacaoCanvas3D";
import { usePerfilGraficoCanvas3D } from "@/components/cubagem/usePerfilGraficoCanvas3D";

function coresTema() {
  const css = getComputedStyle(document.documentElement);
  const cor = (token: string) => new Color(`hsl(${css.getPropertyValue(token).trim().split(/\s+/).join(",")})`);
  return { fundo: cor("--sim-bg"), metal: cor("--muted-foreground"), vazio: cor("--secondary"), produto: cor("--primary"), selecionado: cor("--destructive"), piso: cor("--muted"), grade: cor("--border") };
}

type CoresCena = ReturnType<typeof coresTema>;
type ModuloCena = ReturnType<typeof geometriaModulo> & { rua: number; modulo: number };

function Camera({ vista, centro, escala, reset }: { vista: string; centro: [number, number, number]; escala: number; reset: number }) {
  const { camera, controls, size, invalidate } = useThree();
  useEffect(() => {
    const ajusteTela = size.width < 640 ? 1.22 : size.width < 1024 ? 1.08 : 1;
    const distancia = escala * Math.max(1.08, size.height / Math.max(size.width, 1)) * ajusteTela;
    camera.position.set(centro[0] + (vista === "topo" ? 0 : distancia * 0.85), vista === "topo" ? distancia * 1.7 : distancia, centro[2] + (vista === "topo" ? 0.01 : distancia));
    camera.lookAt(...centro);
    const orbit = controls as unknown as { target?: { set: (x: number, y: number, z: number) => void }; update?: () => void };
    orbit?.target?.set(...centro);
    orbit?.update?.();
    invalidate();
  }, [camera, controls, vista, centro, escala, reset, size.width, size.height, invalidate]);
  return null;
}

function Posicoes({ config, locais, vinculados, selecionado, onSelecionar, cores, sombras }: { config: ConfigSetor; locais: LocalizacaoEstoque[]; vinculados: Set<string>; selecionado?: string; onSelecionar?: (id: string) => void; cores: CoresCena; sombras: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((estado) => estado.invalidate);
  useEffect(() => {
    if (!ref.current) return;
    const objeto = new Object3D();
    locais.forEach((local, indice) => {
      const p = geometriaPosicao(config, local);
      objeto.position.set(p.x, p.y, p.z);
      objeto.rotation.set(0, p.angulo, 0);
      objeto.scale.set(0.88, 0.82, 2.1 / config.posicoes);
      objeto.updateMatrix();
      ref.current?.setMatrixAt(indice, objeto.matrix);
      ref.current?.setColorAt(indice, local.id === selecionado ? cores.selecionado : vinculados.has(local.id) ? cores.produto : cores.vazio);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
    invalidate();
  }, [config, locais, selecionado, vinculados, cores, invalidate]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, locais.length]} castShadow={sombras} receiveShadow={sombras} onClick={(evento) => {
      evento.stopPropagation();
      const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
      if (local) onSelecionar?.(local.id);
    }}>
      <boxGeometry />
      <meshStandardMaterial roughness={0.75} metalness={0.08} />
    </instancedMesh>
  );
}

function EstruturaModulos({ config, modulos, cores, sombras }: { config: ConfigSetor; modulos: ModuloCena[]; cores: CoresCena; sombras: boolean }) {
  const pilaresRef = useRef<InstancedMesh>(null);
  const prateleirasRef = useRef<InstancedMesh>(null);
  const invalidate = useThree((estado) => estado.invalidate);

  useEffect(() => {
    const pilares = pilaresRef.current;
    const prateleiras = prateleirasRef.current;
    if (!pilares || !prateleiras) return;
    const objeto = new Object3D();
    let indicePilar = 0;
    let indicePrateleira = 0;
    for (const modulo of modulos) {
      for (const x of [-0.58, 0.58]) {
        for (const z of [-1.25, 1.25]) {
          objeto.position.set(
            modulo.x + Math.cos(modulo.angulo) * x + Math.sin(modulo.angulo) * z,
            config.niveis * 0.625,
            modulo.z - Math.sin(modulo.angulo) * x + Math.cos(modulo.angulo) * z,
          );
          objeto.rotation.set(0, modulo.angulo, 0);
          objeto.scale.set(1, config.niveis * 1.25, 1);
          objeto.updateMatrix();
          pilares.setMatrixAt(indicePilar++, objeto.matrix);
        }
      }
      for (let nivel = 0; nivel <= config.niveis; nivel++) {
        objeto.position.set(modulo.x, nivel * 1.25 - 0.03, modulo.z);
        objeto.rotation.set(0, modulo.angulo, 0);
        objeto.scale.set(1, 1, 1);
        objeto.updateMatrix();
        prateleiras.setMatrixAt(indicePrateleira++, objeto.matrix);
      }
    }
    pilares.instanceMatrix.needsUpdate = true;
    prateleiras.instanceMatrix.needsUpdate = true;
    pilares.computeBoundingSphere();
    prateleiras.computeBoundingSphere();
    invalidate();
  }, [config.niveis, modulos, invalidate]);

  return (
    <>
      <instancedMesh ref={pilaresRef} args={[undefined, undefined, modulos.length * 4]} castShadow={sombras}>
        <boxGeometry args={[0.07, 1, 0.07]} />
        <meshStandardMaterial color={cores.metal} metalness={0.65} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={prateleirasRef} args={[undefined, undefined, modulos.length * (config.niveis + 1)]} receiveShadow={sombras}>
        <boxGeometry args={[1.2, 0.08, 2.55]} />
        <meshStandardMaterial color={cores.metal} metalness={0.45} roughness={0.45} />
      </instancedMesh>
    </>
  );
}

export default function LocalizacoesCanvas3D({ config, locais, vinculados, selecionado, onSelecionar, compacto = false }: { config: ConfigSetor; locais: LocalizacaoEstoque[]; vinculados: Set<string>; selecionado?: string; onSelecionar?: (id: string) => void; compacto?: boolean }) {
  const [vista, setVista] = useState("perspectiva");
  const [reset, setReset] = useState(0);
  const [selecaoLocal, setSelecaoLocal] = useState("");
  const idSelecionado = selecionado ?? selecaoLocal;
  const enderecoSelecionado = locais.find((local) => local.id === idSelecionado);
  const pontoSelecionado = enderecoSelecionado ? geometriaPosicao(config, enderecoSelecionado) : null;
  const selecionarEndereco = (id: string) => {
    setSelecaoLocal(id);
    onSelecionar?.(id);
  };
  const [cores, setCores] = useState(coresTema);
  const perfilGrafico = usePerfilGraficoCanvas3D("medio");
  const { chaveCena, contextoPerdido, recuperar, aoPerderContexto, aoRestaurarContexto } = useRecuperacaoCanvas3D();

  useEffect(() => {
    const observer = new MutationObserver(() => setCores(coresTema()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const modulos = useMemo(() => Array.from({ length: config.ruas * config.modulos }, (_, indice) => ({
    ...geometriaModulo(config, Math.floor(indice / config.modulos) + 1, indice % config.modulos + 1),
    rua: Math.floor(indice / config.modulos) + 1,
    modulo: indice % config.modulos + 1,
  })), [config]);
  const { centro, escala } = useMemo(() => {
    const xs = modulos.map((modulo) => modulo.x);
    const zs = modulos.map((modulo) => modulo.z);
    const minX = Math.min(...xs) - 3;
    const maxX = Math.max(...xs) + 3;
    const minZ = Math.min(...zs) - 3;
    const maxZ = Math.max(...zs) + 3;
    return {
      centro: [(minX + maxX) / 2, config.niveis * 0.5, (minZ + maxZ) / 2] as [number, number, number],
      escala: Math.max(maxX - minX, maxZ - minZ, config.niveis * 2),
    };
  }, [modulos, config.niveis]);

  return (
    <div className={`relative w-full min-w-0 overflow-hidden rounded-xl border bg-sim-bg shadow-sm ${compacto ? "h-56 sm:h-64" : "h-[350px] sm:h-[480px] lg:h-[540px]"}`}>
      <LimiteErroCanvas3D
        chaveCena={chaveCena}
        onRecuperar={recuperar}
        mensagem="A visualização 3D foi interrompida. Os endereços continuam disponíveis na lista."
      >
        <Canvas
          key={chaveCena}
          frameloop={contextoPerdido ? "never" : "demand"}
          shadows={perfilGrafico.shadows}
          dpr={perfilGrafico.dpr}
          camera={{ fov: 45, near: 0.1, far: 2000 }}
          gl={{ antialias: perfilGrafico.antialias, preserveDrawingBuffer: false, powerPreference: "high-performance" }}
        >
          <MonitorContextoCanvas3D aoPerder={aoPerderContexto} aoRestaurar={aoRestaurarContexto} />
          <color attach="background" args={[cores.fundo]} />
          <ambientLight intensity={1.4} />
          <hemisphereLight intensity={1.2} />
          <directionalLight position={[12, 25, 10]} intensity={2} castShadow={perfilGrafico.shadows} shadow-mapSize={[1024, 1024]} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro[0], -0.12, centro[2]]} receiveShadow={perfilGrafico.shadows}>
            <planeGeometry args={[escala * 1.4, escala * 1.4]} />
            <meshStandardMaterial color={cores.piso} roughness={0.95} />
          </mesh>
          <Grid position={[centro[0], -0.1, centro[2]]} args={[escala * 1.4, escala * 1.4]} cellSize={1} sectionSize={5} cellColor={cores.grade} sectionColor={cores.metal} fadeDistance={escala * 3} />
          {modulos.filter((modulo) => modulo.modulo === 1).map((modulo) => (
            <Html key={`${modulo.rua}-${modulo.modulo}`} position={[modulo.x, config.niveis * 1.25 + 0.35, modulo.z]} center zIndexRange={[1, 0]}>
              <span className="pointer-events-none whitespace-nowrap rounded-sm border bg-background/95 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">Rua {String(modulo.rua).padStart(2, "0")}</span>
            </Html>
          ))}
          <EstruturaModulos config={config} modulos={modulos} cores={cores} sombras={perfilGrafico.shadows} />
          <Posicoes config={config} locais={locais} vinculados={vinculados} selecionado={idSelecionado} onSelecionar={selecionarEndereco} cores={cores} sombras={perfilGrafico.shadows} />
          {enderecoSelecionado && pontoSelecionado && (
            <Html position={[pontoSelecionado.x, pontoSelecionado.y + 0.8, pontoSelecionado.z]} center zIndexRange={[2, 1]} style={{ pointerEvents: "none" }}>
              <div role="status" aria-label="Endereço selecionado no mapa" className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-primary bg-background/95 px-2 py-1.5 text-[11px] font-semibold text-foreground shadow-sm">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                {codigoLocalizacao(enderecoSelecionado)}
              </div>
            </Html>
          )}
          <OrbitControls makeDefault enableDamping minDistance={3} maxDistance={escala * 8} maxPolarAngle={Math.PI / 2.05} />
          <Camera vista={vista} centro={centro} escala={escala} reset={reset} />
        </Canvas>
      </LimiteErroCanvas3D>
      {contextoPerdido && <AvisoRecuperacaoCanvas3D onRecuperar={recuperar} />}
      <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-lg border bg-background/90 px-2.5 py-1.5 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-sm">
        <View className="h-3.5 w-3.5 text-primary" />
        Mapa 3D do setor
      </span>
      <div className="absolute right-2 top-2 flex gap-0.5 rounded-lg border bg-background/90 p-1 shadow-sm backdrop-blur-sm">
        <Button size="icon" variant={vista === "perspectiva" ? "secondary" : "ghost"} className="h-9 w-9 sm:h-8 sm:w-8" title="Perspectiva 3D" aria-label="Perspectiva 3D" onClick={() => setVista("perspectiva")}><View className="h-4 w-4" /></Button>
        <Button size="icon" variant={vista === "topo" ? "secondary" : "ghost"} className="h-9 w-9 sm:h-8 sm:w-8" title="Vista de cima" aria-label="Vista de cima" onClick={() => setVista("topo")}><Scan className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" className="h-9 w-9 sm:h-8 sm:w-8" title="Centralizar" aria-label="Centralizar" onClick={() => setReset((valor) => valor + 1)}><RotateCcw className="h-4 w-4" /></Button>
      </div>
      {!compacto && <>
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 rounded-lg border bg-background/90 px-2.5 py-2 text-[10px] shadow-sm backdrop-blur-sm sm:text-xs">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-primary" />Com produtos</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm border bg-secondary" />Sem produtos</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-destructive" />Selecionada</span>
        </div>
        <p className="pointer-events-none absolute bottom-2 right-2 hidden rounded-lg border bg-background/90 px-2.5 py-2 text-[11px] text-muted-foreground shadow-sm backdrop-blur-sm md:block">
          Arraste para girar · pinça ou rolagem para aproximar
        </p>
      </>}
    </div>
  );
}

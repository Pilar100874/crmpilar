import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Canvas, useThree } from "@react-three/fiber";
import { Environment, Html, Lightformer, Line, OrbitControls, useProgress } from "@react-three/drei";
import { ACESFilmicToneMapping, Color, InstancedMesh, Object3D, TOUCH, Vector3 } from "three";
import { areaValida, enderecosNaArea, type PontoTela, type RetanguloTela } from "@/lib/estoque/contagemArea";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Maximize2, Minimize2, RotateCcw, Scan, View, PersonStanding, Focus, PanelTop, Plus, Minus, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { codigoLocalizacao, enderecoExibido, ehChaoFixo, ehChaoTemporario, geometriaModulo, geometriaPosicao, medidasModulo, medidasPosicao, posicaoNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { limitesGalpao, STATUS_ARMAZENAGEM, statusPosicao, type PosicaoWMS } from "@/lib/estoque/digitalTwin";
import { alturaBasePosicao, type AjusteLongarina } from "@/lib/estoque/longarinas";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { AvisoRecuperacaoCanvas3D, LimiteErroCanvas3D, MonitorContextoCanvas3D, useRecuperacaoCanvas3D } from "@/components/cubagem/RecuperacaoCanvas3D";
import { usePerfilGraficoCanvas3D } from "@/components/cubagem/usePerfilGraficoCanvas3D";
import { GalpaoLogistico3D } from "./GalpaoLogistico3D";
import { VagasChao3D } from "./VagasChao3D";
import { EtiquetasLongarinas3D, MarcacoesChao3D, PlacasRua3D } from "./Sinalizacao3D";
import { CameraGalpao3D, type VistaGalpao } from "./CameraGalpao3D";
function coresTema() {
 const css=getComputedStyle(document.documentElement);
 const cor=(token:string)=>new Color(`hsl(${css.getPropertyValue(token).trim().split(/\s+/).join(",")})`);
 return {fundo:cor("--galpao-fundo"),palete:cor("--galpao-palete"),estrutura:cor("--galpao-estrutura"),parede:cor("--galpao-parede"),rodape:cor("--galpao-rodape"),janela:cor("--galpao-janela"),faixa:cor("--galpao-faixa"),placa:cor("--galpao-placa"),placaTexto:cor("--galpao-placa-texto"),luz:cor("--galpao-luz"),selecionado:cor("--galpao-selecionado"),localizado:cor("--galpao-localizado"),vagaFixa:cor("--galpao-vaga-fixa"),vagaTemporaria:cor("--warning"),status:Object.fromEntries(STATUS_ARMAZENAGEM.map(s=>[s.id,cor(s.token)])) as Record<typeof STATUS_ARMAZENAGEM[number]["id"],Color>};
}
type CoresCena=ReturnType<typeof coresTema>;
/** Gives the area tool the screen point of every address, read from the camera at the moment of the drag. */
function ProjetorEnderecos({ config, locais, longarinas, projetor }: { config: ConfigSetor; locais: LocalizacaoEstoque[]; longarinas: AjusteLongarina[]; projetor: { current: (() => PontoTela[]) | null } }) {
  const get = useThree((estado) => estado.get);
  useEffect(() => {
    projetor.current = () => {
      const { camera, size } = get(); const v = new Vector3();
      camera.updateMatrixWorld();
      return locais.map((l) => {
        const p = geometriaPosicao(config, l);
        v.set(p.x, alturaBasePosicao(config, l, longarinas) + (posicaoNoChao(config, l) ? 0.1 : 0.5), p.z).project(camera);
        return { id: l.id, x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height, visivel: v.z > -1 && v.z < 1 };
      });
    };
    return () => { projetor.current = null; };
  }, [config, locais, longarinas, get, projetor]);
  return null;
}
function Posicoes({ config, locais, vinculados, longarinas, selecionado, onSelecionar, onMover, origemMover, destacados, somenteDestacados, cores, sombras }: { somenteDestacados?: boolean; config: ConfigSetor; locais: LocalizacaoEstoque[]; vinculados: Set<string>; longarinas: AjusteLongarina[]; selecionado?: string; onSelecionar?: (id: string) => void; onMover?: (origem: string, destino: string) => void; origemMover?: string; destacados?: Set<string>; cores: CoresCena; sombras: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const realce = useRef<InstancedMesh>(null);
  const arraste = useRef<string | null>(null);
  const alvos = useRef<InstancedMesh>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const invalidate = useThree((estado) => estado.invalidate);
  const controles = useThree((estado) => estado.controls) as unknown as { enabled: boolean } | null;
  const controlesRef = useRef(controles); controlesRef.current = controles;
  const modoMover = !!onMover && !!origemMover;
  // While a product is being dragged the camera must stay still, so the orbit is paused until release.
  useEffect(() => {
    const cancelar = () => {
      if (!arraste.current) return;
      arraste.current = null; setSobre(null);
      if (controlesRef.current) controlesRef.current.enabled = true;
      document.body.style.cursor = ""; document.body.style.userSelect = "";
    };
    window.addEventListener("pointerup", cancelar);
    window.addEventListener("pointercancel", cancelar);
    return () => { window.removeEventListener("pointerup", cancelar); window.removeEventListener("pointercancel", cancelar); };
  }, []);
  useEffect(() => {
    if (!ref.current) return;
    const objeto = new Object3D();
    locais.forEach((local, indice) => {
      const p = geometriaPosicao(config, local);
      objeto.position.set(p.x, p.y, p.z);
      objeto.rotation.set(0, p.angulo, 0);
      const medidas = medidasPosicao(config, local);
      // On the ground (floor slots and the floor level of a rack) the marker lies on the floor; on a beam it sits on the deck.
      const apoio = alturaBasePosicao(config, local, longarinas);
      objeto.position.y = apoio + (posicaoNoChao(config,local) || apoio <= 0 ? 0.02 : 0.13);
      // While a product is being located, only the addresses that hold it keep their marker.
      if (somenteDestacados && local.id !== selecionado && !destacados?.has(local.id)) objeto.scale.set(0, 0, 0);
      else objeto.scale.set(medidas.largura*0.82, 0.025, medidas.profundidade*0.9);
      objeto.updateMatrix();
      ref.current?.setMatrixAt(indice, objeto.matrix);
      const status = statusPosicao(local as PosicaoWMS, vinculados.has(local.id));
      const cor = local.id === selecionado ? cores.selecionado : destacados?.has(local.id) ? cores.localizado : cores.status[status];
      ref.current?.setColorAt(indice, cor);
      // Free addresses keep only the faint base strip; every other state gets the stronger layer on top.
      if (status === "disponivel" && local.id !== selecionado && !destacados?.has(local.id)) { objeto.scale.set(0, 0, 0); objeto.updateMatrix(); }
      realce.current?.setMatrixAt(indice, objeto.matrix);
      realce.current?.setColorAt(indice, cor);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
    if (realce.current) { realce.current.instanceMatrix.needsUpdate = true; if (realce.current.instanceColor) realce.current.instanceColor.needsUpdate = true; realce.current.computeBoundingSphere(); }
    invalidate();
  }, [config, locais, longarinas, selecionado, vinculados, destacados, somenteDestacados, cores, invalidate]);
  // In move mode each address gets a full-height invisible target, so the product itself can be grabbed and dropped on.
  useEffect(() => {
    if (!modoMover || !alvos.current) return;
    const objeto = new Object3D();
    locais.forEach((local, indice) => {
      const p = geometriaPosicao(config, local);
      const medidas = medidasPosicao(config, local);
      objeto.position.set(p.x, alturaBasePosicao(config, local, longarinas) + 0.45, p.z);
      objeto.rotation.set(0, p.angulo, 0);
      objeto.scale.set(medidas.largura * 0.95, 0.9, medidas.profundidade * 0.96);
      objeto.updateMatrix();
      alvos.current?.setMatrixAt(indice, objeto.matrix);
    });
    alvos.current.instanceMatrix.needsUpdate = true;
    alvos.current.computeBoundingSphere();
    alvos.current.computeBoundingBox();
  }, [modoMover, config, locais, longarinas]);
  const localSobre = sobre ? locais.find((local) => local.id === sobre) : undefined;
  const pontoSobre = localSobre ? geometriaPosicao(config, localSobre) : null;
  const localSelecionado = locais.find((local) => local.id === selecionado);
  const pontoSelecionado = localSelecionado ? geometriaPosicao(config, localSelecionado) : null;
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, locais.length]} castShadow={sombras} receiveShadow={sombras}
        onPointerDown={(evento) => {
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          arraste.current = local && vinculados.has(local.id) ? local.id : null;
        }}
        onPointerUp={(evento) => {
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          const origem = arraste.current;
          arraste.current = null;
          if (origem && local && origem !== local.id) { evento.stopPropagation(); onMover?.(origem, local.id); }
        }}
        onClick={(evento) => {
          evento.stopPropagation();
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          if (local) onSelecionar?.(local.id);
        }}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.75} metalness={0.08} transparent opacity={0.07} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={realce} args={[undefined, undefined, locais.length]} raycast={() => null}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.75} metalness={0.08} transparent opacity={0.26} depthWrite={false} />
      </instancedMesh>
      {modoMover && <instancedMesh key={locais.length} ref={alvos} args={[undefined, undefined, locais.length]}
        onPointerDown={(evento) => {
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          if (!local || local.id !== origemMover) return;
          evento.stopPropagation();
          arraste.current = local.id;
          if (controlesRef.current) controlesRef.current.enabled = false;
          document.body.style.cursor = "grabbing"; document.body.style.userSelect = "none";
        }}
        onPointerMove={(evento) => {
          if (!arraste.current) return;
          evento.stopPropagation();
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          setSobre(local && local.id !== arraste.current ? local.id : null);
        }}
        onPointerUp={(evento) => {
          const origem = arraste.current;
          if (!origem) return;
          evento.stopPropagation();
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          arraste.current = null; setSobre(null);
          if (controlesRef.current) controlesRef.current.enabled = true;
          document.body.style.cursor = ""; document.body.style.userSelect = "";
          if (local && origem !== local.id) onMover?.(origem, local.id);
        }}
        onClick={(evento) => {
          evento.stopPropagation();
          const local = evento.instanceId === undefined ? null : locais[evento.instanceId];
          if (local) onSelecionar?.(local.id);
        }}>
        <boxGeometry />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </instancedMesh>}
      {localSobre && pontoSobre && <mesh position={[pontoSobre.x, alturaBasePosicao(config, localSobre, longarinas) + 0.45, pontoSobre.z]} rotation={[0, pontoSobre.angulo, 0]} raycast={() => null}>
        <boxGeometry args={[medidasPosicao(config, localSobre).largura * 0.95, 0.9, medidasPosicao(config, localSobre).profundidade * 0.96]} />
        <meshBasicMaterial color={cores.selecionado} transparent opacity={0.45} depthWrite={false} />
      </mesh>}
      {/* Addresses holding the searched product are painted as a translucent block around the merchandise. */}
      {destacados && locais.filter((l) => destacados.has(l.id) && l.id !== selecionado).map((l) => { const p = geometriaPosicao(config, l), m = medidasPosicao(config, l); return <mesh key={l.id} position={[p.x, alturaBasePosicao(config, l, longarinas) + 0.5, p.z]} rotation={[0, p.angulo, 0]} raycast={() => null}>
        <boxGeometry args={[m.largura * 0.96, 1, m.profundidade * 0.97]} />
        <meshBasicMaterial color={cores.localizado} transparent opacity={0.5} depthWrite={false} />
      </mesh>; })}
      {localSelecionado && pontoSelecionado && <mesh
        position={[pontoSelecionado.x, (a => a + (posicaoNoChao(config,localSelecionado) || a <= 0 ? 0.02 : 0.1))(alturaBasePosicao(config, localSelecionado, longarinas)), pontoSelecionado.z]}
        rotation={[0, pontoSelecionado.angulo, 0]}
      >
        <boxGeometry args={[medidasPosicao(config,localSelecionado).largura*0.9, 0.035, medidasPosicao(config,localSelecionado).profundidade*0.94]} />
        <meshBasicMaterial color={cores.selecionado} transparent opacity={0.95} depthWrite={false} />
      </mesh>}
    </>
  );
}

export function LegendaGalpao({locais}:{locais:LocalizacaoEstoque[]}) {
 return <>{STATUS_ARMAZENAGEM.map(s=><span key={s.id} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-sm wms-${s.id}`}/>{s.nome}</span>)}<span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-galpao-selecionado"/>Selecionada</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-galpao-localizado"/>Produto localizado</span>{locais.some(ehChaoFixo)&&<span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border-2 border-galpao-vaga-fixa"/>Vaga fixa no chão</span>}{locais.some(ehChaoTemporario)&&<span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border-2 border-warning"/>Vaga temporária</span>}</>;
}
/** The picking walk painted on the floor: a line through the stops, an arrow on every leg and a dot where it starts. */
function Trajeto3D({ pontos, cor }: { pontos: { x: number; z: number }[]; cor: Color }) {
  const linha = useMemo(() => pontos.map(p => [p.x, 0.07, p.z] as [number, number, number]), [pontos]);
  return <group>
    <Line points={linha} color={cor} lineWidth={5} raycast={() => null}/>
    <mesh position={[pontos[0].x, 0.12, pontos[0].z]} raycast={() => null}><sphereGeometry args={[0.28, 16, 12]}/><meshBasicMaterial color={cor} toneMapped={false}/></mesh>
    {pontos.slice(1).map((p, i) => { const a = pontos[i], dx = p.x - a.x, dz = p.z - a.z; if (Math.hypot(dx, dz) < 0.8) return null;
      return <mesh key={i} position={[(a.x + p.x) / 2, 0.1, (a.z + p.z) / 2]} rotation={[Math.PI / 2, 0, -Math.atan2(dx, dz)]} raycast={() => null}><coneGeometry args={[0.22, 0.55, 12]}/><meshBasicMaterial color={cor} toneMapped={false}/></mesh>; })}
  </group>;
}
export default function LocalizacoesCanvas3D({config,locais,vinculos=[],vinculados,longarinas=[],selecionado,onSelecionar,onMover,origemMover,destacados,trajeto,produtosFoco,areaAtiva=false,onArea,compacto=false,sobreposto=false,semControles=false,recuo,detalhesSelecionado}:{/** Hides the zoom, view and maximize buttons; the scene still answers to mouse and touch. */semControles?:boolean;config:ConfigSetor;locais:LocalizacaoEstoque[];vinculos?:VinculoWMS[];vinculados:Set<string>;longarinas?:AjusteLongarina[];selecionado?:string;/** `aditivo` is true when the address was clicked with Ctrl or ⌘ held. */onSelecionar?:(id:string,aditivo?:boolean)=>void;onMover?:(origem:string,destino:string)=>void;origemMover?:string;destacados?:Set<string>;/** Picking walk on the floor of this sector, in plan metres. */trajeto?:{x:number;z:number}[];produtosFoco?:Set<string>;/** Dragging draws a counting rectangle instead of turning the map. */areaAtiva?:boolean;onArea?:(ids:string[],somar:boolean)=>void;compacto?:boolean;sobreposto?:boolean;recuo?:{esquerda:number;direita:number};detalhesSelecionado?:ReactNode}) {
 const [vista,setVista]=useState<VistaGalpao>("perspectiva"),[reset,setReset]=useState(0),[estrutura,setEstrutura]=useState(true),[maximizado,setMaximizado]=useState(false),[prontoEm,setProntoEm]=useState<string|null>(null);
 const [selecaoLocal,setSelecaoLocal]=useState("");const idSelecionado=selecionado??selecaoLocal;
 const [focar,setFocar]=useState(compacto),[zoom,setZoom]=useState(0);
 const local=locais.find(l=>l.id===idSelecionado);const ponto=local?geometriaPosicao(config,local):null;
 // Ctrl/⌘ held: clicks add to a selection instead of replacing it, and the counting rectangle lets them through to the addresses.
 const [modificador,setModificador]=useState(false);const teclaModificadora=useRef(false);
 useEffect(()=>{
  const tecla=(e:KeyboardEvent)=>{const v=e.ctrlKey||e.metaKey;teclaModificadora.current=v;setModificador(v);};
  const soltar=()=>{teclaModificadora.current=false;setModificador(false);};
  window.addEventListener("keydown",tecla);window.addEventListener("keyup",tecla);window.addEventListener("blur",soltar);
  return()=>{window.removeEventListener("keydown",tecla);window.removeEventListener("keyup",tecla);window.removeEventListener("blur",soltar);};
 },[]);
 const selecionar=(id:string)=>{const aditivo=teclaModificadora.current;if(!aditivo)setSelecaoLocal(id);onSelecionar?.(id,aditivo);};
 // Em telas de toque um dedo desloca o mapa e dois dedos aproximam e giram, como em um mapa.
 const toque=useMemo(()=>typeof window!=="undefined"&&!!window.matchMedia?.("(pointer: coarse)").matches,[]);
 const [cores,setCores]=useState(coresTema);const limites=useMemo(()=>limitesGalpao(config,locais),[config,locais]);
 const focoAtivo=focar&&!!local&&vista!=="pessoa";
 const locaisVisiveis=useMemo(()=>!focoAtivo||!local?locais:locais.filter(l=>posicaoNoChao(config,local)?l.id===local.id:!posicaoNoChao(config,l)&&l.rua===local.rua&&l.modulo===local.modulo),[focoAtivo,local?.id,locais,config]);
 // Framing of the whole sector: it must not change with the selection, or selecting an address would throw away the zoom the user chose.
 const limitesSetor=useMemo(()=>{
  {
   const medidas=medidasModulo(config);
   const pontos=[...limites.modulos.map(g=>({...g,largura:Math.abs(Math.cos(g.angulo))*medidas.profundidade+Math.abs(Math.sin(g.angulo))*medidas.largura,profundidade:Math.abs(Math.sin(g.angulo))*medidas.profundidade+Math.abs(Math.cos(g.angulo))*medidas.largura})),...locais.filter(l=>posicaoNoChao(config,l)).map(l=>({...geometriaPosicao(config,l),...medidasPosicao(config,l)}))];
   if(!pontos.length)return limites;
   const minX=Math.min(...pontos.map(p=>p.x-p.largura/2)),maxX=Math.max(...pontos.map(p=>p.x+p.largura/2));
   const minZ=Math.min(...pontos.map(p=>p.z-p.profundidade/2)),maxZ=Math.max(...pontos.map(p=>p.z+p.profundidade/2));
   const altura=Math.max(config.niveis*1.25+.2,medidas.altura);
   return {...limites,largura:maxX-minX,comprimento:maxZ-minZ,altura,centro:[(minX+maxX)/2,altura/2,(minZ+maxZ)/2] as [number,number,number]};
  }
 },[config,limites,locais]);
 const chaoSelecionado=!!local&&posicaoNoChao(config,local);
 const limitesCamera=useMemo(()=>{
  if(!focoAtivo||!local)return limitesSetor;
  const chao=posicaoNoChao(config,local);
  const g=chao?geometriaPosicao(config,local):geometriaModulo(config,local.rua,local.modulo);
  const m=chao?medidasPosicao(config,local):medidasModulo(config);
  const altura=chao?Math.max(1,config.altura_util_cm?config.altura_util_cm/100:1):Math.max(config.niveis*1.25,...longarinas.filter(a=>a.rua===local.rua&&a.modulo===local.modulo&&!a.removida).map(a=>a.altura_cm/100+.2));
  const largura=Math.abs(Math.cos(g.angulo))*(chao?m.largura:m.profundidade)+Math.abs(Math.sin(g.angulo))*(chao?m.profundidade:m.largura);
  const comprimento=Math.abs(Math.sin(g.angulo))*(chao?m.largura:m.profundidade)+Math.abs(Math.cos(g.angulo))*(chao?m.profundidade:m.largura);
  return {...limites,largura,comprimento,altura,centro:[g.x,altura/2,g.z] as [number,number,number],escala:Math.max(largura,comprimento,altura)};
 },[focoAtivo,local?.rua,local?.modulo,chaoSelecionado?local?.id:"",config,limites,limitesSetor,longarinas]); // eslint-disable-line react-hooks/exhaustive-deps
 const perfil=usePerfilGraficoCanvas3D("medio");const recuperacao=useRecuperacaoCanvas3D();
 const movimento=useRef({frente:0,lado:0});const {active,progress}=useProgress();
 const raiz=useRef<HTMLDivElement>(null);const [alvo,setAlvo]=useState<HTMLElement|null>(null);
 const projetor=useRef<(()=>PontoTela[])|null>(null);const inicioArea=useRef<{x:number;y:number}|null>(null);const [areaTela,setAreaTela]=useState<RetanguloTela|null>(null);
 const pontoArea=(e:React.PointerEvent<HTMLDivElement>)=>{const r=e.currentTarget.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
 // Ready is tied to the scene that drew its first frame, so re-running effects without remounting the scene can never bring the loading notice back for good.
 const idCena=`${alvo?"max":"normal"}:${recuperacao.chaveCena}`;
 const aoPronto=useCallback(()=>setProntoEm(idCena),[idCena]);
 const pronto=prontoEm===idCena;
 useEffect(()=>{const o=new MutationObserver(()=>setCores(coresTema()));o.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});return()=>o.disconnect();},[]);
 // Inside a dialog a body portal would be inert, so the map uses the browser's own full screen there.
 const restaurar=useCallback(()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>undefined);setMaximizado(false);setAlvo(null);},[]);
 const alternarMaximizado=async()=>{
  if(maximizado)return restaurar();
  const dialogo=raiz.current?.closest<HTMLElement>('[role="dialog"]')??null;
  if(dialogo&&raiz.current?.requestFullscreen){try{await raiz.current.requestFullscreen();setMaximizado(true);return;}catch{/* falls back to filling the dialog */}}
  setAlvo(dialogo??document.body);setMaximizado(true);
 };
 useEffect(()=>{if(!maximizado)return;
  const esc=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();restaurar();}};
  const tela=()=>{if(!document.fullscreenElement&&!alvo)setMaximizado(false);};
  window.addEventListener("keydown",esc,true);document.addEventListener("fullscreenchange",tela);
  return()=>{window.removeEventListener("keydown",esc,true);document.removeEventListener("fullscreenchange",tela);};
 },[maximizado,alvo,restaurar]);
 useEffect(()=>()=>{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>undefined);},[]);
 const ferramentas=[
  {nome:"Visão isométrica",icon:View,ativo:vista==="perspectiva",acao:()=>setVista("perspectiva")},
  {nome:"Vista de cima",icon:Scan,ativo:vista==="topo",acao:()=>setVista("topo")},
  {nome:"Vista frontal",icon:PanelTop,ativo:vista==="frontal",acao:()=>setVista("frontal")},
  {nome:focoAtivo?"Ver depósito inteiro":"Focar seleção",icon:Focus,ativo:focoAtivo,acao:()=>{if(local){setFocar(v=>!v);if(vista==="pessoa")setVista("perspectiva");}}},
  {nome:"Primeira pessoa",icon:PersonStanding,ativo:vista==="pessoa",acao:()=>setVista("pessoa")},
  {nome:estrutura?"Ocultar paredes e pilares":"Mostrar paredes e pilares",icon:Warehouse,ativo:estrutura,acao:()=>setEstrutura(v=>!v)},
  {nome:"Centralizar",icon:RotateCcw,ativo:false,acao:()=>setReset(v=>v+1)},
  {nome:"Aproximar",icon:Plus,ativo:false,acao:()=>setZoom(v=>v+1)},
  {nome:"Afastar",icon:Minus,ativo:false,acao:()=>setZoom(v=>v-1)},
 ];
 const conteudo=<div ref={raiz} className={sobreposto?"absolute inset-0 isolate min-w-0":maximizado?"pointer-events-auto fixed inset-0 z-[200] flex h-full w-full min-w-0 flex-col bg-background p-2":"w-full min-w-0"}>
  <div hidden={semControles} className={semControles?"hidden":sobreposto?"pointer-events-none absolute bottom-2 z-10 flex justify-center":"flex flex-wrap items-center justify-between gap-1.5 border bg-card px-2 py-1.5"} style={sobreposto?{left:(recuo?.esquerda??0)+8,right:(recuo?.direita??0)+8}:undefined} role="toolbar" aria-label="Controles do 3D">
   <span className={sobreposto?"hidden":"flex min-w-0 items-center gap-1.5 text-xs font-semibold"}><View className="h-4 w-4 shrink-0 text-primary"/><span className="truncate">{focoAtivo&&local?posicaoNoChao(config,local)?codigoLocalizacao(local,config):(e=>`Linha ${e.linha} · Módulo ${e.modulo}`)(enderecoExibido(config,local.rua,local.modulo)):compacto?"Prévia do depósito":"Galpão logístico"}</span></span>
   {/* Em área estreita (celular e tablet) os controles ficam nos dois cantos: o centro fica livre para o botão de voz, e no celular o zoom é só pelo gesto de dois dedos. */}
   {sobreposto&&!recuo?<div className="flex w-full items-end justify-between gap-2">{[ferramentas.slice(0,4),ferramentas.slice(4)].map((grupo,g)=><div key={g} className="pointer-events-auto flex gap-0.5 rounded-2xl border-2 border-border/60 bg-card/95 p-1 shadow-lg backdrop-blur">{grupo.map(f=><Button key={f.nome} size="icon" variant={f.ativo?"secondary":"ghost"} className={`h-9 w-9 rounded-xl sm:h-10 sm:w-10 ${f.nome==="Aproximar"||f.nome==="Afastar"?"max-[520px]:hidden":""}`} aria-label={f.nome} title={f.nome} onClick={f.acao}><f.icon className="h-4 w-4"/></Button>)}</div>)}</div>:
   <div className={sobreposto?"pointer-events-auto flex flex-wrap justify-center gap-0.5 rounded-2xl border-2 border-border/60 bg-card/95 p-1 shadow-lg backdrop-blur":"flex flex-wrap gap-0.5"}>{ferramentas.map(f=><Button key={f.nome} size="icon" variant={f.ativo?"secondary":"ghost"} className={sobreposto?"h-7 w-7 rounded-lg":"h-9 w-9"} aria-label={f.nome} title={f.nome} onClick={f.acao}><f.icon className="h-4 w-4"/></Button>)}
    {!sobreposto&&<Button size="sm" variant={maximizado?"secondary":"default"} className="ml-1 h-9 gap-1.5 px-2.5" onClick={alternarMaximizado}>{maximizado?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}{maximizado?"Restaurar":"Maximizar"}</Button>}</div>}
  </div>
  <div className={sobreposto?"absolute inset-0 overflow-hidden bg-galpao-fundo":maximizado?"relative min-h-0 flex-1 overflow-hidden border bg-galpao-fundo":`relative overflow-hidden border bg-galpao-fundo ${compacto?"h-[420px] sm:h-[560px]":"h-[480px] sm:h-[600px] lg:h-[680px]"}`} data-scene-ready={pronto?"true":undefined}
   /* The click itself says whether Ctrl/⌘ is held: key events are missed when the keyboard focus is outside the map. */
   onPointerDownCapture={e=>{const v=e.ctrlKey||e.metaKey;teclaModificadora.current=v;if(v!==modificador)setModificador(v);}}
   /* Moving the pointer over the map already tells the key state, so the counting rectangle is out of the way before the click. */
   onPointerMoveCapture={e=>{const v=e.ctrlKey||e.metaKey;if(v!==teclaModificadora.current){teclaModificadora.current=v;setModificador(v);}}}
   /* On a Mac, Ctrl + click opens the context menu and never becomes a click: replay it as one so it selects like ⌘ + click. */
   onContextMenuCapture={e=>{if(!e.ctrlKey)return;e.preventDefault();teclaModificadora.current=true;e.currentTarget.querySelector("canvas")?.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:e.clientX,clientY:e.clientY,ctrlKey:true}));}}>
   <LimiteErroCanvas3D chaveCena={recuperacao.chaveCena} onRecuperar={recuperacao.recuperar} mensagem="O galpão 3D foi interrompido. Os endereços continuam disponíveis na lista.">
    <Canvas key={recuperacao.chaveCena} frameloop={recuperacao.contextoPerdido?"never":"demand"} shadows={perfil.shadows} dpr={perfil.dpr} camera={{fov:45,near:.1,far:3000}} gl={{antialias:perfil.antialias,preserveDrawingBuffer:false,powerPreference:"high-performance",toneMapping:ACESFilmicToneMapping,toneMappingExposure:1.05}}>
     <MonitorContextoCanvas3D aoPerder={recuperacao.aoPerderContexto} aoRestaurar={recuperacao.aoRestaurarContexto}/>
     <color attach="background" args={[cores.fundo]}/>
     <fog attach="fog" args={[cores.fundo,limites.escala*2.5,limites.escala*12]}/>
     {/* Iluminação industrial, a mesma linguagem do planejamento de carga */}
     <ambientLight intensity={.5} color={cores.luz}/><hemisphereLight args={[cores.luz,cores.fundo,.6]}/>
     <directionalLight position={[limites.centro[0]+limites.escala*.45,limites.escala*.9+10,limites.centro[2]+limites.escala*.55]} intensity={2.2} castShadow={perfil.shadows} shadow-mapSize={perfil.recursosLimitados?[1024,1024]:[2048,2048]} shadow-bias={-.0004} shadow-normalBias={.03} shadow-camera-near={1} shadow-camera-left={-limites.escala} shadow-camera-right={limites.escala} shadow-camera-top={limites.escala} shadow-camera-bottom={-limites.escala} shadow-camera-far={limites.escala*5+40}/>
     <directionalLight position={[limites.centro[0]-limites.escala*.5,limites.escala*.5+6,limites.centro[2]-limites.escala*.4]} intensity={.55} color={cores.luz}/>
     <Environment resolution={perfil.recursosLimitados?64:128}>
      <Lightformer intensity={2.2} position={[0,10,0]} rotation={[Math.PI/2,0,0]} scale={[18,4,1]}/>
      <Lightformer intensity={1.4} position={[-12,5,4]} rotation={[0,Math.PI/2,0]} scale={[14,2.5,1]}/>
      <Lightformer intensity={1.2} position={[12,5,-4]} rotation={[0,-Math.PI/2,0]} scale={[14,2.5,1]}/>
      <Lightformer intensity={.7} position={[0,3,14]} scale={[16,3,1]}/>
     </Environment>
     <Suspense fallback={null}><GalpaoLogistico3D config={config} locais={locaisVisiveis} vinculos={vinculos} vinculados={vinculados} longarinas={longarinas} selecionado={idSelecionado} produtosFoco={produtosFoco} cobertura={false} estrutura={estrutura&&!focoAtivo} sombras={perfil.shadows} corPalete={cores.palete} corEstrutura={cores.estrutura} corFaixa={cores.faixa} corLuz={cores.luz} corParede={cores.parede} corRodape={cores.rodape} corJanela={cores.janela} corSelecionado={cores.selecionado} onSelecionar={selecionar} onPronto={aoPronto}/></Suspense>
      <Posicoes config={config} locais={locaisVisiveis} vinculados={vinculados} longarinas={longarinas} selecionado={idSelecionado} onSelecionar={selecionar} onMover={onMover} origemMover={origemMover} destacados={destacados} somenteDestacados={!!produtosFoco} cores={cores} sombras={false}/>
     <ProjetorEnderecos config={config} locais={locaisVisiveis} longarinas={longarinas} projetor={projetor}/>
     {trajeto&&trajeto.length>1&&<Trajeto3D pontos={trajeto} cor={cores.localizado}/>}
     <VagasChao3D config={config} locais={locaisVisiveis} selecionado={idSelecionado} corFixa={cores.vagaFixa} corTemporaria={cores.vagaTemporaria}/>
      <MarcacoesChao3D config={config} corAmarela={cores.faixa} corBranca={cores.placaTexto}/>
      {!focoAtivo&&<PlacasRua3D config={config} modulos={limites.modulos} corFaixa={cores.faixa} corPlaca={cores.placa} corTexto={cores.placaTexto}/>}
      <EtiquetasLongarinas3D config={config} modulos={limites.modulos} locais={locaisVisiveis} longarinas={longarinas} selecionado={idSelecionado} corPlaca={cores.faixa} corTexto={cores.fundo}/>
     <OrbitControls makeDefault enabled={vista!=="pessoa"} enableDamping minDistance={.5} maxDistance={limites.escala*8} maxPolarAngle={Math.PI/2.02} zoomToCursor={!toque} rotateSpeed={toque?.6:1} screenSpacePanning={!toque} touches={{ONE:TOUCH.PAN,TWO:TOUCH.DOLLY_ROTATE}}/>
     <CameraGalpao3D vista={vista} limites={vista==="pessoa"?limites:limitesCamera} reset={reset} movimento={movimento} zoom={zoom} angulo={focoAtivo&&ponto&&local&&!posicaoNoChao(config,local)?ponto.angulo+Math.PI/2:focoAtivo&&ponto?ponto.angulo:0}/>
    </Canvas>
   </LimiteErroCanvas3D>
   {(active||!pronto)&&!recuperacao.contextoPerdido&&<div role="status" className={`absolute rounded-md border bg-background/95 p-3 text-xs ${sobreposto?"left-1/2 top-1/2 w-64 max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2":"inset-x-4 top-3"}`}>Carregando galpão · {Math.round(progress)}%<progress className="mt-2 block h-1 w-full" max={100} value={progress}/></div>}
   {areaAtiva&&<div role="application" aria-label="Marcar área para contagem" className={`absolute inset-0 z-[5] cursor-crosshair touch-none select-none ${modificador?"pointer-events-none":""}`}
    onPointerDown={e=>{if(e.button!==0||e.ctrlKey||e.metaKey)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);const p=pontoArea(e);inicioArea.current=p;setAreaTela({x1:p.x,y1:p.y,x2:p.x,y2:p.y});}}
    onPointerMove={e=>{const i=inicioArea.current;if(!i)return;const p=pontoArea(e);setAreaTela({x1:i.x,y1:i.y,x2:p.x,y2:p.y});}}
    onPointerUp={e=>{const i=inicioArea.current;inicioArea.current=null;setAreaTela(null);if(!i)return;const p=pontoArea(e),r={x1:i.x,y1:i.y,x2:p.x,y2:p.y};if(areaValida(r))onArea?.(enderecosNaArea(projetor.current?.()??[],r),e.shiftKey);}}
    onPointerCancel={()=>{inicioArea.current=null;setAreaTela(null);}}>
    {areaTela&&<div className="pointer-events-none absolute border-2 border-dashed border-galpao-localizado bg-galpao-localizado/15" style={{left:Math.min(areaTela.x1,areaTela.x2),top:Math.min(areaTela.y1,areaTela.y2),width:Math.abs(areaTela.x2-areaTela.x1),height:Math.abs(areaTela.y2-areaTela.y1)}}/>}
   </div>}
   {recuperacao.contextoPerdido&&<AvisoRecuperacaoCanvas3D onRecuperar={recuperacao.recuperar}/>}
   {vista==="pessoa"&&<div className={`absolute z-10 grid grid-cols-3 gap-1 rounded-md border bg-background/95 p-1 ${sobreposto?"bottom-14 left-1/2 -translate-x-1/2":"bottom-3 left-3"}`} aria-label="Movimentação pelo galpão">{[{icon:ArrowUp,nome:"Avançar",f:1,l:0,classe:"col-start-2"},{icon:ArrowLeft,nome:"Mover à esquerda",f:0,l:-1,classe:"col-start-1"},{icon:ArrowDown,nome:"Recuar",f:-1,l:0,classe:""},{icon:ArrowRight,nome:"Mover à direita",f:0,l:1,classe:""}].map(d=><Button key={d.nome} aria-label={d.nome} title={d.nome} size="icon" variant="secondary" className={`h-12 w-12 touch-none ${d.classe}`} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);movimento.current={frente:d.f,lado:d.l};window.dispatchEvent(new Event('galpao:mover'));}} onPointerUp={()=>{movimento.current={frente:0,lado:0};window.dispatchEvent(new Event('galpao:mover'));}} onPointerCancel={()=>{movimento.current={frente:0,lado:0};window.dispatchEvent(new Event('galpao:mover'));}}><d.icon className="h-5 w-5"/></Button>)}</div>}
   {maximizado&&local&&<div className="absolute right-2 top-2 max-h-[50%] w-56 max-w-[calc(100%-1rem)] overflow-y-auto rounded-md border bg-background/95 p-3 text-xs">{detalhesSelecionado??codigoLocalizacao(local,config)}</div>}
  </div>
  {!sobreposto&&<div className="flex flex-wrap gap-x-3 gap-y-1 border bg-card px-2 py-2 text-[10px]"><LegendaGalpao locais={locais}/></div>}
 </div>;
 return maximizado&&alvo?createPortal(conteudo,alvo):conteudo;
}

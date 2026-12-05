import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Grid, Html, OrbitControls } from "@react-three/drei";
import { Color, InstancedMesh, Object3D } from "three";
import { RotateCcw, Scan, View } from "lucide-react";
import { Button } from "@/components/ui/button";
import { geometriaModulo, geometriaPosicao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";

class ErroCena extends Component<{children:ReactNode},{erro:boolean}> {
  state={erro:false}; static getDerivedStateFromError(){return {erro:true};}
  render(){return this.state.erro ? <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">Visualização 3D indisponível neste aparelho. Os endereços continuam disponíveis na lista.</div> : this.props.children;}
}
function coresTema() {
  const css=getComputedStyle(document.documentElement);
  const cor=(token:string)=>new Color(`hsl(${css.getPropertyValue(token).trim().split(/\s+/).join(",")})`);
  return {fundo:cor("--sim-bg"),metal:cor("--muted-foreground"),vazio:cor("--secondary"),produto:cor("--primary"),selecionado:cor("--destructive"),piso:cor("--muted"),grade:cor("--border")};
}
function Camera({vista,centro,escala,reset}:{vista:string;centro:[number,number,number];escala:number;reset:number}) {
  const {camera,controls,size}=useThree();
  useEffect(()=>{
    const distancia=escala*Math.max(1,size.height/size.width);
    camera.position.set(centro[0]+(vista==="topo"?0:distancia*0.85),vista==="topo"?distancia*1.7:distancia,centro[2]+(vista==="topo"?0.01:distancia));
    camera.lookAt(...centro);
    const orbit=controls as unknown as {target?:{set:(x:number,y:number,z:number)=>void};update?:()=>void};
    orbit?.target?.set(...centro); orbit?.update?.();
  },[camera,controls,vista,centro,escala,reset,size.width,size.height]);
  return null;
}
function Posicoes({config,locais,vinculados,selecionado,onSelecionar,cores}:{config:ConfigSetor;locais:LocalizacaoEstoque[];vinculados:Set<string>;selecionado?:string;onSelecionar?:(id:string)=>void;cores:ReturnType<typeof coresTema>}) {
  const ref=useRef<InstancedMesh>(null);
  useEffect(()=>{
    if(!ref.current) return;
    const objeto=new Object3D();
    locais.forEach((l,i)=>{const p=geometriaPosicao(config,l); objeto.position.set(p.x,p.y,p.z);objeto.rotation.set(0,p.angulo,0);objeto.scale.set(0.88,0.82,2.1/config.posicoes);objeto.updateMatrix(); ref.current?.setMatrixAt(i,objeto.matrix); ref.current?.setColorAt(i,l.id===selecionado?cores.selecionado:vinculados.has(l.id)?cores.produto:cores.vazio);});
    ref.current.instanceMatrix.needsUpdate=true;
    if(ref.current.instanceColor) ref.current.instanceColor.needsUpdate=true;
    ref.current.computeBoundingSphere();
  },[config,locais,selecionado,vinculados,cores]);
  return <instancedMesh ref={ref} args={[undefined,undefined,locais.length]} castShadow receiveShadow onClick={e=>{e.stopPropagation();const l=e.instanceId===undefined?null:locais[e.instanceId];if(l)onSelecionar?.(l.id);}}><boxGeometry/><meshStandardMaterial roughness={0.75} metalness={0.08}/></instancedMesh>;
}
export default function LocalizacoesCanvas3D({config,locais,vinculados,selecionado,onSelecionar,compacto=false}:{config:ConfigSetor;locais:LocalizacaoEstoque[];vinculados:Set<string>;selecionado?:string;onSelecionar?:(id:string)=>void;compacto?:boolean}) {
  const [vista,setVista]=useState("perspectiva"); const [reset,setReset]=useState(0);
  const [cores,setCores]=useState(coresTema);
  useEffect(()=>{const observer=new MutationObserver(()=>setCores(coresTema()));observer.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});return()=>observer.disconnect();},[]);
  const modulos=useMemo(()=>Array.from({length:config.ruas*config.modulos},(_,i)=>({...geometriaModulo(config,Math.floor(i/config.modulos)+1,i%config.modulos+1),rua:Math.floor(i/config.modulos)+1,modulo:i%config.modulos+1})),[config]);
  const {centro,escala}=useMemo(()=>{const xs=modulos.map(m=>m.x),zs=modulos.map(m=>m.z); const minX=Math.min(...xs)-3,maxX=Math.max(...xs)+3,minZ=Math.min(...zs)-3,maxZ=Math.max(...zs)+3;return {centro:[(minX+maxX)/2,config.niveis*0.5,(minZ+maxZ)/2] as [number,number,number],escala:Math.max(maxX-minX,maxZ-minZ,config.niveis*2)};},[modulos,config.niveis]);
  return <div className={`relative w-full min-w-0 overflow-hidden rounded-md border bg-sim-bg ${compacto?"h-64":"h-[420px] sm:h-[540px]"}`}>
    <ErroCena><Canvas shadows dpr={[1,1.5]} camera={{fov:45,near:0.1,far:2000}} gl={{antialias:true,preserveDrawingBuffer:true}}>
      <color attach="background" args={[cores.fundo]}/><ambientLight intensity={1.4}/><hemisphereLight intensity={1.2}/><directionalLight position={[12,25,10]} intensity={2} castShadow shadow-mapSize={[1024,1024]}/>
      <mesh rotation={[-Math.PI/2,0,0]} position={[centro[0],-0.12,centro[2]]} receiveShadow><planeGeometry args={[escala*1.4,escala*1.4]}/><meshStandardMaterial color={cores.piso} roughness={0.95}/></mesh>
      <Grid position={[centro[0],-0.1,centro[2]]} args={[escala*1.4,escala*1.4]} cellSize={1} sectionSize={5} cellColor={cores.grade} sectionColor={cores.metal} fadeDistance={escala*3}/>
      {modulos.map((m,i)=><group key={i} position={[m.x,0,m.z]} rotation={[0,m.angulo,0]}>
        {m.modulo===1&&<Html position={[0,config.niveis*1.25+0.35,0]} center zIndexRange={[1,0]}><span className="pointer-events-none whitespace-nowrap rounded-sm border bg-background/95 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">Rua {String(m.rua).padStart(2,"0")}</span></Html>}
        {[-0.58,0.58].flatMap(x=>[-1.25,1.25].map(z=><mesh key={`${x}-${z}`} position={[x,config.niveis*0.625,z]} castShadow><boxGeometry args={[0.07,config.niveis*1.25,0.07]}/><meshStandardMaterial color={cores.metal} metalness={0.65} roughness={0.35}/></mesh>))}
        {Array.from({length:config.niveis+1},(_,n)=><mesh key={n} position={[0,n*1.25-0.03,0]} receiveShadow><boxGeometry args={[1.2,0.08,2.55]}/><meshStandardMaterial color={cores.metal} metalness={0.45} roughness={0.45}/></mesh>)}
      </group>)}
      <Posicoes config={config} locais={locais} vinculados={vinculados} selecionado={selecionado} onSelecionar={onSelecionar} cores={cores}/>
      <OrbitControls makeDefault enableDamping minDistance={3} maxDistance={escala*8} maxPolarAngle={Math.PI/2.05}/><Camera vista={vista} centro={centro} escala={escala} reset={reset}/>
    </Canvas></ErroCena>
    <span className="absolute left-2 top-2 rounded-sm border bg-background/95 px-2 py-1 text-[10px] text-muted-foreground">Vista esquemática</span>
    <div className="absolute right-2 top-2 flex gap-1 rounded-md border bg-background/95 p-1">
      <Button size="icon" variant={vista==="perspectiva"?"secondary":"ghost"} className="h-8 w-8" title="Perspectiva 3D" aria-label="Perspectiva 3D" onClick={()=>setVista("perspectiva")}><View className="h-4 w-4"/></Button>
      <Button size="icon" variant={vista==="topo"?"secondary":"ghost"} className="h-8 w-8" title="Vista de cima" aria-label="Vista de cima" onClick={()=>setVista("topo")}><Scan className="h-4 w-4"/></Button>
      <Button size="icon" variant="ghost" className="h-8 w-8" title="Centralizar" aria-label="Centralizar" onClick={()=>setReset(r=>r+1)}><RotateCcw className="h-4 w-4"/></Button>
    </div>
    {!compacto&&<div className="absolute bottom-2 left-2 flex flex-wrap gap-3 rounded-md border bg-background/95 px-3 py-2 text-xs"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-primary"/>Com produtos</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-secondary border"/>Sem produtos</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-destructive"/>Selecionada</span></div>}
  </div>;
}
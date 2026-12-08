import { useEffect, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, Vector3 } from "three";
import type { limitesGalpao } from "@/lib/estoque/digitalTwin";
export type VistaGalpao="perspectiva"|"topo"|"frontal"|"pessoa";
export interface MovimentoGalpao { frente:number;lado:number }
export function CameraGalpao3D({vista,limites,reset,movimento,zoom=0,angulo=0}:{vista:VistaGalpao;limites:ReturnType<typeof limitesGalpao>;reset:number;movimento:MutableRefObject<MovimentoGalpao>;zoom?:number;angulo?:number}) {
 const {camera,controls,size,invalidate,gl}=useThree();const teclas=useRef(new Set<string>());
 const zoomAnterior=useRef(zoom);
 // Reframe only when the framed volume really changes: reloading data after a move yields a new object with the same measures and must keep the user's angle and zoom.
 const limitesAtuais=useRef(limites);limitesAtuais.current=limites;
 const chaveLimites=[...limites.centro,limites.largura,limites.comprimento,limites.altura,limites.maxX].map(v=>Math.round(v*100)).join("|");
 useEffect(()=>{
  const limites=limitesAtuais.current;
  const c=limites.centro;
  if(vista==="pessoa"){
   camera.position.set(limites.maxX-2.3,1.7,c[2]+limites.comprimento*.15);camera.lookAt(c[0],1.7,c[2]);camera.rotation.order="YXZ";
  }else{
   const direcao=vista==="topo"?new Vector3(0,1,.001):vista==="frontal"?new Vector3(Math.sin(angulo),.06,Math.cos(angulo)):new Vector3(.8,.65,1).normalize();
   direcao.normalize();
   const direita=new Vector3().crossVectors(camera.up,direcao).normalize();
   const cima=new Vector3().crossVectors(direcao,direita).normalize();
   const fov=camera instanceof PerspectiveCamera?camera.fov:45;
   const tanV=Math.tan(fov*Math.PI/360),tanH=tanV*size.width/Math.max(1,size.height);
   let distancia=2;
   for(const x of [-limites.largura/2,limites.largura/2])for(const y of [-limites.altura/2,limites.altura/2])for(const z of [-limites.comprimento/2,limites.comprimento/2]){
    const canto=new Vector3(x,y,z);const profundidade=canto.dot(direcao);
    distancia=Math.max(distancia,profundidade+Math.abs(canto.dot(direita))/tanH,profundidade+Math.abs(canto.dot(cima))/tanV);
   }
   camera.position.copy(new Vector3(...c).addScaledVector(direcao,distancia*1.12));camera.lookAt(...c);
   const orbit=controls as unknown as {target?:Vector3;update?:()=>void};orbit?.target?.set(...c);orbit?.update?.();
  }
  invalidate();
 },[vista,chaveLimites,reset,angulo,camera,controls,size.width,size.height,invalidate]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{
  const passos=zoom-zoomAnterior.current;zoomAnterior.current=zoom;
  if(!passos||vista==="pessoa")return;
  const orbit=controls as unknown as {target?:Vector3;minDistance?:number;maxDistance?:number;update?:()=>void};
  const alvo=orbit?.target??new Vector3(...limites.centro);const deslocamento=camera.position.clone().sub(alvo);
  const distancia=Math.max(orbit?.minDistance??.5,Math.min(orbit?.maxDistance??3000,deslocamento.length()*Math.pow(.8,passos)));
  camera.position.copy(alvo).add(deslocamento.normalize().multiplyScalar(distancia));orbit?.update?.();invalidate();
 },[zoom,vista,camera,controls,invalidate,limites]);
 useEffect(()=>{
  if(vista!=="pessoa")return;
  const down=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.closest('input,textarea,[role="combobox"]'))return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();teclas.current.add(e.code);invalidate();}};
  const up=(e:KeyboardEvent)=>teclas.current.delete(e.code);
  const blur=()=>{teclas.current.clear();movimento.current={frente:0,lado:0};};
  const look=(e:PointerEvent)=>{if(!e.buttons)return;camera.rotation.y-=e.movementX*.004;camera.rotation.x=Math.max(-1.2,Math.min(1.2,camera.rotation.x-e.movementY*.004));invalidate();};
  const despertar=()=>invalidate();
  window.addEventListener('galpao:mover',despertar);window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);gl.domElement.addEventListener('pointermove',look);
  return()=>{blur();window.removeEventListener('galpao:mover',despertar);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);gl.domElement.removeEventListener('pointermove',look);};
 },[vista,camera,invalidate,gl,movimento]);
 useFrame((_,delta)=>{
  if(vista!=="pessoa")return;const k=teclas.current;
  const f=movimento.current.frente+(k.has('KeyW')||k.has('ArrowUp')?1:0)-(k.has('KeyS')||k.has('ArrowDown')?1:0);
  const l=movimento.current.lado+(k.has('KeyD')||k.has('ArrowRight')?1:0)-(k.has('KeyA')||k.has('ArrowLeft')?1:0);
  if(!f&&!l)return;
  const frente=camera.getWorldDirection(new Vector3());frente.y=0;frente.normalize();const direita=new Vector3().crossVectors(frente,camera.up).normalize();
  const deslocamento=new Vector3().addScaledVector(frente,f).addScaledVector(direita,l).normalize();camera.position.addScaledVector(deslocamento,4*Math.min(delta,.05));
  camera.position.x=Math.max(limites.minX+.5,Math.min(limites.maxX-.5,camera.position.x));camera.position.z=Math.max(limites.minZ+.5,Math.min(limites.maxZ-.5,camera.position.z));camera.position.y=1.7;invalidate();
 });
 return null;
}

import { useEffect, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import type { limitesGalpao } from "@/lib/estoque/digitalTwin";
export type VistaGalpao="perspectiva"|"topo"|"pessoa";
export interface MovimentoGalpao { frente:number;lado:number }
export function CameraGalpao3D({vista,limites,reset,movimento}:{vista:VistaGalpao;limites:ReturnType<typeof limitesGalpao>;reset:number;movimento:MutableRefObject<MovimentoGalpao>}) {
 const {camera,controls,size,invalidate,gl}=useThree();const teclas=useRef(new Set<string>());
 useEffect(()=>{
  const c=limites.centro;
  if(vista==="pessoa"){
   camera.position.set(limites.maxX-2.3,1.7,c[2]+limites.comprimento*.15);camera.lookAt(c[0],1.7,c[2]);camera.rotation.order="YXZ";
  }else{
   const distancia=limites.escala*Math.max(.72,size.height/Math.max(1,size.width))*(size.width<640?.93:1);
   camera.position.set(c[0]+(vista==="topo"?0:distancia*.65),vista==="topo"?distancia*1.3:distancia*.75,c[2]+(vista==="topo"?.01:distancia*.85));camera.lookAt(...c);
   const orbit=controls as unknown as {target?:Vector3;update?:()=>void};orbit?.target?.set(...c);orbit?.update?.();
  }
  invalidate();
 },[vista,limites,reset,camera,controls,size.width,size.height,invalidate]);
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

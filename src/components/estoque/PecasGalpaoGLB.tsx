import { useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { Box3, Color, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import modelo from "@/assets/models/warehouse/racks.glb.asset.json";

export interface InstanciaPeca {
  posicao: [number,number,number];
  dimensoes: [number,number,number];
  angulo?: number;
  enderecoId?: string;
  variante?: number;
}
// Each imported mesh retains its original PBR material. Repetition uses one draw per mesh.
export function PecasGalpaoGLB({nome,instancias,onSelecionar,sombras=false,lancaSombra=true,corDestaque,polido=false,semMateriais}:{polido?:boolean;/** Kit materials left out of the piece, such as its decorative stickers. */semMateriais?:string[];nome:string;instancias:InstanciaPeca[];onSelecionar?:(id:string)=>void;sombras?:boolean;lancaSombra?:boolean;corDestaque?:Color}) {
  const {scenes}=useGLTF(modelo.url, false, true);
  const meshes=useMemo(()=>{
    const origem=scenes.map(scene=>scene.getObjectByName(nome)).find(Boolean);
    if(!origem)throw new Error(`Peça do galpão indisponível: ${nome}`);
    // Clone the object hierarchy only. Cached geometries/materials remain immutable and shared.
    const copia=origem.clone(true);copia.updateMatrixWorld(true);
    const box=new Box3().setFromObject(copia), size=box.getSize(new Vector3()),center=box.getCenter(new Vector3());
    const normalizacao=new Matrix4().makeScale(1/Math.max(size.x,.001),1/Math.max(size.y,.001),1/Math.max(size.z,.001));
    normalizacao.multiply(new Matrix4().makeTranslation(-center.x,-box.min.y,-center.z));
    const saida:{mesh:Mesh;matriz:Matrix4}[]=[];
    copia.traverse(obj=>{
      if(!(obj instanceof Mesh))return;
      if(semMateriais?.some(n=>[obj.material].flat().some(m=>m.name===n)))return;
      if(obj instanceof InstancedMesh){
        for(let i=0;i<obj.count;i++){const matriz=new Matrix4();obj.getMatrixAt(i,matriz);saida.push({mesh:obj,matriz:normalizacao.clone().multiply(obj.matrixWorld).multiply(matriz)});}
      }else saida.push({mesh:obj,matriz:normalizacao.clone().multiply(obj.matrixWorld)});
    });
    return saida;
  },[scenes,nome,semMateriais?.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{meshes.map((item,i)=><MalhaPeca key={`${nome}-${i}`} item={item} instancias={instancias} onSelecionar={onSelecionar} sombras={sombras} lancaSombra={lancaSombra} corDestaque={corDestaque} polido={polido}/>)}</>;
}
function MalhaPeca({item,instancias,onSelecionar,sombras,lancaSombra,corDestaque,polido}:{polido:boolean;item:{mesh:Mesh;matriz:Matrix4};instancias:InstanciaPeca[];onSelecionar?:(id:string)=>void;sombras:boolean;lancaSombra:boolean;corDestaque?:Color}) {
  const ref=useRef<InstancedMesh>(null);const invalidate=useThree(s=>s.invalidate);
  useLayoutEffect(()=>{
    if(!ref.current)return;const transform=new Object3D();
    instancias.forEach((inst,i)=>{
      transform.position.set(...inst.posicao);transform.rotation.set(0,inst.angulo??0,0);transform.scale.set(...inst.dimensoes);transform.updateMatrix();
      ref.current?.setMatrixAt(i,transform.matrix.clone().multiply(item.matriz));
    });
    ref.current.instanceMatrix.needsUpdate=true;ref.current.computeBoundingSphere();invalidate();
  },[instancias,item,invalidate]);
  // Polished concrete reflects the lamps like a real warehouse floor; the cached kit material stays untouched.
  const material=useMemo(()=>{if(!polido||Array.isArray(item.mesh.material))return item.mesh.material;const m=(item.mesh.material as MeshStandardMaterial).clone();m.roughness=.5;m.metalness=.12;m.envMapIntensity=1.5;return m;},[item,polido]);
  if(!instancias.length)return null;
  const selecionar=(e:ThreeEvent<MouseEvent>)=>{const id=e.instanceId===undefined?undefined:instancias[e.instanceId]?.enderecoId;if(id){e.stopPropagation();onSelecionar?.(id);}};
  return <instancedMesh key={instancias.length} ref={ref} args={[item.mesh.geometry,material,instancias.length]} dispose={null} castShadow={sombras&&lancaSombra} receiveShadow={sombras} onClick={selecionar}>
    {corDestaque&&<meshStandardMaterial color={corDestaque} emissive={corDestaque} emissiveIntensity={0.45} roughness={0.4} metalness={0.05}/>}
  </instancedMesh>;
}
useGLTF.preload(modelo.url,false,true);

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Color } from "three";
import { geometriaPosicao, medidasModulo, medidasPosicao, posicaoNoChao, setorNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { limitesGalpao, statusPosicao, type PosicaoWMS } from "@/lib/estoque/digitalTwin";
import { ALTURA_PALETE_3D, TOPO_APOIO_3D, alturaBasePosicao, obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { PecasGalpaoGLB, type InstanciaPeca } from "./PecasGalpaoGLB";
import { ReferenciasProdutos3D } from "./ReferenciasProdutos3D";

export function GalpaoLogistico3D({config,locais,vinculos=[],vinculados,longarinas=[],selecionado,cobertura,sombras,corPiso,corSelecionado,onSelecionar,onPronto}:{config:ConfigSetor;locais:LocalizacaoEstoque[];vinculos?:VinculoWMS[];vinculados:Set<string>;longarinas?:AjusteLongarina[];selecionado?:string;cobertura:boolean;sombras:boolean;corPiso:Color;corSelecionado:Color;onSelecionar:(id:string)=>void;onPronto:()=>void}) {
 const invalidate=useThree(s=>s.invalidate);
 const b=useMemo(()=>limitesGalpao(config,locais),[config,locais]);
 const pecas=useMemo(()=>{
  const medidas=medidasModulo(config);
  const pilares:InstanciaPeca[]=[],vigas:InstanciaPeca[]=[],decks:InstanciaPeca[]=[],paletes:InstanciaPeca[]=[];
  for(const m of setorNoChao(config)?[]:b.modulos){
   const primeiro=locais.find(l=>l.rua===m.rua&&l.modulo===m.modulo);
   for(const z of [-medidas.largura/2,medidas.largura/2])pilares.push({posicao:[m.x+Math.sin(m.angulo)*z,0,m.z+Math.cos(m.angulo)*z],dimensoes:[.09,config.niveis*1.25+.1,medidas.profundidade],angulo:m.angulo+Math.PI/2,enderecoId:primeiro?.id});
   for(let nivel=0;nivel<config.niveis;nivel++){
    const enderecoNivel=locais.find(l=>l.rua===m.rua&&l.modulo===m.modulo&&l.nivel===nivel+1);
    const ajuste=enderecoNivel?obterAjusteLongarina(longarinas,enderecoNivel):null;
    if(ajuste?.removida)continue;
    const altura=ajuste?ajuste.altura_cm/100:nivel*1.25;
    for(const x of [-medidas.profundidade*.475,medidas.profundidade*.475])vigas.push({posicao:[m.x+Math.cos(m.angulo)*x,altura+.05,m.z-Math.sin(m.angulo)*x],dimensoes:[medidas.largura,.1,.08],angulo:m.angulo+Math.PI/2,enderecoId:enderecoNivel?.id});
    decks.push({posicao:[m.x,altura+.03,m.z],dimensoes:[medidas.largura,.05,medidas.profundidade*.92],angulo:m.angulo+Math.PI/2});
   }
  }
  // A pallet is an address marker, not a representation of the saved product quantity.
  for(const l of locais){
   if(posicaoNoChao(config,l))continue;
   if(statusPosicao(l as PosicaoWMS,vinculados.has(l.id))!=="ocupada"||paletes.length>=64)continue;
   const p=geometriaPosicao(config,l);const altura=alturaBasePosicao(config,l,longarinas);const medida=medidasPosicao(config,l);paletes.push({posicao:[p.x,altura+TOPO_APOIO_3D,p.z],dimensoes:[medida.largura*.95,ALTURA_PALETE_3D,medida.profundidade*.95],angulo:p.angulo,enderecoId:l.id});
  }
  return {pilares,vigas,decks,paletes};
 },[b,config,locais,vinculados,longarinas]);
 const desenhado=useRef(false);
 useEffect(()=>{invalidate();},[invalidate]);
 useFrame(()=>{if(!desenhado.current){desenhado.current=true;onPronto();}});
 const altura=b.altura;
 return <group>
  {/* Piso cinza chapado: superfície lisa, sem textura de concreto */}
  <mesh position={[b.centro[0],-.16,b.centro[2]]} receiveShadow={sombras}>
   <boxGeometry args={[b.largura,.15,b.comprimento]}/>
   <meshStandardMaterial color={corPiso} roughness={.92} metalness={0}/>
  </mesh>
  {cobertura&&<PecasGalpaoGLB nome="wk_roof_panel_4x4" instancias={[{posicao:[b.centro[0],altura,b.centro[2]],dimensoes:[b.largura,.2,b.comprimento]}]} sombras={sombras}/>}
  <PecasGalpaoGLB nome="wk_rack_upright_6m" instancias={pecas.pilares} onSelecionar={onSelecionar} sombras={sombras}/>
  <PecasGalpaoGLB nome="wk_rack_beam_2700" instancias={pecas.vigas} onSelecionar={onSelecionar} sombras={sombras}/>
  <PecasGalpaoGLB nome="wk_rack_deck_2700" instancias={pecas.decks} sombras={sombras}/>
  {pecas.paletes.map(p=><group key={p.enderecoId} position={p.posicao} rotation={[0,p.angulo??0,0]} onClick={e=>{if(p.enderecoId){e.stopPropagation();onSelecionar(p.enderecoId);}}}>
   {[-1,0,1].map(i=><mesh key={i} position={[0,p.dimensoes[1]/2,i*p.dimensoes[2]/3]} receiveShadow={sombras}><boxGeometry args={[p.dimensoes[0],p.dimensoes[1],p.dimensoes[2]/4]}/><meshStandardMaterial color={p.enderecoId===selecionado?corSelecionado:corPiso} roughness={.9}/></mesh>)}
  </group>)}
  <ReferenciasProdutos3D config={config} locais={locais} vinculos={vinculos} vinculados={vinculados} longarinas={longarinas} selecionado={selecionado} corSelecionado={corSelecionado} onSelecionar={onSelecionar}/>
 </group>;
}

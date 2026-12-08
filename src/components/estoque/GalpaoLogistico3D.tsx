import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Color } from "three";
import { geometriaPosicao, medidasModulo, medidasPosicao, posicaoNoChao, setorNoChao, type ConfigSetor, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { limitesGalpao, statusPosicao, type PosicaoWMS } from "@/lib/estoque/digitalTwin";
import { ALTURA_PALETE_3D, topoApoio3D, temLongarina, alturaBasePosicao, longarinasDoModulo, type AjusteLongarina } from "@/lib/estoque/longarinas";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { PecasGalpaoGLB, type InstanciaPeca } from "./PecasGalpaoGLB";
import { PaleteMadeira3D } from "./CargaPaletizadaGLB";
import { Caixas, EstruturaGalpao3D, PisoGalpao3D } from "./EstruturaGalpao3D";
import { ReferenciasProdutos3D } from "./ReferenciasProdutos3D";

const SEM_ADESIVOS=["M_WK_Signs"];
export function GalpaoLogistico3D({config,locais,vinculos=[],vinculados,longarinas=[],selecionado,produtosFoco,cobertura,estrutura,sombras,corPalete,corEstrutura,corFaixa,corLuz,corParede,corRodape,corJanela,corSelecionado,onSelecionar,onPronto}:{config:ConfigSetor;locais:LocalizacaoEstoque[];vinculos?:VinculoWMS[];vinculados:Set<string>;longarinas?:AjusteLongarina[];selecionado?:string;produtosFoco?:Set<string>;cobertura:boolean;estrutura:boolean;sombras:boolean;corPalete:Color;corEstrutura:Color;corFaixa:Color;corLuz:Color;corParede:Color;corRodape:Color;corJanela:Color;corSelecionado:Color;onSelecionar:(id:string)=>void;onPronto:()=>void}) {
 const invalidate=useThree(s=>s.invalidate);
 const b=useMemo(()=>limitesGalpao(config,locais),[config,locais]);
 const pecas=useMemo(()=>{
  const medidas=medidasModulo(config);
  const pilares:InstanciaPeca[]=[],vigas:InstanciaPeca[]=[],decks:InstanciaPeca[]=[],paletes:InstanciaPeca[]=[];const protetores:{p:[number,number,number];s:[number,number,number];r:number}[]=[];
  for(const m of setorNoChao(config)?[]:b.modulos){
   const primeiro=locais.find(l=>l.rua===m.rua&&l.modulo===m.modulo);
   if(!primeiro||posicaoNoChao(config,primeiro))continue;
   for(const z of [-medidas.largura/2,medidas.largura/2])for(const x of [-medidas.profundidade/2,medidas.profundidade/2])protetores.push({p:[m.x+Math.sin(m.angulo)*z+Math.cos(m.angulo)*x,.2,m.z+Math.cos(m.angulo)*z-Math.sin(m.angulo)*x],s:[.16,.4,.16],r:m.angulo});
   for(const z of [-medidas.largura/2,medidas.largura/2])pilares.push({posicao:[m.x+Math.sin(m.angulo)*z,0,m.z+Math.cos(m.angulo)*z],dimensoes:[.09,config.niveis*1.25+.1,medidas.profundidade],angulo:m.angulo+Math.PI/2,enderecoId:primeiro?.id});
   for(const ajuste of longarinasDoModulo(config,primeiro,longarinas)){
    const enderecoNivel=locais.find(l=>l.rua===m.rua&&l.modulo===m.modulo&&l.nivel===ajuste.nivel)??primeiro;
    // The floor level has no beam nor deck: the pallets stand on the ground.
    if(!temLongarina(ajuste))continue;
    const altura=ajuste.altura_cm/100;
    for(const x of [-medidas.profundidade*.475,medidas.profundidade*.475])vigas.push({posicao:[m.x+Math.cos(m.angulo)*x,altura+.05,m.z-Math.sin(m.angulo)*x],dimensoes:[medidas.largura,.1,.08],angulo:m.angulo+Math.PI/2,enderecoId:enderecoNivel?.id});
    decks.push({posicao:[m.x,altura+.03,m.z],dimensoes:[medidas.largura,.05,medidas.profundidade*.92],angulo:m.angulo+Math.PI/2});
   }
  }
  // A pallet is an address marker, not a representation of the saved product quantity.
  for(const l of locais){
   if(posicaoNoChao(config,l))continue;
   if(statusPosicao(l as PosicaoWMS,vinculados.has(l.id))!=="ocupada"||paletes.length>=64)continue;
   const p=geometriaPosicao(config,l);const altura=alturaBasePosicao(config,l,longarinas);const medida=medidasPosicao(config,l);paletes.push({posicao:[p.x,altura+topoApoio3D(altura),p.z],dimensoes:[medida.largura*.95,ALTURA_PALETE_3D,medida.profundidade*.95],angulo:p.angulo,enderecoId:l.id});
  }
  return {pilares,vigas,decks,paletes,protetores};
 },[b,config,locais,vinculados,longarinas]);
 // Pallets under addresses without the located product fade together with their merchandise.
 const comFoco=useMemo(()=>produtosFoco?new Set(vinculos.filter(v=>produtosFoco.has(v.produto_id)).map(v=>v.localizacao_id)):null,[produtosFoco,vinculos]);
 const desenhado=useRef(false);
 useEffect(()=>{invalidate();},[invalidate]);
 useFrame(()=>{if(!desenhado.current){desenhado.current=true;onPronto();}});
 const altura=b.altura;
 return <group>
  {/* Piso de concreto do kit, no retângulo exato do galpão */}
  <PisoGalpao3D limites={b} sombras={sombras}/>
  {estrutura&&<EstruturaGalpao3D limites={b} cobertura={cobertura} sombras={sombras} corEstrutura={corEstrutura} corFaixa={corFaixa} corLuz={corLuz} corParede={corParede} corRodape={corRodape} corJanela={corJanela}/>}
  {cobertura&&<PecasGalpaoGLB nome="wk_roof_panel_4x4" instancias={[{posicao:[b.centro[0],altura,b.centro[2]],dimensoes:[b.largura,.2,b.comprimento]}]} sombras={sombras}/>}
  <PecasGalpaoGLB nome="wk_rack_upright_6m" instancias={pecas.pilares} onSelecionar={onSelecionar} sombras={sombras}/>
  {/* The kit beam carries barcode stickers; the address labels are the only marking on a beam. */}
  <PecasGalpaoGLB nome="wk_rack_beam_2700" semMateriais={SEM_ADESIVOS} instancias={pecas.vigas} onSelecionar={onSelecionar} sombras={sombras}/>
  <PecasGalpaoGLB nome="wk_rack_deck_2700" instancias={pecas.decks} sombras={sombras}/>
  {pecas.paletes.map(p=><group key={p.enderecoId} position={p.posicao} rotation={[0,p.angulo??0,0]} onClick={e=>{if(p.enderecoId){e.stopPropagation();onSelecionar(p.enderecoId);}}}>
   <PaleteMadeira3D dimensoes={p.dimensoes} selecionado={p.enderecoId===selecionado} esmaecido={!!comFoco&&p.enderecoId!==selecionado&&!comFoco.has(p.enderecoId??"")} cor={corSelecionado} sombras={sombras}/>
  </group>)}
  {/* Protetores amarelos na base das colunas, como nos porta-paletes reais */}
  <Caixas itens={pecas.protetores} cor={corFaixa} sombras={sombras}/>
  <ReferenciasProdutos3D config={config} locais={locais} vinculos={vinculos} vinculados={vinculados} longarinas={longarinas} selecionado={selecionado} produtosFoco={produtosFoco} corSelecionado={corSelecionado} onSelecionar={onSelecionar}/>
 </group>;
}

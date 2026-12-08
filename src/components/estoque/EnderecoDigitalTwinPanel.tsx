import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUS_ARMAZENAGEM, quantidadeInformada, quantidadeLancamentoValida, statusPosicao, type PosicaoWMS, type StatusArmazenagem } from "@/lib/estoque/digitalTwin";
import { codigoLocalizacao, type ComPlanta } from "@/lib/estoque/localizacoes";
import { salvarEAtualizarLocalizacoes } from "@/lib/estoque/salvarLocalizacoes";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";
export type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";

export function ResumoEnderecoWMS({local,vinculos,semProdutos,config}:{local:PosicaoWMS;vinculos:VinculoWMS[];semProdutos?:boolean;config?:ComPlanta}) {
 const ocupado=vinculos.some(v=>v.localizacao_id===local.id);
 const links=semProdutos?[]:vinculos.filter(v=>v.localizacao_id===local.id);
 return <div className="space-y-2"><p className="font-semibold">{codigoLocalizacao(local,config)}</p><p>{STATUS_ARMAZENAGEM.find(s=>s.id===statusPosicao(local,ocupado))?.nome}</p><p>Capacidade: {local.capacidade==null?"Não informada":`${Number(local.capacidade).toLocaleString("pt-BR")} ${local.capacidade_unidade??""}`}</p>{links.map(v=><div key={v.id} className="border-t pt-2"><p className="break-words font-medium">{v.produtos?.nome??"Produto indisponível"}</p><p>SKU: {v.produtos?.codigo??"Não informado"}</p><p>Quantidade: {quantidadeInformada(v.quantidade)==null?"Não informada":Number(v.quantidade).toLocaleString("pt-BR")}</p></div>)}{!links.length&&!semProdutos&&<p className="text-muted-foreground">Sem produtos vinculados.</p>}</div>;
}
/** `parte` splits the form: "endereco" shows status and capacity, "produtos" the stored quantities. */
export function EnderecoDigitalTwinPanel({local,vinculos,estabelecimentoId,usuarioId,onAtualizar,parte,config}:{config?:ComPlanta;parte?:"endereco"|"produtos";local:PosicaoWMS;vinculos:VinculoWMS[];estabelecimentoId:string;usuarioId:string;onAtualizar:()=>Promise<void>}) {
 const [status,setStatus]=useState<StatusArmazenagem>(statusPosicao(local,vinculos.some(v=>v.localizacao_id===local.id)));
 const [capacidade,setCapacidade]=useState(""),[unidade,setUnidade]=useState("kg"),[salvando,setSalvando]=useState(false);
 const [quantidades,setQuantidades]=useState<Record<string,string>>({});
 useEffect(()=>{setStatus(statusPosicao(local,vinculos.some(v=>v.localizacao_id===local.id)));setCapacidade(local.capacidade==null?"":String(local.capacidade));setUnidade(local.capacidade_unidade??"kg");setQuantidades(Object.fromEntries(vinculos.filter(v=>v.localizacao_id===local.id).map(v=>[v.id,v.quantidade==null?"":String(v.quantidade)])));},[local,vinculos]);
 async function salvar(operacao:()=>Promise<void>){
  if(!usuarioId||!estabelecimentoId)return;setSalvando(true);
  try{const r=await salvarEAtualizarLocalizacoes(operacao,onAtualizar);if(r.erroAtualizacao)toast.warning("Dados salvos. Atualize a lista para conferir.");else toast.success("Endereço atualizado.");}catch{toast.error("Não foi possível confirmar o salvamento. Dados mantidos; confira a conexão.");}finally{setSalvando(false);}
 }
 const validar=(s:string)=>s.trim()===""||Number.isFinite(Number(s))&&Number(s)>=0;
 const salvarEndereco=()=>{
  if(!validar(capacidade)){toast.error("Informe uma capacidade válida.");return;}
  void salvar(async()=>{const {error}=await supabase.from("estoque_localizacoes").update({status_armazenagem:status,capacidade:capacidade.trim()===""?null:Number(capacidade),capacidade_unidade:capacidade.trim()===""?null:unidade}).eq("id",local.id).eq("estabelecimento_id",estabelecimentoId);if(error)throw error;});
 };
 const quantidadesProdutos=()=>vinculos.filter(v=>v.localizacao_id===local.id).map(v=><div key={v.id} className="space-y-1 border-t pt-2"><Label htmlFor={`quantidade-${v.id}`} className="block break-words">Quantidade obrigatória · {v.produtos?.nome??"Produto"}</Label><div className="flex gap-1"><Input id={`quantidade-${v.id}`} className="min-w-0" type="number" min={0} step="any" required value={quantidades[v.id]??""} placeholder="Maior que zero" onChange={e=>setQuantidades(q=>({...q,[v.id]:e.target.value}))}/><Button size="icon" variant="outline" title="Salvar quantidade informada" aria-label={`Salvar quantidade de ${v.produtos?.nome??"produto"}`} disabled={salvando||quantidadeLancamentoValida(quantidades[v.id]??"")===null} onClick={()=>{const quantidade=quantidadeLancamentoValida(quantidades[v.id]??"");if(quantidade===null){toast.error("Informe uma quantidade maior que zero.");return;}void salvar(async()=>{const {error}=await supabase.from("estoque_produto_localizacoes").update({quantidade}).eq("id",v.id).eq("estabelecimento_id",estabelecimentoId);if(error)throw error;});}}><Save className="h-4 w-4"/></Button></div></div>);
 if(parte==="produtos")return <div className="space-y-2">{quantidadesProdutos()}</div>;
 return <div className={parte?"space-y-3":"space-y-3 border-t pt-3"}>
  <ResumoEnderecoWMS local={local} vinculos={vinculos} config={config} semProdutos={parte==="endereco"}/>
  <div className="space-y-1"><Label>Status do endereço</Label><Select value={status} onValueChange={v=>setStatus(v as StatusArmazenagem)}><SelectTrigger aria-label="Status do endereço"><SelectValue/></SelectTrigger><SelectContent>{STATUS_ARMAZENAGEM.map(s=><SelectItem key={s.id} value={s.id}><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-sm wms-${s.id}`}/>{s.nome}</span></SelectItem>)}</SelectContent></Select></div>
  <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="capacidade-endereco">Capacidade</Label><Input id="capacidade-endereco" type="number" min={0} value={capacidade} onChange={e=>setCapacidade(e.target.value)} placeholder="Não informada"/></div><div className="space-y-1"><Label>Unidade</Label><Select value={unidade} onValueChange={setUnidade}><SelectTrigger aria-label="Unidade da capacidade"><SelectValue/></SelectTrigger><SelectContent>{["kg","m3","paletes","unidades"].map(u=><SelectItem key={u} value={u}>{u==="m3"?"m³":u}</SelectItem>)}</SelectContent></Select></div></div>
  <Button variant="outline" className="w-full" size="sm" disabled={salvando} onClick={salvarEndereco}><Save className="mr-2 h-4 w-4"/>Salvar status e capacidade</Button>
  {parte!=="endereco"&&quantidadesProdutos()}
 </div>;
}
import { useEffect, useMemo, useState } from "react";
import { Boxes, Plus, Search, Wand2, Pencil, Trash2, MapPin, Loader2, List, Box } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useContextoInterno } from "@/lib/estoque/contexto";
import { codigoLocalizacao, gerarEnderecos, validarSetor, LAYOUTS_ESTOQUE, type ConfigSetor, type SetorEstoque, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import LocalizacoesCanvas3D from "@/components/estoque/LocalizacoesCanvas3D";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";

interface Vinculo { id:string;localizacao_id:string;produto_id:string;produtos:{nome:string;codigo:string|null}|null }
interface Produto {id:string;nome:string;codigo:string|null}
const inicial:ConfigSetor={nome:"",layout:"tradicional",ruas:4,modulos:6,niveis:3,posicoes:2};
async function lerCompleto<T>(consulta:(inicio:number,fim:number)=>PromiseLike<{data:T[]|null;error:unknown}>):Promise<T[]> {
  const lista:T[]=[];
  for(let i=0;;i+=1000){const {data,error}=await consulta(i,i+999);if(error)throw error;if(!data)throw new Error("Não foi possível ler os endereços.");lista.push(...data);if(data.length<1000)return lista;}
}
const erroTexto=(erro:unknown)=>erro && typeof erro==="object" && "message" in erro ? String(erro.message) : "Não foi possível salvar. Tente novamente.";
export default function LocalizacoesEstoque() {
  const {estabelecimentoId,usuarioId}=useContextoInterno();
  const [setores,setSetores]=useState<SetorEstoque[]>([]);const [setorId,setSetorId]=useState("");
  const [locais,setLocais]=useState<LocalizacaoEstoque[]>([]);const [vinculos,setVinculos]=useState<Vinculo[]>([]);
  const [selecionado,setSelecionado]=useState("");const [busca,setBusca]=useState("");const [modo,setModo]=useState("3d");const [pagina,setPagina]=useState(0);
  const [carregando,setCarregando]=useState(true);const [falha,setFalha]=useState("");const [salvando,setSalvando]=useState(false);
  const [dialogo,setDialogo]=useState(false);const [editando,setEditando]=useState(false);const [form,setForm]=useState<ConfigSetor>(inicial);
  const [excluir,setExcluir]=useState<{tipo:"setor"|"vinculo";id:string;nome:string}|null>(null);
  const [produtoBusca,setProdutoBusca]=useState("");const [produtos,setProdutos]=useState<Produto[]>([]);const [produtoId,setProdutoId]=useState("");
  const setor=setores.find(s=>s.id===setorId);const local=locais.find(l=>l.id===selecionado);
  async function carregarSetores(preferido?:string) {
    if(!estabelecimentoId)return;
    const dados=await lerCompleto<SetorEstoque>((a,b)=>supabase.from("estoque_setores").select("*").eq("estabelecimento_id",estabelecimentoId).order("nome").order("id").range(a,b).returns<SetorEstoque[]>());
    setSetores(dados);setSetorId(atual=>dados.some(s=>s.id===(preferido||atual))?(preferido||atual):(dados[0]?.id||""));
  }
  async function carregarLocais() {
    if(!estabelecimentoId||!setorId){setLocais([]);setVinculos([]);return;}
    const [enderecos,links]=await Promise.all([
      lerCompleto<LocalizacaoEstoque>((a,b)=>supabase.from("estoque_localizacoes").select("*").eq("setor_id",setorId).order("rua").order("modulo").order("nivel").order("posicao").range(a,b)),
      lerCompleto<Vinculo>((a,b)=>supabase.from("estoque_produto_localizacoes").select("id,localizacao_id,produto_id,produtos(nome,codigo),estoque_localizacoes!inner(setor_id)").eq("estoque_localizacoes.setor_id",setorId).order("id").range(a,b)),
    ]);setLocais(enderecos);setVinculos(links);
  }
  useEffect(()=>{if(!estabelecimentoId)return;setCarregando(true);carregarSetores().catch(e=>setFalha(erroTexto(e))).finally(()=>setCarregando(false));},[estabelecimentoId]);
  useEffect(()=>{setSelecionado("");setBusca("");setPagina(0);setFalha("");setCarregando(true);carregarLocais().catch(e=>setFalha(erroTexto(e))).finally(()=>setCarregando(false));},[setorId,estabelecimentoId]);
  useEffect(()=>{
    setProdutoId("");if(!estabelecimentoId||!local){setProdutos([]);return;}
    let ativo=true;const timer=setTimeout(async()=>{
      const texto=produtoBusca.replace(/[%_,()]/g," ").trim();
      let query=supabase.from("produtos").select("id,nome,codigo").eq("estabelecimento_id",estabelecimentoId).order("nome").limit(40);
      if(texto)query=query.or(`nome.ilike.%${texto}%,codigo.ilike.%${texto}%`);
      const {data,error}=await query;if(ativo){setProdutos(data||[]);if(error)toast.error("Não foi possível buscar os produtos.");}
    },250);return()=>{ativo=false;clearTimeout(timer);};
  },[produtoBusca,estabelecimentoId,selecionado]);
  const vinculados=useMemo(()=>new Set(vinculos.map(v=>v.localizacao_id)),[vinculos]);
  const filtrados=useMemo(()=>{
    const termo=busca.toLocaleLowerCase("pt-BR").trim();return locais.filter(l=>!termo||codigoLocalizacao(l).toLowerCase().includes(termo)||`rua ${l.rua} módulo ${l.modulo} nível ${l.nivel} posição ${l.posicao}`.includes(termo)||vinculos.some(v=>v.localizacao_id===l.id&&`${v.produtos?.nome} ${v.produtos?.codigo}`.toLocaleLowerCase("pt-BR").includes(termo)));
  },[busca,locais,vinculos]);
  const preview=useMemo(()=>validarSetor(form)?[]:gerarEnderecos(form).map((l,i)=>({...l,id:`prev-${i}`,setor_id:"preview"})),[form]);
  async function salvarSetor() {
    const erro=validarSetor(form);if(erro){toast.error(erro);return;}if(!usuarioId||!estabelecimentoId){toast.error("Usuário interno não identificado.");return;}
    setSalvando(true);
    try{
      let id=setorId;
      if(editando){const {error}=await supabase.from("estoque_setores").update({nome:form.nome.trim(),layout:form.layout}).eq("id",setorId);if(error)throw error;}
      else {const {data,error}=await supabase.rpc("estoque_criar_setor",{p_nome:form.nome,p_layout:form.layout,p_ruas:form.ruas,p_modulos:form.modulos,p_niveis:form.niveis,p_posicoes:form.posicoes});if(error)throw error;id=data;}
      await carregarSetores(id);setDialogo(false);toast.success(editando?"Setor atualizado. Endereços e produtos preservados.":`${preview.length} endereços criados.`);
    }catch(e){toast.error(erroTexto(e));}finally{setSalvando(false);}
  }
  async function vincularProduto(){
    if(!produtoId||!local||!estabelecimentoId)return;setSalvando(true);
    try{const {error}=await supabase.from("estoque_produto_localizacoes").upsert({estabelecimento_id:estabelecimentoId,localizacao_id:local.id,produto_id:produtoId},{onConflict:"localizacao_id,produto_id"});if(error)throw error;await carregarLocais();setProdutoId("");toast.success("Produto localizado neste endereço.");}catch(e){toast.error(erroTexto(e));}finally{setSalvando(false);}
  }
  async function confirmarExclusao(){
    if(!excluir)return;setSalvando(true);
    try{const {error}=excluir.tipo==="setor"?await supabase.from("estoque_setores").delete().eq("id",excluir.id):await supabase.from("estoque_produto_localizacoes").delete().eq("id",excluir.id);if(error)throw error;if(excluir.tipo==="setor")await carregarSetores();else await carregarLocais();setExcluir(null);toast.success("Exclusão concluída.");}catch(e){toast.error(erroTexto(e));}finally{setSalvando(false);}
  }
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <Select value={setorId||undefined} onValueChange={setSetorId}><SelectTrigger className="w-full sm:w-64" aria-label="Setor"><SelectValue placeholder="Selecione um setor"/></SelectTrigger><SelectContent>{setores.map(s=><SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}</SelectContent></Select>
      <Button size="sm" disabled={!usuarioId} onClick={()=>{setEditando(false);setForm(inicial);setDialogo(true);}}><Wand2 className="mr-2 h-4 w-4"/>Criar rapidamente</Button>
      {setor&&<><Button size="icon" variant="ghost" title="Editar setor e layout" aria-label="Editar setor e layout" onClick={()=>{setEditando(true);setForm(setor);setDialogo(true);}}><Pencil className="h-4 w-4"/></Button><Button size="icon" variant="ghost" title="Excluir setor" aria-label="Excluir setor" onClick={()=>setExcluir({tipo:"setor",id:setor.id,nome:setor.nome})}><Trash2 className="h-4 w-4"/></Button></>}
    </div>
    {falha&&<div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{falha}<Button variant="outline" size="sm" className="ml-2" onClick={()=>window.location.reload()}>Tentar novamente</Button></div>}
    {!estabelecimentoId&&<p className="text-sm text-muted-foreground">Aguardando identificação da empresa e do usuário interno.</p>}
    {carregando&&<div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin"/></div>}
    {!carregando&&!setor&&!falha&&<div className="flex flex-col items-center gap-3 py-16 text-center"><Boxes className="h-12 w-12 text-muted-foreground"/><h2 className="text-lg font-semibold">Nenhum setor cadastrado</h2></div>}
    {setor&&!carregando&&!falha&&<>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y py-3 text-sm"><span className="font-medium">{LAYOUTS_ESTOQUE.find(l=>l.id===setor.layout)?.nome}</span><div className="flex flex-wrap gap-4 text-muted-foreground"><span><strong className="text-foreground">{locais.length}</strong> posições</span><span><strong className="text-foreground">{vinculados.size}</strong> com produtos</span><span><strong className="text-foreground">{locais.length-vinculados.size}</strong> sem produtos</span></div></div>
      <div className="flex min-w-0 items-center gap-2"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"/><Input className="pl-9" value={busca} onChange={e=>{setBusca(e.target.value);setPagina(0);}} aria-label="Buscar endereço ou produto" placeholder="Buscar endereço ou produto..."/></div><Button size="icon" variant={modo==="3d"?"secondary":"ghost"} aria-label="Mapa 3D" title="Mapa 3D" onClick={()=>setModo("3d")}><Box className="h-4 w-4"/></Button><Button size="icon" variant={modo==="lista"?"secondary":"ghost"} aria-label="Lista de endereços" title="Lista de endereços" onClick={()=>setModo("lista")}><List className="h-4 w-4"/></Button></div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-3">
          {modo==="3d"&&<LocalizacoesCanvas3D config={setor} locais={locais} vinculados={vinculados} selecionado={selecionado} onSelecionar={setSelecionado}/>}
          {(modo==="lista"||busca)&&<div className="min-w-0 divide-y rounded-md border">
            {!filtrados.length&&<p className="p-4 text-sm text-muted-foreground">Nenhum endereço encontrado.</p>}
            {filtrados.slice(pagina*30,pagina*30+30).map(l=><Button key={l.id} variant="ghost" className={`h-auto w-full justify-start whitespace-normal rounded-none px-3 py-3 text-left ${selecionado===l.id?"bg-accent":""}`} onClick={()=>setSelecionado(l.id)}><MapPin className="mr-2 h-4 w-4 shrink-0"/><span className="min-w-0"><span className="block text-xs sm:text-sm">{codigoLocalizacao(l)}</span><span className="block truncate text-xs text-muted-foreground">{vinculos.filter(v=>v.localizacao_id===l.id).map(v=>v.produtos?.nome).join(", ")||"Sem produtos"}</span></span></Button>)}
            {filtrados.length>30&&<div className="flex items-center justify-between p-2"><Button size="sm" variant="ghost" disabled={pagina===0} onClick={()=>setPagina(p=>p-1)}>Anterior</Button><span className="text-xs">{pagina+1} / {Math.ceil(filtrados.length/30)}</span><Button size="sm" variant="ghost" disabled={(pagina+1)*30>=filtrados.length} onClick={()=>setPagina(p=>p+1)}>Próxima</Button></div>}
          </div>}
        </div>
        <aside className="min-w-0 space-y-4 border-t pt-4 xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0">
          <h3 className="flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-primary"/>Endereço do produto</h3>
          {local?<><div className="grid grid-cols-2 gap-3 text-sm">{[["Setor",setor.nome],["Rua",local.rua],["Módulo",local.modulo],["Nível",local.nivel],["Posição",local.posicao]].map(([titulo,valor])=><div key={titulo} className="min-w-0"><p className="text-xs text-muted-foreground">{titulo}</p><p className="break-words font-medium">{valor}</p></div>)}</div>
            <div className="space-y-2 border-t pt-3"><h4 className="text-sm font-medium">Produtos neste endereço</h4>{vinculos.filter(v=>v.localizacao_id===local.id).map(v=><div key={v.id} className="flex items-center gap-2"><div className="min-w-0 flex-1 text-sm"><p className="break-words">{v.produtos?.nome||"Produto indisponível"}</p><p className="text-xs text-muted-foreground">{v.produtos?.codigo}</p></div><Button size="icon" variant="ghost" aria-label={`Remover ${v.produtos?.nome||"produto"}`} title="Remover vínculo" onClick={()=>setExcluir({tipo:"vinculo",id:v.id,nome:v.produtos?.nome||"Produto"})}><Trash2 className="h-4 w-4"/></Button></div>)}{!vinculados.has(local.id)&&<p className="text-sm text-muted-foreground">Sem produtos vinculados.</p>}</div>
            <div className="space-y-2 border-t pt-3"><Label htmlFor="buscar-produto-loc">Vincular produto</Label><Input id="buscar-produto-loc" value={produtoBusca} onChange={e=>setProdutoBusca(e.target.value)} placeholder="Nome ou código do produto"/><Select value={produtoId} onValueChange={setProdutoId}><SelectTrigger aria-label="Produto para vincular" className="min-w-0"><SelectValue placeholder="Selecionar produto"/></SelectTrigger><SelectContent className="max-w-[calc(100vw-2rem)]">{produtos.filter(p=>!vinculos.some(v=>v.localizacao_id===local.id&&v.produto_id===p.id)).map(p=><SelectItem key={p.id} value={p.id}><span className="block max-w-64 truncate">{p.nome} {p.codigo?`· ${p.codigo}`:""}</span></SelectItem>)}</SelectContent></Select><Button className="w-full" size="sm" disabled={!produtoId||salvando} onClick={vincularProduto}><Plus className="mr-2 h-4 w-4"/>Vincular</Button></div>
          </>:<p className="text-sm text-muted-foreground">Nenhuma posição selecionada.</p>}
        </aside>
      </div>
    </>}
    <Dialog open={dialogo} onOpenChange={aberto=>{if(!salvando)setDialogo(aberto);}}><DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto"><DialogHeader className="pr-8"><DialogTitle>{editando?"Editar setor":"Criação rápida de localizações"}</DialogTitle></DialogHeader>
      <div className="space-y-4"><div className="space-y-1"><Label htmlFor="nome-setor">Setor</Label><Input id="nome-setor" value={form.nome} maxLength={80} onChange={e=>setForm(f=>({...f,nome:e.target.value}))} placeholder="Ex.: Expedição A"/></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{LAYOUTS_ESTOQUE.map(l=><Button key={l.id} variant={form.layout===l.id?"secondary":"outline"} aria-pressed={form.layout===l.id} className="h-auto flex-col gap-2 py-3" onClick={()=>setForm(f=>({...f,layout:l.id}))}><svg viewBox="0 0 100 44" className="!h-10 !w-24 shrink-0" aria-hidden="true"><path d="M50 2V42" className="stroke-muted-foreground" strokeDasharray="2 3"/>{[0,1,2].flatMap(i=>[-1,1].map(lado=><rect key={`${i}-${lado}`} x={lado===-1?15:62} y={5+i*12} width="24" height="6" rx="1" className="fill-primary" transform={l.id==="escama"||l.id==="hibrido"&&i>0?`rotate(${lado*30} ${lado===-1?27:74} ${8+i*12})`:undefined}/>))}</svg>{l.nome}</Button>)}</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([["ruas","Ruas",20],["modulos","Módulos por rua",30],["niveis","Níveis por módulo",10],["posicoes","Posições por nível",10]] as const).map(([campo,titulo,max])=><div key={campo} className="space-y-1"><Label htmlFor={campo} className="text-xs">{titulo}</Label><Input id={campo} type="number" min={1} max={max} step={1} disabled={editando} value={form[campo]} onChange={e=>setForm(f=>({...f,[campo]:Number(e.target.value)}))}/></div>)}</div>
        {preview.length>0&&<><LocalizacoesCanvas3D config={form} locais={preview} vinculados={new Set()} compacto/><p className="text-sm font-medium">{preview.length.toLocaleString("pt-BR")} endereços · {form.ruas} ruas × {form.modulos} módulos × {form.niveis} níveis × {form.posicoes} posições</p></>}
        {form.nome&&validarSetor(form)&&<p className="text-sm text-destructive">{validarSetor(form)}</p>}
      </div><DialogFooter><Button variant="outline" disabled={salvando} onClick={()=>setDialogo(false)}>Cancelar</Button><Button disabled={salvando||!!validarSetor(form)} onClick={salvarSetor}>{salvando&&<Loader2 className="mr-2 h-4 w-4 animate-spin"/>}{editando?"Salvar":"Criar endereços"}</Button></DialogFooter>
    </DialogContent></Dialog>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={aberto=>{if(!aberto&&!salvando)setExcluir(null);}} onConfirm={confirmarExclusao} itemName={excluir?.nome} isLoading={salvando} description={excluir?.tipo==="setor"?`Excluir o setor “${excluir.nome}”, seus endereços e vínculos de produtos? Os produtos e seus saldos não serão excluídos.`:undefined}/>
  </div>;
}
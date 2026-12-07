import { useEffect, useMemo, useState } from "react";
import { Boxes, Plus, Search, Wand2, Pencil, Trash2, MapPin, Loader2, List, Box, ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useContextoInterno } from "@/lib/estoque/contexto";
import { codigoLocalizacao, gerarEnderecos, posicaoNoChao, setorNoChao, validarSetor, LAYOUTS_ESTOQUE, type ConfigSetor, type SetorEstoque, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import LocalizacoesCanvas3D from "@/components/estoque/LocalizacoesCanvas3D";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { falhaConexaoLocalizacoes, salvarEAtualizarLocalizacoes } from "@/lib/estoque/salvarLocalizacoes";

type Vinculo = VinculoWMS;
import { EnderecoDigitalTwinPanel, ResumoEnderecoWMS, type VinculoWMS } from "@/components/estoque/EnderecoDigitalTwinPanel";
import { quantidadeLancamentoValida, statusPosicao, STATUS_ARMAZENAGEM, type PosicaoWMS } from "@/lib/estoque/digitalTwin";
import { imagensProdutoWMS, type ProdutoWMS } from "@/lib/estoque/referenciasProdutos";
import { comAjusteLongarina, obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { LongarinasModuloPanel } from "@/components/estoque/LongarinasModuloPanel";
import { MovimentacaoLocalizacaoDialog } from "@/components/estoque/MovimentacaoLocalizacaoDialog";
import type { ParametrosMovimentacao } from "@/lib/estoque/movimentacaoLocalizacoes";
import { ehChaoTemporario } from "@/lib/estoque/localizacoes";
interface Produto {id:string;nome:string;codigo:string|null}
const inicial:ConfigSetor={nome:"",layout:"tradicional",ruas:4,modulos:6,niveis:3,posicoes:2,tipo_armazenagem:"porta_paletes",largura_modulo_cm:250,profundidade_modulo_cm:120,altura_util_cm:300};
function FotoProdutoRelacao({produto}:{produto:ProdutoWMS|null}) {
  const url=produto?imagensProdutoWMS(produto)[0]:undefined;
  const [falhou,setFalhou]=useState(false);
  useEffect(()=>setFalhou(false),[url]);
  return <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground">{url&&!falhou?<img src={url} alt={`Foto de ${produto?.nome??"produto"}`} className="h-full w-full object-contain" loading="lazy" onError={()=>setFalhou(true)}/>:<Box className="h-5 w-5" aria-hidden="true"/>}</div>;
}
async function lerCompleto<T>(consulta:(inicio:number,fim:number)=>PromiseLike<{data:T[]|null;error:unknown}>):Promise<T[]> {
  const lista:T[]=[];
  for(let i=0;;i+=1000){const {data,error}=await consulta(i,i+999);if(error)throw error;if(!data)throw new Error("Não foi possível ler os endereços.");lista.push(...data);if(data.length<1000)return lista;}
}
const erroTexto=(erro:unknown)=>falhaConexaoLocalizacoes(erro) ? "Não foi possível conectar ao serviço. Verifique sua conexão e tente carregar a lista novamente." : erro && typeof erro==="object" && "message" in erro ? String(erro.message) : "Não foi possível salvar. Tente novamente.";
export default function LocalizacoesEstoque() {
  const {estabelecimentoId,usuarioId}=useContextoInterno();
  const [setores,setSetores]=useState<SetorEstoque[]>([]);const [setorId,setSetorId]=useState("");
  const [locais,setLocais]=useState<PosicaoWMS[]>([]);const [vinculos,setVinculos]=useState<Vinculo[]>([]);
  const [longarinas,setLongarinas]=useState<AjusteLongarina[]>([]);const [previaLongarina,setPreviaLongarina]=useState<AjusteLongarina|null>(null);
  const [selecionado,setSelecionado]=useState("");const [busca,setBusca]=useState("");const [modo,setModo]=useState("3d");const [pagina,setPagina]=useState(0);
  const [carregando,setCarregando]=useState(true);const [falha,setFalha]=useState("");const [salvando,setSalvando]=useState(false);
  const [dialogo,setDialogo]=useState(false);const [editando,setEditando]=useState(false);const [form,setForm]=useState<ConfigSetor>(inicial);
  const [excluir,setExcluir]=useState<{tipo:"setor"|"vinculo";id:string;nome:string}|null>(null);
  const [produtoBusca,setProdutoBusca]=useState("");const [produtos,setProdutos]=useState<Produto[]>([]);const [produtoId,setProdutoId]=useState("");
  const [quantidadeProduto,setQuantidadeProduto]=useState("");
  const [movimento,setMovimento]=useState<{origem:string;destino:string}|null>(null);
  const setor=setores.find(s=>s.id===setorId);const local=locais.find(l=>l.id===selecionado);
  const longarinasCena=useMemo(()=>previaLongarina?comAjusteLongarina(longarinas,previaLongarina):longarinas,[longarinas,previaLongarina]);
  const ajusteSelecionado=local?obterAjusteLongarina(longarinasCena,local):null;
  async function carregarSetores(preferido?:string) {
    if(!estabelecimentoId)return;
    const dados=await lerCompleto<SetorEstoque>((a,b)=>supabase.from("estoque_setores").select("*").eq("estabelecimento_id",estabelecimentoId).order("nome").order("id").range(a,b).returns<SetorEstoque[]>());
    setSetores(dados);setSetorId(atual=>dados.some(s=>s.id===(preferido||atual))?(preferido||atual):(dados[0]?.id||""));
  }
  async function carregarLocais() {
    if(!estabelecimentoId||!setorId){setLocais([]);setVinculos([]);setLongarinas([]);setPreviaLongarina(null);return;}
    const [enderecos,links,ajustes]=await Promise.all([
      lerCompleto<PosicaoWMS>((a,b)=>supabase.from("estoque_localizacoes").select("*").eq("setor_id",setorId).order("rua").order("modulo").order("nivel").order("posicao").range(a,b).returns<PosicaoWMS[]>()),
      lerCompleto<Vinculo>((a,b)=>supabase.from("estoque_produto_localizacoes").select("id,localizacao_id,produto_id,quantidade,produtos(nome,codigo,unidade,formato_geometrico,comprimento,largura,altura,diametro,tipo_agrupamento,embalagem_comprimento,embalagem_largura,embalagem_altura,foto_url,foto_url_2,foto_url_3,produto_imagens(url,is_principal,ordem)),estoque_localizacoes!inner(setor_id)").eq("estoque_localizacoes.setor_id",setorId).order("id").range(a,b)),
      lerCompleto<AjusteLongarina>((a,b)=>supabase.from("estoque_longarinas_config").select("*").eq("setor_id",setorId).order("rua").order("modulo").order("nivel").range(a,b).returns<AjusteLongarina[]>()),
    ]);setLocais(enderecos);setVinculos(links);setLongarinas(ajustes);
  }
  useEffect(()=>{if(!estabelecimentoId)return;setCarregando(true);carregarSetores().catch(e=>setFalha(erroTexto(e))).finally(()=>setCarregando(false));},[estabelecimentoId]);
  useEffect(()=>{setSelecionado("");setBusca("");setPagina(0);setFalha("");setPreviaLongarina(null);setCarregando(true);carregarLocais().catch(e=>setFalha(erroTexto(e))).finally(()=>setCarregando(false));},[setorId,estabelecimentoId]);
  useEffect(()=>setPreviaLongarina(null),[selecionado]);
  useEffect(()=>{
    setProdutoId("");setQuantidadeProduto("");if(!estabelecimentoId||!local){setProdutos([]);return;}
    let ativo=true;const timer=setTimeout(async()=>{
      const texto=produtoBusca.replace(/[%_,()]/g," ").trim();
      let query=supabase.from("produtos").select("id,nome,codigo").eq("estabelecimento_id",estabelecimentoId).order("nome").limit(40);
      if(texto)query=query.or(`nome.ilike.%${texto}%,codigo.ilike.%${texto}%`);
      const {data,error}=await query;if(ativo){setProdutos(data||[]);if(error)toast.error("Não foi possível buscar os produtos.");}
    },250);return()=>{ativo=false;clearTimeout(timer);};
  },[produtoBusca,estabelecimentoId,selecionado]);
  const vinculados=useMemo(()=>new Set(vinculos.map(v=>v.localizacao_id)),[vinculos]);
  const filtrados=useMemo(()=>{
    const termo=busca.toLocaleLowerCase("pt-BR").trim();return locais.filter(l=>!termo||codigoLocalizacao(l).toLowerCase().includes(termo)||`rua ${l.rua} módulo ${l.modulo} nível ${l.nivel} posição ${l.posicao} chão temporário`.includes(termo)||vinculos.some(v=>v.localizacao_id===l.id&&`${v.produtos?.nome} ${v.produtos?.codigo}`.toLocaleLowerCase("pt-BR").includes(termo))).sort((a,b)=>Number(ehChaoTemporario(a))-Number(ehChaoTemporario(b))||a.posicao-b.posicao);
  },[busca,locais,vinculos]);
  const preview=useMemo(()=>validarSetor(form)?[]:gerarEnderecos(form).map((l,i)=>({...l,id:`prev-${i}`,setor_id:"preview"})),[form]);
  async function salvarSetor() {
    const erro=validarSetor(form);if(erro){toast.error(erro);return;}if(!usuarioId||!estabelecimentoId){toast.error("Usuário interno não identificado.");return;}
    setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{
        if(editando){const {error}=await supabase.from("estoque_setores").update({nome:form.nome.trim(),layout:form.layout,largura_modulo_cm:form.largura_modulo_cm,profundidade_modulo_cm:form.profundidade_modulo_cm,altura_util_cm:form.altura_util_cm}).eq("id",setorId);if(error)throw error;return setorId;}
        const {data,error}=await supabase.rpc("estoque_criar_setor_dimensional",{p_nome:form.nome,p_layout:form.layout,p_ruas:form.ruas,p_modulos:form.modulos,p_niveis:form.niveis,p_posicoes:form.posicoes,p_tipo:form.tipo_armazenagem??"porta_paletes",p_largura:form.largura_modulo_cm??250,p_profundidade:form.profundidade_modulo_cm??120,p_altura:form.altura_util_cm??300});if(error)throw error;return data;
      },id=>carregarSetores(id));
      setDialogo(false);
      if(retorno.erroAtualizacao){setFalha("O setor foi salvo, mas não foi possível atualizar a lista. Clique em Tentar novamente; não é necessário criar os endereços de novo.");toast.warning("Setor salvo. A lista ainda não foi atualizada.");}
      else {setFalha("");toast.success(editando?"Setor atualizado. Endereços e produtos preservados.":`${preview.length} endereços criados.`);}
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"Conexão interrompida: salvamento não confirmado. Dados mantidos; confira a lista antes de tentar novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  async function tentarCarregarNovamente(){
    setCarregando(true);
    try{await carregarSetores();await carregarLocais();setFalha("");}catch(e){setFalha(erroTexto(e));}finally{setCarregando(false);}
  }
  async function salvarLongarina(ajuste:AjusteLongarina){
    if(!estabelecimentoId||!setor)return;setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}=await supabase.from("estoque_longarinas_config").upsert({estabelecimento_id:estabelecimentoId,setor_id:setor.id,rua:ajuste.rua,modulo:ajuste.modulo,nivel:ajuste.nivel,altura_cm:ajuste.altura_cm,removida:ajuste.removida,updated_at:new Date().toISOString()},{onConflict:"setor_id,rua,modulo,nivel"});if(error)throw error;},()=>carregarLocais());
      setPreviaLongarina(null);
      if(retorno.erroAtualizacao)toast.warning("Longarinas salvas. Atualize a lista para conferir.");else toast.success("Longarinas do módulo atualizadas.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Confira o ajuste antes de tentar novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  async function criarChaoTemporario(){
    if(!setor||salvando)return;setSalvando(true);
    try{
      let novaId="";
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {data,error}=await supabase.rpc("estoque_criar_chao_temporario",{p_setor:setor.id});if(error)throw error;novaId=data;},()=>carregarLocais());
      if(novaId)setSelecionado(novaId);
      if(retorno.erroAtualizacao)toast.warning("Vaga criada. Atualize a lista para conferir.");else toast.success("Vaga temporária no chão criada.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Confira a lista antes de criar outra vaga.":erroTexto(e));}finally{setSalvando(false);}
  }
  async function moverProdutos(parametros:ParametrosMovimentacao){
    setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}=await supabase.rpc("estoque_mover_produtos",parametros);if(error)throw error;},()=>carregarLocais());
      setMovimento(null);setSelecionado(parametros.p_destino);
      if(retorno.erroAtualizacao)toast.warning("Movimentação concluída. Atualize a lista para conferir.");else toast.success("Produtos movidos sem alterar o estoque total.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Atualize a lista antes de tentar mover novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  async function vincularProduto(){
    const quantidade=quantidadeLancamentoValida(quantidadeProduto);
    if(!produtoId||!local||!estabelecimentoId)return;
    if(quantidade===null){toast.error("Informe uma quantidade maior que zero para vincular o produto.");return;}
    setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}=await supabase.from("estoque_produto_localizacoes").upsert({estabelecimento_id:estabelecimentoId,localizacao_id:local.id,produto_id:produtoId,quantidade},{onConflict:"localizacao_id,produto_id"});if(error)throw error;},()=>carregarLocais());
      setProdutoId("");setQuantidadeProduto("");
      if(retorno.erroAtualizacao){setFalha("Produto vinculado. Não foi possível atualizar a lista; clique em Tentar novamente.");toast.warning("Produto vinculado. A lista ainda não foi atualizada.");}
      else toast.success("Produto localizado neste endereço.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Atualize a lista para conferir o vínculo antes de tentar novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  async function confirmarExclusao(){
    if(!excluir)return;setSalvando(true);
    const alvo=excluir;
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}=alvo.tipo==="setor"?await supabase.from("estoque_setores").delete().eq("id",alvo.id):await supabase.from("estoque_produto_localizacoes").delete().eq("id",alvo.id);if(error)throw error;},async()=>{if(alvo.tipo==="setor")await carregarSetores();else await carregarLocais();});
      setExcluir(null);
      if(retorno.erroAtualizacao){setFalha("Exclusão concluída. Não foi possível atualizar a lista; clique em Tentar novamente.");toast.warning("Exclusão concluída. A lista ainda não foi atualizada.");}
      else toast.success("Exclusão concluída.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Atualize a lista para conferir se a exclusão foi concluída antes de tentar novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  return <div className="min-w-0 space-y-3 sm:space-y-4">
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-2.5 shadow-sm sm:flex-row sm:items-center sm:p-3">
      <Select value={setorId||undefined} onValueChange={setSetorId}>
        <SelectTrigger className="h-10 w-full min-w-0 rounded-lg sm:w-72" aria-label="Setor"><SelectValue placeholder="Selecione um setor"/></SelectTrigger>
        <SelectContent>{setores.map(s=><SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}</SelectContent>
      </Select>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5 sm:flex">
        <Button className="h-10 rounded-lg" size="sm" disabled={!usuarioId} onClick={()=>{setEditando(false);setForm(inicial);setDialogo(true);}}><Wand2 className="mr-2 h-4 w-4"/>Criar rapidamente</Button>
        {setor&&<><Button size="icon" variant="outline" className="h-10 w-10 rounded-lg" title="Editar setor e layout" aria-label="Editar setor e layout" onClick={()=>{setEditando(true);setForm({...inicial,...setor});setDialogo(true);}}><Pencil className="h-4 w-4"/></Button><Button size="icon" variant="outline" className="h-10 w-10 rounded-lg" title="Excluir setor" aria-label="Excluir setor" onClick={()=>setExcluir({tipo:"setor",id:setor.id,nome:setor.nome})}><Trash2 className="h-4 w-4"/></Button></>}
      </div>
    </div>
    {falha&&<div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{falha}<Button variant="outline" size="sm" className="ml-2" disabled={carregando} onClick={tentarCarregarNovamente}>Tentar novamente</Button></div>}
    {!estabelecimentoId&&<p className="text-sm text-muted-foreground">Aguardando identificação da empresa e do usuário interno.</p>}
    {carregando&&<div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin"/></div>}
    {!carregando&&!setor&&!falha&&<div className="flex flex-col items-center gap-3 py-16 text-center"><Boxes className="h-12 w-12 text-muted-foreground"/><h2 className="text-lg font-semibold">Nenhum setor cadastrado</h2></div>}
    {setor&&!carregando&&!falha&&<>
      <section className="rounded-xl border bg-card p-3 shadow-sm" aria-label="Resumo do setor">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Layout do estoque</span>
          <span className="min-w-0 rounded-md bg-primary/10 px-2.5 py-1 text-right text-xs font-semibold text-primary">{setorNoChao(setor)?"Chão":"Porta-paletes"} · {LAYOUTS_ESTOQUE.find(l=>l.id===setor.layout)?.nome}<span className="block text-[10px]">{setor.largura_modulo_cm??250} × {setor.profundidade_modulo_cm??120} cm</span></span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[[locais.filter(l=>!ehChaoTemporario(l)).length,"Posições"],[vinculados.size,"Com produtos"],[locais.filter(l=>statusPosicao(l,vinculados.has(l.id))==="disponivel").length,"Disponíveis"],[locais.filter(ehChaoTemporario).length,"Chão temporário"]].map(([valor,titulo])=><div key={titulo} className="min-w-0 rounded-lg bg-muted/45 px-2 py-2 text-center sm:text-left"><strong className="block text-lg leading-tight text-foreground">{valor}</strong><span className="block truncate text-[10px] text-muted-foreground sm:text-xs">{titulo}</span></div>)}
        </div>
      </section>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button variant="outline" disabled={salvando} onClick={criarChaoTemporario}><Plus className="mr-2 h-4 w-4"/>Criar vaga no chão</Button>
        <Button variant="outline" disabled={salvando||!vinculos.length} onClick={()=>setMovimento({origem:selecionado,destino:""})}><ArrowRightLeft className="mr-2 h-4 w-4"/>Mover produtos</Button>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Arraste um endereço com produtos até o destino na lista ou no mapa. Você também pode escolher tudo por escrito em Mover produtos.</p>
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="h-10 rounded-lg pl-9" value={busca} onChange={e=>{setBusca(e.target.value);setPagina(0);}} aria-label="Buscar endereço ou produto" placeholder="Buscar endereço ou produto..."/></div>
        <div className="flex shrink-0 rounded-lg border bg-muted/30 p-1">
          <Button size="icon" variant={modo==="3d"?"secondary":"ghost"} className="h-8 w-8" aria-label="Mapa 3D" title="Mapa 3D" onClick={()=>setModo("3d")}><Box className="h-4 w-4"/></Button>
          <Button size="icon" variant={modo==="lista"?"secondary":"ghost"} className="h-8 w-8" aria-label="Lista de endereços" title="Lista de endereços" onClick={()=>setModo("lista")}><List className="h-4 w-4"/></Button>
        </div>
      </div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-3">
          {modo==="3d"&&<LocalizacoesCanvas3D config={setor} locais={locais} vinculos={vinculos} vinculados={vinculados} longarinas={longarinasCena} selecionado={selecionado} onSelecionar={setSelecionado} onMover={(origem,destino)=>setMovimento({origem,destino})} detalhesSelecionado={local?<ResumoEnderecoWMS local={local} vinculos={vinculos}/>:undefined}/>}
          {(modo==="lista"||busca)&&<div className="min-w-0 divide-y overflow-hidden rounded-xl border bg-card shadow-sm">
            {!filtrados.length&&<p className="p-4 text-sm text-muted-foreground">Nenhum endereço encontrado.</p>}
            {filtrados.slice(pagina*30,pagina*30+30).map(l=><Button key={l.id} variant="ghost" draggable={vinculados.has(l.id)} title={vinculados.has(l.id)?"Arraste para outro endereço para mover":"Selecione o endereço"} className={`h-auto w-full justify-start whitespace-normal rounded-none px-3 py-3 text-left ${selecionado===l.id?"bg-accent":""}`} onDragStart={e=>{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",l.id);}} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect="move";}} onDrop={e=>{e.preventDefault();const origem=e.dataTransfer.getData("text/plain");if(origem&&origem!==l.id)setMovimento({origem,destino:l.id});}} onClick={()=>setSelecionado(l.id)}><MapPin className="mr-2 h-4 w-4 shrink-0"/><span className="min-w-0"><span className="block text-xs sm:text-sm">{codigoLocalizacao(l)} · {STATUS_ARMAZENAGEM.find(s=>s.id===statusPosicao(l,vinculados.has(l.id)))?.nome}</span><span className="block truncate text-xs text-muted-foreground">{vinculos.filter(v=>v.localizacao_id===l.id).map(v=>`${v.produtos?.nome} (${v.quantidade??"sem quantidade"})`).join(", ")||"Sem produtos"}</span></span></Button>)}
            {filtrados.length>30&&<div className="flex items-center justify-between p-2"><Button size="sm" variant="ghost" disabled={pagina===0} onClick={()=>setPagina(p=>p-1)}>Anterior</Button><span className="text-xs">{pagina+1} / {Math.ceil(filtrados.length/30)}</span><Button size="sm" variant="ghost" disabled={(pagina+1)*30>=filtrados.length} onClick={()=>setPagina(p=>p+1)}>Próxima</Button></div>}
          </div>}
        </div>
        <aside className="min-w-0 space-y-4 rounded-xl border bg-card p-3.5 shadow-sm sm:p-4 xl:ml-0">
          <h3 className="flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-primary"/>Endereço do produto</h3>
          {local?<><EnderecoDigitalTwinPanel local={local} vinculos={vinculos} estabelecimentoId={estabelecimentoId||""} usuarioId={usuarioId||""} onAtualizar={carregarLocais}/>{setor&&ajusteSelecionado&&!posicaoNoChao(setor,local)&&<LongarinasModuloPanel local={local} config={setor} ajuste={ajusteSelecionado} salvando={salvando} onPrevia={setPreviaLongarina} onSalvar={salvarLongarina}/>}<div className="grid grid-cols-2 gap-3 text-sm">{[["Setor",setor.nome],["Rua",local.rua],["Módulo",local.modulo],["Nível",local.nivel],["Posição",local.posicao]].map(([titulo,valor])=><div key={titulo} className="min-w-0"><p className="text-xs text-muted-foreground">{titulo}</p><p className="break-words font-medium">{valor}</p></div>)}</div>
            <div className="space-y-2 border-t pt-3"><h4 className="text-sm font-medium">Produtos neste endereço</h4>{vinculos.filter(v=>v.localizacao_id===local.id).map(v=><div key={v.id} className="flex items-center gap-2"><FotoProdutoRelacao produto={v.produtos}/><div className="min-w-0 flex-1 text-sm"><p className="break-words">{v.produtos?.nome||"Produto indisponível"}</p><p className="text-xs text-muted-foreground">{v.produtos?.codigo}</p></div><Button size="icon" variant="ghost" aria-label={`Remover ${v.produtos?.nome||"produto"}`} title="Remover vínculo" onClick={()=>setExcluir({tipo:"vinculo",id:v.id,nome:v.produtos?.nome||"Produto"})}><Trash2 className="h-4 w-4"/></Button></div>)}{!vinculados.has(local.id)&&<p className="text-sm text-muted-foreground">Sem produtos vinculados.</p>}</div>
            <div className="space-y-2 border-t pt-3"><Label htmlFor="buscar-produto-loc">Vincular produto</Label><Input id="buscar-produto-loc" value={produtoBusca} onChange={e=>setProdutoBusca(e.target.value)} placeholder="Nome ou código do produto"/><Select value={produtoId} onValueChange={setProdutoId}><SelectTrigger aria-label="Produto para vincular" className="min-w-0"><SelectValue placeholder="Selecionar produto"/></SelectTrigger><SelectContent className="max-w-[calc(100vw-2rem)]">{produtos.filter(p=>!vinculos.some(v=>v.localizacao_id===local.id&&v.produto_id===p.id)).map(p=><SelectItem key={p.id} value={p.id}><span className="block max-w-64 truncate">{p.nome} {p.codigo?`· ${p.codigo}`:""}</span></SelectItem>)}</SelectContent></Select><div className="space-y-1"><Label htmlFor="quantidade-produto-loc">Quantidade obrigatória</Label><Input id="quantidade-produto-loc" type="number" min={0} step="any" required value={quantidadeProduto} onChange={e=>setQuantidadeProduto(e.target.value)} placeholder="Maior que zero"/></div><Button className="w-full" size="sm" disabled={!produtoId||salvando||quantidadeLancamentoValida(quantidadeProduto)===null} onClick={vincularProduto}><Plus className="mr-2 h-4 w-4"/>Vincular</Button></div>
          </>:<div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-muted/25 px-4 py-7 text-center"><span className="rounded-full bg-primary/10 p-2.5 text-primary"><MapPin className="h-5 w-5"/></span><p className="text-sm font-medium">Selecione uma posição</p><p className="max-w-60 text-xs leading-relaxed text-muted-foreground">Toque em um endereço no mapa ou na lista para ver e vincular produtos.</p></div>}
        </aside>
      </div>
    </>}
    <Dialog open={dialogo} onOpenChange={aberto=>{if(!salvando)setDialogo(aberto);}}><DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-3xl gap-4 overflow-y-auto overflow-x-hidden rounded-xl p-4 sm:w-[calc(100%-2rem)] sm:p-6"><DialogHeader className="pr-8"><DialogTitle>{editando?"Editar setor":"Criação rápida de localizações"}</DialogTitle></DialogHeader>
      <div className="space-y-4"><div className="space-y-1"><Label htmlFor="nome-setor">Setor</Label><Input id="nome-setor" value={form.nome} maxLength={80} onChange={e=>setForm(f=>({...f,nome:e.target.value}))} placeholder="Ex.: Expedição A"/></div>
        <div className="space-y-2"><Label>Tipo de armazenamento</Label><div className="grid grid-cols-2 gap-2">{([["porta_paletes","Porta-paletes"],["chao","Chão, sem porta-paletes"]] as const).map(([tipo,nome])=><Button key={tipo} type="button" disabled={editando} variant={(form.tipo_armazenagem??"porta_paletes")===tipo?"secondary":"outline"} aria-pressed={(form.tipo_armazenagem??"porta_paletes")===tipo} className="h-auto whitespace-normal py-2.5" onClick={()=>setForm(f=>({...f,tipo_armazenagem:tipo,niveis:tipo==="chao"?1:Math.max(f.niveis,1)}))}>{nome}</Button>)}</div>{editando&&<p className="text-xs text-muted-foreground">O tipo fica bloqueado para preservar os endereços e produtos já vinculados.</p>}</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{LAYOUTS_ESTOQUE.map(l=><Button key={l.id} variant={form.layout===l.id?"secondary":"outline"} aria-pressed={form.layout===l.id} className="h-auto flex-col gap-2 py-3" onClick={()=>setForm(f=>({...f,layout:l.id}))}><svg viewBox="0 0 100 44" className="!h-10 !w-24 shrink-0" aria-hidden="true"><path d="M50 2V42" className="stroke-muted-foreground" strokeDasharray="2 3"/>{[0,1,2].flatMap(i=>[-1,1].map(lado=><rect key={`${i}-${lado}`} x={lado===-1?15:62} y={5+i*12} width="24" height="6" rx="1" className="fill-primary" transform={l.id==="escama"||l.id==="hibrido"&&i>0?`rotate(${lado*30} ${lado===-1?27:74} ${8+i*12})`:undefined}/>))}</svg>{l.nome}</Button>)}</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([["ruas","Ruas",20],["modulos",setorNoChao(form)?"Áreas por rua":"Módulos por rua",30],["niveis","Níveis por módulo",10],["posicoes",setorNoChao(form)?"Posições por área":"Posições por nível",10]] as const).filter(([campo])=>!(setorNoChao(form)&&campo==="niveis")).map(([campo,titulo,max])=><div key={campo} className="space-y-1"><Label htmlFor={campo} className="text-xs">{titulo}</Label><Input id={campo} type="number" min={1} max={max} step={1} disabled={editando} value={form[campo]} onChange={e=>setForm(f=>({...f,[campo]:Number(e.target.value)}))}/></div>)}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{([["largura_modulo_cm",setorNoChao(form)?"Largura da área (cm)":"Largura do porta-paletes (cm)"],["profundidade_modulo_cm",setorNoChao(form)?"Profundidade da área (cm)":"Profundidade do porta-paletes (cm)"]] as const).map(([campo,titulo])=><div key={campo} className="min-w-0 space-y-1"><Label htmlFor={campo} className="text-xs">{titulo}</Label><Input id={campo} type="number" min={1} max={2000} step="any" value={form[campo]??""} onChange={e=>setForm(f=>({...f,[campo]:Number(e.target.value)}))}/></div>)}</div>
        {setorNoChao(form)&&<div className="space-y-1"><Label htmlFor="altura_util_cm">Altura máxima da pilha (cm)</Label><Input id="altura_util_cm" type="number" min={1} max={2000} step="any" value={form.altura_util_cm??300} onChange={e=>setForm(f=>({...f,altura_util_cm:Number(e.target.value)}))}/></div>}
        {preview.length>0&&<><LocalizacoesCanvas3D config={form} locais={preview} vinculados={new Set()} compacto/><p className="text-sm font-medium">{preview.length.toLocaleString("pt-BR")} endereços · {form.ruas} ruas × {form.modulos} módulos × {form.niveis} níveis × {form.posicoes} posições</p></>}
        {form.nome&&validarSetor(form)&&<p className="text-sm text-destructive">{validarSetor(form)}</p>}
      </div><DialogFooter className="grid grid-cols-2 gap-2 sm:flex"><Button variant="outline" disabled={salvando} onClick={()=>setDialogo(false)}>Cancelar</Button><Button disabled={salvando||!!validarSetor(form)} onClick={salvarSetor}>{salvando&&<Loader2 className="mr-2 h-4 w-4 animate-spin"/>}{editando?"Salvar":"Criar endereços"}</Button></DialogFooter>
    </DialogContent></Dialog>
    <MovimentacaoLocalizacaoDialog aberto={!!movimento} onAbertoChange={aberto=>{if(!aberto)setMovimento(null);}} locais={locais} vinculos={vinculos} origemInicial={movimento?.origem} destinoInicial={movimento?.destino} salvando={salvando} onConfirmar={moverProdutos}/>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={aberto=>{if(!aberto&&!salvando)setExcluir(null);}} onConfirm={confirmarExclusao} itemName={excluir?.nome} isLoading={salvando} description={excluir?.tipo==="setor"?`Excluir o setor “${excluir.nome}”, seus endereços e vínculos de produtos? Os produtos e seus saldos não serão excluídos.`:undefined}/>
  </div>;
}
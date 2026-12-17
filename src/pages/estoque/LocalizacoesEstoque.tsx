import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Boxes, ChevronDown, Plus, Wand2, Pencil, Trash2, MapPin, Loader2, Box, ArrowRightLeft, LayoutGrid, PackageSearch, QrCode, SquareDashedMousePointer, PackagePlus, PackageCheck, Route, Maximize2, Minimize2, Palette, X } from "lucide-react";
import { BARRA, BARRA_TOQUE, CAMADA, Grupo, laterais, painel, useAreaLarga } from "@/components/estoque/PainelFlutuante";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useContextoInterno } from "@/lib/estoque/contexto";
import { codigoLocalizacao, nivelExibido, posicaoExibida, enderecoExibido, numeroRua, expansaoSetor, gerarEnderecos, setorNoChao, validarSetor, LAYOUTS_ESTOQUE, type ConfigSetor, type SetorEstoque, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import LocalizacoesCanvas3D, { LegendaGalpao } from "@/components/estoque/LocalizacoesCanvas3D";
import { EditorVisualSetor } from "@/components/estoque/EditorVisualSetor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { falhaConexaoLocalizacoes, salvarEAtualizarLocalizacoes } from "@/lib/estoque/salvarLocalizacoes";

import { elementosOcupados, alteracaoAtingeOcupados, AVISO_ELEMENTO_OCUPADO } from "@/lib/estoque/protecaoArmazenamento";
type Vinculo = VinculoWMS;
import { EnderecoDigitalTwinPanel, ResumoEnderecoWMS, type VinculoWMS } from "@/components/estoque/EnderecoDigitalTwinPanel";
import { quantidadeLancamentoValida, statusPosicao, STATUS_ARMAZENAGEM, type PosicaoWMS } from "@/lib/estoque/digitalTwin";
import { imagensProdutoWMS, type ProdutoWMS } from "@/lib/estoque/referenciasProdutos";
import { comAjusteLongarina, comNiveisExibidos, obterAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { MovimentacaoLocalizacaoDialog } from "@/components/estoque/MovimentacaoLocalizacaoDialog";
import { useAvisoSeparacao } from "@/hooks/useAvisoSeparacao";
import { useSearchParams } from "react-router-dom";
import { LocalizarProdutoPainel, type PedidoLocalizado } from "@/components/estoque/LocalizarProdutoPainel";
import { PickingPainel, type TrajetoPicking } from "@/components/estoque/PickingPainel";
import { VagasSeparacaoPainel } from "@/components/estoque/VagasSeparacaoPainel";
import { LeituraEnderecoPainel } from "@/components/estoque/LeituraEnderecoPainel";
import { ProdutosSemEnderecoPainel } from "@/components/estoque/ProdutosSemEnderecoPainel";
import { ContagemAreaPainel } from "@/components/estoque/ContagemAreaPainel";
import { juntarContagem } from "@/lib/estoque/contagemArea";
import { alternarSelecao, origensParaMover } from "@/lib/estoque/selecaoPosicoes";
import { pesquisasParaLimpar, type TipoPesquisaLocalizacoes } from "@/lib/estoque/pesquisasLocalizacoes";
import { EtiquetasEnderecoPainel } from "@/components/estoque/EtiquetasEnderecoPainel";
import type { ProdutoProcurado } from "@/lib/estoque/localizarProduto";
import { ESCOPOS_LEITURA, ampliarAlvo, codificarLeitura, decodificarLeitura, enderecosDoAlvo, escopoDoAlvo, type EscopoLeitura } from "@/lib/estoque/leituraEndereco";
import type { ParametrosItens, ParametrosMovimentacao } from "@/lib/estoque/movimentacaoLocalizacoes";
import { chaveVagaChao, ehChaoTemporario, ehVagaChao, modulosAtivos, modulosRemovidos, vagasChaoPlanta, vagasRemovidas } from "@/lib/estoque/localizacoes";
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
  // Each sector belongs to a company unit: administrators see every sector, the others only their unit's.
  const [unidades,setUnidades]=useState<{id:string;nome:string}[]>([]);const [verTodos,setVerTodos]=useState(false);const [minhaUnidade,setMinhaUnidade]=useState<string|null>(null);const [depositos,setDepositos]=useState<{id:string;nome:string;unidade_id:string;ativo:boolean}[]>([]);
  useEffect(()=>{if(!estabelecimentoId)return;let vivo=true;(supabase as any).from("estoque_depositos").select("id,nome,unidade_id,ativo").eq("estabelecimento_id",estabelecimentoId).order("nome").limit(1000).then(({data}:any)=>{if(vivo)setDepositos(data??[]);});return()=>{vivo=false;};},[estabelecimentoId]);
  const nomeDeposito=(id?:string|null)=>depositos.find(d=>d.id===id)?.nome??"";
  useEffect(()=>{if(!estabelecimentoId)return;let ativo=true;(async()=>{
    const [u,t,m]=await Promise.all([supabase.from("unidades").select("id,nome").eq("estabelecimento_id",estabelecimentoId).order("nome").limit(500),(supabase as any).rpc("estoque_ve_todos_setores"),supabase.rpc("get_minha_unidade_id")]);
    if(!ativo)return;setUnidades((u.data??[]) as {id:string;nome:string}[]);setVerTodos(t.data===true);setMinhaUnidade((m.data as string|null)??null);
  })();return()=>{ativo=false;};},[estabelecimentoId]);
  const nomeUnidade=(id?:string|null)=>unidades.find(u=>u.id===id)?.nome??"";
  const [setores,setSetores]=useState<SetorEstoque[]>([]);const [setorId,setSetorId]=useState("");
  const [locais,setLocais]=useState<PosicaoWMS[]>([]);const [vinculos,setVinculos]=useState<Vinculo[]>([]);
  const [longarinas,setLongarinas]=useState<AjusteLongarina[]>([]);const [previaLongarina,setPreviaLongarina]=useState<AjusteLongarina|null>(null);
  const [previasLongarinas,setPreviasLongarinas]=useState<AjusteLongarina[]>([]);
  const [selecionado,setSelecionado]=useState("");const [busca,setBusca]=useState("");const [modo,setModo]=useState("3d");const [pagina,setPagina]=useState(0);
  const [carregando,setCarregando]=useState(true);const [falha,setFalha]=useState("");const [salvando,setSalvando]=useState(false);
  const [dialogo,setDialogo]=useState(false);const [editando,setEditando]=useState(false);const [form,setForm]=useState<ConfigSetor>(inicial);
  const [excluir,setExcluir]=useState<{tipo:"setor"|"vinculo";id:string;nome:string}|null>(null);
  const [produtoBusca,setProdutoBusca]=useState("");const [produtos,setProdutos]=useState<Produto[]>([]);const [produtoId,setProdutoId]=useState("");
  const [quantidadeProduto,setQuantidadeProduto]=useState("");
  const [movimento,setMovimento]=useState<{origem:string;destino:string}|null>(null);
  // Moving products is explicit: it only starts from the Mover produto button of the selected address.
  const [movendoDe,setMovendoDe]=useState("");const [confirmarNovo,setConfirmarNovo]=useState(false);const [confirmar,setConfirmar]=useState<"editar"|"salvar"|null>(null);
  const area=useRef<HTMLDivElement>(null);const largo=useAreaLarga(area);
  const [maximizado,setMaximizado]=useState(false);const [painelAberto,setPainelAberto]=useState(()=>window.innerWidth>=1180);
  const [abertos,setAbertos]=useState<string[]>(["Localizar produto","Endereços"]);
  const [destacados,setDestacados]=useState<Set<string>>(()=>new Set());const selecaoPendente=useRef("");const [produtosLocalizados,setProdutosLocalizados]=useState<ProdutoProcurado[]>([]);const [pedidoLocalizado,setPedidoLocalizado]=useState<PedidoLocalizado|null>(null);
  // The label that was read lives in the address bar, so a phone camera opening the label link lands on its content.
  const [parametros,setParametros]=useSearchParams();const [camera,setCamera]=useState(false);
  const [contagemAtiva,setContagemAtiva]=useState(false);const [somarContagem,setSomarContagem]=useState(false);const [contados,setContados]=useState<string[]|null>(null);
  // Positions picked with Ctrl/⌘ + click, to move the content of all of them to one destination.
  const [multiplos,setMultiplos]=useState<string[]>([]);const [movendoVarios,setMovendoVarios]=useState(false);const [destinoVarios,setDestinoVarios]=useState("");const [destinoDigitado,setDestinoDigitado]=useState("");
  const [versaoPesquisa,setVersaoPesquisa]=useState(0);
  const [versaoLeitura,setVersaoLeitura]=useState(0);
  // Picking: the stops and slots of the open sector are painted and the walk is drawn on the map.
  const [picking,setPicking]=useState<TrajetoPicking|null>(null);const [versaoPicking,setVersaoPicking]=useState(0);const [vagasOcupadas,setVagasOcupadas]=useState(0);
  const limparPesquisas=useCallback((proxima:TipoPesquisaLocalizacoes|null=null)=>{
    const limpar=pesquisasParaLimpar(proxima);
    if(limpar.includes("endereco")){setBusca("");setPagina(0);}
    if(limpar.includes("produto")){setProdutosLocalizados([]);setPedidoLocalizado(null);setDestacados(new Set());setVersaoPesquisa(v=>v+1);}
    if(limpar.includes("picking")){setPicking(null);setVersaoPicking(v=>v+1);}
    if(limpar.includes("contagem")){setContados(null);setContagemAtiva(false);setSomarContagem(false);}
    if(limpar.includes("leitura")){setCamera(false);setVersaoLeitura(v=>v+1);setParametros(p=>{if(!p.has("ler")&&!p.has("escopo"))return p;const n=new URLSearchParams(p);n.delete("ler");n.delete("escopo");return n;},{replace:true});}
    setSelecionado("");selecaoPendente.current="";setMultiplos([]);setMovendoVarios(false);
  },[setParametros]);
  const textoLido=parametros.get("ler")||"";const alvoLido=useMemo(()=>decodificarLeitura(textoLido),[textoLido]);
  const escopoLido=ESCOPOS_LEITURA.find(e=>e.id===parametros.get("escopo"))?.id??null;
  const lerEtiqueta=useCallback((texto:string)=>{const alvo=decodificarLeitura(texto);if(!alvo)return false;limparPesquisas("leitura");setParametros(p=>{const n=new URLSearchParams(p);n.set("ler",codificarLeitura(alvo));n.delete("escopo");return n;},{replace:true});return true;},[setParametros,limparPesquisas]);
  const encerrarLeitura=useCallback(()=>setParametros(p=>{const n=new URLSearchParams(p);n.delete("ler");n.delete("escopo");return n;},{replace:true}),[setParametros]);
  const mudarEscopo=useCallback((escopo:EscopoLeitura)=>setParametros(p=>{const n=new URLSearchParams(p);n.set("escopo",escopo);return n;},{replace:true}),[setParametros]);
  const destacar=useCallback((ids:string[])=>setDestacados(atual=>atual.size===ids.length&&ids.every(id=>atual.has(id))?atual:new Set(ids)),[]);
  const abrirLocalizado=useCallback((setorDestino:string,id:string)=>{if(setorDestino===setorId)setSelecionado(id);else{selecaoPendente.current=id;setSetorId(setorDestino);}},[setorId]);
  const alternarGrupo=(nome:string)=>setAbertos(a=>a.includes(nome)?a.filter(n=>n!==nome):[...a,nome]);
  useEffect(()=>{if(!maximizado)return;const esc=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!document.querySelector('[role="dialog"],[role="alertdialog"],[role="listbox"]'))setMaximizado(false);};window.addEventListener("keydown",esc);return()=>window.removeEventListener("keydown",esc);},[maximizado]);
  const setor=setores.find(s=>s.id===setorId);
  // The warehouse filter narrows the sector list; a warehouse without sectors still shows, so its first sector can be drawn.
  const [depositoId,setDepositoId]=useState("");const depositosAtivos=depositos.filter(d=>(d.ativo||d.id===depositoId)&&(!minhaUnidade||d.unidade_id===minhaUnidade));const depositoAtual=depositos.find(d=>d.id===depositoId);
  const setoresVisiveis=depositoId?setores.filter(s=>s.deposito_id===depositoId):setores;
  const escolherDeposito=(valor:string)=>{const id=valor==="todos"?"":valor;setDepositoId(id);const lista=id?setores.filter(s=>s.deposito_id===id):setores;if(!lista.some(s=>s.id===setorId))setSetorId(lista[0]?.id||"");};
  const depositoDoSetor=setor?(setor.deposito_id??null):undefined;
  useEffect(()=>{if(depositoId&&depositoDoSetor!==undefined&&depositoDoSetor!==depositoId)setDepositoId("");},[depositoDoSetor,depositoId]);
  const local=locais.find(l=>l.id===selecionado);
  const longarinasCena=useMemo(()=>previasLongarinas.reduce(comAjusteLongarina,previaLongarina?comAjusteLongarina(longarinas,previaLongarina):longarinas),[longarinas,previaLongarina,previasLongarinas]);
  useEffect(()=>{if(!dialogo)setPreviasLongarinas([]);},[dialogo]);
  // Levels are numbered again on every beam change (remove, add, move), so the codes shown never keep a gap.
  useEffect(()=>{if(dialogo&&editando)setForm(f=>comNiveisExibidos(f,longarinasCena));},[dialogo,editando,longarinasCena,form]);
  async function carregarSetores(preferido?:string) {
    if(!estabelecimentoId)return;
    const dados=await lerCompleto<SetorEstoque>((a,b)=>supabase.from("estoque_setores").select("*").eq("estabelecimento_id",estabelecimentoId).order("nome").order("id").range(a,b).returns<SetorEstoque[]>());
    // With no sector chosen yet, the screen opens on a sector of the unit the user selected in the main menu.
    const {data:unidadeEscolhida}=await supabase.rpc("get_minha_unidade_id");
    setSetores(dados);setSetorId(atual=>dados.some(s=>s.id===(preferido||atual))?(preferido||atual):((dados.find(s=>s.unidade_id&&s.unidade_id===unidadeEscolhida)??dados[0])?.id||""));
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
  useEffect(()=>{setSelecionado("");setBusca("");setPagina(0);setFalha("");setPreviaLongarina(null);setCarregando(true);carregarLocais().then(()=>{if(selecaoPendente.current){setSelecionado(selecaoPendente.current);selecaoPendente.current="";}}).catch(e=>setFalha(erroTexto(e))).finally(()=>setCarregando(false));},[setorId,estabelecimentoId]);
  useEffect(()=>setPreviaLongarina(null),[selecionado]);
  useEffect(()=>{if(!selecionado||dialogo)setMovendoDe("");},[selecionado,dialogo]);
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
  const setorLido=!!alvoLido&&setores.some(s=>s.id===alvoLido.setorId);
  useEffect(()=>{if(!alvoLido)return;limparPesquisas("leitura");setPainelAberto(true);setAbertos(a=>a.includes("Leitura por QR code")?a:["Leitura por QR code",...a]);if(setorLido)setSetorId(alvoLido.setorId);},[textoLido,setorLido,limparPesquisas]);
  const leituraPronta=!!alvoLido&&setorLido&&setorId===alvoLido.setorId&&!carregando;
  // Stock count by area: addresses inside the rectangles dragged over the map of the open sector.
  useEffect(()=>{setContados(null);setContagemAtiva(false);setMultiplos([]);setMovendoVarios(false);setDestinoVarios("");},[setorId]);
  const contarArea=useCallback((ids:string[],comShift:boolean)=>setContados(atual=>juntarContagem(atual??[],ids,somarContagem||comShift)),[somarContagem]);
  const produtosFoco=useMemo(()=>multiplos.length||contados||alvoLido&&leituraPronta||!produtosLocalizados.length?undefined:new Set(produtosLocalizados.map(p=>p.id)),[multiplos.length,contados,alvoLido,leituraPronta,produtosLocalizados]);
  const pintados=useMemo(()=>multiplos.length?new Set(multiplos):contados?new Set(contados):alvoLido&&leituraPronta?new Set(enderecosDoAlvo(ampliarAlvo(alvoLido,escopoLido??escopoDoAlvo(alvoLido),setor),locais,setor).map(l=>l.id)):picking?.ids.length?new Set(picking.ids):destacados,[alvoLido,leituraPronta,escopoLido,locais,destacados,contados,multiplos,picking]);
  const filtrados=useMemo(()=>{
    const termo=busca.toLocaleLowerCase("pt-BR").trim();return locais.filter(l=>!termo||codigoLocalizacao(l,setor).toLowerCase().includes(termo)||(e=>`rua ${setor&&setorNoChao(setor)?e.linha:numeroRua(setor,e.linha)} linha ${e.linha} módulo ${e.modulo} nível ${l.nivel} posição ${posicaoExibida(setor,l.rua,l.modulo,l.posicao)} chão temporário`)(enderecoExibido(setor,l.rua,l.modulo)).includes(termo)||vinculos.some(v=>v.localizacao_id===l.id&&`${v.produtos?.nome} ${v.produtos?.codigo}`.toLocaleLowerCase("pt-BR").includes(termo))).map(l=>({l,codigo:codigoLocalizacao(l,setor)})).sort((a,b)=>Number(ehChaoTemporario(a.l))-Number(ehChaoTemporario(b.l))||Number(ehVagaChao(a.l))-Number(ehVagaChao(b.l))||a.codigo.localeCompare(b.codigo,"pt-BR",{numeric:true})).map(x=>x.l);
  },[busca,locais,vinculos,setor]);
  const preview=useMemo(()=>validarSetor(form)?[]:gerarEnderecos(form).map((l,i)=>({...l,id:`prev-${i}`,setor_id:"preview"})),[form]);
  /** Deletes the empty addresses of racks and floor slots the user removed from the plan; the database refuses any with material. */
  async function excluirRemovidas(id:string){
    const modulos=modulosRemovidos(form),vagas=vagasRemovidas(form);if(!modulos.length&&!vagas.length)return;
    const {error}=await supabase.rpc("estoque_excluir_posicoes",{p_setor:id,p_modulos:modulos,p_vagas:vagas});if(error)throw error;
  }
  async function criarVagasDesenhadas(id:string){
    const posicoes=vagasChaoPlanta(form);if(!posicoes.length)return;
    const {error}=await supabase.rpc("estoque_criar_vagas_chao",{p_setor:id,p_posicoes:posicoes});if(error)throw error;
  }
  async function salvarSetor() {
    const erro=validarSetor(form);if(erro){toast.error(erro);return;}if(!usuarioId||!estabelecimentoId){toast.error("Usuário interno não identificado.");return;}
    if(editando&&setor&&alteracaoAtingeOcupados(setor,form,elementosOcupados(locais,vinculados))){toast.error(AVISO_ELEMENTO_OCUPADO);return;}
    if(editando&&previasLongarinas.some(a=>elementosOcupados(locais,vinculados).has(`${a.rua}:${a.modulo}`))){toast.error(AVISO_ELEMENTO_OCUPADO);return;}
    const ocupadosAgora=elementosOcupados(locais,vinculados);
    if(editando&&[...modulosRemovidos(form),...vagasRemovidas(form).map(chaveVagaChao)].some(k=>ocupadosAgora.has(k))){toast.error("Posição com material: mova ou retire os produtos antes de excluir.");return;}
    // A rack put back in a removed place has no addresses yet: the expansion call recreates the missing ones.
    const faltamEnderecos=editando&&modulosAtivos(form).some(m=>!locais.some(l=>!ehVagaChao(l)&&l.rua===m.rua&&l.modulo===m.modulo));
    const expansao=editando&&setor?expansaoSetor(setor,form)??(faltamEnderecos?{ruas:form.ruas,modulos:form.modulos,niveis:setorNoChao(form)?1:form.niveis,posicoes:form.posicoes}:null):null;
    const novos=expansao?expansao.ruas*expansao.modulos*expansao.niveis*expansao.posicoes-(setor?.ruas??0)*(setor?.modulos??0)*(setor?.niveis??0)*(setor?.posicoes??0):0;
    setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{
        if(editando){
          // The plan is saved first so the expansion skips the racks removed from it.
          const {error}=await supabase.from("estoque_setores").update({...(verTodos?{unidade_id:form.unidade_id??null}:{}),deposito_id:form.deposito_id??null,nome:form.nome.trim(),layout:form.layout,largura_modulo_cm:form.largura_modulo_cm,profundidade_modulo_cm:form.profundidade_modulo_cm,altura_util_cm:form.altura_util_cm,planta_modulos:comNiveisExibidos(form,longarinasCena).planta_modulos??{}}).eq("id",setorId);if(error)throw error;
          if(expansao){const {error:e1}=await supabase.rpc("estoque_expandir_setor",{p_setor:setorId,p_ruas:expansao.ruas,p_modulos:expansao.modulos,p_niveis:expansao.niveis,p_posicoes:expansao.posicoes});if(e1)throw e1;}
          await excluirRemovidas(setorId);await criarVagasDesenhadas(setorId);
          if(previasLongarinas.length){const {error:erroLongarinas}=await supabase.from("estoque_longarinas_config").upsert(previasLongarinas.map(a=>({estabelecimento_id:estabelecimentoId,setor_id:setorId,rua:a.rua,modulo:a.modulo,nivel:a.nivel,altura_cm:a.altura_cm,removida:a.removida,updated_at:new Date().toISOString()})),{onConflict:"setor_id,rua,modulo,nivel"});if(erroLongarinas)throw erroLongarinas;}
          return setorId;}
        const {data,error}=await supabase.rpc("estoque_criar_setor_planta",{p_nome:form.nome,p_layout:form.layout,p_ruas:form.ruas,p_modulos:form.modulos,p_niveis:form.niveis,p_posicoes:form.posicoes,p_tipo:form.tipo_armazenagem??"porta_paletes",p_largura:form.largura_modulo_cm??250,p_profundidade:form.profundidade_modulo_cm??120,p_altura:form.altura_util_cm??300,p_planta:form.planta_modulos??{}});if(error)throw error;if(verTodos&&form.unidade_id&&form.unidade_id!==minhaUnidade){const {error:erroUnidade}=await supabase.from("estoque_setores").update({unidade_id:form.unidade_id} as any).eq("id",data);if(erroUnidade)throw erroUnidade;}if(form.deposito_id){const {error:erroDeposito}=await supabase.from("estoque_setores").update({deposito_id:form.deposito_id} as any).eq("id",data);if(erroDeposito)throw erroDeposito;}await excluirRemovidas(data);await criarVagasDesenhadas(data);return data;
      },async id=>{await carregarSetores(id);if(editando)await carregarLocais();});
      setDialogo(false);
      if(retorno.erroAtualizacao){setFalha("O setor foi salvo, mas não foi possível atualizar a lista. Clique em Tentar novamente; não é necessário criar os endereços de novo.");toast.warning("Setor salvo. A lista ainda não foi atualizada.");}
      else {setFalha("");toast.success(editando?(novos?`Setor atualizado: ${novos} novos endereços.`:"Setor atualizado. Endereços e produtos preservados."):`${preview.length} endereços criados.`);}
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"Conexão interrompida: salvamento não confirmado. Dados mantidos; confira a lista antes de tentar novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  async function tentarCarregarNovamente(){
    setCarregando(true);
    try{await carregarSetores();await carregarLocais();setFalha("");}catch(e){setFalha(erroTexto(e));}finally{setCarregando(false);}
  }
  async function moverProdutos(parametros:ParametrosMovimentacao|ParametrosItens){
    setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}="p_itens" in parametros?await supabase.rpc("estoque_mover_itens",parametros):await supabase.rpc("estoque_mover_produtos",parametros);if(error)throw error;},()=>carregarLocais());
      setMovimento(null);setMovendoDe("");setSelecionado(parametros.p_destino);
      if(retorno.erroAtualizacao)toast.warning("Movimentação concluída. Atualize a lista para conferir.");else toast.success("Produtos movidos sem alterar o estoque total.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Atualize a lista antes de tentar mover novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  /** Moves everything stored in the selected positions to one address, one position at a time; stops at the first refusal and says how far it got. */
  async function moverVarios(){
    const destino=destinoVarios,origens=origensParaMover(multiplos,vinculados,destino);
    setDestinoVarios("");if(!destino||!origens.length)return;
    setSalvando(true);let movidas=0,erro:unknown=null;
    try{for(const origem of origens){const {error}=await supabase.rpc("estoque_mover_produtos",{p_origem:origem,p_destino:destino,p_produto:null,p_quantidade:null});if(error)throw error;movidas++;}}
    catch(e){erro=e;}
    try{await carregarLocais();}catch{toast.warning("Atualize a lista para conferir a movimentação.");}
    setSalvando(false);
    if(erro){setMultiplos(origens.slice(movidas));toast.error(`${movidas} de ${origens.length} posições foram movidas. A seguinte foi recusada: ${falhaConexaoLocalizacoes(erro)?"a conexão foi interrompida":erroTexto(erro)}`);return;}
    setMultiplos([]);setMovendoVarios(false);setSelecionado(destino);
    toast.success(`Conteúdo de ${movidas} ${movidas===1?"posição movido":"posições movido"} sem alterar o estoque total.`);
  }
  const [semEndereco,setSemEndereco]=useState<number|undefined>(undefined);
  /** Allocates several products without address into the selected address in one write, so either all of them get it or none. */
  async function alocarProdutos(itens:{produto_id:string;quantidade:number}[]){
    if(!local||!estabelecimentoId||!itens.length)return false;
    setSalvando(true);
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}=await supabase.from("estoque_produto_localizacoes").upsert(itens.map(i=>({estabelecimento_id:estabelecimentoId,localizacao_id:local.id,produto_id:i.produto_id,quantidade:i.quantidade})),{onConflict:"localizacao_id,produto_id"});if(error)throw error;},()=>carregarLocais());
      if(retorno.erroAtualizacao)toast.warning("Produtos alocados. A lista ainda não foi atualizada.");else toast.success(`${itens.length} ${itens.length===1?"produto alocado":"produtos alocados"} em ${codigoLocalizacao(local,setor)}.`);
      return true;
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Atualize a lista para conferir antes de tentar novamente.":erroTexto(e));return false;}finally{setSalvando(false);}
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
    if(!excluir)return;
    if(excluir.tipo==="setor"&&vinculos.length){toast.error(AVISO_ELEMENTO_OCUPADO);return;}
    setSalvando(true);
    const alvo=excluir;
    try{
      const retorno=await salvarEAtualizarLocalizacoes(async()=>{const {error}=alvo.tipo==="setor"?await supabase.from("estoque_setores").delete().eq("id",alvo.id):await supabase.from("estoque_produto_localizacoes").delete().eq("id",alvo.id);if(error)throw error;},async()=>{if(alvo.tipo==="setor")await carregarSetores();else await carregarLocais();});
      setExcluir(null);
      if(retorno.erroAtualizacao){setFalha("Exclusão concluída. Não foi possível atualizar a lista; clique em Tentar novamente.");toast.warning("Exclusão concluída. A lista ainda não foi atualizada.");}
      else toast.success("Exclusão concluída.");
    }catch(e){toast.error(falhaConexaoLocalizacoes(e)?"A conexão foi interrompida. Atualize a lista para conferir se a exclusão foi concluída antes de tentar novamente.":erroTexto(e));}finally{setSalvando(false);}
  }
  const produtosDoLocal=local?vinculos.filter(v=>v.localizacao_id===local.id):[];
  const [quadrosFechados,setQuadrosFechados]=useState<string[]>([]);
  // Each properties box closes on its own; closing the last one open clears the selection, so a selected address always shows something.
  const [quadrosOcultos,setQuadrosOcultos]=useState<string[]>([]);
  const fecharQuadro=(q:string)=>{if(quadrosOcultos.length){setQuadrosOcultos([]);setSelecionado("");}else setQuadrosOcultos([q]);};
  const alternarQuadro=(q:string)=>setQuadrosFechados(a=>a.includes(q)?a.filter(x=>x!==q):[...a,q]);
  const origemMovimento=locais.find(l=>l.id===movendoDe);
  // While moving, picking another address chooses the destination instead of changing the selection.
  const escolherEndereco=useCallback((id:string,aditivo=false)=>{
    if(movendoVarios){if(!aditivo)setDestinoVarios(id);return;}
    if(movendoDe){if(id!==movendoDe)setMovimento({origem:movendoDe,destino:id});else setSelecionado(id);return;}
    // With Ctrl/⌘ a click adds or removes one position: in the area count while it is in use, otherwise in the selection to move.
    if(aditivo&&(contagemAtiva||contados)){setContados(a=>alternarSelecao(a??[],id));return;}
    if(aditivo){setMultiplos(a=>alternarSelecao(a.length?a:selecionado&&selecionado!==id?[selecionado]:[],id));setSelecionado("");return;}
    setMultiplos([]);setSelecionado(id);
  },[movendoDe,movendoVarios,contagemAtiva,contados,selecionado]);
  const origensVarios=origensParaMover(multiplos,vinculados);
  // Emptying a picking slot undoes the picking; the user is told before confirming, never blocked.
  const avisoSeparacaoVarios=useAvisoSeparacao(destinoVarios?origensParaMover(multiplos,vinculados,destinoVarios):[],id=>{const l=locais.find(x=>x.id===id);return l?codigoLocalizacao(l,setor).replace("CHÃO · ",""):"selecionada";},!!destinoVarios);
  const escolherDestinoDigitado=()=>{const texto=destinoDigitado.trim().toLowerCase();if(!texto)return;const achado=locais.find(l=>codigoLocalizacao(l,setor).toLowerCase()===texto);if(achado){setDestinoVarios(achado.id);setDestinoDigitado("");}else toast.error("Endereço não encontrado neste setor.");};
  const soltarNoMapa=useMemo(()=>movendoDe?(origem:string,destino:string)=>{if(origem===movendoDe)setMovimento({origem,destino});}:undefined,[movendoDe]);
  const novoSetor=()=>{setPreviasLongarinas([]);setPreviaLongarina(null);setConfirmarNovo(false);setEditando(false);setForm({...inicial,unidade_id:depositoAtual?.unidade_id??minhaUnidade,deposito_id:depositoAtual?.id??null});setDialogo(true);};
  const pedirNovoSetor=()=>{if(editando&&setor&&(previasLongarinas.length>0||JSON.stringify(form)!==JSON.stringify({...inicial,...setor})))setConfirmarNovo(true);else novoSetor();};
  const editor=()=>{setPreviasLongarinas([]);setPreviaLongarina(null);setForm(setor?{...inicial,...setor}:inicial);setEditando(!!setor);setDialogo(true);};
  const botaoMaximizar=<Button type="button" size="sm" variant={maximizado?"secondary":"outline"} className="h-9 gap-1.5 px-2.5" onClick={()=>setMaximizado(v=>!v)}>{maximizado?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}<span className="max-sm:sr-only">{maximizado?"Restaurar":"Maximizar"}</span></Button>;
  const aviso="pointer-events-auto max-w-full self-center rounded-xl border bg-card/95 px-4 py-3 text-sm shadow-lg";
  return <div className={maximizado?"fixed inset-0 z-40 overflow-hidden bg-galpao-fundo":"relative h-full min-h-[560px] overflow-hidden rounded-2xl border bg-galpao-fundo"} aria-label="Localizações 3D" ref={area}>
    {dialogo?<fieldset disabled={salvando} className="contents"><EditorVisualSetor key={editando?"editar":"criar"} onCriarRapidamente={editando?pedirNovoSetor:undefined} form={form} editando={editando} onChange={setForm} locaisSalvos={locais} vinculados={vinculados} longarinas={longarinas} longarinasCena={longarinasCena} salvando={salvando} onPreviaLongarina={ajuste=>setPreviasLongarinas(atuais=>comAjusteLongarina(atuais,ajuste))} onRestaurarLongarinas={setPreviasLongarinas} onCancelar={()=>{setDialogo(false);setPreviaLongarina(null);}} onSalvar={editando?()=>{const erro=validarSetor(form);if(erro){toast.error(erro);return;}setConfirmar("salvar");}:salvarSetor} unidade={<>{verTodos&&unidades.length>0?<Select value={form.unidade_id??undefined} onValueChange={valor=>setForm(f=>({...f,unidade_id:valor,deposito_id:null}))}><SelectTrigger className="h-9 min-w-0 max-sm:flex-1 sm:w-44" aria-label="Unidade do setor"><SelectValue placeholder="Unidade do setor"/></SelectTrigger><SelectContent>{unidades.map(u=><SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select>:nomeUnidade(form.unidade_id)?<span className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground" title="Unidade do setor">Unidade {nomeUnidade(form.unidade_id)}</span>:undefined}{depositos.some(d=>d.unidade_id===form.unidade_id)&&<Select value={form.deposito_id??"nenhum"} onValueChange={valor=>setForm(f=>({...f,deposito_id:valor==="nenhum"?null:valor}))}><SelectTrigger className="h-9 min-w-0 max-sm:flex-1 sm:w-44" aria-label="Depósito do setor"><SelectValue placeholder="Depósito"/></SelectTrigger><SelectContent><SelectItem value="nenhum">Sem depósito</SelectItem>{depositos.filter(d=>d.unidade_id===form.unidade_id&&(d.ativo||d.id===form.deposito_id)).map(d=><SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}</SelectContent></Select>}</>} extras={botaoMaximizar} etiquetas={editando&&setor?<EtiquetasEnderecoPainel config={setor} setorId={setor.id} nomeSetor={setor.nome} locais={locais}/>:undefined} largo={largo}/></fieldset>:<>
    {setor&&!carregando&&!falha&&<LocalizacoesCanvas3D sobreposto recuo={!largo?undefined:{esquerda:painelAberto?296:0,direita:local?328:0}} config={setor} locais={locais} vinculos={vinculos} vinculados={vinculados} longarinas={longarinasCena} selecionado={selecionado} onSelecionar={escolherEndereco} onMover={soltarNoMapa} origemMover={movendoDe||undefined} destacados={pintados} trajeto={multiplos.length||contados||alvoLido&&leituraPronta?undefined:picking?.pontos} produtosFoco={produtosFoco} areaAtiva={contagemAtiva&&!dialogo&&!movendoDe&&!movendoVarios} onArea={contarArea}/>}
    <div className={CAMADA}>
      <div className={largo?BARRA:`${BARRA} ${BARRA_TOQUE}`}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-foreground text-background"><Boxes className="h-4 w-4"/></span>
      {depositosAtivos.length>0&&<Select value={depositoId||"todos"} onValueChange={escolherDeposito}>
        <SelectTrigger className="h-9 min-w-0 rounded-lg max-sm:w-auto max-sm:flex-1 sm:w-48" aria-label="Depósito"><SelectValue placeholder="Depósito"/></SelectTrigger>
        <SelectContent><SelectItem value="todos">Todos os depósitos</SelectItem>{depositosAtivos.map(d=><SelectItem key={d.id} value={d.id}>{d.nome}{!minhaUnidade&&nomeUnidade(d.unidade_id)?` · ${nomeUnidade(d.unidade_id)}`:""}</SelectItem>)}</SelectContent>
      </Select>}
      <Select value={setorId||undefined} onValueChange={setSetorId}>
        <SelectTrigger className="h-9 min-w-0 rounded-lg max-sm:w-auto max-sm:flex-1 sm:w-56" aria-label="Setor"><SelectValue placeholder="Selecione um setor"/></SelectTrigger>
        <SelectContent>{setoresVisiveis.map(s=><SelectItem key={s.id} value={s.id}>{s.nome}{nomeDeposito(s.deposito_id)?` · ${nomeDeposito(s.deposito_id)}`:""}{nomeUnidade(s.unidade_id)?` · ${nomeUnidade(s.unidade_id)}`:verTodos&&unidades.length>0?" · sem unidade":""}</SelectItem>)}</SelectContent>
      </Select>
        {setor&&<><Button size="sm" variant="outline" className="h-9 rounded-lg" title="Editar setor e layout" aria-label="Editar setor e layout" onClick={()=>setConfirmar("editar")}><Pencil className="h-4 w-4 sm:mr-2"/><span className="max-sm:sr-only">Editar</span></Button>
        <Button size="icon" variant="outline" className="h-9 w-9 rounded-lg" title="Excluir setor" aria-label="Excluir setor" disabled={carregando||!!vinculos.length} onClick={()=>setExcluir({tipo:"setor",id:setor.id,nome:setor.nome})}><Trash2 className="h-4 w-4"/></Button></>}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">{setor&&<Button type="button" size="sm" variant="outline" className="h-9 rounded-lg" title="Limpar pesquisas" aria-label="Limpar pesquisas" onClick={()=>limparPesquisas()}><X className="h-4 w-4 sm:mr-2"/><span className="max-sm:sr-only">Limpar pesquisas</span></Button>}{setor&&<Button type="button" size="sm" variant="outline" className="h-9 rounded-lg" title="Ler etiqueta de endereço" aria-label="Ler QR code" onClick={()=>{limparPesquisas("leitura");setPainelAberto(true);setAbertos(a=>a.includes("Leitura por QR code")?a:["Leitura por QR code",...a]);setCamera(true);}}><QrCode className="h-4 w-4 sm:mr-2"/><span className="max-sm:sr-only">Ler QR code</span></Button>}{setor&&!painelAberto&&<Button type="button" size="icon" className="h-9 w-9 rounded-full shadow-md" aria-label="Abrir endereços" title="Abrir endereços" onClick={()=>setPainelAberto(true)}><Plus className="h-4 w-4"/></Button>}{botaoMaximizar}</div>
      </div>
      {local&&!carregando&&!falha&&<div className={`z-20 flex shrink-0 justify-center ${largo?"-mb-2 h-0":""}`}><div role="status" aria-label="Endereço selecionado" aria-live="polite" aria-atomic="true" className="flex h-fit max-w-full items-center gap-1.5 rounded-md border border-primary/30 bg-card/95 px-2.5 py-1 shadow-md backdrop-blur-md">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true"/>
        <p className="truncate text-sm font-semibold leading-tight text-foreground">{codigoLocalizacao(local,setor)}</p>
      </div></div>}
      {falha&&<div role="alert" className={`${aviso} border-destructive text-destructive`}>{falha}<Button variant="outline" size="sm" className="ml-2" disabled={carregando} onClick={tentarCarregarNovamente}>Tentar novamente</Button></div>}
      {!estabelecimentoId&&<p className={aviso}>Aguardando identificação da empresa e do usuário interno.</p>}
      {carregando&&<div className={aviso}><Loader2 className="h-6 w-6 animate-spin"/></div>}
      {!carregando&&!setor&&!falha&&<div className={`${aviso} my-auto flex flex-col items-center gap-3 px-10 py-8 text-center`}><Boxes className="h-12 w-12 text-muted-foreground"/><h2 className="text-lg font-semibold">{depositoAtual?`O depósito ${depositoAtual.nome} ainda não tem setor`:"Nenhum setor cadastrado"}</h2><p className="text-xs text-muted-foreground">{depositoAtual?"Desenhe o primeiro setor deste depósito em poucos passos.":"Desenhe o primeiro setor em poucos passos."}</p><Button size="sm" disabled={!usuarioId} onClick={novoSetor}><Wand2 className="mr-2 h-4 w-4"/>Criar rapidamente</Button></div>}
      {origemMovimento&&<div role="status" className={`${aviso} flex flex-wrap items-center justify-center gap-2 border-primary`}><ArrowRightLeft className="h-4 w-4 shrink-0 text-primary"/><span className="min-w-0">Movendo de <strong>{codigoLocalizacao(origemMovimento,setor)}</strong>: arraste o produto até o novo endereço, clique no destino ou digite.</span><Button size="sm" variant="outline" onClick={()=>setMovimento({origem:movendoDe,destino:""})}>Digitar endereço</Button><Button size="sm" variant="ghost" onClick={()=>setMovendoDe("")}>Cancelar</Button></div>}
      {multiplos.length>0&&!movendoDe&&setor&&<div role="status" className={`${aviso} flex flex-wrap items-center justify-center gap-2 border-primary`}><ArrowRightLeft className="h-4 w-4 shrink-0 text-primary"/>
        {movendoVarios?<><span className="min-w-0">Movendo o conteúdo de <strong>{origensVarios.length}</strong> {origensVarios.length===1?"posição":"posições"}: clique no endereço de destino ou digite.</span><Input aria-label="Endereço de destino" className="h-9 w-48 max-w-full" placeholder="Código do destino" value={destinoDigitado} onChange={e=>setDestinoDigitado(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")escolherDestinoDigitado();}}/><Button size="sm" variant="outline" disabled={!destinoDigitado.trim()} onClick={escolherDestinoDigitado}>Usar endereço</Button><Button size="sm" variant="ghost" onClick={()=>setMovendoVarios(false)}>Cancelar</Button></>
        :<><span className="min-w-0"><strong>{multiplos.length}</strong> {multiplos.length===1?"posição selecionada":"posições selecionadas"} · {origensVarios.length} com produto. Ctrl ou ⌘ + clique inclui ou tira.</span><Button size="sm" disabled={!origensVarios.length||salvando} onClick={()=>setMovendoVarios(true)}>Mover conteúdo</Button><Button size="sm" variant="ghost" onClick={()=>setMultiplos([])}>Limpar seleção</Button></>}
      </div>}
      {setor&&!carregando&&!falha&&<div className={`${laterais(true)} ${!largo?"pb-[5.5rem]":""}`}>
        {painelAberto&&<aside className={`${painel(true,largo?"w-72":"w-[min(18rem,48%)]")} animate-slide-in`} aria-label="Endereços">
          <div className="flex h-14 shrink-0 items-center justify-between gap-1 border-b border-border/60 px-3">
            <div className="flex min-w-0 items-center gap-2"><span className={`${largo?"flex":"hidden"} h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary`}><MapPin className="h-4 w-4"/></span><h3 className={`truncate font-semibold leading-none ${largo?"text-base":"text-xs"}`}>Endereços</h3></div>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Fechar endereços" onClick={()=>setPainelAberto(false)}><X className="h-4 w-4"/></Button>
          </div>
          <div className="shrink-0 p-3 pb-2">
            <Input className="h-8 border-0 bg-muted/60 text-xs shadow-sm" value={busca} onChange={e=>{limparPesquisas("endereco");setBusca(e.target.value);setPagina(0);}} aria-label="Buscar endereço ou produto" placeholder="Buscar endereço ou produto..."/>
          </div>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
            <Grupo nome="Leitura por QR code" icone={QrCode} total={alvoLido&&leituraPronta?pintados.size:undefined} aberto={abertos.includes("Leitura por QR code")} onAlternar={()=>alternarGrupo("Leitura por QR code")}>
              <LeituraEnderecoPainel config={leituraPronta?setor:undefined} key={versaoLeitura} onIniciar={()=>limparPesquisas("leitura")} alvo={alvoLido} escopo={escopoLido} setorCarregado={leituraPronta} nomeSetor={setor.nome} locais={locais} vinculos={vinculos} camera={camera} onCamera={ativa=>{if(ativa)limparPesquisas("leitura");setCamera(ativa);}} onLer={lerEtiqueta} onEscopo={mudarEscopo} onLimpar={encerrarLeitura} onAbrir={setSelecionado}/>
              {alvoLido&&!setorLido&&<p role="alert" className="px-1 text-[11px] text-destructive">Esta etiqueta é de um setor que não existe mais.</p>}
            </Grupo>
            <Grupo nome="Produtos sem endereço" icone={PackagePlus} total={semEndereco||undefined} aberto={abertos.includes("Produtos sem endereço")} onAlternar={()=>alternarGrupo("Produtos sem endereço")}>
              {estabelecimentoId&&<ProdutosSemEnderecoPainel estabelecimentoId={estabelecimentoId} versao={vinculos} destino={local?codigoLocalizacao(local,setor):undefined} salvando={salvando} onAlocar={alocarProdutos} onTotal={setSemEndereco}/>}
            </Grupo>
            <Grupo nome="Contagem por área" icone={SquareDashedMousePointer} total={contados?.length||undefined} aberto={abertos.includes("Contagem por área")} onAlternar={()=>alternarGrupo("Contagem por área")}>
              <ContagemAreaPainel config={setor} ativa={contagemAtiva} somar={somarContagem} contados={contados} locais={locais} vinculos={vinculos} onAtiva={ativa=>{if(ativa)limparPesquisas("contagem");setContagemAtiva(ativa);}} onSomar={setSomarContagem} onLimpar={()=>setContados(null)} onAbrir={setSelecionado}/>
            </Grupo>
            <Grupo nome="Localizar produto" icone={PackageSearch} total={destacados.size||undefined} aberto={abertos.includes("Localizar produto")} onAlternar={()=>alternarGrupo("Localizar produto")}>
              {estabelecimentoId&&<LocalizarProdutoPainel key={versaoPesquisa} onIniciar={()=>limparPesquisas("produto")} estabelecimentoId={estabelecimentoId} setorId={setorId} versao={vinculos} selecionado={selecionado} produtos={produtosLocalizados} pedido={pedidoLocalizado} onProdutos={(lista,pedido)=>{setProdutosLocalizados(lista);setPedidoLocalizado(pedido);}} onDestacar={destacar} onAbrir={abrirLocalizado}/>}
            </Grupo>
            <Grupo nome="Picking de pedidos" icone={Route} total={picking?.ids.length||undefined} aberto={abertos.includes("Picking de pedidos")} onAlternar={()=>alternarGrupo("Picking de pedidos")}>
              {estabelecimentoId&&<PickingPainel key={versaoPicking} estabelecimentoId={estabelecimentoId} setorId={setorId} setores={setores} versao={vinculos} selecionado={selecionado} onIniciar={()=>limparPesquisas("picking")} onTrajeto={setPicking} onAbrir={abrirLocalizado} onAtualizar={()=>{void carregarLocais().catch(()=>toast.warning("Atualize a lista para conferir a coleta."));}}/>}
            </Grupo>
            <Grupo nome="Vagas de separação" icone={PackageCheck} total={vagasOcupadas||undefined} aberto={abertos.includes("Vagas de separação")} onAlternar={()=>alternarGrupo("Vagas de separação")}>
              {estabelecimentoId&&abertos.includes("Vagas de separação")&&<VagasSeparacaoPainel estabelecimentoId={estabelecimentoId} setores={setores} versao={vinculos} selecionado={selecionado} onAbrir={abrirLocalizado} onTotal={setVagasOcupadas}/>}
            </Grupo>
            <Grupo nome="Resumo" icone={LayoutGrid} aberto={abertos.includes("Resumo")} onAlternar={()=>alternarGrupo("Resumo")}>
              <p className="px-1 text-[11px] font-semibold text-primary">{setorNoChao(setor)?"Chão":"Porta-paletes"} · {LAYOUTS_ESTOQUE.find(l=>l.id===setor.layout)?.nome} · {setor.largura_modulo_cm??250} × {setor.profundidade_modulo_cm??120} cm</p>
              <div className="grid grid-cols-2 gap-1.5 py-1 pr-1">
                {[[locais.filter(l=>!ehChaoTemporario(l)).length,"Posições"],[vinculados.size,"Com produtos"],[locais.filter(l=>statusPosicao(l,vinculados.has(l.id))==="disponivel").length,"Disponíveis"],[locais.filter(ehChaoTemporario).length,"Chão temporário"]].map(([valor,titulo])=><div key={titulo} className="min-w-0 rounded-lg bg-muted/60 px-2 py-1.5"><strong className="block text-lg leading-tight text-foreground">{valor}</strong><span className="block truncate text-[10px] text-muted-foreground">{titulo}</span></div>)}
              </div>
            </Grupo>
            <Grupo nome="Endereços" icone={MapPin} total={filtrados.length} aberto={!!busca||abertos.includes("Endereços")} onAlternar={()=>alternarGrupo("Endereços")}>
              {!filtrados.length&&<p className="p-2 text-xs text-muted-foreground">Nenhum endereço encontrado.</p>}
              {filtrados.slice(pagina*30,pagina*30+30).map(l=><Button key={l.id} variant="ghost" draggable={movendoDe===l.id} title={movendoDe?(movendoDe===l.id?"Arraste até o novo endereço":"Clique para escolher como destino"):"Selecione o endereço"} className={`h-auto w-full justify-start whitespace-normal rounded-xl px-2 py-2 text-left ${selecionado===l.id||multiplos.includes(l.id)?"bg-accent":""}`} onDragStart={e=>{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",l.id);}} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect="move";}} onDrop={e=>{e.preventDefault();const origem=e.dataTransfer.getData("text/plain");if(movendoDe&&origem===movendoDe&&origem!==l.id)setMovimento({origem,destino:l.id});}} onClick={e=>escolherEndereco(l.id,e.ctrlKey||e.metaKey)} onContextMenu={e=>{/* Mac: Ctrl + click opens the context menu instead of clicking. */if(e.ctrlKey){e.preventDefault();escolherEndereco(l.id,true);}}}><MapPin className="mr-2 h-4 w-4 shrink-0"/><span className="min-w-0"><span className="block text-xs">{codigoLocalizacao(l,setor)} · {STATUS_ARMAZENAGEM.find(s=>s.id===statusPosicao(l,vinculados.has(l.id)))?.nome}</span><span className="block truncate text-[10px] text-muted-foreground">{vinculos.filter(v=>v.localizacao_id===l.id).map(v=>`${v.produtos?.nome} (${v.quantidade??"sem quantidade"})`).join(", ")||"Sem produtos"}</span></span></Button>)}
              {filtrados.length>30&&<div className="flex items-center justify-between px-1 pt-1"><Button size="sm" variant="ghost" disabled={pagina===0} onClick={()=>setPagina(p=>p-1)}>Anterior</Button><span className="text-xs">{pagina+1} / {Math.ceil(filtrados.length/30)}</span><Button size="sm" variant="ghost" disabled={(pagina+1)*30>=filtrados.length} onClick={()=>setPagina(p=>p+1)}>Próxima</Button></div>}
            </Grupo>
            <Grupo nome="Legenda" icone={Palette} aberto={abertos.includes("Legenda")} onAlternar={()=>alternarGrupo("Legenda")}>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 px-1 py-1 text-[10px]"><LegendaGalpao locais={locais}/></div>
            </Grupo>
          </div>
        </aside>}
        {local&&<div className={`pointer-events-none ml-auto flex max-h-full min-h-0 min-w-0 flex-col gap-2 animate-slide-in-right ${largo?"w-80":painelAberto?"w-[min(20rem,48%)]":"w-80 max-w-full"}`}>
        {quadrosOcultos.length>0&&<div className="pointer-events-auto flex justify-end">{([["modulo","Dados do módulo",MapPin],["produtos","Produtos armazenados",Box]] as const).filter(([q])=>quadrosOcultos.includes(q)).map(([q,nome,Icone])=><Button key={q} type="button" size="sm" variant="outline" className="h-9 max-w-full gap-1.5 rounded-lg bg-card/95 shadow-lg backdrop-blur" onClick={()=>setQuadrosOcultos(a=>a.filter(x=>x!==q))}><Icone className="h-4 w-4 shrink-0 text-primary"/><span className="truncate">Abrir {nome.toLowerCase()}</span></Button>)}</div>}
        {!quadrosOcultos.includes("modulo")&&<aside className={`${painel(true,"w-full")} min-h-[3.75rem] shrink`} aria-label="Dados do módulo">
          <div className="flex h-14 shrink-0 items-center justify-between gap-1 border-b border-border/60 px-3">
            <div className="flex min-w-0 items-center gap-2"><span className={`${largo?"flex":"hidden"} h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary`}><MapPin className="h-4 w-4"/></span><h3 className={`truncate font-semibold leading-none ${largo?"text-base":"text-xs"}`} title="Dados do módulo">Dados do módulo</h3></div>
            <div className="flex shrink-0 items-center"><Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-expanded={!quadrosFechados.includes("modulo")} aria-label={quadrosFechados.includes("modulo")?"Expandir dados do módulo":"Recolher dados do módulo"} onClick={()=>alternarQuadro("modulo")}><ChevronDown className={`h-4 w-4 transition-transform ${quadrosFechados.includes("modulo")?"-rotate-90":""}`}/></Button><Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Fechar dados do módulo" title="Fechar dados do módulo" onClick={()=>fecharQuadro("modulo")}><X className="h-4 w-4"/></Button></div>
          </div>
          {!quadrosFechados.includes("modulo")&&<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            <div className="grid grid-cols-2 gap-3 text-sm">{[["Setor",setor.nome],["Rua",local.rua],["Módulo",local.modulo],["Nível",nivelExibido(setor,local.rua,local.modulo,local.nivel)],["Posição",local.posicao]].map(([titulo,valor])=><div key={titulo} className="min-w-0"><p className="text-xs text-muted-foreground">{titulo}</p><p className="break-words font-medium">{valor}</p></div>)}</div>
            <EnderecoDigitalTwinPanel config={setor} parte="endereco" local={local} vinculos={vinculos} estabelecimentoId={estabelecimentoId||""} usuarioId={usuarioId||""} onAtualizar={carregarLocais}/>
            <p className="text-xs text-muted-foreground">Porta-paletes, longarinas e vagas no chão são alterados no botão Editar, no topo da tela.</p>
          </div>}
        </aside>}
        {!quadrosOcultos.includes("produtos")&&<aside className={`${painel(true,"w-full")} min-h-[3.75rem] shrink`} aria-label="Produtos armazenados">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
            <div className="flex min-w-0 items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/15"><Box className="h-4 w-4 text-primary"/></span><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Produtos armazenados</p><p className="truncate text-sm font-semibold">{produtosDoLocal.length?`${produtosDoLocal.length} ${produtosDoLocal.length===1?"produto":"produtos"} neste endereço`:"Nenhum produto neste endereço"}</p></div></div>
            <div className="flex shrink-0 items-center"><Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-expanded={!quadrosFechados.includes("produtos")} aria-label={quadrosFechados.includes("produtos")?"Expandir produtos armazenados":"Recolher produtos armazenados"} onClick={()=>alternarQuadro("produtos")}><ChevronDown className={`h-4 w-4 transition-transform ${quadrosFechados.includes("produtos")?"-rotate-90":""}`}/></Button><Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Fechar produtos armazenados" title="Fechar produtos armazenados" onClick={()=>fecharQuadro("produtos")}><X className="h-4 w-4"/></Button></div>
          </div>
          {!quadrosFechados.includes("produtos")&&<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            <div className="space-y-2">{vinculos.filter(v=>v.localizacao_id===local.id).map(v=><div key={v.id} className="flex items-center gap-2"><FotoProdutoRelacao produto={v.produtos}/><div className="min-w-0 flex-1 text-sm"><p className="break-words">{v.produtos?.nome||"Produto indisponível"}</p><p className="text-xs text-muted-foreground">{v.produtos?.codigo}</p></div><Button size="icon" variant="ghost" aria-label={`Remover ${v.produtos?.nome||"produto"}`} title="Remover vínculo" onClick={()=>setExcluir({tipo:"vinculo",id:v.id,nome:v.produtos?.nome||"Produto"})}><Trash2 className="h-4 w-4"/></Button></div>)}{!vinculados.has(local.id)&&<p className="text-sm text-muted-foreground">Sem produtos vinculados.</p>}{vinculados.has(local.id)&&<Button className="w-full" size="sm" variant={movendoDe===local.id?"secondary":"outline"} aria-pressed={movendoDe===local.id} disabled={salvando} onClick={()=>setMovendoDe(movendoDe===local.id?"":local.id)}><ArrowRightLeft className="mr-2 h-4 w-4"/>Mover produto</Button>}</div>
            {produtosDoLocal.length>0&&<div className="border-t pt-3"><EnderecoDigitalTwinPanel config={setor} parte="produtos" local={local} vinculos={vinculos} estabelecimentoId={estabelecimentoId||""} usuarioId={usuarioId||""} onAtualizar={carregarLocais}/></div>}
            <div className="space-y-2 border-t pt-3"><Label htmlFor="buscar-produto-loc">Vincular produto</Label><Input id="buscar-produto-loc" value={produtoBusca} onChange={e=>setProdutoBusca(e.target.value)} placeholder="Nome ou código do produto"/><Select value={produtoId} onValueChange={setProdutoId}><SelectTrigger aria-label="Produto para vincular" className="min-w-0"><SelectValue placeholder="Selecionar produto"/></SelectTrigger><SelectContent className="max-w-[calc(100vw-2rem)]">{produtos.filter(p=>!vinculos.some(v=>v.localizacao_id===local.id&&v.produto_id===p.id)).map(p=><SelectItem key={p.id} value={p.id}><span className="block max-w-64 truncate">{p.nome} {p.codigo?`· ${p.codigo}`:""}</span></SelectItem>)}</SelectContent></Select><div className="space-y-1"><Label htmlFor="quantidade-produto-loc">Quantidade obrigatória</Label><Input id="quantidade-produto-loc" type="number" min={0} step="any" required value={quantidadeProduto} onChange={e=>setQuantidadeProduto(e.target.value)} placeholder="Maior que zero"/></div><Button className="w-full" size="sm" disabled={!produtoId||salvando||quantidadeLancamentoValida(quantidadeProduto)===null} onClick={vincularProduto}><Plus className="mr-2 h-4 w-4"/>Vincular</Button></div>
          </div>}
        </aside>}
        </div>}
      </div>}
    </div>
    </>}
    <MovimentacaoLocalizacaoDialog config={setor} aberto={!!movimento} onAbertoChange={aberto=>{if(!aberto)setMovimento(null);}} locais={locais} vinculos={vinculos} origemInicial={movimento?.origem} destinoInicial={movimento?.destino} salvando={salvando} onConfirmar={moverProdutos}/>
    <AlertDialog open={!!destinoVarios} onOpenChange={aberto=>{if(!aberto)setDestinoVarios("");}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Mover o conteúdo das posições?</AlertDialogTitle><AlertDialogDescription>{(()=>{const d=locais.find(l=>l.id===destinoVarios),n=origensParaMover(multiplos,vinculados,destinoVarios).length;return n?`Todos os produtos de ${n} ${n===1?"posição selecionada passam":"posições selecionadas passam"} para ${d?codigoLocalizacao(d,setor):"o endereço escolhido"}. O estoque total não muda, apenas o endereço.`:"Nenhuma das posições selecionadas tem produto para mover a esse endereço.";})()}{avisoSeparacaoVarios&&<span role="status" data-testid="aviso-separacao" className="mt-2 block rounded-lg border border-warning/40 bg-warning/10 p-2 text-foreground">{avisoSeparacaoVarios}</span>}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction disabled={!origensParaMover(multiplos,vinculados,destinoVarios).length} onClick={moverVarios}>Mover</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={confirmarNovo} onOpenChange={setConfirmarNovo}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Criar um novo setor?</AlertDialogTitle><AlertDialogDescription>As alterações deste setor que ainda não foram salvas serão descartadas.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Continuar editando</AlertDialogCancel><AlertDialogAction onClick={novoSetor}>Descartar e criar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!confirmar} onOpenChange={aberto=>{if(!aberto)setConfirmar(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirmar==="salvar"?"Salvar as alterações?":"Editar o armazenamento?"}</AlertDialogTitle><AlertDialogDescription>{confirmar==="salvar"?`As alterações do setor “${form.nome.trim()}” serão gravadas e passam a valer para todos.`:`Você vai abrir o setor “${setor?.nome??""}” para alterar porta-paletes, longarinas e vagas no chão. Nada muda até você salvar.`}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={()=>{const acao=confirmar;setConfirmar(null);if(acao==="salvar")void salvarSetor();else editor();}}>{confirmar==="salvar"?"Salvar alterações":"Editar"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={aberto=>{if(!aberto&&!salvando)setExcluir(null);}} onConfirm={confirmarExclusao} itemName={excluir?.nome} isLoading={salvando} description={excluir?.tipo==="setor"?`Excluir o setor “${excluir.nome}”, seus endereços e vínculos de produtos? Os produtos e seus saldos não serão excluídos.`:undefined}/>
  </div>;
}
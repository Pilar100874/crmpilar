import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Ban, Bot, Boxes, CalendarX, Hourglass, LayoutList, CircleCheck, Factory, FlaskConical, ListChecks, PlayCircle, Plus, Search, Settings, ShoppingBag, Trash2, Wrench, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { Chip, Titulo } from "@/components/producao/comum";
import { ConfigProducao } from "@/components/producao/ConfigProducao";
import { PedidosAgendaProducao } from "@/components/producao/PedidosAgendaProducao";
import { GerarProducaoAutomatica } from "@/components/producao/GerarProducaoAutomatica";
import { ReposicaoProducao } from "@/components/producao/ReposicaoProducao";
import { Carregando, ComoUsar, Dica, ErroCarga, EstadoVazio, Indicador, OpcaoCartao, Passos, RodapePassos } from "@/components/producao/visual";
import { useDadosProducao } from "@/hooks/useProducao";
import { cn } from "@/lib/utils";
import { SeletorProduto, type ProdutoOpcao } from "@/components/pedidos/SeletorProduto";
import { dataBr, qtd, useContextoInterno } from "@/lib/estoque/contexto";
import { MOTIVOS_PRODUCAO, rotuloMotivo } from "@/lib/producao/chaoDeFabrica";
import { CONFIG_PADRAO, hojeIso, prazoPadrao } from "@/lib/producao/dadosProducao";
import { reposicoesSugeridas } from "@/lib/producao/geracaoAutomatica";
import { necessidadesDePedidos } from "@/lib/producao/necessidadesPedidos";
import { CriarOrdemPedido } from "@/components/producao/CriarOrdemPedido";
import { lerFicha } from "@/lib/producao/fichaProducao";

const sb = supabase as any;
const STATUS: [string, string][] = [["aberta", "Aberta"], ["em_producao", "Em produção"], ["concluida", "Concluída"], ["cancelada", "Cancelada"]];
const numero = (texto: string) => Number(String(texto).replace(/\./g, "").replace(",", "."));
const curto = (id?: string | null) => (id ? id.slice(0, 8).toUpperCase() : "");
const FILTROS = [{ id: "todas", rotulo: "Todas" }, { id: "reposicoes", rotulo: "Reposições" }, { id: "pendentes", rotulo: "Aguardando aprovação" }, { id: "andamento", rotulo: "Em andamento" }, { id: "em_producao", rotulo: "Em produção" }, { id: "atrasadas", rotulo: "Previsão vencida" }, { id: "concluida", rotulo: "Concluídas" }, { id: "cancelada", rotulo: "Canceladas" }];
const ICONE_FILTRO: Record<string, LucideIcon> = { todas: LayoutList, reposicoes: Boxes, pendentes: Hourglass, andamento: ListChecks, em_producao: PlayCircle, atrasadas: CalendarX, concluida: CircleCheck, cancelada: Ban };
const ROTULO_CURTO: Record<string, string> = { pendentes: "Sem ordem", atrasadas: "Vencidas" };
const STATUS_VISUAL: Record<string, { rotulo: string; tom: "neutro" | "bom" | "aviso" | "ruim" }> = { aberta: { rotulo: "Aberta", tom: "aviso" }, em_producao: { rotulo: "Em produção", tom: "bom" }, concluida: { rotulo: "Concluída", tom: "neutro" }, cancelada: { rotulo: "Cancelada", tom: "ruim" } };
const MOTIVO_VISUAL: Record<string, { icone: LucideIcon; texto: string }> = {
  reposicao_estoque: { icone: Boxes, texto: "Repor o estoque de uma unidade." }, amostra: { icone: FlaskConical, texto: "Peças para mostrar ou testar." }, uso_interno: { icone: Wrench, texto: "Consumo da própria empresa." },
};
const ABAS_ORDENS = [["ordens", "Criar e acompanhar ordens", Factory], ["automatico", "Gerar automaticamente", Bot], ["reposicao", "Aprovar reposição de estoque", Boxes], ["config", "Configuração", Settings]] as const;

/** Ordens de produção: o que está sendo produzido na empresa e a data prevista para ficar pronto. */
export default function OrdensProducao({ embedded = false, unified = false }: { embedded?: boolean; unified?: boolean }) {
  const { estabelecimentoId, usuarioId } = useContextoInterno();
  const { data: dadosPcp, isLoading: carregandoPcp, isError: erroPcp, recarregar: recarregarPcp } = useDadosProducao();
  const [params, setParams] = useSearchParams();
  const aba = unified ? "ordens" : ABAS_ORDENS.some(a => a[0] === params.get("ordensVer")) ? params.get("ordensVer")! : "ordens";
  const [lista, setLista] = useState<any[]>([]);
  const [produtos, setProdutos] = useState<ProdutoOpcao[]>([]);
  const [novo, setNovo] = useState<{ produto_id: string; quantidade: string; data_prevista: string; orcamento_id: string; observacoes: string; motivo: string; reposicao_unidade_id: string } | null>(null);
  const [unidades, setUnidades] = useState<{ id: string; nome: string }[]>([]);
  const [fichas, setFichas] = useState<Record<string, unknown>>({});
  const [salvando, setSalvando] = useState(false);
  const [passo, setPasso] = useState(0);
  const [excluir, setExcluir] = useState<any | null>(null);
  const { data: decisoes = [] } = useQuery({ queryKey: ["producao", "decisoes", estabelecimentoId], enabled: !!estabelecimentoId && aba === "automatico", queryFn: async () => {
    const { data: d, error } = await sb.from("producao_decisoes").select("id, resumo, automatico, created_at").eq("estabelecimento_id", estabelecimentoId).order("created_at", { ascending: false }).limit(6);
    if (error) throw error; return d as { id: string; resumo: string; automatico: boolean; created_at: string }[];
  } });

  const carregar = async () => {
    if (!estabelecimentoId) return;
    const { data, error } = await sb.from("producao_ordens").select("*, produtos(nome, codigo)")
      .eq("estabelecimento_id", estabelecimentoId).order("data_prevista", { ascending: true }).limit(500);
    if (error) return toast.error("Não foi possível carregar as ordens de produção");
    setLista(data ?? []);
  };
  useEffect(() => {
    if (!estabelecimentoId) return;
    carregar();
    sb.from("produtos").select("id, nome, codigo, ficha_producao").eq("estabelecimento_id", estabelecimentoId).eq("ativo", true).eq("produzido", true).order("nome").limit(5000)
      .then(({ data }: any) => { setProdutos(data ?? []); setFichas(Object.fromEntries((data ?? []).map((p: any) => [p.id, p.ficha_producao]))); });
    sb.from("unidades").select("id, nome").eq("estabelecimento_id", estabelecimentoId).order("nome").then(({ data }: any) => setUnidades(data ?? []));
  }, [estabelecimentoId]);

  // Atalho vindo do Monitor de Pedidos: abre a ordem nova já ligada ao pedido
  useEffect(() => {
    if (!embedded || unified || params.get("novo") !== "1") return;
    setPasso(0);
    setNovo({ produto_id: params.get("produto") ?? "", quantidade: params.get("quantidade") ?? "", data_prevista: "", orcamento_id: params.get("pedido") ?? "", observacoes: "", motivo: params.get("pedido") ? "pedido_cliente" : "reposicao_estoque", reposicao_unidade_id: "" });
    const limpo = new URLSearchParams(params); ["novo", "produto", "quantidade", "pedido"].forEach((k) => limpo.delete(k));
    setParams(limpo, { replace: true });
  }, [params, embedded]);

  const salvar = async () => {
    if (!novo || !estabelecimentoId) return;
    if (!novo.produto_id) return toast.error("Escolha o produto");
    if (!(numero(novo.quantidade) > 0)) return toast.error("Informe a quantidade");
    if (novo.motivo === "reposicao_estoque" && !novo.reposicao_unidade_id) return toast.error("Escolha a unidade que receberá a reposição de estoque");
    setSalvando(true);
    let prazo = novo.data_prevista;
    if (!prazo) {
      const [config, pedido] = await Promise.all([
        sb.from("producao_config").select("*").eq("estabelecimento_id", estabelecimentoId).maybeSingle(),
        novo.orcamento_id ? sb.from("orcamentos").select("created_at, data_entrega_cliente").eq("id", novo.orcamento_id).eq("estabelecimento_id", estabelecimentoId).single() : Promise.resolve({ data: null, error: null }),
      ]);
      if (config.error || pedido.error) { setSalvando(false); return toast.error("Não foi possível consultar o prazo do pedido e da produção"); }
      prazo = pedido.data?.data_entrega_cliente || prazoPadrao({ ...CONFIG_PADRAO, ...(config.data ?? {}) }, pedido.data?.created_at || hojeIso());
    }
    const { error } = await sb.from("producao_ordens").insert({
      estabelecimento_id: estabelecimentoId, produto_id: novo.produto_id, quantidade: numero(novo.quantidade), data_prevista: prazo,
      orcamento_id: novo.orcamento_id || null, observacoes: novo.observacoes.trim() || null, usuario_id: usuarioId,
      data_necessaria: novo.data_prevista || null, motivo: novo.motivo, reposicao_unidade_id: novo.motivo === "reposicao_estoque" ? novo.reposicao_unidade_id : null,
      unidade_id: (fichas[novo.produto_id] ? lerFicha(fichas[novo.produto_id]).unidade_id : null) ?? null,
    });
    setSalvando(false);
    if (error) return toast.error("Não foi possível salvar a ordem de produção");
    setNovo(null); toast.success("Ordem de produção salva"); carregar(); recarregarPcp();
  };
  const atualizar = async (id: string, campos: any) => { const { error } = await sb.from("producao_ordens").update(campos).eq("id", id); if (error) toast.error("Não foi possível atualizar a ordem"); carregar(); recarregarPcp(); };

  const hoje = hojeIso(), situacao = FILTROS.some(f => f.id === params.get("situacao")) ? params.get("situacao")! : "todas", busca = params.get("busca") ?? "";
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); if (unified) n.delete("ordensVer"); if (valor && !(chave === "situacao" && valor === "todas")) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  const emAndamento = (o: any) => ["aberta", "em_producao"].includes(o.status), atrasada = (o: any) => emAndamento(o) && !!o.data_prevista && o.data_prevista < hoje;
  const doFiltro = (id: string) => lista.filter(o => id === "todas" || (id === "reposicoes" ? o.motivo === "reposicao_estoque" : id === "pendentes" ? false : (id === "andamento" ? emAndamento(o) : id === "atrasadas" ? atrasada(o) : o.status === id)));
  const termo = busca.trim().toLowerCase(), visiveis = doFiltro(situacao).filter(o => !termo || `${o.numero} ${o.produtos?.nome ?? ""} ${o.produtos?.codigo ?? ""}`.toLowerCase().includes(termo));
  const irAba = (v: string) => setParams(p => { const n = new URLSearchParams(p); if (v === "ordens") n.delete("ordensVer"); else n.set("ordensVer", v); return n; }, { replace: true });
  const abrirNova = () => { irAba("ordens"); setPasso(0); setNovo({ produto_id: "", quantidade: "", data_prevista: "", orcamento_id: "", observacoes: "", motivo: "reposicao_estoque", reposicao_unidade_id: "" }); };
  const ETAPAS = ["O que produzir", "Por quê", "Prazo e conferência"];
  const pendencia = (etapa: number) => {
    if (!novo) return null;
    if (etapa >= 0 && !novo.produto_id) return "Escolha o produto";
    if (etapa >= 0 && !(numero(novo.quantidade) > 0)) return "Informe a quantidade";
    if (etapa >= 1 && novo.motivo === "reposicao_estoque" && !novo.reposicao_unidade_id) return "Escolha a unidade que receberá a reposição de estoque";
    return null;
  };
  const avancar = () => { const erro = pendencia(passo); if (erro) return toast.error(erro); setPasso(passo + 1); };
  const produtoNovo = produtos.find(p => p.id === novo?.produto_id);

  if (!embedded) {
    const destino = new URLSearchParams(params);
    const antiga = destino.get("aba");
    if (antiga && ABAS_ORDENS.some(a => a[0] === antiga)) destino.set("ordensVer", antiga);
    destino.set("aba", "ordens"); destino.delete("ver");
    return <Navigate to={`/producao/encarregado?${destino}`} replace />;
  }
  const filtros = FILTROS.filter(f => (unified ? !["concluida", "cancelada"].includes(f.id) : f.id !== "pendentes"));
  return (
    <div className="min-w-0 space-y-3" data-testid="ordens-producao">
      {!novo && !unified && aba === "ordens" && <div className="flex flex-wrap justify-end gap-2"><Button onClick={abrirNova}><Plus className="mr-1 h-4 w-4" />Nova ordem</Button></div>}
      <Tabs value={aba} onValueChange={irAba} className="space-y-3">
        {!unified && <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1">{ABAS_ORDENS.map(([id, rotulo, Icone]) => <TabsTrigger key={id} value={id} className="gap-1.5 text-xs sm:text-sm"><Icone className="h-3.5 w-3.5 shrink-0" />{rotulo}</TabsTrigger>)}</TabsList>}
        <TabsContent value="ordens" className="mt-0 space-y-3">
      {!unified && <ComoUsar id="ordens" passos={[
        { titulo: "Crie a ordem", texto: "Toque em Nova ordem e siga as três etapas: produto, motivo e prazo." },
        { titulo: "A fila organiza sozinha", texto: "A ordem entra em O que produzir, onde o sistema calcula a previsão e você muda a sequência." },
        { titulo: "Aponte a produção", texto: "Ao fim do dia, registre o que foi produzido em Apontamento ou na Rotina do Setor." },
        { titulo: "Conclua", texto: "Com tudo produzido, conclua a ordem no Apontamento: o produto entra no estoque." },
      ]} />}

      {novo && (
        <Card className="border-primary/40" data-testid="nova-ordem"><CardContent className="space-y-3 p-3 sm:p-4">
          <h2 className="font-semibold">Nova ordem de produção{novo.orcamento_id && <span className="text-sm font-normal text-muted-foreground"> · para o pedido {curto(novo.orcamento_id)}</span>}</h2>
          <Passos etapas={ETAPAS} atual={passo} aoIr={setPasso} />

          {passo === 0 && <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
              <div className="min-w-0 space-y-1"><Label htmlFor="op-produto">Produto produzido *</Label><SeletorProduto id="op-produto" produtos={produtos} valor={novo.produto_id} aoEscolher={(v) => setNovo({ ...novo, produto_id: v })} /><Dica>Só aparecem produtos marcados como produzidos na empresa.</Dica></div>
              <div className="space-y-1"><Label htmlFor="op-qtd">Quantidade *</Label><Input id="op-qtd" inputMode="decimal" placeholder="0" value={novo.quantidade} onChange={(e) => setNovo({ ...novo, quantidade: e.target.value })} /><Dica>Quanto precisa ficar pronto.</Dica></div>
            </div>
            {!produtos.length && <p className="rounded-md border border-warning/40 bg-warning/5 p-2 text-sm">Nenhum produto está marcado como produzido na empresa. <Link className="underline" to="/vendas-config?tab=produtos">Marcar no cadastro do produto</Link></p>}
            {novo.produto_id && !fichas[novo.produto_id] && <p className="rounded-md border border-warning/40 bg-warning/5 p-2 text-sm" data-testid="aviso-sem-ficha">Este produto ainda não tem ficha de produção. A ordem pode ser criada, mas fica sem previsão e sem meta até a ficha ser montada. <Link className="underline" to="/vendas-config?tab=produtos">Abrir produtos</Link></p>}
          </div>}

          {passo === 1 && <div className="space-y-3">
            <div className="space-y-1.5"><p id="op-motivo" className="text-sm font-medium">Por que este produto será produzido? *</p>
              {novo.orcamento_id ? <p className="rounded-lg border border-primary/40 bg-primary/5 p-2.5 text-sm"><ShoppingBag className="mr-1 inline h-4 w-4 text-primary" />Pedido de cliente {curto(novo.orcamento_id)}<span className="block text-xs text-muted-foreground">Pedidos de clientes têm prioridade na fila sobre a reposição de estoque.</span></p>
                : <div role="group" aria-labelledby="op-motivo" className="grid gap-2 sm:grid-cols-3">{MOTIVOS_PRODUCAO.filter((m) => m.id !== "pedido_cliente").map((m) => <OpcaoCartao key={m.id} testId="opcao-motivo" icone={MOTIVO_VISUAL[m.id]?.icone} titulo={m.rotulo} texto={MOTIVO_VISUAL[m.id]?.texto} marcado={novo.motivo === m.id} aoEscolher={() => setNovo({ ...novo, motivo: m.id })} />)}</div>}
              {!novo.orcamento_id && <Dica>Para pedido de cliente, crie a ordem pelo <Link className="underline" to="/monitor-pedidos">Monitor de Pedidos</Link>: ela já nasce ligada ao pedido.</Dica>}
            </div>
            {novo.motivo === "reposicao_estoque" && <div className="min-w-0 space-y-1 sm:max-w-sm"><Label htmlFor="op-unidade">Unidade que recebe a reposição *</Label>
              <Select value={novo.reposicao_unidade_id} onValueChange={(v) => setNovo({ ...novo, reposicao_unidade_id: v })}>
                <SelectTrigger id="op-unidade"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{unidades.map((u) => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent>
              </Select><Dica>O produto pronto entra no estoque desta unidade.</Dica></div>}
          </div>}

          {passo === 2 && <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <div className="space-y-1"><Label htmlFor="op-data">Prazo para ficar pronto</Label><Input id="op-data" type="date" value={novo.data_prevista} onChange={(e) => setNovo({ ...novo, data_prevista: e.target.value })} /><Dica>Opcional: sem data, usa a entrega do pedido ou o prazo padrão da produção.</Dica></div>
              <div className="space-y-1"><Label htmlFor="op-obs">Observações (opcional)</Label><Input id="op-obs" value={novo.observacoes} onChange={(e) => setNovo({ ...novo, observacoes: e.target.value })} placeholder="Instruções para a produção" /></div>
            </div>
            <dl className="grid gap-x-3 gap-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]" data-testid="resumo-nova-ordem">
              <dt className="text-muted-foreground">Produto</dt><dd className="min-w-0 break-words font-medium">{produtoNovo?.nome ?? "—"}</dd>
              <dt className="text-muted-foreground">Quantidade</dt><dd>{novo.quantidade}</dd>
              <dt className="text-muted-foreground">Motivo</dt><dd className="min-w-0 break-words">{rotuloMotivo({ motivo: novo.motivo, pedido: curto(novo.orcamento_id), unidade: unidades.find((u) => u.id === novo.reposicao_unidade_id)?.nome })}</dd>
              <dt className="text-muted-foreground">Prazo</dt><dd>{novo.data_prevista ? dataBr(novo.data_prevista) : "definido pelo sistema (entrega do pedido ou prazo padrão)"}</dd>
            </dl>
          </div>}

          <RodapePassos atual={passo} total={ETAPAS.length} aoCancelar={() => setNovo(null)} aoVoltar={() => setPasso(passo - 1)} aoAvancar={avancar} final={<Button size="sm" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar ordem"}</Button>} />
        </CardContent></Card>
      )}

      {(unified || !!lista.length) && <>
        {!unified && <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="ordens-resumo">
          <Indicador icone={ListChecks} rotulo="Em andamento" valor={doFiltro("andamento").length} tom="primario" aoClicar={() => definir("situacao", "andamento")} />
          <Indicador icone={PlayCircle} rotulo="Em produção agora" valor={doFiltro("em_producao").length} tom="bom" aoClicar={() => definir("situacao", "em_producao")} />
          <Indicador icone={CalendarX} rotulo="Previsão vencida" valor={doFiltro("atrasadas").length} tom={doFiltro("atrasadas").length ? "ruim" : "bom"} aoClicar={() => definir("situacao", "atrasadas")} />
          <Indicador icone={CircleCheck} rotulo="Concluídas" valor={doFiltro("concluida").length} aoClicar={() => definir("situacao", "concluida")} />
        </div>}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1" role="tablist" aria-label="Situação das ordens" data-testid="ordens-filtros">{filtros.map(f => { const ativo = situacao === f.id, Icone = ICONE_FILTRO[f.id] ?? LayoutList, total = doFiltro(f.id).length + (unified && ["todas", "andamento", "reposicoes", "pendentes"].includes(f.id) && dadosPcp ? reposicoesSugeridas(dadosPcp).length : 0) + (unified && ["todas", "andamento", "pendentes"].includes(f.id) && dadosPcp ? necessidadesDePedidos(dadosPcp).length : 0);
            return <Button key={f.id} type="button" role="tab" aria-selected={ativo} variant="ghost" title={f.rotulo} onClick={() => definir("situacao", f.id)} aria-label={f.rotulo} className={cn("flex h-8 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 text-[11px] font-medium transition-colors sm:flex-none", ativo ? "bg-primary/10 font-semibold text-primary hover:bg-primary/15 hover:text-primary" : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground")}>
              <Icone className="h-4 w-4 shrink-0" /><span className="hidden min-w-0 truncate md:inline">{ROTULO_CURTO[f.id] ?? f.rotulo}</span>
              <span className={cn("flex h-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold", ativo ? "bg-primary text-primary-foreground" : "bg-background text-foreground/70")}>{total > 99 ? "99+" : total}</span>
            </Button>; })}</div>
          <div className="relative w-full sm:w-52"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input className="h-8 rounded-full pl-8 text-xs" aria-label="Buscar ordem" placeholder="Buscar por nº ou produto" value={busca} onChange={(e) => definir("busca", e.target.value)} /></div>
        </div>
      </>}

      {!unified && !lista.length && !novo && <EstadoVazio icone={Factory} titulo="Nenhuma ordem de produção lançada ainda" acao={<Button size="sm" onClick={abrirNova}><Plus className="mr-1 h-4 w-4" />Criar a primeira ordem</Button>}>A ordem diz o que produzir, quanto e por quê. Depois de criada, ela entra na fila da Mesa do Encarregado.</EstadoVazio>}
      {!unified && !!lista.length && !visiveis.length && <EstadoVazio titulo="Nenhuma ordem neste filtro" acao={<Button size="sm" variant="outline" onClick={() => setParams(p => { const n = new URLSearchParams(p); n.delete("situacao"); n.delete("busca"); return n; }, { replace: true })}>Ver todas</Button>} />}
      {unified && aba === "ordens" && (carregandoPcp ? <Carregando /> : erroPcp || !dadosPcp || !estabelecimentoId ? <ErroCarga aoTentar={recarregarPcp} /> : <PedidosAgendaProducao semGeracao dados={dadosPcp} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={() => { recarregarPcp(); carregar(); }}
        filtrarLinha={l => {
          const o = dadosPcp.ordens.find(o => o.id === l.id);
          const corresponde = !termo || `${l.numero ?? ""} ${l.cliente} ${dadosPcp.produzidos.find(p => p.id === l.produtoId)?.nome ?? ""}`.toLowerCase().includes(termo);
          return corresponde && (l.pedidoId ? ["todas", "andamento", "pendentes"].includes(situacao) : l.necessidade != null ? ["todas", "andamento", "reposicoes", "pendentes"].includes(situacao) : !!o && (situacao === "todas" || (situacao === "reposicoes" ? o.motivo === "reposicao_estoque" : situacao === "andamento" ? emAndamento(o) : situacao === "atrasadas" ? atrasada(o) : o.status === situacao)));
        }}
        renderizarAcoes={id => { const o = dadosPcp.ordens.find(o => o.id === id); return o && <>
          <Select value={o.status} onValueChange={v => atualizar(id, { status: v })}><SelectTrigger className="h-8 w-36" aria-label={`Situação da OP nº ${o.numero}`}><SelectValue /></SelectTrigger><SelectContent>{STATUS.filter(([v]) => v !== "concluida").map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select>
          <label className="text-xs text-muted-foreground">Previsão<Input type="date" className="h-8 w-36" aria-label={`Previsão da OP nº ${o.numero}`} defaultValue={o.data_prevista} onBlur={e => e.target.value && e.target.value !== o.data_prevista && atualizar(id, { data_prevista: e.target.value })} /></label>
          <Button size="sm" variant="outline" asChild><Link to="/producao/apontamento">Apontar e concluir</Link></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Excluir OP nº ${o.numero}`} onClick={() => setExcluir(o)}><Trash2 className="h-4 w-4" /></Button>
        </>; }}
        renderizarReposicao={l => l.pedidoId ? <CriarOrdemPedido key={l.id} dados={dadosPcp} linha={l} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={() => { recarregarPcp(); carregar(); }} /> : <ReposicaoProducao dados={dadosPcp} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} compact produtoId={l.produtoId} unidadeId={l.id.split(":")[2]} recarregar={() => { recarregarPcp(); carregar(); }} />}
      />)}
      <div className={unified ? "grid gap-2" : "grid gap-3 lg:grid-cols-2"}>
        {visiveis.filter(() => !unified).map((o) => { const st = STATUS_VISUAL[o.status] ?? STATUS_VISUAL.aberta, feito = Number(o.quantidade) > 0 ? Math.min(100, (Number(o.quantidade_produzida) / Number(o.quantidade)) * 100) : 0; return (
          <Card key={o.id} data-testid="ordem-producao" className={cn("transition-shadow hover:shadow-md", o.motivo === "reposicao_estoque" && "border-success/30 bg-success/5", atrasada(o) && "border-destructive/50")}><CardContent className="space-y-2.5 p-3">
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 flex-1 basis-40"><p className="text-xs text-muted-foreground">OP nº {o.numero}</p><p className="break-words font-medium leading-snug">{o.produtos?.nome}</p></div>
              <Chip tom={st.tom}>{st.rotulo}</Chip>
              {atrasada(o) && <Chip tom="ruim">Previsão vencida</Chip>}
              {o.status !== "concluida" && <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir ordem de produção" onClick={() => setExcluir(o)}><Trash2 className="h-4 w-4" /></Button>}
            </div>
            <p className="text-sm font-medium text-primary" data-testid="motivo-producao">{rotuloMotivo({ motivo: o.motivo, pedido: curto(o.orcamento_id), unidade: unidades.find((u) => u.id === o.reposicao_unidade_id)?.nome })}{o.motivo_detalhe && <span className="font-normal text-muted-foreground"> · {o.motivo_detalhe}</span>}</p>
            <div className="space-y-1"><Progress value={feito} className="h-2" aria-label="Quanto já foi produzido" />
              <p className="text-sm text-muted-foreground">Produzido <strong className="text-foreground">{qtd(o.quantidade_produzida)}</strong> de {qtd(o.quantidade)} ({Math.round(feito)}%) · perda {qtd(o.quantidade_perda)} · criada em {dataBr(o.created_at)}
                {o.orcamento_id && <> · <Link className="underline" to={`/monitor-pedidos?aba=pedido&pedido=${o.orcamento_id}`}>pedido {curto(o.orcamento_id)}</Link></>}</p></div>
            {o.observacoes && <p className="rounded-md bg-muted/50 px-2 py-1 text-xs text-muted-foreground">{o.observacoes}</p>}
            <div className="flex flex-wrap items-end gap-2 border-t pt-2">
              <label className="space-y-1 text-xs text-muted-foreground">Previsão
                <Input type="date" className="h-8 w-36" defaultValue={o.data_prevista} disabled={["concluida", "cancelada"].includes(o.status)}
                  onBlur={(e) => e.target.value && e.target.value !== o.data_prevista && atualizar(o.id, { data_prevista: e.target.value })} />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">Situação
                <Select value={o.status} disabled={o.status === "concluida"} onValueChange={(v) => atualizar(o.id, { status: v })}>
                  <SelectTrigger className="h-8 w-36" aria-label="Situação da ordem de produção"><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUS.filter(([v]) => v !== "concluida" || o.status === "concluida").map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent>
                </Select></label>
              {emAndamento(o) && <Button size="sm" variant="outline" className="h-8" asChild><Link to="/producao/apontamento">Apontar e concluir</Link></Button>}
            </div>
          </CardContent></Card>
        ); })}
      </div>

      <DeleteConfirmDialog open={!!excluir} onOpenChange={(a) => !a && setExcluir(null)} itemName={excluir ? `OP nº ${excluir.numero}` : undefined}
        onConfirm={async () => { const { error } = await sb.from("producao_ordens").delete().eq("id", excluir.id); if (error) toast.error("Não foi possível excluir"); setExcluir(null); carregar(); recarregarPcp(); }} />
        </TabsContent>
        <TabsContent value="automatico" className="mt-0 space-y-3">
          {carregandoPcp ? <Carregando /> : erroPcp || !dadosPcp || !estabelecimentoId ? <ErroCarga aoTentar={recarregarPcp} /> : <>
            <p className={cn("flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 text-sm", dadosPcp.config.piloto_automatico ? "border-primary/40 bg-primary/5" : "bg-card")} data-testid="ordens-piloto"><Bot className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 basis-56"><b>Piloto automático {dadosPcp.config.piloto_automatico ? "ligado" : "desligado"}.</b> {dadosPcp.config.piloto_automatico ? "O sistema reorganiza a fila sozinho sempre que algo muda, sem tirar a posição de pedidos com entrega programada." : "Ligue no interruptor no topo da Mesa para o sistema reorganizar a fila sozinho, ou gere tudo de uma vez abaixo."}</span></p>
            <GerarProducaoAutomatica dados={dadosPcp} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={() => { recarregarPcp(); carregar(); }} aoFechar={() => irAba("ordens")} />
            {!!decisoes.length && <Card><CardContent className="space-y-1 p-3"><Titulo>Últimas decisões do planejamento</Titulo>
              {decisoes.map(d => <p key={d.id} className="text-xs text-muted-foreground">{new Date(d.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {d.automatico ? "automático" : "aprovado"} · {d.resumo}</p>)}</CardContent></Card>}
          </>}
        </TabsContent>
        <TabsContent value="reposicao" className="mt-0">
          {carregandoPcp ? <Carregando /> : erroPcp || !dadosPcp || !estabelecimentoId ? <ErroCarga aoTentar={recarregarPcp} /> : <ReposicaoProducao dados={dadosPcp} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={() => { recarregarPcp(); carregar(); }} />}
        </TabsContent>
        <TabsContent value="config" className="mt-0">
          {carregandoPcp ? <Carregando /> : erroPcp || !dadosPcp || !estabelecimentoId ? <ErroCarga aoTentar={recarregarPcp} /> : <ConfigProducao dados={dadosPcp} estabelecimentoId={estabelecimentoId} recarregar={recarregarPcp} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

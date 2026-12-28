import { faltaOrdemCompra, lerRecebimentoPalete, OPCOES_RECEBIMENTO_PALETE } from "@/lib/orcamento/exigenciasRecebimento";
import { descreverAjuste } from "@/lib/estoque/ajusteSeparacao";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, CalendarClock, ChevronDown, ChevronUp, ClipboardCheck, Factory, MapPin, PackageCheck, RefreshCw, ShoppingCart, Trash2 } from "lucide-react";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { CancelarSeparacao } from "@/components/estoque/CancelarSeparacao";
import { EtapasSeparacao } from '@/components/separacao/EtapasSeparacao';
import { FaturarParcialDialog } from "@/components/separacao/FaturarParcialDialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { SinalizadoresPendencias } from "@/components/orcamento/SinalizadoresPendencias";
import { useAprovadorPedidos } from "@/hooks/useAprovadorPedidos";
import { brl, carregarTodosPaginado, dataBr, nomeEmpresa, qtd, useContextoInterno } from "@/lib/estoque/contexto";
import { acoesDoEstagio, ESTAGIOS_PEDIDO, estagioDaEtapa, estagioDoPedido, type AcaoEstagio, type EstagioPedido } from "@/lib/orcamento/estagiosPedido";
import { lerPendencias } from "@/lib/orcamento/pendenciasAprovacao";
import { descreverQuemSeparou, descreverSeparacao, descreverSeparacaoDesfeita, sinalSeparacao, type SeparacaoDesfeita, type SeparacaoLida, motivoNaoCancelarSeparacao } from "@/lib/orcamento/separacaoPedido";
import { progressoSeparacao, type ColetaProgresso } from "@/lib/orcamento/progressoSeparacao";
import { lerNomesUsuarios, lerQuemSeparou } from "@/lib/estoque/quemSeparou";
import { analisarAtendimento, ROTULO_SITUACAO_ITEM, ROTULO_SITUACAO_PEDIDO, type PedidoAnalisado, type SituacaoItem, type SituacaoPedido } from "@/lib/orcamento/atendimentoPedido";

const sb = supabase as any;
const curto = (id: string) => id.slice(0, 8).toUpperCase();
const COR_ITEM: Record<SituacaoItem, string> = {
  em_estoque: "bg-success/10 text-success border-success/40",
  em_producao: "bg-primary/10 text-primary border-primary/40",
  comprado: "bg-accent text-accent-foreground border-border",
  sem_cobertura: "bg-destructive/10 text-destructive border-destructive/40",
};
const COR_PEDIDO: Record<SituacaoPedido, string> = { pronto: COR_ITEM.em_estoque, aguardando: COR_ITEM.em_producao, sem_cobertura: COR_ITEM.sem_cobertura };
type Filtro = "todos" | SituacaoPedido | "separado";
const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" }, { id: "pronto", rotulo: "Prontos para faturar" },
  { id: "aguardando", rotulo: "Aguardando material" }, { id: "sem_cobertura", rotulo: "Sem cobertura" },
  { id: "separado", rotulo: "Separados" },
];
/** Filtros de material só valem no estágio Pedido; o de separados também em A faturar. */
const filtrosDaAba = (aba: EstagioPedido) => aba === "pedido" || aba === "saldo" ? FILTROS : aba === "a_faturar" ? FILTROS.filter((f) => f.id === "todos" || f.id === "separado") : [];

async function carregarMonitor(estabelecimentoId: string) {
  const [orc, saldos, ordens, compras, separacoes, desfeitas, coletas] = await Promise.all([
    sb.from("orcamentos")
      .select("id, etapa, created_at, valor_total, saldo_do_pedido_id, faturado_parcial_em, unidade_id, empresa_id, recebimento_palete, ordem_compra_cliente, data_entrega_cliente, pendencias_aprovacao, aprovado_em, observacao_aprovacao, empresas:empresas!orcamentos_empresa_id_fkey(nome, nome_fantasia, exige_ordem_compra), customers:cliente_id(nome), vendedor:usuarios!orcamentos_vendedor_id_fkey(nome), aprovador:usuarios!orcamentos_aprovado_por_fkey(nome), orcamento_itens(produto_id, quantidade, quantidade_original, preco_unitario, preco_original, produtos(nome, unidade, produzido, estoque_saldo))")
      .eq("estabelecimento_id", estabelecimentoId).neq("etapa", "perdido").order("created_at", { ascending: false }).limit(1000),
    (async () => {
      const data: any[] = [];
      while (true) {
        const pagina = await sb.from("estoque_saldos_unidade").select("produto_id, unidade_id, saldo")
          .eq("estabelecimento_id", estabelecimentoId).order("produto_id").order("unidade_id").range(data.length, data.length + 999);
        if (pagina.error) return { data: null, error: pagina.error };
        if (!pagina.data?.length) return { data, error: null };
        data.push(...pagina.data);
      }
    })(),
    sb.from("producao_ordens").select("id, numero, produto_id, quantidade, data_prevista, orcamento_id").eq("estabelecimento_id", estabelecimentoId).in("status", ["aberta", "em_producao"]),
    sb.from("compras_pedido_itens").select("id, produto_id, quantidade, quantidade_recebida, data_prevista, compras_pedidos!inner(numero, status)").eq("estabelecimento_id", estabelecimentoId).eq("compras_pedidos.status", "aberto"),
    sb.from("estoque_separacoes").select("id, criado_por, orcamento_id, status, concluida_em, vaga:estoque_localizacoes(rua, modulo, nivel, posicao, temporaria, setor:estoque_setores(nome, planta_modulos, tipo_armazenagem, posicoes, modulos)), vagas:estoque_separacao_vagas(vaga:estoque_localizacoes(rua, modulo, nivel, posicao, temporaria, setor:estoque_setores(nome, planta_modulos, tipo_armazenagem, posicoes, modulos)))").eq("estabelecimento_id", estabelecimentoId).order("id").limit(1000),
    // Newest first: only the last undone picking of each order is shown.
    sb.from("estoque_separacoes_historico").select("id, orcamento_id, situacao, separado_por, desfeita_por, desfeita_em").eq("estabelecimento_id", estabelecimentoId).order("desfeita_em", { ascending: false }).order("id").limit(500),
    // What was picked, with the sector it came from; a sector of another unit comes without a name.
    carregarTodosPaginado<any>((a, b) => sb.from("estoque_separacao_coletas").select("id, separacao_id, produto_id, quantidade, origem:estoque_localizacoes(setor:estoque_setores(nome))").eq("estabelecimento_id", estabelecimentoId).order("id").range(a, b)).then((data) => ({ data, error: null }), (error) => ({ data: null, error })),
  ]);
  const erro = orc.error || saldos.error || ordens.error || compras.error || separacoes.error || desfeitas.error || coletas.error;
  if (erro) throw erro;
  const quem = await lerQuemSeparou(separacoes.data ?? []);
  const historico = (desfeitas.data ?? []) as any[];
  const nomes = await lerNomesUsuarios(historico.flatMap((h) => [h.desfeita_por, ...(h.separado_por ?? [])]));
  const nome = (id: string) => nomes.get(id) ?? "usuário não identificado";
  const pedidoDaSeparacao = new Map<string, string>((separacoes.data ?? []).map((s: any) => [s.id, s.orcamento_id]));
  const coletasDe = new Map<string, ColetaProgresso[]>();
  for (const c of (coletas.data ?? []) as any[]) {
    const pedido = pedidoDaSeparacao.get(c.separacao_id);
    if (pedido) coletasDe.set(pedido, [...(coletasDe.get(pedido) ?? []), { produtoId: c.produto_id, setor: c.origem?.setor?.nome ?? null, quantidade: Number(c.quantidade) || 0 }]);
  }
  return { coletasDe, orcamentos: (orc.data ?? []) as any[], saldos: (saldos.data ?? []) as any[], ordens: (ordens.data ?? []) as any[], compras: (compras.data ?? []) as any[], separacoes: (separacoes.data ?? []).map((s: any) => ({ ...s, separadoPor: quem.get(s.id) ?? [] })) as SeparacaoLida[],
    desfeitas: historico.map((h): SeparacaoDesfeita => ({ orcamento_id: h.orcamento_id, situacao: h.situacao, desfeitaEm: h.desfeita_em, desfeitaPor: h.desfeita_por ? nome(h.desfeita_por) : null, separadoPor: [...new Set<string>((h.separado_por ?? []).map(nome))] })) };
}

export default function MonitorPedidos() {
  const { estabelecimentoId } = useContextoInterno();
  const aprovador = useAprovadorPedidos();
  const clienteQuery = useQueryClient();
  const [params, setParams] = useSearchParams();
  const aba = (ESTAGIOS_PEDIDO.find((e) => e.id === params.get("aba"))?.id ?? "aguardando_aprovacao") as EstagioPedido;
  const filtro = (filtrosDaAba(aba).find((f) => f.id === params.get("situacao"))?.id ?? "todos") as Filtro;
  const busca = params.get("busca") ?? "";
  const aberto = params.get("pedido");
  const mudarParam = (chave: string, valor: string | null) => setParams((anterior) => {
    const p = new URLSearchParams(anterior);
    if (valor) p.set(chave, valor); else p.delete(chave);
    return p;
  }, { replace: true });
  const [devolver, setDevolver] = useState<{ id: string; rotulo: string; para: EstagioPedido } | null>(null);
  const [observacao, setObservacao] = useState("");
  const [parcial, setParcial] = useState<{ id: string; cliente: string } | null>(null);
  const [excluirSaldo, setExcluirSaldo] = useState<{ id: string; rotulo: string } | null>(null);
  const excluir = useMutation({
    mutationFn: async (id: string) => { const { error } = await sb.rpc("pedido_excluir_saldo", { p_orcamento: id }); if (error) throw error; },
    onSuccess: () => { toast.success("Pedido de saldo excluído"); setExcluirSaldo(null); clienteQuery.invalidateQueries({ queryKey: ["monitor-pedidos"] }); },
    onError: (e: any) => { toast.error(e?.message || "Não foi possível excluir o pedido de saldo"); setExcluirSaldo(null); },
  });

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["monitor-pedidos", estabelecimentoId],
    enabled: !!estabelecimentoId,
    queryFn: () => carregarMonitor(estabelecimentoId as string),
  });

  const analise = useMemo(() => {
    if (!data) return new Map<string, PedidoAnalisado>();
    // Saldo geral do produto mais os saldos por unidade; só pedidos (não orçamentos) reservam estoque
    const totais = new Map<string, number>();
    for (const o of data.orcamentos) for (const i of o.orcamento_itens ?? []) totais.set(i.produto_id, Number(i.produtos?.estoque_saldo) || 0);
    return analisarAtendimento(
      data.orcamentos.filter((o) => o.etapa === "pedido").map((o) => ({
        id: o.id, criado: o.created_at, unidadeId: o.unidade_id, dataEntregaCliente: o.data_entrega_cliente,
        itens: (o.orcamento_itens ?? []).map((i: any) => ({ produtoId: i.produto_id, nome: i.produtos?.nome, quantidade: Number(i.quantidade) || 0, produzido: !!i.produtos?.produzido })),
      })),
      [...[...totais].map(([produtoId, saldo]) => ({ produtoId, saldo })), ...data.saldos.map((s) => ({ produtoId: s.produto_id, unidadeId: s.unidade_id, saldo: Number(s.saldo) || 0 }))],
      data.ordens.map((o) => ({ id: o.id, numero: o.numero, produtoId: o.produto_id, quantidade: Number(o.quantidade) || 0, dataPrevista: o.data_prevista, orcamentoId: o.orcamento_id })),
      data.compras.map((c) => ({ id: c.id, numero: c.compras_pedidos?.numero, produtoId: c.produto_id, quantidade: Math.max(0, Number(c.quantidade) - Number(c.quantidade_recebida || 0)), dataPrevista: c.data_prevista })),
    );
  }, [data]);

  // The first row of each order is its newest undone picking.
  const desfeitaDe = useMemo(() => { const m = new Map<string, SeparacaoDesfeita>(); for (const d of data?.desfeitas ?? []) if (!m.has(d.orcamento_id)) m.set(d.orcamento_id, d); return m; }, [data]);
  const separacaoDe = useMemo(() => {
    const porPedido = new Map((data?.separacoes ?? []).map((s) => [s.orcamento_id, s]));
    return (o: any) => sinalSeparacao(o.etapa, porPedido.get(o.id));
  }, [data]);

  const saldosDe = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const o of data?.orcamentos ?? []) if (o.saldo_do_pedido_id) m.set(o.saldo_do_pedido_id, [...(m.get(o.saldo_do_pedido_id) ?? []), o]);
    return m;
  }, [data]);

  const porEstagio = useMemo(() => {
    const mapa = new Map<EstagioPedido, any[]>(ESTAGIOS_PEDIDO.map((e) => [e.id, []]));
    for (const o of data?.orcamentos ?? []) { const e = estagioDoPedido(o); if (e) mapa.get(e)!.push(o); }
    return mapa;
  }, [data]);

  const mover = useMutation({
    mutationFn: async ({ id, para, obs }: { id: string; para: EstagioPedido; obs?: string }) => {
      const campos: any = { etapa: para };
      if (obs !== undefined) campos.observacao_aprovacao = obs || null;
      const { data: gravado, error } = await sb.from("orcamentos").update(campos).eq("id", id).select("etapa").single();
      if (error) throw error;
      return { pedido: para, gravado: gravado.etapa as string };
    },
    onSuccess: ({ pedido, gravado }) => {
      if (gravado === "aguardando_aprovacao" && pedido !== "aguardando_aprovacao") toast.warning("O pedido tem pendências e foi para Aguardando aprovação");
      else toast.success(`Movido para ${ESTAGIOS_PEDIDO.find((e) => e.id === gravado)?.rotulo ?? gravado}`);
      clienteQuery.invalidateQueries({ queryKey: ["monitor-pedidos"] });
    },
    onError: (e: any) => toast.error((e?.message?.includes("administrador ou gestor") || e?.message?.includes("ordem de compra")) ? e.message : "Não foi possível mudar o estágio do pedido"),
  });

  const acionar = (o: any, acao: AcaoEstagio) => {
    if (acao.para === "orcamento" && estagioDaEtapa(o.etapa) === "aguardando_aprovacao") { setObservacao(""); setDevolver({ id: o.id, rotulo: curto(o.id), para: acao.para }); return; }
    mover.mutate({ id: o.id, para: acao.para });
  };

  const termo = busca.trim().toLowerCase();
  const lista = (porEstagio.get(aba) ?? []).filter((o) => {
    if (termo && !`${nomeEmpresa(o.empresas)} ${o.customers?.nome ?? ""} ${o.ordem_compra_cliente ?? ""} ${curto(o.id)}`.toLowerCase().includes(termo)) return false;
    if (filtro === "separado") return separacaoDe(o)?.situacao === "separado";
    if ((aba === "pedido" || aba === "saldo") && filtro !== "todos") return analise.get(o.id)?.situacao === filtro;
    return true;
  });
  const contagemSituacao = (s: Exclude<Filtro, "todos">) => (porEstagio.get(aba) ?? []).filter((o) => s === "separado" ? separacaoDe(o)?.situacao === "separado" : analise.get(o.id)?.situacao === s).length;

  return (
    <div className="min-w-0 space-y-4 p-3 sm:p-6" data-testid="monitor-pedidos">
      <header className="flex flex-wrap items-center gap-2">
        <ClipboardCheck className="h-6 w-6 text-primary" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold sm:text-2xl">Monitor de Pedidos</h1>
          <p className="text-sm text-muted-foreground">Acompanhe cada pedido do orçamento até o faturamento.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={cn("mr-1 h-4 w-4", isFetching && "animate-spin")} />Atualizar</Button>
      </header>

      <div role="tablist" aria-label="Estágios do pedido" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {ESTAGIOS_PEDIDO.map((e) => {
          const itens = porEstagio.get(e.id) ?? [];
          return (
            <button key={e.id} type="button" role="tab" aria-selected={aba === e.id} data-testid={`estagio-${e.id}`} onClick={() => mudarParam("aba", e.id)}
              className={cn("min-w-0 rounded-lg border p-3 text-left transition-colors", aba === e.id ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/50")}>
              <p className="truncate text-xs text-muted-foreground">{e.plural}</p>
              <p className="text-xl font-semibold tabular-nums">{itens.length}</p>
              <p className="truncate text-xs tabular-nums text-muted-foreground">{brl(itens.reduce((s, o) => s + Number(o.valor_total || 0), 0))}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Buscar pedido" placeholder="Buscar por cliente, contato, ordem de compra ou número" className="h-9 min-w-0 flex-1 basis-56" value={busca} onChange={(e) => mudarParam("busca", e.target.value || null)} />
        {filtrosDaAba(aba).map((f) => (
          <Button key={f.id} size="sm" variant={filtro === f.id ? "default" : "outline"} onClick={() => mudarParam("situacao", f.id === "todos" ? null : f.id)}>
            {f.rotulo}{f.id !== "todos" && <span className="ml-1 tabular-nums opacity-80">({contagemSituacao(f.id)})</span>}
          </Button>
        ))}
      </div>

      {aba === "aguardando_aprovacao" && !aprovador && (
        <p className="rounded-md border border-border bg-muted/40 p-2 text-xs text-muted-foreground" role="status">Somente administrador ou gestor pode aprovar. Você pode acompanhar os motivos e devolver o pedido ao vendedor.</p>
      )}

      {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Carregando pedidos...</p>}
      {isError && <p className="py-8 text-center text-sm text-destructive" role="alert">Não foi possível carregar os pedidos. Tente atualizar.</p>}
      {!isLoading && !isError && !lista.length && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum registro neste estágio.</p>}

      <div className="space-y-2">
        {lista.map((o) => {
          const pendencias = lerPendencias(o.pendencias_aprovacao);
          const a = analise.get(o.id);
          const separacao = separacaoDe(o);
          const desfeita = separacao ? null : desfeitaDe.get(o.id);
          const textoDesfeita = desfeita ? descreverSeparacaoDesfeita(o.etapa, desfeita, dataBr(desfeita.desfeitaEm)) : "";
          const expandido = aberto === o.id;
          const progresso = progressoSeparacao(
            (o.orcamento_itens ?? []).map((i: any) => ({ produtoId: i.produto_id, nome: i.produtos?.nome, unidade: i.produtos?.unidade, quantidade: Number(i.quantidade) || 0, quantidadeOriginal: i.quantidade_original == null ? null : Number(i.quantidade_original) })),
            data?.coletasDe.get(o.id) ?? [],
            (saldosDe.get(o.id) ?? []).flatMap((s) => (s.orcamento_itens ?? []).map((i: any) => ({ produtoId: i.produto_id, quantidade: Number(i.quantidade) || 0, pedidoId: s.id }))),
          );
          const mostraProgresso = progresso.temSeparacao || progresso.temSaldo;
          return (
            <Card key={o.id} data-testid="linha-pedido" data-pedido={o.id}><CardContent className="space-y-2 p-3">
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate font-medium">{nomeEmpresa(o.empresas)} <span className="text-xs font-normal text-muted-foreground">nº {curto(o.id)}</span></p>
                  <p className="text-xs text-muted-foreground">
                    {dataBr(o.created_at)}{o.customers?.nome && ` · ${o.customers.nome}`}{o.vendedor?.nome && ` · vendedor ${o.vendedor.nome}`}
                    {o.ordem_compra_cliente && <> · OC <b className="text-foreground">{o.ordem_compra_cliente}</b></>}
                  </p>
                </div>
                {o.data_entrega_cliente && (
                  <span className={cn("inline-flex items-center gap-1 text-xs", a?.atrasaEntrega ? "font-medium text-destructive" : "text-muted-foreground")} title="Data de entrega pedida pelo cliente">
                    <CalendarClock className="h-3.5 w-3.5" />Entrega {dataBr(o.data_entrega_cliente)}{a?.atrasaEntrega && " · previsão passa da data"}
                  </span>
                )}
                <span className="text-sm font-semibold tabular-nums">{brl(o.valor_total)}</span>
              </div>

              {pendencias.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <SinalizadoresPendencias pendencias={pendencias} />
                  {o.aprovado_em && <span className="text-[11px] text-muted-foreground">Aprovado por {o.aprovador?.nome ?? "responsável"} em {dataBr(o.aprovado_em)}</span>}
                </div>
              )}
              {lerRecebimentoPalete(o.recebimento_palete) !== 'sem_exigencia' && <p className="text-xs text-muted-foreground">Recebimento: {OPCOES_RECEBIMENTO_PALETE.find(p => p.id === lerRecebimentoPalete(o.recebimento_palete))?.rotulo}</p>}
              {faltaOrdemCompra(!!o.empresas?.exige_ordem_compra, o.ordem_compra_cliente) && <p className="text-xs text-destructive">Informe a ordem de compra no orçamento do Atendimento antes de aprovar ou liberar o pedido.</p>}
              {o.observacao_aprovacao && <p className="text-xs text-muted-foreground">Observação da aprovação: {o.observacao_aprovacao}</p>}

              {separacao && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={cn("inline-flex min-w-0 items-center gap-1 rounded-full border px-2 py-0.5 font-medium", separacao.situacao === "separado" ? COR_ITEM.em_estoque : COR_ITEM.em_producao)} data-testid="separacao-pedido">
                    <MapPin className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">{descreverSeparacao(separacao)}</span>
                  </span>
                  {separacao.concluidaEm && <span className="text-muted-foreground">Separado em {dataBr(separacao.concluidaEm)}</span>}
                  {descreverQuemSeparou(separacao) && <span className="min-w-0 break-words text-muted-foreground" data-testid="quem-separou">{descreverQuemSeparou(separacao)}</span>}
                  <Link to="/estoque/localizacoes" className="text-primary underline-offset-2 hover:underline">Ver no mapa</Link>
                  {!motivoNaoCancelarSeparacao({ etapa: o.etapa, faturadoParcial: !!o.faturado_parcial_em }) && <CancelarSeparacao pedidoId={o.id} onFeito={() => clienteQuery.invalidateQueries({ queryKey: ["monitor-pedidos"] })}>{(abrir, cancelando) =>
                    <button type="button" disabled={cancelando} onClick={abrir} className="inline-flex items-center gap-1 text-destructive underline-offset-2 hover:underline" data-testid="cancelar-separacao"><Ban className="h-3.5 w-3.5" />Cancelar separação</button>}</CancelarSeparacao>}
                </div>
              )}

              {textoDesfeita && <p className="break-words text-xs text-muted-foreground" data-testid="separacao-desfeita">{textoDesfeita}</p>}

              {(o.saldo_do_pedido_id || o.faturado_parcial_em) && (
                <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="pedido-parcial">
                  {o.faturado_parcial_em && <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 font-medium text-warning">Faturamento parcial em {dataBr(o.faturado_parcial_em)}</span>}
                  {o.faturado_parcial_em && (saldosDe.get(o.id) ?? []).map((s) => <span key={s.id} className="text-muted-foreground">O que faltou está no pedido de saldo nº {curto(s.id)}</span>)}
                  {o.faturado_parcial_em && !(saldosDe.get(o.id) ?? []).length && <span className="text-muted-foreground">Sem pedido de saldo em aberto</span>}
                  {o.saldo_do_pedido_id && <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-medium text-primary">Saldo do pedido nº {curto(o.saldo_do_pedido_id)}</span>}
                </div>
              )}

              {a && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium", COR_PEDIDO[a.situacao])} data-testid="situacao-pedido">
                    {a.situacao === "pronto" ? <PackageCheck className="h-3.5 w-3.5" /> : a.situacao === "sem_cobertura" ? <AlertTriangle className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
                    {ROTULO_SITUACAO_PEDIDO[a.situacao]}
                  </span>
                  {a.previsao && <span className="text-muted-foreground">Previsão de material completo: <b className="text-foreground">{dataBr(a.previsao)}</b></span>}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {acoesDoEstagio(estagioDoPedido(o)).map((acao, n) => (
                  <Button key={acao.para} size="sm" variant={n === 0 ? "default" : "outline"} disabled={mover.isPending || (acao.exigeAprovador && !aprovador) || (["pedido", "a_faturar", "finalizado"].includes(acao.para) && faltaOrdemCompra(!!o.empresas?.exige_ordem_compra, o.ordem_compra_cliente))}
                    title={acao.exigeAprovador && !aprovador ? "Somente administrador ou gestor" : undefined} onClick={() => acionar(o, acao)}>{acao.rotulo}</Button>
                ))}
                {separacao?.situacao === "em_separacao" && <Button size="sm" variant="outline" onClick={() => setParcial({ id: o.id, cliente: nomeEmpresa(o.empresas) })}>Faturar o que foi separado</Button>}
                {o.saldo_do_pedido_id && !separacao && ["pedido", "aguardando_aprovacao"].includes(o.etapa) && <Button size="sm" variant="outline" className="text-destructive" onClick={() => setExcluirSaldo({ id: o.id, rotulo: curto(o.id) })}><Trash2 className="mr-1 h-3.5 w-3.5" />Excluir saldo</Button>}
                {(n => n > 0 && <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning" data-testid="pedido-alterado-separacao">{n === 1 ? "1 item alterado" : `${n} itens alterados`} na separação</span>)((o.orcamento_itens ?? []).filter((i: any) => descreverAjuste(i.quantidade_original, Number(i.quantidade) || 0)).length)}
                <Button size="sm" variant="ghost" className="ml-auto" aria-expanded={expandido} onClick={() => mudarParam("pedido", expandido ? null : o.id)}>
                  {expandido ? <ChevronUp className="mr-1 h-4 w-4" /> : <ChevronDown className="mr-1 h-4 w-4" />}Itens ({(o.orcamento_itens ?? []).length})
                </Button>
              </div>

              {mostraProgresso && (
                <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="progresso-pedido">
                  <span className="font-medium">Separação {progresso.percentual}%</span>
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" aria-hidden><span className="block h-full rounded-full bg-success" style={{ width: `${Math.min(100, progresso.percentual)}%` }} /></span>
                  {progresso.temSaldo && <span className="text-muted-foreground">{(n => n === 1 ? "1 item ficou" : `${n} itens ficaram`)(progresso.linhas.filter((l) => l.saldo > 0).length)} de saldo</span>}
                  {!expandido && <span className="text-muted-foreground">Abra os itens para ver por depósito</span>}
                </div>
              )}

              {expandido && mostraProgresso && (
                <div className="space-y-1 rounded-md border p-2" data-testid="separacao-por-setor">
                  <p className="text-xs font-medium">Separação por item e por depósito</p>
                  {progresso.linhas.map((l) => (
                    <div key={l.produtoId} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-testid="linha-progresso">
                      <span className="min-w-0 flex-1 basis-40 truncate">{l.nome}</span>
                      <span className="tabular-nums text-muted-foreground">pedido {qtd(l.pedida)}{l.unidade ? ` ${l.unidade}` : ""}</span>
                      <span className={cn("rounded-full border px-2 py-0.5 font-medium tabular-nums", l.percentual >= 100 ? COR_ITEM.em_estoque : l.percentual > 0 ? COR_ITEM.em_producao : "border-border text-muted-foreground")}>{l.percentual}% separado</span>
                      {l.setores.map((s) => <span key={s.setor} className="rounded-full border border-border bg-muted/50 px-2 py-0.5 tabular-nums">{s.setor}: {s.percentual}% ({qtd(s.quantidade)})</span>)}
                      {l.saldo > 0 && <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-medium tabular-nums text-primary">Saldo: {qtd(l.saldo)}{l.unidade ? ` ${l.unidade}` : ""} · pedido nº {l.pedidosSaldo.map(curto).join(", ")}</span>}
                      {l.falta > 0 && <span className="tabular-nums text-muted-foreground">falta separar {qtd(l.falta)}</span>}
                    </div>
                  ))}
                </div>
              )}

              {expandido && (
                <div className="space-y-1 border-t pt-2">
                  <details className="rounded-md border border-border p-2">
                    <summary className="cursor-pointer text-xs font-medium">Histórico da preparação e locais após cancelamento</summary>
                    <div className="mt-2"><EtapasSeparacao pedidoId={o.id} produtos={new Map((o.orcamento_itens ?? []).map((i: any) => [i.produto_id, i.produtos?.nome ?? 'Produto']))} /></div>
                  </details>
                  {(o.orcamento_itens ?? []).map((i: any, n: number) => {
                    const item = a?.itens[n];
                    const desconto = Number(i.preco_original) > 0 && Number(i.preco_unitario) < Number(i.preco_original) ? (1 - Number(i.preco_unitario) / Number(i.preco_original)) * 100 : 0;
                    return (
                      <div key={`${i.produto_id}-${n}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/40 px-2 py-1.5 text-sm">
                        <span className="min-w-0 flex-1 basis-48 truncate">{i.produtos?.nome ?? "Produto"}</span>
                        <span className="text-xs tabular-nums text-muted-foreground">{qtd(i.quantidade)} × {brl(i.preco_unitario)}{desconto > 0 && ` (−${desconto.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`}</span>
                        {descreverAjuste(i.quantidade_original, Number(i.quantidade) || 0, i.produtos?.unidade) && <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning" data-testid="ajuste-separacao" title="Quantidade alterada na separação do pedido">{descreverAjuste(i.quantidade_original, Number(i.quantidade) || 0, i.produtos?.unidade)}</span>}
                        {item && (
                          <>
                            <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", COR_ITEM[item.situacao])}>{ROTULO_SITUACAO_ITEM[item.situacao]}</span>
                            <span className="w-full text-xs text-muted-foreground sm:w-auto">
                              {item.doEstoque > 0 && `${qtd(item.doEstoque)} em estoque`}
                              {item.origens.map((og) => ` · ${qtd(og.quantidade)} ${og.tipo === "producao" ? `na OP nº ${og.numero ?? ""}, pronto em` : `na compra nº ${og.numero ?? ""}, chega em`} ${dataBr(og.data)}`).join("")}
                              {item.falta > 0 && ` · faltam ${qtd(item.falta)}`}
                            </span>
                            {item.falta > 0 && (item.produzido ? (
                              <Button size="sm" variant="outline" asChild><Link to={`/producao/encarregado?aba=ordens&novo=1&produto=${i.produto_id}&quantidade=${item.falta}&pedido=${o.id}`}><Factory className="mr-1 h-3.5 w-3.5" />Criar ordem de produção</Link></Button>
                            ) : (
                              <Button size="sm" variant="outline" asChild><Link to={`/compras/pedidos?novo=1&produto=${i.produto_id}&quantidade=${item.falta}`}><ShoppingCart className="mr-1 h-3.5 w-3.5" />Criar pedido de compra</Link></Button>
                            ))}
                          </>
                        )}
                      </div>
                    );
                  })}
                  {aba === "aguardando_aprovacao" && o.empresa_id && <TitulosEmAberto empresaId={o.empresa_id} podeBaixar={aprovador} />}
                </div>
              )}
            </CardContent></Card>
          );
        })}
      </div>

      <FaturarParcialDialog pedidoId={parcial?.id ?? null} cliente={parcial?.cliente} onFechar={() => setParcial(null)}
        onFeito={() => { setParcial(null); clienteQuery.invalidateQueries({ queryKey: ["monitor-pedidos"] }); }} />
      <DeleteConfirmDialog open={!!excluirSaldo} onOpenChange={(a) => !a && setExcluirSaldo(null)} onConfirm={() => excluirSaldo && excluir.mutate(excluirSaldo.id)} isLoading={excluir.isPending}
        title="Excluir pedido de saldo" description={`O pedido de saldo nº ${excluirSaldo?.rotulo ?? ""} será excluído: o que faltou do pedido original não será mais separado nem faturado. Esta ação não pode ser desfeita.`} />

      <Dialog open={!!devolver} onOpenChange={(a) => !a && setDevolver(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Devolver pedido {devolver?.rotulo} ao vendedor</DialogTitle>
            <DialogDescription>O pedido volta a ser orçamento para o vendedor corrigir e enviar de novo.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="obs-devolucao">Observação para o vendedor</Label>
            <Textarea id="obs-devolucao" value={observacao} maxLength={500} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: ajustar o preço do item X ou regularizar os títulos vencidos" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDevolver(null)}>Cancelar</Button>
            <Button onClick={() => { if (devolver) mover.mutate({ id: devolver.id, para: devolver.para, obs: observacao.trim() }); setDevolver(null); }}>Devolver</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Títulos a receber ainda em aberto do cliente; administrador ou gestor registra o recebimento. */
function TitulosEmAberto({ empresaId, podeBaixar }: { empresaId: string; podeBaixar: boolean }) {
  const clienteQuery = useQueryClient();
  const hoje = new Date().toISOString().slice(0, 10);
  const { data: titulos = [], isLoading } = useQuery({
    queryKey: ["titulos-em-aberto", empresaId],
    queryFn: async () => {
      const { data, error } = await sb.from("fiscal_titulos").select("id, parcela, vencimento, valor").eq("empresa_id", empresaId).eq("tipo", "receber").neq("situacao", "cancelado").is("recebido_em", null).order("vencimento");
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });
  const baixar = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: string | null }) => {
      const { data: gravado, error } = await sb.from("fiscal_titulos").update({ recebido_em: data }).eq("id", id).select("recebido_em").single();
      if (error) throw error;
      if ((gravado.recebido_em ?? null) !== data) throw new Error("sem permissão");
    },
    onSuccess: (_r, v) => {
      clienteQuery.invalidateQueries({ queryKey: ["titulos-em-aberto", empresaId] });
      if (v.data) toast.success("Recebimento registrado", { action: { label: "Desfazer", onClick: () => baixar.mutate({ id: v.id, data: null }) } });
    },
    onError: () => toast.error("Não foi possível registrar o recebimento"),
  });
  if (isLoading) return <p className="text-xs text-muted-foreground">Carregando títulos...</p>;
  if (!titulos.length) return <p className="text-xs text-muted-foreground">Cliente sem títulos a receber em aberto.</p>;
  return (
    <div className="space-y-1 rounded-md border p-2" data-testid="titulos-em-aberto">
      <p className="text-xs font-medium">Títulos a receber em aberto: {brl(titulos.reduce((s, t) => s + Number(t.valor), 0))}</p>
      {titulos.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-2 text-xs">
          <span className={cn("min-w-0 flex-1", t.vencimento < hoje && "font-medium text-destructive")}>Parcela {t.parcela} · vence {dataBr(t.vencimento)}{t.vencimento < hoje && " (vencido)"}</span>
          <span className="tabular-nums">{brl(t.valor)}</span>
          {podeBaixar && <Button size="sm" variant="outline" className="h-7" disabled={baixar.isPending} onClick={() => baixar.mutate({ id: t.id, data: hoje })}>Registrar recebimento</Button>}
        </div>
      ))}
      <Badge variant="outline" className="text-[10px] font-normal">Depois de regularizar, devolva o pedido ou aprove.</Badge>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Ban, Bot, Boxes, CalendarX, Hourglass, Info, CalendarDays, PackageCheck, LayoutList, CircleCheck, Factory, FlaskConical, ListChecks, PlayCircle, Plus, Search, Settings, ShoppingBag, Trash2, Wrench, type LucideIcon } from "lucide-react";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Chip, Titulo } from "@/components/producao/comum";
import { ConfigProducao } from "@/components/producao/ConfigProducao";
import { PedidosAgendaProducao } from "@/components/producao/PedidosAgendaProducao";
import { GerarProducaoAutomatica } from "@/components/producao/GerarProducaoAutomatica";
import { ReposicaoProducao } from "@/components/producao/ReposicaoProducao";
import { Carregando, Dica, ErroCarga, EstadoVazio, OpcaoCartao, Passos, RodapePassos } from "@/components/producao/visual";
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
      {!unified && <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex min-w-0 items-center gap-2.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Factory className="h-4 w-4" /></span><div className="min-w-0"><h2 className="text-base font-semibold">Ordens de produção</h2><p className="text-xs text-muted-foreground">Criação, progresso e controle das ordens.</p></div></div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Dialog><DialogTrigger asChild><Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs"><Info className="h-3.5 w-3.5" />Ajuda e legenda</Button></DialogTrigger>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Ordens de produção: ajuda e legenda</DialogTitle><DialogDescription>Entenda os sinais e o caminho de cada ordem.</DialogDescription></DialogHeader>
              <div className="space-y-4 text-sm">
                <section className="space-y-2"><h3 className="font-semibold">Situações</h3>{Object.entries(STATUS_VISUAL).map(([id, st]) => <div key={id} className="flex items-start gap-2"><Chip tom={st.tom}>{st.rotulo}</Chip><p className="min-w-0 flex-1 text-xs text-muted-foreground">{id === "aberta" ? "Ordem criada, ainda não iniciada." : id === "em_producao" ? "Produção em andamento." : id === "concluida" ? "Ordem finalizada." : "Ordem cancelada."}</p></div>)}<div className="flex items-start gap-2"><Chip tom="ruim">Previsão vencida</Chip><p className="min-w-0 flex-1 text-xs text-muted-foreground">Ordem aberta ou em produção com previsão anterior a hoje.</p></div></section>
                <section className="space-y-2 border-t pt-3"><h3 className="font-semibold">Como usar</h3><ol className="list-inside list-decimal space-y-2 text-xs text-muted-foreground"><li>Use Nova ordem e siga as etapas: produto, motivo e prazo.</li><li>Veja a previsão e ajuste a sequência em O que produzir.</li><li>Registre a quantidade produzida no Apontamento ou na Rotina do Setor.</li><li>Com tudo produzido, conclua no Apontamento para registrar a entrada no estoque.</li></ol></section>
                <p className="rounded-lg bg-muted p-2.5 text-xs text-muted-foreground">A barra indica a quantidade produzida em relação à planejada. Perda mostra a quantidade registrada como perda; 100% produzido não substitui a conclusão da ordem.</p>
              </div>
            </DialogContent>
          </Dialog>
          {!novo && aba === "ordens" && <Button size="sm" className="h-8 gap-1 text-xs" onClick={abrirNova}><Plus className="h-3.5 w-3.5" />Nova ordem</Button>}
        </div>
      </div>}
      <Tabs value={aba} onValueChange={irAba} className="space-y-3">
        {!unified && <TabsList className="grid h-auto w-full grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border/60 p-0 md:grid-cols-4">{ABAS_ORDENS.map(([id, rotulo, Icone]) => <TabsTrigger key={id} value={id} aria-label={rotulo} title={rotulo} className="min-w-0 justify-start gap-2 whitespace-normal rounded-none bg-card px-3 py-2.5 text-left text-xs shadow-none hover:bg-muted/50 data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none"><Icone className="h-4 w-4 shrink-0" /><span>{id === "ordens" ? "Ordens" : id === "automatico" ? "Geração automática" : id === "reposicao" ? "Reposição de estoque" : "Configuração"}</span></TabsTrigger>)}</TabsList>}
        <TabsContent value="ordens" className="mt-0 space-y-3">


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
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1" role="tablist" aria-label="Situação das ordens" data-testid="ordens-filtros">{filtros.map(f => { const ativo = situacao === f.id, Icone = ICONE_FILTRO[f.id] ?? LayoutList, total = doFiltro(f.id).length + (unified && ["todas", "andamento", "reposicoes", "pendentes"].includes(f.id) && dadosPcp ? reposicoesSugeridas(dadosPcp).length : 0) + (unified && ["todas", "andamento", "pendentes"].includes(f.id) && dadosPcp ? necessidadesDePedidos(dadosPcp).length : 0);
            return <Button key={f.id} type="button" role="tab" aria-selected={ativo} variant="ghost" title={f.rotulo} onClick={() => definir("situacao", f.id)} aria-label={f.rotulo} className={cn("flex h-8 min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 text-[11px] font-medium transition-colors sm:flex-none", ativo ? "bg-primary/10 font-semibold text-primary hover:bg-primary/15 hover:text-primary" : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground")}>
              <Icone className="h-4 w-4 shrink-0" /><span className="hidden min-w-0 truncate md:inline">{(unified ? ROTULO_CURTO[f.id] : ({ atrasadas: "Vencidas", andamento: "Em andamento" } as Record<string, string>)[f.id]) ?? f.rotulo}</span>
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
      {!unified && !!visiveis.length && <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="font-medium">{visiveis.length} {visiveis.length === 1 ? "ordem" : "ordens"}{situacao !== "todas" || busca ? " neste filtro" : " cadastradas"}</span><span className="hidden sm:inline">Acompanhe o progresso e ajuste a previsão.</span></div>}
      <div className="grid min-w-0 gap-2">
        {visiveis.filter(() => !unified).map((o) => { const st = STATUS_VISUAL[o.status] ?? STATUS_VISUAL.aberta, feito = Number(o.quantidade) > 0 ? Math.min(100, (Number(o.quantidade_produzida) / Number(o.quantidade)) * 100) : 0;
          const Icone = o.orcamento_id ? ShoppingBag : MOTIVO_VISUAL[o.motivo]?.icone ?? Factory;
          return (
          <Card key={o.id} data-testid="ordem-producao" className={cn("min-w-0 overflow-hidden rounded-xl shadow-none transition-colors hover:border-primary/40", atrasada(o) && "border-destructive/40")}>
            <CardContent className="p-0">
              <div className="flex min-w-0 items-start gap-2.5 p-3">
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", o.motivo === "reposicao_estoque" ? "bg-success/10 text-success" : "bg-primary/10 text-primary")}><Icone className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[11px] font-semibold text-muted-foreground">OP nº {o.numero}</span><Chip tom={st.tom}>{st.rotulo}</Chip>{atrasada(o) && <Chip tom="ruim">Previsão vencida</Chip>}</div><h3 className="mt-1 break-words text-sm font-semibold leading-snug">{o.produtos?.nome}</h3>
                  <p className="mt-1 break-words text-xs text-muted-foreground" data-testid="motivo-producao">{rotuloMotivo({ motivo: o.motivo, pedido: curto(o.orcamento_id), unidade: unidades.find((u) => u.id === o.reposicao_unidade_id)?.nome })}{o.motivo_detalhe && <> · {o.motivo_detalhe}</>}{o.orcamento_id && <> · <Link className="text-primary underline underline-offset-2" to={`/monitor-pedidos?aba=pedido&pedido=${o.orcamento_id}`}>Ver pedido</Link></>}</p>
                </div>
                {o.status !== "concluida" && <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive" aria-label="Excluir ordem de produção" onClick={() => setExcluir(o)}><Trash2 className="h-3.5 w-3.5" /></Button>}
              </div>
              <div className="grid min-w-0 grid-cols-2 gap-3 px-3 pb-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="col-span-2 min-w-0 sm:col-span-1"><div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-1 text-xs"><span className="inline-flex items-center gap-1 text-muted-foreground"><PackageCheck className="h-3.5 w-3.5" />Produzido <strong className="font-semibold tabular-nums text-foreground">{qtd(o.quantidade_produzida)} / {qtd(o.quantidade)}</strong></span><span className="font-semibold tabular-nums">{Math.round(feito)}%</span></div><Progress value={feito} className="h-1.5" aria-label="Quanto já foi produzido" /></div>
                <div className="min-w-0 border-l pl-3"><p className="text-[10px] text-muted-foreground">Perda registrada</p><p className="mt-0.5 text-xs font-medium tabular-nums">{qtd(o.quantidade_perda)}</p></div>
                <div className="min-w-0 border-l pl-3"><p className="flex items-center gap-1 text-[10px] text-muted-foreground"><CalendarDays className="h-3 w-3" />Criada em</p><p className="mt-0.5 text-xs font-medium">{dataBr(o.created_at)}</p></div>
              </div>
              {o.observacoes && <p className="mx-3 mb-3 break-words rounded-md bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">{o.observacoes}</p>}
              <div className="flex min-w-0 flex-wrap items-end gap-2 border-t bg-muted/30 px-3 py-2">
                <label className="min-w-0 flex-1 basis-32 space-y-1 text-[10px] text-muted-foreground">Previsão
                  <Input type="date" className="h-8 w-full bg-background text-xs" aria-label={`Previsão da OP nº ${o.numero}`} defaultValue={o.data_prevista} disabled={["concluida", "cancelada"].includes(o.status)} onBlur={(e) => e.target.value && e.target.value !== o.data_prevista && atualizar(o.id, { data_prevista: e.target.value })} />
                </label>
                <label className="min-w-0 flex-1 basis-32 space-y-1 text-[10px] text-muted-foreground">Situação
                  <Select value={o.status} disabled={o.status === "concluida"} onValueChange={(v) => atualizar(o.id, { status: v })}>
                    <SelectTrigger className="h-8 w-full bg-background text-xs" aria-label="Situação da ordem de produção"><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUS.filter(([v]) => v !== "concluida" || o.status === "concluida").map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </label>
                {emAndamento(o) && <Button size="sm" variant="outline" className="h-8 gap-1.5 bg-background text-xs" asChild><Link to="/producao/apontamento"><PlayCircle className="h-3.5 w-3.5" />Apontar e concluir</Link></Button>}
              </div>
            </CardContent>
          </Card>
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

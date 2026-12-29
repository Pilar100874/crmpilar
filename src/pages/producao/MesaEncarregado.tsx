import { useEffect, useMemo, useRef } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Bot, Clock, ListChecks, ListOrdered, PackageX, Settings, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mensagemErro, sb, Titulo } from "@/components/producao/comum";
import { FaltaMaterialProducao } from "@/components/producao/FaltaMaterialProducao";
import { HorasExtrasProducao } from "@/components/producao/HorasExtrasProducao";
import { ConfigProducao } from "@/components/producao/ConfigProducao";
import { RotinaDoDia } from "@/components/producao/RotinaDoDia";
import { PrevisoesProducao } from "@/components/producao/PrevisoesProducao";
import { Carregando, ErroCarga, PrimeirosPassos } from "@/components/producao/visual";
import { usePlanejamentoAutomatico } from "@/hooks/usePlanejamentoAutomatico";
import { rodarPilotoAutomatico, useDadosProducao } from "@/hooks/useProducao";
import { faltasDeMaterial } from "@/lib/producao/acompanhamento";
import { ajusteAutomatico, hojeIso, montarEntrada } from "@/lib/producao/dadosProducao";
import { ordemAtrasada, planejar } from "@/lib/producao/planejamento";
import { planoComNecessidades } from "@/lib/producao/linhasAgenda";
import { necessidadesDePedidos } from "@/lib/producao/necessidadesPedidos";
import { cn } from "@/lib/utils";

import AgendaProducaoDia from "./AgendaProducaoDia";
import OrdensProducao from "./OrdensProducao";


const ABAS = [
  ["producao", "O que produzir", "Itens dos pedidos e, depois, o estoque mínimo: matéria-prima em cascata e sequência", ListOrdered],
  ["materias", "Matéria-prima faltante", "O que falta, para qual pedido ou reposição, e quanto comprar", PackageX],
  ["horas", "Horas extras", "Simular o efeito nos prazos e lançar horas extras", Clock],
  ["config", "Configurações", "Turno, prazos, geração de ordens e limpeza das máquinas", Settings],
  ["rotina", "Rotina do Dia", "Acompanhar o dia, consultar ordens e geração automática", ListChecks],
] as const;
const ABAS_ROTINA = [["hoje", "Hoje"], ["historico", "Histórico de ordens"], ["automatico", "Geração automática"]] as const;
const VISOES_DO_DIA = ["maquinas", "pessoas", "materias", "conferencia", "ficha"];
/** Old tab names (links, bookmarks, buttons inside the panels) and where each one lives now. */
const ABAS_ANTIGAS: Record<string, { aba: string; ver?: string; ordensVer?: string; rotinaVer?: string }> = {
  acompanhar: { aba: "rotina" }, ocorrencias: { aba: "rotina" }, previsoes: { aba: "materias" }, fila: { aba: "producao" },
  materia: { aba: "rotina", ver: "conferencia" }, ficha: { aba: "rotina", ver: "ficha" },
  reposicao: { aba: "producao" },
};
const destinoDe = (aba: string, ver: string | null) => (aba === "agenda" ? { aba: ver && VISOES_DO_DIA.includes(ver) ? "rotina" : "producao" } : ABAS_ANTIGAS[aba]);

/** Supervisor desk: simulate before approving, or let the system manage the plan on its own. */
export default function MesaEncarregado() {
  const { data, isLoading, isError, estabelecimentoId, usuarioId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams();
  const abaParam = params.get("aba") ?? "";
  const aba = ABAS.some(a => a[0] === abaParam) ? abaParam : "producao";
  const rotinaVer = ABAS_ROTINA.some(a => a[0] === params.get("rotinaVer")) ? params.get("rotinaVer")! : "hoje";
  const hoje = hojeIso();
  usePlanejamentoAutomatico(data, hoje, estabelecimentoId, recarregar);
  const plano = useMemo(() => (data ? planejar(montarEntrada(data, hoje)) : null), [data, hoje]);
  // Same cascade the shortage screen shows: the queue first, then the minimum-stock needs still without an order.
  const faltasMaterial = useMemo(() => (data ? faltasDeMaterial(planoComNecessidades(data, hoje).plano, data.compras, hoje).filter(f => f.situacao !== "compra_cobre") : []), [data, hoje]);
  const ajuste = useMemo(() => (data ? ajusteAutomatico(data, hoje) : null), [data, hoje]);

  const aplicarAjuste = async (automatico: boolean) => {
    if (!ajuste) return;
    const { error } = await sb.rpc("producao_aplicar_plano", { p_itens: ajuste.itens, p_tipo: ajuste.remanejadas ? "remanejamento" : ajuste.agrupadas ? "agrupamento" : "prioridade", p_resumo: `${automatico ? "Piloto automático: " : ""}${ajuste.resumo}`, p_automatico: automatico });
    if (error) return toast.error(mensagemErro(error, "Não foi possível aplicar o ajuste do plano"));
    toast.success(`${automatico ? "Piloto automático: " : ""}${ajuste.resumo}`); recarregar();
  };
  // Self-management runs on the server; with this screen open it is asked to replan as soon as the saved plan no longer matches.
  const aplicado = useRef("");
  useEffect(() => {
    if (!data?.config.piloto_automatico || !ajuste?.mudou) return;
    const assinatura = JSON.stringify(ajuste.itens);
    if (aplicado.current === assinatura) return;
    aplicado.current = assinatura;
    void rodarPilotoAutomatico().then(r => { if (r.erro) toast.error(r.erro); else if (r.ajustadas) { toast.success(`Piloto automático: ${ajuste.resumo}`); recarregar(); } });
  }, [data, ajuste]); // eslint-disable-line react-hooks/exhaustive-deps

  const alternarPiloto = async (ligado: boolean) => {
    const { error } = await sb.from("producao_config").upsert({ estabelecimento_id: estabelecimentoId, piloto_automatico: ligado, updated_at: new Date().toISOString() });
    if (error) return toast.error("Não foi possível alterar o piloto automático");
    toast.success(ligado ? "Piloto automático ligado" : "Piloto automático desligado"); recarregar();
  };


  const antigo = abaParam === "ordens"
    ? params.get("ordensVer") === "config" ? { aba: "config" }
      : params.get("novo") === "1" ? { aba: "producao" }
      : { aba: "rotina", rotinaVer: params.get("ordensVer") === "automatico" ? "automatico" : "historico" }
    : destinoDe(abaParam, params.get("ver"));
  if (antigo) {
    const destino = new URLSearchParams(params); destino.set("aba", antigo.aba);
    if (antigo.ver) destino.set("ver", antigo.ver); else if (antigo.aba !== "rotina") destino.delete("ver");
    if (antigo.rotinaVer) destino.set("rotinaVer", antigo.rotinaVer);
    if (antigo.ordensVer) destino.set("ordensVer", antigo.ordensVer); else destino.delete("ordensVer");
    return <Navigate to={`/producao/encarregado?${destino}`} replace />;
  }
  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !data || !plano) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;
  const atrasadas = plano.ordens.filter(ordemAtrasada).length;
  /** Opens one of the desk areas; filters and sub-views of the area being left do not follow. */
  const irAba = (v: string) => setParams(p => {
    const d = v === "ordens" ? { aba: "rotina", rotinaVer: "historico" } : destinoDe(v, null) ?? { aba: v }, n = new URLSearchParams();
    for (const k of ["maquina", "setor"]) if (p.get(k)) n.set(k, p.get(k)!);
    n.set("aba", d.aba); if (d.ver) n.set("ver", d.ver); if (d.ordensVer) n.set("ordensVer", d.ordensVer);
    if (d.rotinaVer) n.set("rotinaVer", d.rotinaVer);
    return n;
  }, { replace: true });
  const avisos: Record<string, number> = { producao: atrasadas + necessidadesDePedidos(data).length, materias: faltasMaterial.length, rotina: data.ordens.filter(o => o.status === "aberta" || o.status === "em_producao").length };
  const AVISO: Record<string, string> = { producao: "com prazo em risco", materias: "em falta", rotina: "ordens em andamento" };

  return <div className="min-w-0 space-y-5 p-3 sm:p-6" data-testid="mesa-encarregado">
    <header className="-mx-3 -mt-3 border-b border-border/50 px-3 py-3 sm:-mx-6 sm:-mt-6 sm:px-6" data-testid="mesa-cabecalho">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <h1 className="font-cardTitle text-xl font-bold text-foreground sm:text-2xl">Mesa do Encarregado</h1>
          <div className="hidden h-7 w-px bg-border sm:block" />
          <p className="hidden text-sm font-medium text-foreground first-letter:uppercase sm:block">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
        <label className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-full border px-3 py-1.5 text-sm transition-colors sm:flex-none", data.config.piloto_automatico ? "border-primary/40 bg-primary/5" : "border-border/60 bg-card")}>
          <Bot className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium leading-tight">Piloto automático</span>
            <span className="block text-[11px] text-muted-foreground" data-testid="piloto-ultima">
              {data.config.piloto_automatico
                ? data.config.piloto_ultima_execucao ? `Ativo · ${new Date(data.config.piloto_ultima_execucao).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Ativo"
                : "Desligado"}
            </span>
          </span>
          <Switch checked={data.config.piloto_automatico} onCheckedChange={alternarPiloto} aria-label="Piloto automático" />
        </label>
      </div>
      </div>
    </header>
    <PrimeirosPassos dados={data} />
    {!data.config.piloto_automatico && !!ajuste?.remanejadas && (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-warning/50 bg-warning/5 px-3.5 py-2.5 text-sm">
        <TriangleAlert className="h-4 w-4 shrink-0 text-warning" />
        <p className="min-w-0 flex-1 basis-56">{ajuste.remanejadas} ordem(ns) em máquina parada. Ajuste sugerido: {ajuste.resumo}.</p>
        <Button size="sm" onClick={() => aplicarAjuste(false)}>Aplicar ajuste</Button>
      </div>
    )}

    <Tabs value={aba} onValueChange={irAba} className="space-y-4">
      <TabsList className="grid h-auto w-full grid-cols-2 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 p-0 sm:grid-cols-3 lg:grid-cols-5" data-testid="mesa-areas">
        {ABAS.map(([id, rotulo, texto, Icone]) => (
          <TabsTrigger key={id} value={id} title={texto} data-testid={`mesa-area-${id}`} className={cn("group flex h-auto min-h-[58px] min-w-0 items-center justify-between gap-2 whitespace-normal rounded-none bg-card px-3 py-2 text-left shadow-none transition-colors hover:bg-muted/50 data-[state=active]:bg-primary/5 data-[state=active]:shadow-none sm:min-h-[82px] sm:px-4")}>
            <span className="min-w-0">
              <span className="block break-words text-[11px] font-semibold leading-tight text-foreground group-data-[state=active]:text-primary sm:text-xs">{rotulo}</span>
              <span className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 sm:mt-1">
                <span className={cn("font-cardTitle text-base font-bold sm:text-2xl", avisos[id] ? "text-destructive" : "text-foreground")}>{id === "config" ? "—" : avisos[id] ?? 0}</span>
                <span className="min-w-0 break-words text-[10px] font-normal text-muted-foreground sm:text-[11px]">{id === "config" ? "ajustes da produção" : avisos[id] ? AVISO[id] : "sem pendência"}</span>
              </span>
            </span>
            <Icone className="hidden h-5 w-5 shrink-0 text-muted-foreground group-data-[state=active]:text-primary sm:block" />
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="producao" className="mt-0">{aba === "producao" && <OrdensProducao embedded unified />}</TabsContent>
      <TabsContent value="materias" className="mt-0 space-y-5">
        <FaltaMaterialProducao dados={data} hoje={hoje} />
        <details className="rounded-xl border bg-card p-3" data-testid="mesa-outras-quebras"><summary className="cursor-pointer text-sm font-semibold">Outras quebras previstas (equipe, máquina parada, prazo e ficha)</summary><div className="pt-3"><PrevisoesProducao dados={data} hoje={hoje} /></div></details>
      </TabsContent>
      <TabsContent value="horas" className="mt-0"><HorasExtrasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="config" className="mt-0"><ConfigProducao dados={data} estabelecimentoId={estabelecimentoId} recarregar={recarregar} /></TabsContent>
      <TabsContent value="rotina" className="mt-0 space-y-3">
        <Tabs value={rotinaVer} onValueChange={v => setParams(p => { const n = new URLSearchParams(p); n.set("rotinaVer", v); n.delete("situacao"); n.delete("busca"); return n; }, { replace: true })}>
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1" aria-label="Áreas da Rotina do Dia">
            {ABAS_ROTINA.map(([id, rotulo]) => <TabsTrigger key={id} value={id} className="min-h-9 min-w-0 gap-2 whitespace-normal rounded-md text-xs text-muted-foreground shadow-none data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none">{id === "hoje" ? <ListChecks className="hidden h-4 w-4 shrink-0 sm:block" /> : id === "historico" ? <ListOrdered className="hidden h-4 w-4 shrink-0 sm:block" /> : <Bot className="hidden h-4 w-4 shrink-0 sm:block" />}{rotulo}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="hoje" className="space-y-3">
        <RotinaDoDia dados={data} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId} recarregar={recarregar} irAba={irAba} />
        <section className="space-y-2.5" aria-label="Dados do dia" data-testid="mesa-dados-dia">
          <Titulo>Dados do dia: máquinas, pessoas e matérias-primas</Titulo>
          <AgendaProducaoDia embedded />
        </section>
          </TabsContent>
          <TabsContent value="historico">{aba === "rotina" && rotinaVer === "historico" && <OrdensProducao embedded rotina />}</TabsContent>
          <TabsContent value="automatico">{aba === "rotina" && rotinaVer === "automatico" && <OrdensProducao embedded rotina />}</TabsContent>
        </Tabs>
      </TabsContent>
    </Tabs>
  </div>;
}

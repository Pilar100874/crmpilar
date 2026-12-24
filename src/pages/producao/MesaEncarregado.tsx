import { useEffect, useMemo, useRef } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { Bot, ListChecks, CalendarClock, CalendarDays, CalendarX, ClipboardList, Clock, Layers, PackageX, TriangleAlert, UserRound, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Chip, mensagemErro, sb, Titulo } from "@/components/producao/comum";
import { AcompanhamentoProducao } from "@/components/producao/AcompanhamentoProducao";
import { FaltaMaterialProducao } from "@/components/producao/FaltaMaterialProducao";
import { HorasExtrasProducao } from "@/components/producao/HorasExtrasProducao";
import { OcorrenciasProducao } from "@/components/producao/OcorrenciasProducao";
import { RotinaDoDia } from "@/components/producao/RotinaDoDia";
import { PrevisoesProducao } from "@/components/producao/PrevisoesProducao";
import { CabecalhoPcp, Carregando, ErroCarga, Indicador, PrimeirosPassos } from "@/components/producao/visual";
import { rodarPilotoAutomatico, useDadosProducao } from "@/hooks/useProducao";
import { agendaDosDias, faltasDeMaterial } from "@/lib/producao/acompanhamento";
import { ajusteAutomatico, hojeIso, montarEntrada } from "@/lib/producao/dadosProducao";
import { ordemAtrasada, planejar } from "@/lib/producao/planejamento";
import { resumoDosSetores } from "@/lib/producao/setoresProducao";
import { cn } from "@/lib/utils";

import AgendaProducaoDia from "./AgendaProducaoDia";


const ABAS = [
  ["rotina", "Rotina do dia", ListChecks],
  ["agenda", "Pedidos, ordens e reposições", CalendarClock],
  ["acompanhar", "Hoje e próximos dias", CalendarDays],
  ["previsoes", "Falta de material", TriangleAlert],
  ["horas", "Horas extras", Clock],
  ["ocorrencias", "Paradas e faltas", Wrench],
] as const;
const REDIRECT_ABAS: Record<string, string> = {
  materia: "/producao/encarregado?aba=agenda&ver=conferencia",
  ficha: "/producao/encarregado?aba=agenda&ver=ficha",
  fila: "/producao/encarregado?aba=ordens&ordensVer=fila",
  reposicao: "/producao/encarregado?aba=ordens&ordensVer=reposicao",
  config: "/producao/encarregado?aba=ordens&ordensVer=config",
};

/** Supervisor desk: simulate before approving, or let the system manage the plan on its own. */
export default function MesaEncarregado() {
  const { data, isLoading, isError, estabelecimentoId, usuarioId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams();
  const abaParam = params.get("aba") ?? "";
  const aba = ABAS.some(a => a[0] === abaParam) ? abaParam : "rotina";
  const hoje = hojeIso();
  const plano = useMemo(() => (data ? planejar(montarEntrada(data, hoje)) : null), [data, hoje]);
  const faltasMaterial = useMemo(() => (data && plano ? faltasDeMaterial(plano, data.compras, hoje).filter(f => f.situacao !== "compra_cobre") : []), [data, plano, hoje]);
  const paraHoje = useMemo(() => (data && plano ? agendaDosDias(plano, data.requisicoes, [hoje])[0].ordens : 0), [data, plano, hoje]);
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


  if (abaParam === "ordens") {
    const destino = new URLSearchParams(params); destino.set("aba", "agenda"); destino.set("ver", "pedidos");
    return <Navigate to={`/producao/encarregado?${destino}`} replace />;
  }
  if (REDIRECT_ABAS[abaParam]) return <Navigate to={REDIRECT_ABAS[abaParam]} replace />;
  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !data || !plano) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;
  const atrasadas = plano.ordens.filter(ordemAtrasada).length, faltasHoje = data.faltas.filter(f => f.data === hoje).length;
  const irAba = (v: string) => setParams(p => { const n = new URLSearchParams(p); n.set("aba", v); return n; }, { replace: true });
  const avisos: Record<string, number> = { rotina: (data.diasAprovados ?? []).some(a => a.data === hoje) ? 0 : 1, ocorrencias: data.paradas.length + faltasHoje, previsoes: faltasMaterial.length || plano.alertas.length };
  const setoresResumo = resumoDosSetores(data.maquinas, data.setores ?? [], usuarioId, { paradas: data.paradas, requisicoes: data.requisicoes, ordens: plano.ordens });

  return <div className="min-w-0 space-y-5 p-3 sm:p-6" data-testid="mesa-encarregado">
    <CabecalhoPcp icone={ClipboardList} titulo="Mesa do Encarregado" descricao="Comece pela rotina do dia: faltas, máquinas, equipe e aprovação da sequência. Depois acompanhe e antecipe problemas."
      acoes={<div className="flex w-full items-center gap-2 sm:w-auto">
        <label className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm transition-colors sm:flex-none", data.config.piloto_automatico ? "border-primary/40 bg-primary/10" : "bg-card")}>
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
      </div>} />
    <PrimeirosPassos dados={data} />
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4" data-testid="mesa-resumo">
      <Indicador icone={CalendarDays} rotulo="Previsto para hoje" valor={paraHoje} detalhe={`${plano.ordens.length} ordem(ns) na fila`} tom="primario" aoClicar={() => irAba("acompanhar")} />
      <Indicador icone={CalendarX} rotulo="Prazos em risco" valor={atrasadas} detalhe={atrasadas ? "simular horas extras" : "todas no prazo"} tom={atrasadas ? "ruim" : "bom"} aoClicar={() => irAba("horas")} testId="mesa-prazos" />
      <Indicador icone={PackageX} rotulo="Material em falta" valor={faltasMaterial.length} detalhe={faltasMaterial.length ? "ver o que comprar" : "estoque cobre a fila"} tom={faltasMaterial.length ? "ruim" : "bom"} aoClicar={() => irAba("previsoes")} testId="mesa-falta-material" />
      <Indicador icone={Wrench} rotulo="Paradas e faltas hoje" valor={data.paradas.length + faltasHoje} detalhe={`${data.paradas.length} máquina(s) · ${faltasHoje} falta(s)`} tom={data.paradas.length ? "ruim" : faltasHoje ? "aviso" : "bom"} aoClicar={() => irAba("ocorrencias")} />
    </div>
    {!data.config.piloto_automatico && !!ajuste?.remanejadas && (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-warning/50 bg-warning/5 px-3.5 py-2.5 text-sm">
        <TriangleAlert className="h-4 w-4 shrink-0 text-warning" />
        <p className="min-w-0 flex-1 basis-56">{ajuste.remanejadas} ordem(ns) em máquina parada. Ajuste sugerido: {ajuste.resumo}.</p>
        <Button size="sm" onClick={() => aplicarAjuste(false)}>Aplicar ajuste</Button>
      </div>
    )}

    <Tabs value={aba} onValueChange={irAba} className="space-y-4">
      <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1 sm:grid-cols-3 xl:grid-cols-6">
        {ABAS.map(([id, rotulo, Icone]) => (
          <TabsTrigger key={id} value={id} className="min-w-0 gap-1.5 rounded-lg py-2 text-xs font-medium data-[state=active]:shadow-sm sm:text-sm">
            <Icone className="h-4 w-4 shrink-0" />
            <span className="truncate">{rotulo}</span>
            {!!avisos[id] && <span className="rounded-full bg-destructive/15 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-destructive">{avisos[id]}</span>}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="rotina" className="mt-0"><RotinaDoDia dados={data} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId} recarregar={recarregar} irAba={irAba} /></TabsContent>
      <TabsContent value="agenda" className="mt-0"><AgendaProducaoDia embedded /></TabsContent>
      <TabsContent value="acompanhar" className="mt-0 space-y-5">
        <AcompanhamentoProducao dados={data} hoje={hoje} irAba={irAba} />
        {!!setoresResumo.length && (
          <section className="space-y-2.5" aria-label="Setores" data-testid="mesa-setores">
            <Titulo>Setores</Titulo>
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              {setoresResumo.map(g => (
                <div key={g.setor?.id ?? "sem"} data-testid="mesa-setor" className={cn("flex h-full min-w-0 flex-col gap-2 rounded-xl border p-3 transition-colors", g.meu ? "border-primary/40 bg-primary/5" : !g.setor ? "border-warning/40 bg-warning/5" : "bg-card")}>
                  <div className="flex min-w-0 items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-primary" />
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold">{g.setor?.nome ?? "Sem setor"}</p>
                    {g.meu && <Chip tom="bom">Meu</Chip>}
                  </div>
                  {g.setor && <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><UserRound className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{g.setor.encarregado_nome ?? "Sem encarregado"}</span></p>}
                  <div className="flex flex-wrap gap-1"><Chip>{g.ordens} ordem(ns)</Chip>{!!g.paradas && <Chip tom="ruim">{g.paradas} parada(s)</Chip>}{!!g.aConferir && <Chip tom="aviso">{g.aConferir} a conferir</Chip>}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </TabsContent>
      <TabsContent value="previsoes" className="mt-0 space-y-5">
        <FaltaMaterialProducao dados={data} hoje={hoje} />
        <div className="space-y-2"><Titulo>Outras quebras previstas</Titulo><PrevisoesProducao dados={data} hoje={hoje} /></div>
      </TabsContent>
      <TabsContent value="horas" className="mt-0"><HorasExtrasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="ocorrencias" className="mt-0"><OcorrenciasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
    </Tabs>
  </div>;
}

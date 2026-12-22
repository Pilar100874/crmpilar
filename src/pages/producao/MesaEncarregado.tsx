import { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bot, Boxes, CalendarClock, CalendarDays, FileText, CalendarX, PackageX, ClipboardList, Clock, Layers, ListOrdered, PackageSearch, Settings, TriangleAlert, UserRound, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Chip, mensagemErro, sb, Titulo } from "@/components/producao/comum";
import { AgendaProducao } from "@/components/producao/AgendaProducao";
import { AcompanhamentoProducao } from "@/components/producao/AcompanhamentoProducao";
import { ConfigProducao } from "@/components/producao/ConfigProducao";
import { FaltaMaterialProducao } from "@/components/producao/FaltaMaterialProducao";
import { FichaSequenciaProducao } from "@/components/producao/FichaSequenciaProducao";
import { FilaProducao } from "@/components/producao/FilaProducao";
import { HorasExtrasProducao } from "@/components/producao/HorasExtrasProducao";
import { MateriaPrimaProducao } from "@/components/producao/MateriaPrimaProducao";
import { OcorrenciasProducao } from "@/components/producao/OcorrenciasProducao";
import { PrevisoesProducao } from "@/components/producao/PrevisoesProducao";
import { ReposicaoProducao } from "@/components/producao/ReposicaoProducao";
import { CabecalhoPcp, Carregando, ComoUsar, ErroCarga, Indicador, PrimeirosPassos } from "@/components/producao/visual";
import { rodarPilotoAutomatico, useDadosProducao } from "@/hooks/useProducao";
import { agendaDosDias, faltasDeMaterial } from "@/lib/producao/acompanhamento";
import { ajusteAutomatico, hojeIso, montarEntrada } from "@/lib/producao/dadosProducao";
import { ordemAtrasada, planejar } from "@/lib/producao/planejamento";
import { resumoDosSetores } from "@/lib/producao/setoresProducao";

const ABAS = [["acompanhar", "Hoje e próximos dias", CalendarDays], ["agenda", "Agenda de produção", CalendarClock], ["previsoes", "Falta de material e quebras", TriangleAlert], ["horas", "Simular horas extras", Clock], ["ficha", "Ficha completa", FileText], ["ocorrencias", "Faltas e máquinas paradas", Wrench], ["materia", "Conferir matéria-prima", PackageSearch], ["fila", "Mudar a fila", ListOrdered], ["reposicao", "Reposição de estoque", Boxes], ["config", "Configuração", Settings]] as const;
/** One line under the tabs saying what the open tab is for. */
const EXPLICA: Record<string, string> = {
  acompanhar: "O que o sistema planejou para hoje e para os próximos dias de trabalho, máquina por máquina, com o que ameaça cada ordem.",
  agenda: "A agenda dia a dia, por colaborador: o horário de cada item, quanto produzir no dia, a máquina, a equipe e a matéria-prima necessária com o saldo que sobra.",
  previsoes: "Veja com antecedência a matéria-prima que vai acabar antes de a fila terminar, quanto comprar e até quando, além das outras quebras previstas.",
  horas: "Simule horas extras de hoje ou de dias à frente e veja quais ordens voltam ao prazo e quanto custa, antes de aprovar.",
  ficha: "A sequência inteira, ordem por ordem: tempos, saldo de matéria-prima que passa de uma para a próxima, o que vai dar quebra e a data prevista contra a solicitada.",
  ocorrencias: "Informe quem faltou e qual máquina parou. O plano se ajusta e mostra quem pode cobrir.",
  materia: "Peça a matéria-prima com antecedência e confira no local. A ordem só começa com tudo conferido.",
  fila: "O sistema já monta a fila sozinho. Use esta parte só quando quiser mudar algo: marcar uma prioridade, juntar itens iguais ou gerar tudo de novo. Você vê quem passa a atrasar antes de aprovar.",
  reposicao: "Produtos abaixo do estoque mínimo da unidade. Só viram ordem de produção depois que você aprovar.",
  config: "Turno, dias de trabalho, prazo padrão e tempo de limpeza de cada máquina.",
};

/** Supervisor desk: simulate before approving, or let the system manage the plan on its own. */
export default function MesaEncarregado() {
  const { data, isLoading, isError, estabelecimentoId, usuarioId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams(), aba = ABAS.some(a => a[0] === params.get("aba")) ? params.get("aba")! : "acompanhar";
  const hoje = hojeIso();
  const plano = useMemo(() => (data ? planejar(montarEntrada(data, hoje)) : null), [data, hoje]);
  const faltasMaterial = useMemo(() => (data && plano ? faltasDeMaterial(plano, data.compras, hoje).filter(f => f.situacao !== "compra_cobre") : []), [data, plano, hoje]);
  const paraHoje = useMemo(() => (data && plano ? agendaDosDias(plano, data.requisicoes, [hoje])[0].ordens : 0), [data, plano, hoje]);
  const ajuste = useMemo(() => (data ? ajusteAutomatico(data, hoje) : null), [data, hoje]);
  const { data: decisoes = [] } = useQuery({ queryKey: ["producao", "decisoes", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data: d, error } = await sb.from("producao_decisoes").select("id, resumo, automatico, created_at").eq("estabelecimento_id", estabelecimentoId).order("created_at", { ascending: false }).limit(6);
    if (error) throw error; return d as { id: string; resumo: string; automatico: boolean; created_at: string }[];
  } });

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

  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !data || !plano) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;
  const atrasadas = plano.ordens.filter(ordemAtrasada).length, faltasHoje = data.faltas.filter(f => f.data === hoje).length;
  const irAba = (v: string) => setParams(p => { const n = new URLSearchParams(p); n.set("aba", v); return n; }, { replace: true });
  const avisos: Record<string, number> = { ocorrencias: data.paradas.length + faltasHoje, previsoes: plano.alertas.length, materia: data.requisicoes.filter(q => q.status !== "conferida").length };

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="mesa-encarregado">
    <CabecalhoPcp tela="mesa" icone={ClipboardList} titulo="Mesa do Encarregado" descricao="Acompanhe o que o sistema planejou para hoje e os próximos dias, antecipe a falta de material e simule horas extras. A fila só muda por você quando quiser."
      acoes={<label className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-sm sm:w-auto ${data.config.piloto_automatico ? "border-primary/50 bg-primary/10" : "bg-card"}`}><Bot className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1"><span className="block font-medium leading-tight">Piloto automático</span><span className="block text-xs text-muted-foreground">{data.config.piloto_automatico ? "Ligado: remaneja sozinho, mesmo com a tela fechada" : "Desligado: você aprova cada mudança"}</span></span><Switch checked={data.config.piloto_automatico} onCheckedChange={alternarPiloto} aria-label="Piloto automático" /></label>} />
    <ComoUsar id="mesa" passos={[
      { titulo: "Acompanhe o dia", texto: "O sistema planeja sozinho. Veja o que está previsto para hoje e para os próximos dias e aja só no que estiver marcado como problema." },
      { titulo: "Antecipe a falta de material", texto: "Veja qual matéria-prima acaba antes de a fila terminar, quanto comprar e até quando ela precisa chegar." },
      { titulo: "Simule horas extras", texto: "Teste horas extras de hoje ou de dias à frente e veja quais ordens voltam ao prazo e o custo, antes de aprovar." },
      { titulo: "Mude só se quiser", texto: "Informe faltas e máquinas paradas; para alterar a ordem da fila, use Mudar a fila. Nada muda na produção sem a sua aprovação." },
    ]} />
    <PrimeirosPassos dados={data} />
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="mesa-resumo">
      <Indicador icone={CalendarDays} rotulo="Previsto para hoje" valor={paraHoje} detalhe={`${plano.ordens.length} ordem(ns) na fila`} tom="primario" aoClicar={() => irAba("acompanhar")} />
      <Indicador icone={CalendarX} rotulo="Prazos em risco" valor={atrasadas} detalhe={atrasadas ? "simule horas extras" : "todas no prazo"} tom={atrasadas ? "ruim" : "bom"} aoClicar={() => irAba(atrasadas ? "horas" : "ficha")} testId="mesa-prazos" />
      <Indicador icone={PackageX} rotulo="Material que vai faltar" valor={faltasMaterial.length} detalhe={faltasMaterial.length ? "compre ou antecipe a entrega" : "saldo e compras cobrem a fila"} tom={faltasMaterial.length ? "ruim" : "bom"} aoClicar={() => irAba("previsoes")} testId="mesa-falta-material" />
      <Indicador icone={Wrench} rotulo="Paradas e faltas hoje" valor={data.paradas.length + faltasHoje} detalhe={`${data.paradas.length} máquina(s) · ${faltasHoje} falta(s)`} tom={data.paradas.length ? "ruim" : faltasHoje ? "aviso" : "bom"} aoClicar={() => irAba("ocorrencias")} />
    </div>
    {data.config.piloto_automatico
      ? <p className="rounded-lg border border-primary/40 bg-primary/5 p-2.5 text-sm">Piloto automático ligado: ao registrar uma falta ou máquina parada, o sistema remaneja as ordens, agrupa o que economiza setup sem atrasar ninguém e atualiza as previsões sozinho, mesmo com esta tela fechada: age na hora em que algo é lançado na produção e confere tudo de novo a cada hora. Nunca tira a posição de um pedido com entrega programada.{data.config.piloto_ultima_execucao && <span className="block text-xs text-muted-foreground" data-testid="piloto-ultima">Última conferência automática: {new Date(data.config.piloto_ultima_execucao).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>}</p>
      : ajuste?.remanejadas ? <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/50 bg-warning/5 p-2.5 text-sm"><p className="min-w-0 flex-1 basis-56">{ajuste.remanejadas} ordem(ns) estão em máquina que não pode produzir. Ajuste sugerido: {ajuste.resumo}.</p><Button size="sm" onClick={() => aplicarAjuste(false)}>Aplicar ajuste sugerido</Button></div> : null}

    <Tabs value={aba} onValueChange={irAba}>
      <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1">{ABAS.map(([id, rotulo, Icone]) => <TabsTrigger key={id} value={id} className="gap-1.5 text-xs sm:text-sm"><Icone className="h-3.5 w-3.5 shrink-0" />{rotulo}{!!avisos[id] && <span className="rounded-full bg-destructive/15 px-1.5 text-[11px] font-semibold text-destructive">{avisos[id]}</span>}</TabsTrigger>)}</TabsList>
      <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground" data-testid="explica-aba">{EXPLICA[aba]}</p>
      <TabsContent value="acompanhar" className="space-y-4">
        <AcompanhamentoProducao dados={data} hoje={hoje} irAba={irAba} />
    <section className="space-y-2" aria-label="Setores e encarregados" data-testid="mesa-setores">
      <Titulo lado={<Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to="/vendas-config?tab=maquinas">Setores e máquinas</Link></Button>}>Setores e encarregados</Titulo>
      {!(data.setores ?? []).length ? <p className="rounded-lg border border-warning/40 bg-warning/5 p-2.5 text-sm">Nenhum setor cadastrado. Cadastre os setores com seus encarregados e informe o setor de cada máquina.</p>
        : <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{resumoDosSetores(data.maquinas, data.setores ?? [], usuarioId, { paradas: data.paradas, requisicoes: data.requisicoes, ordens: plano.ordens }).map(g => <div key={g.setor?.id ?? "sem"} data-testid="mesa-setor" className={`flex h-full min-w-0 flex-col gap-1.5 rounded-xl border p-3 shadow-sm ${g.meu ? "border-primary/50 bg-primary/5" : !g.setor ? "border-warning/40 bg-warning/5" : "bg-card"}`}>
          <div className="flex min-w-0 items-center gap-2"><Layers className="h-4 w-4 shrink-0 text-primary" /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{g.setor?.nome ?? "Máquinas sem setor"}</p>{g.meu && <Chip tom="bom">Meu setor</Chip>}</div>
          {g.setor && <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><UserRound className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{g.setor.encarregado_nome ?? "Sem encarregado"}</span></p>}
          <p className="break-words text-xs text-muted-foreground">{g.maquinas.map(m => m.nome).join(", ")}</p>
          <div className="flex flex-wrap gap-1"><Chip>{g.ordens} ordem(ns)</Chip>{!!g.paradas && <Chip tom="ruim">{g.paradas} parada(s)</Chip>}{!!g.aConferir && <Chip tom="aviso">{g.aConferir} a conferir</Chip>}</div>
          <div className="mt-auto flex flex-wrap gap-1 pt-1">{g.setor && <Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to={`/producao/tv?setor=${g.setor.id}`}>Quadro do setor</Link></Button>}<Button size="sm" variant="outline" className="h-6 px-2 text-xs" asChild><Link to={`/producao/setor?maquina=${g.maquinas[0].id}`}>Rotina</Link></Button></div>
        </div>)}</div>}
    </section>
      </TabsContent>
      <TabsContent value="agenda"><AgendaProducao dados={data} hoje={hoje} irAba={irAba} /></TabsContent>
      <TabsContent value="fila" className="space-y-3">
        <FilaProducao dados={data} hoje={hoje} recarregar={recarregar} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} />
        {!!decisoes.length && <Card><CardContent className="space-y-1 p-3"><Titulo>Últimas decisões do planejamento</Titulo>
          {decisoes.map(d => <p key={d.id} className="text-xs text-muted-foreground">{new Date(d.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {d.automatico ? "automático" : "aprovado"} · {d.resumo}</p>)}</CardContent></Card>}
      </TabsContent>
      <TabsContent value="ficha"><FichaSequenciaProducao dados={data} hoje={hoje} /></TabsContent>
      <TabsContent value="ocorrencias"><OcorrenciasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="previsoes" className="space-y-4"><FaltaMaterialProducao dados={data} hoje={hoje} /><div className="space-y-2"><Titulo>Outras quebras previstas</Titulo><PrevisoesProducao dados={data} hoje={hoje} /></div></TabsContent>
      <TabsContent value="horas"><HorasExtrasProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="reposicao"><ReposicaoProducao dados={data} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={recarregar} /></TabsContent>
      <TabsContent value="materia"><MateriaPrimaProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
      <TabsContent value="config"><ConfigProducao dados={data} estabelecimentoId={estabelecimentoId} recarregar={recarregar} /></TabsContent>
    </Tabs>
  </div>;
}

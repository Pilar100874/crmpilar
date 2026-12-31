import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Boxes, CalendarClock, CalendarDays, CircleCheck, Lock, ChevronLeft, ChevronRight, ClipboardList, Clock, Cog, ExternalLink, Factory, FileText, Layers, PackageSearch, Plus, Sparkles, Trash2, TriangleAlert, Truck, UserRound, UserX, Users, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Chip, duracao, mensagemErro, nomesDe, sb, SeloMotivo, Titulo } from "@/components/producao/comum";
import { AuxiliarDepoisDialog } from "@/components/producao/AuxiliarDepoisDialog";
import { CompletarEquipeDialog } from "@/components/producao/CompletarEquipeDialog";
import { DefinirTempoLivreDialog } from "@/components/producao/DefinirTempoLivreDialog";
import { FichaSequenciaProducao } from "@/components/producao/FichaSequenciaProducao";
import { MateriaPrimaProducao } from "@/components/producao/MateriaPrimaProducao";
import { PlanejarTempoLivreRapido } from "@/components/producao/PlanejarTempoLivreRapido";
import { Carregando, ErroCarga, EstadoVazio, Indicador } from "@/components/producao/visual";
import OrdensProducao from "./OrdensProducao";
import { RotinaDoDia } from "@/components/producao/RotinaDoDia";
import { useDadosProducao } from "@/hooks/useProducao";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { agendaProducao, cicloDoDia, type FaseCiclo, type ItemAgenda, type TipoFase } from "@/lib/producao/agendaProducao";
import type { SituacaoMateria } from "@/lib/producao/chaoDeFabrica";
import { hojeIso, montarEntrada, type AtividadeRotinaProducao, type AuxilioAdiadoProducao } from "@/lib/producao/dadosProducao";
import { liberacaoDeHoje, pendenciasDaLiberacao, type EquipeIncompleta } from "@/lib/producao/liberacaoRotina";
import { planejar } from "@/lib/producao/planejamento";
import { ocupacaoDoSetor, ocupacaoPessoasNoDia } from "@/lib/producao/tempoLivreRotina";
import { cn } from "@/lib/utils";

const SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const FASES: Record<TipoFase, { rotulo: string; cor: string }> = {
  preparacao: { rotulo: "Preparação da máquina", cor: "bg-warning" },
  troca_material: { rotulo: "Troca de matéria-prima", cor: "bg-info" },
  producao: { rotulo: "Produção", cor: "bg-primary" },
  limpeza: { rotulo: "Limpeza", cor: "bg-success" },
};
const ORDEM_FASES = Object.keys(FASES) as TipoFase[];
const SITUACAO: Record<SituacaoMateria, { rotulo: string; tom: "bom" | "aviso" | "ruim" | "neutro" }> = {
  conferida: { rotulo: "Conferida na máquina", tom: "bom" }, entregue: { rotulo: "Entregue, falta conferir", tom: "aviso" },
  solicitada: { rotulo: "Solicitada ao estoque", tom: "aviso" }, nao_solicitada: { rotulo: "Ainda não solicitada", tom: "neutro" }, sem_saldo: { rotulo: "Saldo não cobre o dia", tom: "ruim" },
};
const BLOQUEIO = { sem_ficha: "Produto sem ficha de produção", sem_materia: "Sem matéria-prima e sem compra que cubra", sem_maquina: "Nenhuma máquina disponível" } as const;
const VISOES = [
  ["maquinas", "Sequência por máquina", Cog],
  ["pessoas", "Pessoas envolvidas", Users],
  ["materias", "Matérias-primas", Boxes],
  ["conferencia", "Conferir matéria-prima", PackageSearch],
  ["ficha", "Ficha completa", FileText],
  ["historico", "Histórico de ordens", Factory],
  ["equipe", "Trocar equipe e acompanhar", UserRound],
] as const;
const VISOES_SEM_DIA = new Set(["conferencia", "ficha", "historico", "equipe"]);
const DIAS_NA_BARRA = 7;

/** Coloured bar of where the minutes of a piece of work go, with the legend underneath when asked. */
function BarraCiclo({ partes, legenda }: { partes: { tipo: TipoFase; minutos: number }[]; legenda?: boolean }) {
  const total = partes.reduce((s, p) => s + p.minutos, 0);
  if (!total) return null;
  return <div className="min-w-0 space-y-1.5" data-testid="barra-ciclo">
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={partes.map(p => `${FASES[p.tipo].rotulo} ${duracao(p.minutos)}`).join(", ")}>
      {partes.filter(p => p.minutos > 0).map((p, i) => <span key={`${p.tipo}-${i}`} className={FASES[p.tipo].cor} style={{ width: `${(p.minutos / total) * 100}%` }} />)}
    </div>
    {legenda && <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {ORDEM_FASES.map(t => { const min = partes.filter(p => p.tipo === t).reduce((s, p) => s + p.minutos, 0); return <span key={t} className="inline-flex items-center gap-1"><span className={cn("h-2 w-2 rounded-full", FASES[t].cor)} />{FASES[t].rotulo}: <b className="font-medium text-foreground">{min ? duracao(min) : "—"}</b></span>; })}
    </div>}
  </div>;
}

/** Production agenda as a screen of its own: one day at a time, with the whole cycle of machines, cleaning, people and raw materials. */
export default function AgendaProducaoDia({ embedded = false }: { embedded?: boolean }) {
  const { data, isLoading, isError, estabelecimentoId, usuarioId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams(), hoje = hojeIso();
  const navegar = useNavigate();
  const [definindo, setDefinindo] = useState<{ funcionarioId: string; minutosLivres: number } | null>(null);
  const [excluirAtividade, setExcluirAtividade] = useState<AtividadeRotinaProducao | null>(null);
  const [completando, setCompletando] = useState<EquipeIncompleta | null>(null);
  const [adiando, setAdiando] = useState<EquipeIncompleta | null>(null);
  const [excluirAuxilio, setExcluirAuxilio] = useState<AuxilioAdiadoProducao | null>(null);
  const nomes = useMemo(() => (data ? nomesDe(data) : null), [data]);
  const base = useMemo(() => { if (!data) return null; const e = montarEntrada(data, hoje), plano = planejar(e); return { e, plano, agenda: agendaProducao(plano, e) }; }, [data, hoje]);
  const setores = (data?.setores ?? []).filter(s => data!.maquinas.some(m => m.setor_id === s.id));
  const setor = setores.some(s => s.id === params.get("setor")) ? params.get("setor")! : "todos";
  const doSetor = useMemo(() => (data && setor !== "todos" ? new Set(data.maquinas.filter(m => m.setor_id === setor).map(m => m.id)) : undefined), [data, setor]);
  const atividadesVisiveis = useMemo(
    () => (data?.atividadesRotina ?? []).filter(a => setor === "todos" || !a.setor_id || a.setor_id === setor),
    [data?.atividadesRotina, setor],
  );
  const dias = useMemo(() => {
    if (!base) return [];
    const datas = new Set(base.agenda.dias.filter(d => !doSetor || d.colaboradores.some(c => c.itens.some(i => doSetor.has(i.maquinaId)))).map(d => d.dia));
    // Include today and any date with saved routine activities so completely idle days stay manageable.
    datas.add(hoje);
    for (const a of atividadesVisiveis) datas.add(a.data);
    return [...datas].sort((a, b) => a.localeCompare(b));
  }, [base, doSetor, hoje, atividadesVisiveis]);
  const dia = dias.includes(params.get("dia") ?? "") ? params.get("dia")! : dias[0];
  const visao = VISOES.some(v => v[0] === params.get("ver")) ? params.get("ver")! : "maquinas";
  const ciclo = useMemo(() => (base && data && dia ? cicloDoDia(base.agenda, base.e, dia, data.requisicoes, doSetor) : null), [base, data, dia, doSetor]);
  // The release gate always looks at the whole day, whatever sector is being shown.
  const cicloGeral = useMemo(() => (!doSetor ? ciclo : base && data && dia ? cicloDoDia(base.agenda, base.e, dia, data.requisicoes) : null), [doSetor, ciclo, base, data, dia]);
  const pendencias = useMemo(() => (cicloGeral && data && dia ? pendenciasDaLiberacao(cicloGeral, data.config, dia, data.atividadesRotina ?? [], data.auxiliosAdiados ?? []) : null), [cicloGeral, data, dia]);
  // People's minutes always come from the whole day; a chosen sector only narrows who is listed.
  const ocupacaoGeral = useMemo(() => (cicloGeral && data && dia ? ocupacaoPessoasNoDia(cicloGeral, data.config, dia, data.atividadesRotina ?? []) : null), [cicloGeral, data, dia]);
  const ocupacao = useMemo(() => (!ocupacaoGeral || !doSetor || !ciclo || !data || !dia ? ocupacaoGeral : ocupacaoDoSetor(ocupacaoGeral, ocupacaoPessoasNoDia(ciclo, data.config, dia, atividadesVisiveis).pessoas.map(p => p.id))), [ocupacaoGeral, doSetor, ciclo, data, dia, atividadesVisiveis]);
  const livresGeral = useMemo(() => new Map((ocupacaoGeral?.pessoas ?? []).map(p => [p.id, p.minutosLivres] as [string, number])), [ocupacaoGeral]);
  const diasPendentes = useMemo(() => new Set(base && data ? dias.slice(0, 21).filter(d => !pendenciasDaLiberacao(cicloDoDia(base.agenda, base.e, d, data.requisicoes), data.config, d, data.atividadesRotina ?? [], data.auxiliosAdiados ?? []).liberavel) : []), [base, data, dias]);
  const problemas = useMemo(() => new Set(base ? base.agenda.dias.filter(d => d.colaboradores.some(c => c.itens.some(i => (!doSetor || doSetor.has(i.maquinaId)) && (i.faltamPessoas > 0 || i.materiais.some(m => m.sobra < -1e-9))))).map(d => d.dia) : []), [base, doSetor]);
  const mudar = (chave: string, valor: string | null) => setParams(p => { const n = new URLSearchParams(p); if (valor) n.set(chave, valor); else n.delete(chave); return n; }, { replace: true });
  const removerAtividade = async () => {
    if (!excluirAtividade) return;
    const { error } = await sb.from("producao_rotina_atividades").delete().eq("id", excluirAtividade.id);
    if (error) return toast.error(mensagemErro(error, "Não foi possível remover a atividade"));
    toast.success("Atividade removida da rotina");
    setExcluirAtividade(null);
    recarregar();
  };

  // Helper services left for later that concern the day on screen: created for it, scheduled for it, or overdue.
  const auxilios = useMemo(() => (data?.auxiliosAdiados ?? []).filter(a => !a.concluido_em && (a.data === dia || a.data_prevista === dia || a.data_prevista < hoje)), [data?.auxiliosAdiados, dia, hoje]);
  const concluirAuxilio = async (a: AuxilioAdiadoProducao) => {
    const { error } = await sb.from("producao_auxilios_adiados").update({ concluido_em: new Date().toISOString(), concluido_por: usuarioId ?? null }).eq("id", a.id);
    if (error) return toast.error(mensagemErro(error, "Não foi possível marcar o serviço como feito"));
    toast.success("Serviço do auxiliar marcado como feito");
    recarregar();
  };
  const removerAuxilio = async () => {
    if (!excluirAuxilio) return;
    const { error } = await sb.from("producao_auxilios_adiados").delete().eq("id", excluirAuxilio.id);
    if (error) return toast.error(mensagemErro(error, "Não foi possível cancelar o adiamento"));
    toast.success("Adiamento cancelado");
    setExcluirAuxilio(null);
    recarregar();
  };

  if (!embedded) {
    const destino = new URLSearchParams(params);
    destino.set("aba", "rotina");
    return <Navigate to={`/producao/encarregado?${destino}`} replace />;
  }
  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !data || !base || !nomes) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;
  const { agenda } = base, posicao = dias.indexOf(dia), inicioBarra = Math.max(0, Math.min(posicao - 3, dias.length - DIAS_NA_BARRA));
  const ordem = (id: string) => data.ordens.find(o => o.id === id)!;
  const unidade = (id: string) => data.produzidos.find(p => p.id === id)?.unidade ?? "un";
  const semMaterial = ciclo?.materiais.filter(m => m.situacao === "sem_saldo").length ?? 0, equipeIncompleta = ciclo?.itens.filter(i => i.faltamPessoas > 0).length ?? 0;
  const partesDoDia = ciclo ? ORDEM_FASES.map(tipo => ({ tipo, minutos: ciclo.tempos[tipo] })) : [];
  const limpezaDoDia = ciclo ? ciclo.tempos.limpeza + ciclo.maquinas.reduce((s, m) => s + m.limpezaFimDia, 0) : 0;
  const aConferir = data.requisicoes.filter(q => q.status !== "conferida").length;
  const usaDia = !VISOES_SEM_DIA.has(visao);
  const liberacaoHoje = liberacaoDeHoje(data, hoje);
  // Today is only settled once the daily opening was done; future days only need their adjustments.
  const diaPronto = !!pendencias?.liberavel && (dia !== hoje || !!liberacaoHoje);
  const abrirAbertura = () => setParams(p => { const n = new URLSearchParams(p); n.set("abertura", "1"); n.delete("dia"); return n; }, { replace: true });

  return <div className="min-w-0 space-y-3" data-testid="agenda-producao-tela">
    <Tabs value={visao} onValueChange={v => mudar("ver", v)}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1">{VISOES.map(([id, rotulo, Icone]) => <TabsTrigger key={id} value={id} className="gap-1.5 text-xs sm:text-sm"><Icone className="h-3.5 w-3.5 shrink-0" />{rotulo}{id === "conferencia" && !!aConferir && <span className="rounded-full bg-destructive/15 px-1.5 text-[11px] font-semibold text-destructive">{aConferir}</span>}{id === "pessoas" && !!ocupacao?.comTempoLivre && <span className="rounded-full bg-warning/20 px-1.5 text-[11px] font-semibold text-warning">{ocupacao.comTempoLivre} livre(s)</span>}</TabsTrigger>)}</TabsList>
    <TabsContent value="conferencia"><MateriaPrimaProducao dados={data} hoje={hoje} recarregar={recarregar} /></TabsContent>
    <TabsContent value="ficha"><FichaSequenciaProducao dados={data} hoje={hoje} /></TabsContent>
    <TabsContent value="historico"><OrdensProducao embedded rotina /></TabsContent>
    <TabsContent value="equipe">{visao === "equipe" && <RotinaDoDia modo="acompanhamento" dados={data} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId} recarregar={recarregar} irAba={aba => navegar(`/producao/encarregado?aba=${aba}`)} />}</TabsContent>

    {usaDia && (!dias.length ? <EstadoVazio icone={CalendarDays} titulo={setor === "todos" ? "Nenhuma agenda para mostrar" : "Este setor não tem nada agendado"} acao={setor === "todos" ? <Button size="sm" asChild><Link to="/producao/encarregado?aba=ordens&novo=1">Nova ordem de produção</Link></Button> : <Button size="sm" variant="outline" onClick={() => mudar("setor", null)}>Ver todos os setores</Button>}>Quando houver ordens de produção abertas, o sistema monta a agenda sozinho: a sequência de cada máquina, quem trabalha e a matéria-prima necessária.</EstadoVazio>
    : ciclo && <>
      <section className="space-y-2 rounded-xl border bg-card p-3 shadow-sm" aria-label="Dia da agenda" data-testid="agenda-dias">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label="Dia anterior" disabled={posicao <= 0} onClick={() => mudar("dia", dias[posicao - 1])}><ChevronLeft className="h-4 w-4" /></Button>
          <p className="min-w-0 flex-1 basis-40 text-center" data-testid="agenda-dia-atual"><span className="block text-base font-semibold leading-tight sm:text-lg">{dia === hoje ? "Hoje · " : ""}{SEMANA[new Date(dia + "T00:00:00Z").getUTCDay()]}, {dataBr(dia)}</span><span className="block text-xs text-muted-foreground">{ciclo.itens.length ? `Dia ${posicao + 1} de ${dias.length} na agenda` : "Sem produção agendada neste dia"}</span></p>
          <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label="Próximo dia" disabled={posicao >= dias.length - 1} onClick={() => mudar("dia", dias[posicao + 1])}><ChevronRight className="h-4 w-4" /></Button>
          {!!setores.length && <Select value={setor} onValueChange={v => mudar("setor", v === "todos" ? null : v)}>
            <SelectTrigger className="h-9 w-full sm:w-56" aria-label="Setor" data-testid="agenda-setor"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="todos">Todos os setores</SelectItem>{setores.map(s => <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}</SelectContent>
          </Select>}
        </div>
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-7">{dias.slice(inicioBarra, inicioBarra + DIAS_NA_BARRA).map(d => <button key={d} type="button" aria-pressed={d === dia} onClick={() => mudar("dia", d)} data-testid="agenda-dia-botao"
          className={cn("relative min-w-0 rounded-lg border px-1 py-1.5 text-center text-xs transition-colors", d === dia ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/40 hover:bg-muted/50")}>
          <span className="block truncate font-medium">{d === hoje ? "Hoje" : SEMANA[new Date(d + "T00:00:00Z").getUTCDay()].slice(0, 3)}</span><span className="block truncate opacity-80">{dataBr(d).slice(0, 5)}</span>
          {problemas.has(d) ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-destructive" title="Dia com falta de material ou de gente" /> : diasPendentes.has(d) && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-warning" title="Dia com ajustes pendentes para liberar a produção" data-testid="agenda-dia-pendente" />}
        </button>)}</div>
      </section>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="agenda-resumo">
        <Indicador icone={ClipboardList} rotulo="Serviços no dia" valor={ciclo.itens.length} detalhe={`${duracao(ciclo.itens.reduce((s, i) => s + i.minutos, 0))} de máquina`} tom="primario" aoClicar={() => mudar("ver", "maquinas")} />
        <Indicador icone={Cog} rotulo="Máquinas rodando" valor={ciclo.maquinas.length} detalhe={ciclo.paradas.length ? `${ciclo.paradas.length} parada(s) neste dia` : `limpeza: ${limpezaDoDia ? duracao(limpezaDoDia) : "nenhuma"}`} tom={ciclo.paradas.length ? "ruim" : "neutro"} aoClicar={() => mudar("ver", "maquinas")} />
        <Indicador icone={Users} rotulo="Pessoas envolvidas" valor={ciclo.pessoas.length} detalhe={equipeIncompleta ? `${equipeIncompleta} serviço(s) com equipe incompleta` : ocupacao?.comTempoLivre ? `${ocupacao.comTempoLivre} com tempo livre (${duracao(ocupacao.totalMinutosLivres)})` : ciclo.ausentes.length ? `${ciclo.ausentes.length} falta(s) informada(s)` : "equipes completas"} tom={equipeIncompleta ? "aviso" : "bom"} aoClicar={() => mudar("ver", "pessoas")} testId="agenda-ind-pessoas" />
        <Indicador icone={Boxes} rotulo="Matérias-primas" valor={ciclo.materiais.length} detalhe={semMaterial ? `${semMaterial} não cobre(m) o dia` : "saldo cobre o dia"} tom={semMaterial ? "ruim" : "bom"} aoClicar={() => mudar("ver", "materias")} testId="agenda-ind-materias" />
      </div>
      {pendencias && (cicloGeral!.itens.length > 0 || !pendencias.liberavel) && (
        <section className={cn("space-y-2 rounded-xl border-2 p-3", diaPronto ? "border-success/40 bg-success/5" : "border-destructive/50 bg-destructive/5")} data-testid="agenda-liberacao" data-liberavel={pendencias.liberavel} data-liberado={diaPronto}>
          <div className="flex flex-wrap items-start gap-2">
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", diaPronto ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive")}>{diaPronto ? <CircleCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</span>
            <div className="min-w-0 flex-1 basis-56">
              <h2 className="text-sm font-semibold sm:text-base">{pendencias.liberavel ? (dia === hoje ? (liberacaoHoje ? "Produção de hoje liberada" : "Tudo ajustado: falta concluir a abertura do dia") : "Tudo ajustado para este dia") : dia === hoje ? "Produção de hoje bloqueada: faltam ajustes" : "Ajustes pendentes para liberar este dia"}</h2>
              <p className="text-xs text-muted-foreground sm:text-sm">{pendencias.liberavel
                ? dia === hoje ? (liberacaoHoje ? `Liberada às ${new Date(liberacaoHoje.aprovado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}; a sequência já aparece na TV da produção.` : "A produção de hoje só é liberada, e só vai para a TV, quando você concluir a abertura do dia.") : "Equipes completas e tempo dos funcionários planejado. O dia será liberado na abertura do próprio dia."
                : dia === hoje ? (liberacaoHoje ? "A sequência liberada antes continua na TV, mas só será atualizada com o novo planejamento depois que você resolver os itens abaixo." : "A sequência só vai para a TV da produção depois que você resolver os itens abaixo e concluir a abertura do dia.") : "Resolva com antecedência: este dia só será liberado para a produção quando os itens abaixo estiverem ajustados."}</p>
            </div>
            {dia === hoje && !liberacaoHoje && <Button size="sm" className="h-8 shrink-0" onClick={abrirAbertura} data-testid="liberacao-fazer-abertura"><CircleCheck className="mr-1 h-3.5 w-3.5" />Fazer a abertura do dia</Button>}
          </div>
          <ul className="space-y-1.5">
            <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-sm" data-testid="liberacao-equipe">
              {pendencias.equipe.length ? <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" /> : <CircleCheck className="h-4 w-4 shrink-0 text-success" />}
              <p className="min-w-0 flex-1 basis-48"><b className="font-semibold">1. Equipes das máquinas</b> — {pendencias.equipe.length ? `${pendencias.equipe.length} serviço(s) com gente faltando` : "todas completas"}</p>
              {pendencias.equipe.length > 0 && <div className="w-full space-y-1">{pendencias.equipe.map(x => <div key={`${x.ordemId}-${x.maquinaId}-${x.etapa}-${x.inicio}`} className="flex flex-wrap items-center gap-2 rounded-md bg-muted/40 px-2 py-1.5 text-xs">
                <p className="min-w-0 flex-1 basis-40 break-words"><b className="font-medium">{nomes.maquina(x.maquinaId)}</b> · OP nº {x.numero} · {x.inicio} – {x.fim} · <span className="font-semibold text-destructive">faltam {x.faltam} pessoa(s)</span></p>
                <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => setCompletando(x)} data-testid="liberacao-completar-equipe"><UserRound className="mr-1 h-3.5 w-3.5" />Completar equipe</Button>
                {x.faltamAjudantes > 0 && <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => setAdiando(x)} data-testid="liberacao-auxiliar-depois"><CalendarClock className="mr-1 h-3.5 w-3.5" />Auxiliar faz depois</Button>}
              </div>)}</div>}
            </li>
            <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-sm" data-testid="liberacao-tempo-livre">
              {pendencias.tempoLivre.length ? <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" /> : <CircleCheck className="h-4 w-4 shrink-0 text-success" />}
              <p className="min-w-0 flex-1 basis-48"><b className="font-semibold">2. Tempo livre dos funcionários</b> — {pendencias.tempoLivre.length ? `${pendencias.tempoLivre.length} funcionário(s) sem atividade definida (${duracao(pendencias.minutosLivres)})` : "todo planejado"}</p>
              {pendencias.tempoLivre.length > 0 && (visao !== "pessoas" || setor !== "todos") && <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => setParams(p => { const n = new URLSearchParams(p); n.set("ver", "pessoas"); n.delete("setor"); return n; }, { replace: true })} data-testid="ir-planejar-tempo-livre">Planejar tempo livre</Button>}
            </li>
            {auxilios.length > 0 && <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-sm" data-testid="liberacao-auxilios">
              <CalendarClock className="h-4 w-4 shrink-0 text-warning" />
              <p className="min-w-0 flex-1 basis-48"><b className="font-semibold">Serviços do auxiliar para depois</b> — {auxilios.length} pendente(s); não travam a liberação</p>
              <div className="w-full space-y-1">{auxilios.map(a => <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-md bg-muted/40 px-2 py-1.5 text-xs" data-testid="auxilio-pendente">
                <p className="min-w-0 flex-1 basis-40 break-words"><b className="font-medium">{a.titulo}</b> · {nomes.maquina(a.maquina_id)} · {nomes.pessoa(a.funcionario_id)} · {a.data_prevista === hoje ? "hoje" : dataBr(a.data_prevista)} · {duracao(a.minutos)}{a.data !== a.data_prevista ? ` · serviço de ${dataBr(a.data)}` : ""}</p>
                {a.data_prevista < hoje && <Chip tom="ruim">Atrasado</Chip>}
                <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => concluirAuxilio(a)} data-testid="auxilio-feito"><CircleCheck className="mr-1 h-3.5 w-3.5" />Feito</Button>
                <button type="button" onClick={() => setExcluirAuxilio(a)} aria-label={`Cancelar adiamento de ${a.titulo}`} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>)}</div>
            </li>}
          </ul>
        </section>
      )}
      <section className="space-y-2 rounded-xl border bg-card p-3 shadow-sm" data-testid="agenda-tempos">
        <Titulo lado={!!ciclo.trocasBobina && <Chip>{ciclo.trocasBobina} troca(s) de bobina durante a produção</Chip>}><Clock className="mr-1 inline h-4 w-4 text-primary" />Para onde vai o tempo do dia</Titulo>
        <BarraCiclo partes={partesDoDia} legenda />
      </section>


        <TabsContent value="maquinas" className="space-y-3">
          {!ciclo.maquinas.length && <EstadoVazio icone={CalendarDays} titulo="Nenhuma máquina com produção agendada neste dia" acao={<div className="flex flex-wrap justify-center gap-2"><Button size="sm" onClick={() => mudar("ver", "pessoas")}>Ver pessoas com tempo livre</Button><Button size="sm" variant="outline" asChild><Link to="/producao/encarregado?aba=producao&novo=1">Nova Ordem</Link></Button></div>}>Você pode definir serviços avulsos, adiantar estoque mínimo ou lançar uma Nova Ordem na aba Pessoas envolvidas.</EstadoVazio>}
          {ciclo.maquinas.map(m => { const s = nomes.setor(m.maquinaId), uso = m.capacidade ? Math.min(100, ((m.minutos + m.limpezaFimDia) / m.capacidade) * 100) : 100;
            return <section key={m.maquinaId} className="min-w-0 rounded-xl border bg-card shadow-sm" data-testid="agenda-maquina">
              <header className="space-y-2 border-b p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Cog className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1 basis-40"><h2 className="break-words text-sm font-semibold sm:text-base">{nomes.maquina(m.maquinaId)}</h2><p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><Layers className="h-3.5 w-3.5 shrink-0" /><span className="break-words">{s ? `${s.nome} · ${s.encarregado_nome ? `Encarregado: ${s.encarregado_nome}` : "sem encarregado"}` : "Sem setor"}</span></p></div>
                  <Chip>{m.itens.length} serviço(s)</Chip>
                  <Button size="sm" variant="outline" className="h-8" asChild><Link to={`/producao/setor?maquina=${m.maquinaId}`}><PackageSearch className="mr-1 h-3.5 w-3.5" />Rotina da máquina</Link></Button>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><Progress value={uso} className="h-2 min-w-24 flex-1 basis-40" /><span data-testid="agenda-ocupacao">Ocupada {duracao(m.minutos + m.limpezaFimDia)}{m.capacidade ? ` de ${duracao(m.capacidade)}` : " em dia de folga"}</span></div>
              </header>
              <ol className="divide-y">{m.itens.map((i, n) => <li key={`${i.ordemId}-${i.etapa}-${i.parte}`} className="flex min-w-0 gap-2.5 p-3 sm:gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground" aria-label={`Serviço ${n + 1} da máquina`}>{n + 1}</span>
                <Servico i={i} />
              </li>)}
              {!!m.limpezaFimDia && <li className="flex min-w-0 items-center gap-2.5 bg-success/5 p-3 text-sm sm:gap-3" data-testid="agenda-limpeza-dia"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success/15 text-success"><Sparkles className="h-3.5 w-3.5" /></span><p className="min-w-0 flex-1">Limpeza do setor ao fim do dia · <b className="font-medium">{duracao(m.limpezaFimDia)}</b></p></li>}</ol>
            </section>; })}
          {!!ciclo.paradas.length && <section className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/5 p-3" data-testid="agenda-paradas">
            <Titulo lado={<Button size="sm" variant="outline" className="h-7" asChild><Link to="/producao/encarregado?aba=rotina">Informar na rotina</Link></Button>}><Wrench className="mr-1 inline h-4 w-4 text-destructive" />Máquinas paradas neste dia</Titulo>
            <p className="break-words text-sm">{ciclo.paradas.map(nomes.maquina).join(", ")}</p>
          </section>}
        </TabsContent>

        <TabsContent value="pessoas" className="space-y-3">
          {ocupacao && ocupacao.comTempoLivre > 0 && (
            <PlanejarTempoLivreRapido
              dados={data}
              dia={dia}
              hoje={hoje}
              estabelecimentoId={estabelecimentoId}
              usuarioId={usuarioId ?? null}
              pessoasComTempoLivre={ocupacao.pessoas.filter(p => p.minutosLivres > 0)}
              totalMinutosLivres={ocupacao.totalMinutosLivres}
              recarregar={recarregar}
            />
          )}
          <div className="grid gap-2 lg:grid-cols-2">{(ocupacao?.pessoas ?? []).map(p => {
            const pctProd = p.capacidade ? Math.min(100, (p.minutosProducao / p.capacidade) * 100) : 0;
            const pctAvulso = p.capacidade ? Math.min(100 - pctProd, (p.minutosAvulsos / p.capacidade) * 100) : 0;
            return <section key={p.id} className="min-w-0 space-y-2 rounded-xl border bg-card p-3 shadow-sm" data-testid="agenda-pessoa">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><UserRound className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1 basis-32">
                  <h2 className="break-words text-sm font-semibold">{nomes.pessoa(p.id)}</h2>
                  {p.minutosLivres > 0 && (
                    <p className="text-[11px] font-medium text-warning">
                      {p.livreAPartirDe ? `Livre a partir das ${p.livreAPartirDe}` : "Livre o dia todo"}
                    </p>
                  )}
                </div>
                <Chip tom={p.minutosLivres > 0 ? "aviso" : "bom"}>{p.minutosLivres > 0 ? `${duracao(p.minutosLivres)} livre` : "Turno completo"}</Chip>
                {p.minutosLivres > 0 && (
                  <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" data-testid="definir-tempo-livre" onClick={() => setDefinindo({ funcionarioId: p.id, minutosLivres: p.minutosLivres })}>
                    <Plus className="mr-1 h-3.5 w-3.5" />Definir atividade
                  </Button>
                )}
              </div>
              {p.capacidade > 0 && (
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`Produção ${duracao(p.minutosProducao)}, Avulsos ${duracao(p.minutosAvulsos)}, Livre ${duracao(p.minutosLivres)}`}>
                    {pctProd > 0 && <span className="bg-primary" style={{ width: `${pctProd}%` }} />}
                    {pctAvulso > 0 && <span className="bg-info" style={{ width: `${pctAvulso}%` }} />}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" />Produção: <b className="font-medium text-foreground">{p.minutosProducao ? duracao(p.minutosProducao) : "—"}</b></span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-info" />Avulsos: <b className="font-medium text-foreground">{p.minutosAvulsos ? duracao(p.minutosAvulsos) : "—"}</b></span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-muted-foreground/30" />Livre: <b className="font-medium text-foreground">{p.minutosLivres ? duracao(p.minutosLivres) : "0 min"}</b></span>
                  </p>
                </div>
              )}
              <ul className="space-y-1.5">
                {p.itensProducao.map(({ item: i, responsavel, servico }) => <li key={`${i.ordemId}-${i.etapa}-${i.parte}`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs">
                  <span className="shrink-0 font-semibold tabular-nums">{i.inicio} – {i.fim}</span>
                  <span className="min-w-0 flex-1 basis-40 break-words"><b className="font-medium">{nomes.maquina(i.maquinaId)}</b> · {nomes.produto(i.produtoId)} (OP nº {i.numero})</span>
                  <Chip tom={responsavel ? "bom" : "neutro"}>{servico ? `Ajudante · ${servico}` : responsavel ? "Responsável" : "Operador"}</Chip>
                </li>)}
                {p.atividades.map(a => {
                  const setorNome = data.setores?.find(s => s.id === a.setor_id)?.nome;
                  return <li key={a.id} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-xs" data-testid="agenda-atividade-avulsa">
                    <span className="shrink-0 font-semibold tabular-nums text-primary">{duracao(a.minutos)}</span>
                    <span className="min-w-0 flex-1 basis-40 break-words"><b className="font-medium">{a.titulo}</b>{setorNome ? ` · ${setorNome}` : ""}{a.observacao ? ` — ${a.observacao}` : ""}</span>
                    <Chip tom={a.auxilio_id ? "aviso" : "neutro"}>{a.auxilio_id ? "Auxílio deixado para depois" : "Serviço avulso"}</Chip>
                    {!a.auxilio_id && <button type="button" onClick={() => setExcluirAtividade(a)} aria-label={`Remover ${a.titulo}`} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </li>;
                })}
              </ul>
              {!p.itensProducao.length && !p.atividades.length && <p className="text-xs text-muted-foreground">Sem produção agendada neste dia.</p>}
            </section>;
          })}</div>
          {!(ocupacao?.pessoas.length) && <EstadoVazio icone={Users} titulo="Nenhuma pessoa escalada neste dia">Vincule os operadores habilitados no cadastro de cada máquina para o sistema montar as equipes.</EstadoVazio>}
          
          {!!ciclo.ausentes.length && <section className="space-y-1 rounded-xl border border-warning/40 bg-warning/5 p-3" data-testid="agenda-ausentes"><Titulo><UserX className="mr-1 inline h-4 w-4 text-warning" />Faltas informadas neste dia ({ciclo.ausentes.length})</Titulo><p className="break-words text-sm">{ciclo.ausentes.map(nomes.pessoa).join(", ")}</p></section>}
        </TabsContent>

        <TabsContent value="materias" className="space-y-3">
          {!ciclo.materiais.length && <EstadoVazio icone={Boxes} titulo="Nenhuma matéria-prima entra neste dia">Os serviços deste dia são etapas seguintes de ordens que já retiraram o material.</EstadoVazio>}
          <div className="grid gap-2 lg:grid-cols-2">{ciclo.materiais.map(m => { const s = SITUACAO[m.situacao], falta = m.sobra < -1e-9;
            return <section key={m.produtoId} className={cn("min-w-0 space-y-2 rounded-xl border-2 p-3", falta ? "border-destructive/50 bg-destructive/5" : "bg-card")} data-testid="agenda-materia">
              <div className="flex flex-wrap items-start gap-1.5"><h2 className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold">{nomes.produto(m.produtoId)}</h2><Chip tom={s.tom}>{s.rotulo}</Chip></div>
              <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                <p className="min-w-0 rounded-lg bg-muted/50 px-1 py-1.5"><span className="block text-muted-foreground">Ao começar o dia</span><b className="block break-words text-sm">{qtd(Math.max(0, m.saldoInicio))}</b></p>
                <p className="min-w-0 rounded-lg bg-muted/50 px-1 py-1.5"><span className="block text-muted-foreground">Consumo do dia</span><b className="block break-words text-sm" data-testid="agenda-materia-consumo">{qtd(m.consumo)}</b></p>
                <p className={cn("min-w-0 rounded-lg px-1 py-1.5", falta ? "bg-destructive/15 text-destructive" : "bg-success/10 text-success")}><span className="block opacity-80">{falta ? "Falta" : "Sobra"}</span><b className="block break-words text-sm">{qtd(Math.abs(m.sobra))}</b></p>
              </div>
              <p className="break-words text-xs text-muted-foreground">Em {m.unidade} · usada na(s) OP nº {m.ordens.join(", ")}</p>
              {m.chegadas.map((c, n) => <p key={n} className="flex items-center gap-1 text-xs text-success"><Truck className="h-3.5 w-3.5 shrink-0" />Compra{c.numero ? ` nº ${c.numero}` : ""} prevista para este dia: {qtd(c.quantidade)} {m.unidade}</p>)}
            </section>; })}</div>
          {!!ciclo.materiais.length && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" className="flex-1 basis-48" onClick={() => mudar("ver", "conferencia")}><PackageSearch className="mr-1 h-4 w-4" />Solicitar e conferir matéria-prima</Button>{!!semMaterial && <Button size="sm" variant="outline" className="flex-1 basis-48" asChild><Link to="/producao/encarregado?aba=materias"><TriangleAlert className="mr-1 h-4 w-4" />Ver matéria-prima faltante</Link></Button>}</div>}
        </TabsContent>
    </>)}

    {usaDia && !!agenda.semAgenda.length && <section className="space-y-1.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3" data-testid="agenda-sem-data">
      <Titulo lado={<Button size="sm" variant="outline" className="h-7" asChild><Link to="/producao/encarregado?aba=materias">Ver o que falta</Link></Button>}><TriangleAlert className="mr-1 inline h-4 w-4 text-destructive" />{agenda.semAgenda.length} ordem(ns) sem data na agenda</Titulo>
      {agenda.semAgenda.map(o => <p key={o.id} className="break-words text-sm">OP nº {o.numero} · {nomes.produto(o.produtoId)} · prazo {dataBr(o.dataNecessaria)} — <span className="text-destructive">{BLOQUEIO[o.bloqueio!]}</span></p>)}
    </section>}
    </Tabs>
    {dia && (
      <DefinirTempoLivreDialog
        aberto={!!definindo}
        aoFechar={() => setDefinindo(null)}
        dados={data}
        dia={dia}
        hoje={hoje}
        estabelecimentoId={estabelecimentoId}
        usuarioId={usuarioId ?? null}
        funcionarioId={definindo?.funcionarioId ?? null}
        minutosLivres={definindo?.minutosLivres ?? 0}
        recarregar={recarregar}
      />
    )}
    {dia && <CompletarEquipeDialog item={completando} aoFechar={() => setCompletando(null)} dados={data} dia={dia} hoje={hoje} estabelecimentoId={estabelecimentoId} livres={livresGeral} recarregar={recarregar} />}
    {dia && <AuxiliarDepoisDialog item={adiando} aoFechar={() => setAdiando(null)} dados={data} dia={dia} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId ?? null} recarregar={recarregar} />}
    <DeleteConfirmDialog
      open={!!excluirAuxilio}
      onOpenChange={open => !open && setExcluirAuxilio(null)}
      title="Cancelar o adiamento?"
      description={excluirAuxilio ? `"${excluirAuxilio.titulo}" deixa de ficar agendado para depois. Se o serviço ainda estiver sem ajudante, o dia ${dataBr(excluirAuxilio.data)} volta a ficar travado.` : ""}
      onConfirm={removerAuxilio}
    />
    <DeleteConfirmDialog
      open={!!excluirAtividade}
      onOpenChange={open => !open && setExcluirAtividade(null)}
      title="Remover atividade da rotina?"
      description={excluirAtividade ? `A atividade "${excluirAtividade.titulo}" será removida do dia ${dataBr(excluirAtividade.data)}.` : ""}
      onConfirm={removerAtividade}
    />
  </div>;

  function Servico({ i }: { i: ItemAgenda }) {
    const o = ordem(i.ordemId), un = unidade(i.produtoId), semMat = i.materiais.some(m => m.sobra < -1e-9), emProducao = o.status === "em_producao";
    const fase = (f: FaseCiclo) => <li key={`${f.tipo}-${f.inicio}`} className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs" data-testid="agenda-fase"><span className={cn("h-2 w-2 shrink-0 rounded-full", FASES[f.tipo].cor)} /><span className="shrink-0 font-medium tabular-nums">{f.inicio} – {f.fim}</span><span className="min-w-0 flex-1 basis-32 break-words text-muted-foreground">{FASES[f.tipo].rotulo} · {duracao(f.minutos)}{f.reposicoes ? ` · ${f.reposicoes} troca(s) de bobina` : ""}</span></li>;
    return <article className="min-w-0 flex-1 space-y-2" data-testid="agenda-servico">
      <div className="flex flex-wrap items-start gap-1.5">
        <p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold">{nomes!.produto(i.produtoId)}</p>
        <Chip>OP nº {i.numero}</Chip><Chip>{i.fila}º da fila</Chip><Chip tom={emProducao ? "bom" : "neutro"}>{emProducao ? "Em produção" : "Agendado"}</Chip>
      </div>
      <SeloMotivo ordem={o} dados={data!} />
      <div className="grid gap-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
        <div className="rounded-lg bg-success px-3 py-2 text-success-foreground">
          <p className="text-[11px] font-medium uppercase tracking-wide opacity-90">{i.dia === hoje ? "Produzir hoje" : "Produzir no dia"}</p>
          <p className="break-words text-xl font-bold leading-tight" data-testid="agenda-quantidade">{i.quantidade > 0 ? `${qtd(i.quantidade)} ${un}` : i.fases.every(f => f.tipo === "limpeza") ? "Só limpeza" : "Só preparação"}</p>
          <p className="text-xs opacity-90">de {qtd(i.total)} que faltam{i.partes > 1 ? ` · dia ${i.parte} de ${i.partes}` : ""}</p>
        </div>
        <div className="min-w-0 space-y-1.5 rounded-lg border bg-background p-2.5">
          <p className="flex flex-wrap items-center gap-x-2 text-xs"><Clock className="h-3.5 w-3.5 shrink-0 text-primary" /><b className="font-semibold tabular-nums" data-testid="agenda-horario">{i.inicio} – {i.fim}</b><span className="text-muted-foreground">{duracao(i.minutos)} · etapa {i.etapa}</span></p>
          <BarraCiclo partes={i.fases} />
          <ul className="space-y-0.5">{i.fases.map(fase)}</ul>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-x-3 gap-y-1 text-xs sm:grid-cols-2">
        <p className="min-w-0"><span className="flex items-center gap-1 text-muted-foreground"><Users className="h-3.5 w-3.5" />Equipe ({i.equipe.length + (i.apoios?.length ?? 0) + i.faltamPessoas})</span><span className="block break-words font-medium">{i.equipe.length ? i.equipe.map((id, n) => `${nomes!.pessoa(id)}${n ? "" : " (responsável)"}`).join(", ") : "A definir"}</span></p>
        <p className="min-w-0"><span className="flex items-center gap-1 text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Prazo da ordem</span><span className="block font-medium">{dataBr(i.dataNecessaria)}</span></p>
      </div>
      {!!i.apoios?.length && <p className="break-words text-xs"><b>Ajudantes: </b>{i.apoios.map(a => `${nomes!.pessoa(a.id)} — ${a.servico}`).join(', ')}</p>}
      {(i.faltamPessoas > 0 || i.atrasoDias > 0 || semMat) && <div className="flex flex-wrap gap-1">
        {i.faltamPessoas > 0 && (pendencias?.equipeAdiada.some(x => x.ordemId === i.ordemId && x.maquinaId === i.maquinaId && x.etapa === i.etapa)
          ? <Chip tom="aviso">Sem {i.faltamPessoas} ajudante(s): auxiliar faz depois</Chip>
          : <Chip tom="ruim">Faltam {i.faltamPessoas} pessoa(s) na equipe</Chip>)}
        {i.faltamPessoas > 0 && <Button size="sm" className="h-6 px-2 text-[11px]" data-testid="servico-completar-equipe" onClick={() => setCompletando({ ordemId: i.ordemId, numero: i.numero, produtoId: i.produtoId, maquinaId: i.maquinaId, etapa: i.etapa, inicio: i.inicio, fim: i.fim, faltam: i.faltamPessoas, faltamAjudantes: i.faltamAjudantes ?? 0 })}>Completar equipe</Button>}
        {i.atrasoDias > 0 && <Chip tom="aviso">Termina {i.atrasoDias} dia(s) depois do prazo</Chip>}
        {semMat && <Chip tom="ruim">Matéria-prima não cobre este dia</Chip>}
      </div>}
      {!!i.materiais.length && <details className="rounded-lg border bg-muted/30 text-xs" data-testid="agenda-materiais">
        <summary className="cursor-pointer px-2.5 py-2 font-medium">Matérias-primas deste serviço ({i.materiais.length})</summary>
        <div className="space-y-1.5 border-t px-2.5 py-2">{i.materiais.map(m => <div key={m.produtoId} className="min-w-0">
          <p className="break-words font-medium">{nomes!.produto(m.produtoId)}</p>
          <p className="flex flex-wrap gap-x-3 text-muted-foreground"><span>Necessário {qtd(m.necessario)} {m.unidade}</span><span>Ao chegar {qtd(Math.max(0, m.disponivel))}</span><span className={m.sobra < -1e-9 ? "font-semibold text-destructive" : "text-success"}>{m.sobra < -1e-9 ? `Falta ${qtd(-m.sobra)}` : `Sobra ${qtd(m.sobra)} para o próximo`}</span></p>
        </div>)}</div>
      </details>}
    </article>;
  }
}

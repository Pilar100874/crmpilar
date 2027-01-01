import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarClock, Check, CircleCheck, ClipboardPen, Clock, Trash2, TriangleAlert, Tv, UserPlus, UserX, Users, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { mudancasDoInicio } from "@/lib/producao/inicioRotina";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { agendaProducao, cicloDoDia } from "@/lib/producao/agendaProducao";
import { diasDoQuadro, MOTIVOS_PARADA } from "@/lib/producao/chaoDeFabrica";
import { custoHoraConfigurado, custoHoraExtra, pessoasDaHoraExtra, reais } from "@/lib/producao/custoHorasExtras";
import { fichasDe, montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { planejar } from "@/lib/producao/planejamento";
import { diasDoPeriodo, fechamentoDoDia, lerItensAprovados, pessoasDaProducao, pessoasParaApoio, type SituacaoApontamento } from "@/lib/producao/rotinaDoDia";
import { rotuloSetor } from "@/lib/producao/setoresProducao";
import { liberacaoConferida } from "@/lib/producao/liberacaoRotina";
import { cn } from "@/lib/utils";
import { Chip, duracao, mensagemErro, nomesDe, sb, Titulo, Vazio } from "./comum";
import { DocumentoMetas } from "./DocumentoMetas";

const PASSOS = [
  { titulo: "Faltas e horas extras", texto: "Quem não veio, faltas futuras e horas extras", icone: UserX },
  { titulo: "Máquinas e manutenção", texto: "Máquina parada hoje ou manutenção programada", icone: Wrench },
  { titulo: "Sequência e equipe", texto: "O que roda em cada máquina e quem trabalha", icone: Users },
  { titulo: "Acompanhar e apontar", texto: "Liberação automática na TV, metas e apontamentos", icone: CircleCheck },
] as const;
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CARTAO_ROTINA = "min-w-0 !rounded-lg !border !border-border/70 !bg-none !bg-card !shadow-none";
const APONTAMENTO: Record<SituacaoApontamento, { rotulo: string; tom: "bom" | "aviso" | "neutro" }> = { aguardando: { rotulo: "Aguardando apontamento", tom: "aviso" }, parcial: { rotulo: "Apontado em parte", tom: "neutro" }, apontado: { rotulo: "Apontado", tom: "bom" } };
type Exclusao = { tabela: "producao_faltas" | "producao_horas_extras" | "producao_paradas" | "producao_escala_dia"; id: string; nome: string };

/**
 * The supervisor's day, in the order it happens: who is absent (and future absences and overtime), machines stopped or
 * with maintenance scheduled, the day's sequence with its team (which the supervisor may change), and the follow-up of the
 * day the system released by itself on the shop-floor TV, which waits for the production notes.
 */
export function RotinaDoDia({ dados, hoje, estabelecimentoId, usuarioId, recarregar, irAba, modo = "normal" }: { modo?: "normal" | "ocorrencias" | "acompanhamento"; dados: DadosProducao; hoje: string; estabelecimentoId: string; usuarioId?: string | null; recarregar: () => void; irAba: (aba: string) => void }) {
  const [params, setParams] = useSearchParams();
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(params.get("dia") ?? "") && params.get("dia")! >= hoje ? params.get("dia")! : hoje, ehHoje = dia === hoje;
  const ocorrencias = modo === "ocorrencias", acompanhamento = modo === "acompanhamento";
  const passo = ocorrencias ? 1 : acompanhamento ? Math.max(2, Math.min(3, Number(params.get("passo")) || 2)) : Math.min(PASSOS.length - 1, Math.max(0, Number(params.get("passo")) || 0));
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); n.set(chave, valor); return n; }, { replace: true });
  const nomes = useMemo(() => nomesDe(dados), [dados]), pessoas = useMemo(() => pessoasDaProducao(dados), [dados]);
  const entrada = useMemo(() => montarEntrada(dados, hoje), [dados, hoje]), plano = useMemo(() => planejar(entrada), [entrada]);
  const ciclo = useMemo(() => cicloDoDia(agendaProducao(plano, entrada), entrada, dia, dados.requisicoes), [plano, entrada, dia, dados.requisicoes]);
  const dias = useMemo(() => { const lista = diasDoQuadro(hoje, dados.config.dias_semana, 6); return lista.includes(dia) ? lista : [...lista, dia].sort(); }, [hoje, dados.config.dias_semana, dia]);
  const fichas = useMemo(() => fichasDe(dados), [dados]), comCusto = custoHoraConfigurado(dados.config);
  const rotuloDia = ehHoje ? "hoje" : `em ${dataBr(dia)}`;

  const [aviso, setAviso] = useState<{ texto: string; responder: (v: boolean) => void } | null>(null);
  const avisar = (novos: DadosProducao) => new Promise<boolean>(responder => {
    const e = montarEntrada(novos, hoje), p = planejar(e), c = cicloDoDia(agendaProducao(p, e), e, dia, novos.requisicoes);
    const m = mudancasDoInicio(plano, p, ciclo.itens, c.itens);
    const linhas = m.ordens.map(o => `OP nº ${o.numero}: ${o.antes ? dataBr(o.antes) : "sem previsão"} → ${o.depois ? dataBr(o.depois) : "sem previsão"}${o.atraso ? " · prazo em risco" : ""}; máquinas: ${o.maquinasDepois.map(nomes.maquina).join(", ") || "aguardando"}.`);
    setAviso({ texto: [...linhas, m.equipeMudou ? "A equipe, os horários ou a sequência do dia serão atualizados." : "", !linhas.length && !m.equipeMudou ? "Não há mudança prevista nas datas, máquinas ou sequência." : "", "Após registrar, o sistema replaneja automaticamente, preservando as entregas programadas."].filter(Boolean).join("\n"), responder });
  });
  const [excluir, setExcluir] = useState<Exclusao | null>(null);
  const [futura, setFutura] = useState({ funcionario: "", de: "", ate: "", motivo: "" });
  const [extra, setExtra] = useState({ maquina: "todas", data: "", horas: "", pessoas: "" });
  const [parada, setParada] = useState({ maquina: "", motivo: "manutencao", descricao: "", de: "", retorno: "" });
  const [troca, setTroca] = useState<Record<string, { pessoa: string; papel: "operador" | "extra" }>>({});
  const fim = (erro: any, certo: string) => { if (erro) { toast.error(mensagemErro(erro, "Não foi possível salvar")); return false; } toast.success(certo); recarregar(); return true; };

  const faltasDia = dados.faltas.filter(f => f.data === dia), faltou = (id: string) => faltasDia.find(f => f.funcionario_id === id);
  const escalaDia = (dados.escala ?? []).filter(x => x.data === dia);
  const aprovacao = (dados.diasAprovados ?? []).find(a => a.data === dia && liberacaoConferida(a)), aprovados = useMemo(() => lerItensAprovados(aprovacao?.itens), [aprovacao]);
  const { data: apontamentos = [] } = useQuery({ queryKey: ["producao", "apontamentos", estabelecimentoId, dia, "rotina"], enabled: !!aprovacao, refetchInterval: 60000, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("ordem_id, maquina_id, quantidade_boa, quantidade_perda").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).limit(1000);
    if (error) throw error; return data as any[];
  } });
  const fechamento = useMemo(() => fechamentoDoDia(aprovados, apontamentos), [aprovados, apontamentos]);

  // Where each person is on the chosen day: placed by hand, or in the automatic team of a machine.
  const lugar = (id: string) => {
    const manual = escalaDia.find(x => x.funcionario_id === id);
    if (manual) return nomes.maquina(manual.maquina_id);
    const maquinasDaPessoa = [...new Set(ciclo.pessoas.find(p => p.id === id)?.itens.map(i => i.item.maquinaId) ?? [])];
    return maquinasDaPessoa.length ? maquinasDaPessoa.map(nomes.maquina).join(", ") : null;
  };
  const semOperador = (maquinaId: string) => plano.alertas.filter(a => a.tipo === "funcionario" && a.maquinaId === maquinaId && a.datas.includes(dia)).map(a => plano.ordens.find(o => o.id === a.ordemId)?.numero).filter(Boolean);
  const maquinasDoDia = [...dados.maquinas].sort((a, b) => Number(!ciclo.maquinas.some(m => m.maquinaId === a.id)) - Number(!ciclo.maquinas.some(m => m.maquinaId === b.id)) || a.nome.localeCompare(b.nome, "pt-BR"));
  const pendencias = [
    ...ciclo.itens.filter(i => i.faltamPessoas > 0).map(i => `OP nº ${i.numero} na ${nomes.maquina(i.maquinaId)}: falta(m) ${i.faltamPessoas} pessoa(s)`),
    ...dados.maquinas.filter(m => semOperador(m.id).length).map(m => `${m.nome}: sem operador ${rotuloDia} — a OP nº ${semOperador(m.id).join(", ")} fica para depois`),
    ...ciclo.materiais.filter(m => m.situacao === "sem_saldo").map(m => `${nomes.produto(m.produtoId)}: saldo não cobre o consumo do dia`),
  ];

  const alternarFalta = async (id: string) => {
    const f = faltou(id);
    if (f) return setExcluir({ tabela: "producao_faltas", id: f.id, nome: `falta de ${nomes.pessoa(id)} em ${dataBr(dia)}` });
    fim((await sb.from("producao_faltas").insert({ funcionario_id: id, data: dia })).error, `Falta de ${nomes.pessoa(id)} registrada; o plano foi recalculado`);
  };
  const registrarFaltasFuturas = async () => {
    if (!futura.funcionario) return toast.error("Escolha o funcionário");
    if (!futura.de) return toast.error("Informe o primeiro dia da falta");
    const datas = diasDoPeriodo(futura.de, futura.ate || futura.de);
    if (!await avisar({ ...dados, faltas: [...dados.faltas, ...datas.map(data => ({ id: `nova-${data}`, funcionario_id: futura.funcionario, data, motivo: futura.motivo }))] })) return;
    const { error } = await sb.from("producao_faltas").upsert(datas.map(data => ({ funcionario_id: futura.funcionario, data, motivo: futura.motivo.trim() || null })), { onConflict: "funcionario_id,data", ignoreDuplicates: true });
    if (fim(error, `${datas.length} dia(s) de falta registrados`)) setFutura({ funcionario: "", de: "", ate: "", motivo: "" });
  };
  const registrarHoraExtra = async () => {
    const minutos = Math.round(Number(extra.horas.replace(",", ".")) * 60), data = extra.data || dia;
    if (!(minutos > 0)) return toast.error("Informe quantas horas extras");
    if (minutos > 960) return toast.error("Informe no máximo 16 horas extras no dia");
    const maquinaId = extra.maquina === "todas" ? null : extra.maquina, qtdPessoas = extra.pessoas.trim() ? Math.round(Number(extra.pessoas)) : pessoasDaHoraExtra(fichas, maquinaId, dados.maquinas.map(m => m.id));
    const { error } = await sb.from("producao_horas_extras").insert({ maquina_id: maquinaId, data, minutos, pessoas: qtdPessoas, observacao: "Lançada na rotina do dia", custo_estimado: comCusto ? custoHoraExtra({ minutos, data, pessoas: qtdPessoas }, dados.config) : null });
    if (fim(error, "Hora extra lançada; o plano foi recalculado")) setExtra({ maquina: "todas", data: "", horas: "", pessoas: "" });
  };
  const registrarParada = async () => {
    const de = parada.de || dia;
    if (!parada.maquina) return toast.error("Escolha a máquina");
    if (parada.retorno && parada.retorno <= de) return toast.error("A volta precisa ser depois do primeiro dia parada");
    const nova = { id: "nova-parada", maquina_id: parada.maquina, motivo: parada.motivo, descricao: parada.descricao, inicio: de > hoje ? `${de}T00:00:00` : new Date().toISOString(), previsao_retorno: parada.retorno ? `${parada.retorno}T00:00:00` : null };
    if (!await avisar({ ...dados, ...(de > hoje ? { paradasProgramadas: [...(dados.paradasProgramadas ?? []), nova] } : { paradas: [...dados.paradas, nova] }) })) return;
    const { error } = await sb.from("producao_paradas").insert({ maquina_id: parada.maquina, motivo: parada.motivo, descricao: parada.descricao.trim() || null, ...(de > hoje ? { inicio: new Date(de + "T00:00:00").toISOString() } : {}), previsao_retorno: parada.retorno ? new Date(parada.retorno + "T00:00:00").toISOString() : null });
    if (fim(error, de > hoje ? `Manutenção programada para ${dataBr(de)}` : "Máquina parada registrada; o plano foi recalculado")) setParada({ maquina: "", motivo: "manutencao", descricao: "", de: "", retorno: "" });
  };
  const colocar = async (maquinaId: string) => {
    const t = troca[maquinaId];
    if (!t?.pessoa) return toast.error("Escolha a pessoa");
    if (t.papel === "extra" && !pessoasParaApoio(dados).some(p => p.id === t.pessoa)) return toast.error("O apoio precisa ter a opção Pertence ao setor produtivo marcada");
    if (!await avisar({ ...dados, escala: [...(dados.escala ?? []).filter(e => e.data !== dia || e.funcionario_id !== t.pessoa), { id: "nova-escala", data: dia, maquina_id: maquinaId, funcionario_id: t.pessoa, papel: t.papel }] })) return;
    const { error } = await sb.from("producao_escala_dia").upsert({ estabelecimento_id: estabelecimentoId, data: dia, maquina_id: maquinaId, funcionario_id: t.pessoa, papel: t.papel }, { onConflict: "funcionario_id,data" });
    if (fim(error, `${nomes.pessoa(t.pessoa)} ${t.papel === "extra" ? "incluído(a) como pessoa extra" : "colocado(a) para operar"} na ${nomes.maquina(maquinaId)}`)) setTroca(a => ({ ...a, [maquinaId]: { pessoa: "", papel: t.papel } }));
  };
  const ir = (n: number) => definir("passo", String(n));
  return <div className="min-w-0 space-y-3 font-cardBody [&_h2]:font-cardTitle [&_label]:text-xs [&_label]:text-muted-foreground" data-testid="rotina-do-dia">
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
        <div className="flex min-w-0 items-center gap-2"><CalendarClock className="h-4 w-4 shrink-0 text-primary" /><h2 className="text-sm font-semibold">{ocorrencias ? "Paradas e faltas futuras" : `Rotina de ${ehHoje ? "hoje" : dataBr(dia)}`}</h2><span className="hidden h-4 w-px bg-border sm:block" /><span className="hidden text-xs text-muted-foreground sm:block">{new Date(dia + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", month: "long" })}</span></div>
        <Input type="date" aria-label="Outro dia" className="h-8 w-36 rounded-full bg-card text-xs" min={hoje} value={dia} onChange={e => definir("dia", e.target.value || hoje)} />
      </div>
      <div className="grid min-w-0 grid-cols-3 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-6" role="group" aria-label="Dia da rotina">
        {dias.map(d => <button key={d} type="button" aria-label={d === hoje ? "Hoje" : `${SEMANA[new Date(d + "T00:00:00Z").getUTCDay()]} ${dataBr(d).slice(0, 5)}`} aria-pressed={d === dia} onClick={() => definir("dia", d)} data-testid="rotina-dia" className={cn("relative flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", d === dia ? "bg-primary/10 text-primary" : "bg-card text-foreground hover:bg-muted/60")}>
          <span className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide">{d === hoje ? "Hoje" : SEMANA[new Date(d + "T00:00:00Z").getUTCDay()]}</span><span className="block font-cardTitle text-xl font-bold leading-tight">{d.slice(8, 10)}<span className="ml-1 text-[10px] font-normal text-muted-foreground">/{d.slice(5, 7)}</span></span></span>{(dados.diasAprovados ?? []).some(a => a.data === d) && <Check className="h-3.5 w-3.5 shrink-0" />}
        </button>)}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">{ehHoje ? "Planejamento e liberação automáticos. Informe faltas ou máquinas paradas para o sistema replanejar." : "Planejamento futuro: ajuste faltas, férias, manutenção, horas extras e equipe. A liberação é automática no próprio dia."}</p>
      {ocorrencias && <div className="grid grid-cols-3 gap-2" data-testid="ocorrencias-resumo" aria-label="Resumo das ocorrências">
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-card p-2.5"><UserX className="hidden h-4 w-4 shrink-0 text-warning sm:block" /><div className="min-w-0"><p className="truncate text-[10px] text-muted-foreground sm:text-xs">Faltas futuras</p><p className="font-cardTitle text-lg font-bold leading-tight">{dados.faltas.filter(f => f.data > hoje).length}</p></div></div>
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-card p-2.5"><Wrench className="hidden h-4 w-4 shrink-0 text-destructive sm:block" /><div className="min-w-0"><p className="truncate text-[10px] text-muted-foreground sm:text-xs">Máquinas paradas</p><p className="font-cardTitle text-lg font-bold leading-tight">{dados.paradas.length}</p></div></div>
        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-card p-2.5"><CalendarClock className="hidden h-4 w-4 shrink-0 text-primary sm:block" /><div className="min-w-0"><p className="truncate text-[10px] text-muted-foreground sm:text-xs">Manutenções</p><p className="font-cardTitle text-lg font-bold leading-tight">{(dados.paradasProgramadas ?? []).length}</p></div></div>
      </div>}
    </div>

    {!ocorrencias && <ol className={cn("grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1", !acompanhamento && "lg:grid-cols-4")} aria-label="Passos da rotina do dia">
      {PASSOS.map((p, i) => acompanhamento && i < 2 ? null : <li key={p.titulo} className="min-w-0"><button type="button" title={p.texto} onClick={() => ir(i)} aria-current={i === passo ? "step" : undefined} data-testid="rotina-passo" className={cn("flex h-full min-h-10 w-full min-w-0 items-center gap-2 rounded-md px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", i === passo ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-background/70 hover:text-foreground")}>
        <p.icone className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 break-words text-[11px] font-semibold leading-tight sm:text-xs">{p.titulo}</span>
        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]", i === passo ? "bg-primary text-primary-foreground" : i === 3 && aprovacao ? "bg-success/15 text-success" : "bg-background text-muted-foreground")}>{i === 3 && aprovacao ? <Check className="h-3 w-3" /> : i + 1}</span>
      </button></li>)}
    </ol>}

    <div className={ocorrencias ? "grid items-start gap-3 lg:grid-cols-2" : "contents"} data-testid={ocorrencias ? "ocorrencias-grade" : undefined}>
    {(passo === 0 || ocorrencias) && <div className={ocorrencias ? "contents" : "grid gap-3 lg:grid-cols-2"}>
      {!ocorrencias && <Card className={cn(CARTAO_ROTINA, "lg:col-span-2")}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5">
        <Titulo lado={<Chip tom={faltasDia.length ? "aviso" : "bom"}>{faltasDia.length ? `${faltasDia.length} falta(s)` : "Todos presentes"}</Chip>}><UserX className="mr-1 inline h-4 w-4" />Quem não veio {rotuloDia}?</Titulo>
        <p className="text-xs text-muted-foreground">Toque no nome de quem faltou. O sistema refaz a equipe das máquinas na hora; toque de novo para desfazer.</p>
        {!pessoas.length ? <Vazio>Ninguém está marcado como operador de máquina ou do setor produtivo no cadastro de usuários.</Vazio>
          : <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-4">{pessoas.map(p => { const f = faltou(p.id), onde = lugar(p.id); return <button key={p.id} type="button" aria-pressed={!!f} onClick={() => alternarFalta(p.id)} data-testid="rotina-pessoa" className={cn("flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors", f ? "border-destructive/50 bg-destructive/10" : "border-border/70 bg-card hover:border-primary/40 hover:bg-primary/5")}>
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-current/10", f ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success")}>{f ? <UserX className="h-4 w-4" /> : <Check className="h-4 w-4" />}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-cardTitle text-xs font-bold">{p.nome}</span><span className="block truncate text-xs text-muted-foreground">{f ? `Faltou${f.motivo ? ` · ${f.motivo}` : ""}` : onde ? `Presente · ${onde}` : "Presente · sem serviço neste dia"}</span></span>
          </button>; })}</div>}
      </CardContent></Card>}

      <Card className={CARTAO_ROTINA}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5">
        <Titulo lado={<Chip tom={dados.faltas.some(f => f.data > hoje) ? "aviso" : "neutro"}>{dados.faltas.filter(f => f.data > hoje).length} agendada(s)</Chip>}><CalendarClock className="mr-1 inline h-4 w-4" />Faltas futuras</Titulo>
        <p className="text-xs text-muted-foreground">Férias, atestado, folga ou consulta já avisada: lance agora e o planejamento desses dias já conta sem a pessoa.</p>
        <div className="grid gap-2 rounded-lg bg-muted/30 p-2.5 sm:grid-cols-2">
          <div className="min-w-0 space-y-1 sm:col-span-2"><Label htmlFor="rf-func">Funcionário</Label>
            <Select value={futura.funcionario} onValueChange={v => setFutura({ ...futura, funcionario: v })}><SelectTrigger id="rf-func" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{pessoas.map(p => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label htmlFor="rf-de">Primeiro dia</Label><Input id="rf-de" type="date" className="h-8" min={hoje} value={futura.de} onChange={e => setFutura({ ...futura, de: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="rf-ate">Último dia (opcional)</Label><Input id="rf-ate" type="date" className="h-8" min={futura.de || hoje} value={futura.ate} onChange={e => setFutura({ ...futura, ate: e.target.value })} /></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="rf-motivo">Motivo (opcional)</Label><Input id="rf-motivo" className="h-8" value={futura.motivo} onChange={e => setFutura({ ...futura, motivo: e.target.value })} /></div>
        </div>
        <div className="flex justify-end"><Button size="sm" onClick={registrarFaltasFuturas}>Registrar falta futura</Button></div>
        {!dados.faltas.some(f => f.data > hoje) ? <Vazio>Nenhuma falta futura registrada.</Vazio> : dados.faltas.filter(f => f.data > hoje).map(f => <div key={f.id} className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5" data-testid="rotina-falta-futura">
          <p className="min-w-0 flex-1 text-sm"><strong>{dataBr(f.data)}</strong> · {nomes.pessoa(f.funcionario_id)}{f.motivo && <span className="text-muted-foreground"> · {f.motivo}</span>}</p>
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Excluir falta" onClick={() => setExcluir({ tabela: "producao_faltas", id: f.id, nome: `falta de ${nomes.pessoa(f.funcionario_id)} em ${dataBr(f.data)}` })}><Trash2 className="h-4 w-4" /></Button>
        </div>)}
      </CardContent></Card>

      {!ocorrencias && <Card className={CARTAO_ROTINA}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5">
        <Titulo lado={<Button size="sm" variant="outline" className="h-7" onClick={() => irAba("horas")}>Simular antes</Button>}><Clock className="mr-1 inline h-4 w-4" />Horas extras de hoje ou futuras</Titulo>
        <p className="text-xs text-muted-foreground">Lance a hora extra já combinada. Para ver antes quais prazos ela recupera e quanto custa, use "Simular antes".</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="min-w-0 space-y-1 sm:col-span-2"><Label htmlFor="rh-maq">Máquina</Label>
            <Select value={extra.maquina} onValueChange={v => setExtra({ ...extra, maquina: v })}><SelectTrigger id="rh-maq" className="h-8"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as máquinas</SelectItem>{dados.maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label htmlFor="rh-data">Dia</Label><Input id="rh-data" type="date" className="h-8" min={hoje} value={extra.data || dia} onChange={e => setExtra({ ...extra, data: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label htmlFor="rh-horas">Horas</Label><Input id="rh-horas" inputMode="decimal" className="h-8" value={extra.horas} onChange={e => setExtra({ ...extra, horas: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="rh-pessoas">Pessoas</Label><Input id="rh-pessoas" inputMode="numeric" className="h-8" placeholder={String(pessoasDaHoraExtra(fichas, extra.maquina === "todas" ? null : extra.maquina, dados.maquinas.map(m => m.id)))} value={extra.pessoas} onChange={e => setExtra({ ...extra, pessoas: e.target.value.replace(/\D/g, "") })} /></div></div>
        </div>
        <div className="flex justify-end"><Button size="sm" onClick={registrarHoraExtra}>Lançar hora extra</Button></div>
        {!dados.horasExtras.length ? <Vazio>Nenhuma hora extra lançada de hoje em diante.</Vazio> : dados.horasExtras.map(h => <div key={h.id} className="flex items-center gap-2 rounded-md border p-2" data-testid="rotina-hora-extra">
          <p className="min-w-0 flex-1 text-sm"><strong>{dataBr(h.data)}</strong> · {h.maquina_id ? nomes.maquina(h.maquina_id) : "Todas as máquinas"} · {duracao(h.minutos)}{h.pessoas != null && <span className="text-muted-foreground"> · {h.pessoas} pessoa(s)</span>}{h.custo_estimado != null && <span className="text-muted-foreground"> · {reais(Number(h.custo_estimado))}</span>}</p>
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Excluir hora extra" onClick={() => setExcluir({ tabela: "producao_horas_extras", id: h.id, nome: `hora extra de ${dataBr(h.data)}` })}><Trash2 className="h-4 w-4" /></Button>
        </div>)}
      </CardContent></Card>}
    </div>}

    {passo === 1 && <div className={ocorrencias ? "contents" : "grid gap-3 lg:grid-cols-2"}>
      <Card className={CARTAO_ROTINA}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5">
        <Titulo><Wrench className="mr-1 inline h-4 w-4" />Informar máquina parada ou programar manutenção</Titulo>
        <p className="text-xs text-muted-foreground">Para hoje, a máquina para agora e as ordens passam para as máquinas alternativas. Com data futura, a manutenção fica programada e o planejamento já desvia a produção naquele período.</p>
        <div className="grid gap-2 rounded-lg bg-muted/30 p-2.5 sm:grid-cols-2">
          <div className="min-w-0 space-y-1"><Label htmlFor="rp-maq">Máquina</Label>
            <Select value={parada.maquina} onValueChange={v => setParada({ ...parada, maquina: v })}><SelectTrigger id="rp-maq" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{dados.maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
          <div className="min-w-0 space-y-1"><Label htmlFor="rp-motivo">Motivo</Label>
            <Select value={parada.motivo} onValueChange={v => setParada({ ...parada, motivo: v })}><SelectTrigger id="rp-motivo" className="h-8"><SelectValue /></SelectTrigger><SelectContent>{MOTIVOS_PARADA.map(m => <SelectItem key={m.id} value={m.id}>{m.rotulo}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label htmlFor="rp-de">Parada a partir de</Label><Input id="rp-de" type="date" className="h-8" min={hoje} value={parada.de || dia} onChange={e => setParada({ ...parada, de: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="rp-retorno">Volta a funcionar em (opcional)</Label><Input id="rp-retorno" type="date" className="h-8" min={parada.de || dia} value={parada.retorno} onChange={e => setParada({ ...parada, retorno: e.target.value })} /></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="rp-desc">O que será feito ou o que aconteceu (opcional)</Label><Input id="rp-desc" className="h-8" value={parada.descricao} onChange={e => setParada({ ...parada, descricao: e.target.value })} /></div>
        </div>
        <div className="flex justify-end"><Button size="sm" onClick={registrarParada}>{(parada.de || dia) > hoje ? "Programar manutenção" : "Registrar máquina parada"}</Button></div>
      </CardContent></Card>

      <Card className={cn(CARTAO_ROTINA, ocorrencias && "lg:col-span-2")}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5">
        <Titulo lado={<Chip tom={dados.paradas.length ? "ruim" : "bom"}>{dados.paradas.length ? `${dados.paradas.length} parada(s)` : "Todas funcionando"}</Chip>}><Wrench className="mr-1 inline h-4 w-4" />Máquinas agora</Titulo>
        <div className="space-y-1.5">{dados.maquinas.map(m => { const p = dados.paradas.find(x => x.maquina_id === m.id); return <div key={m.id} className={cn("flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5", (p || m.em_manutencao) && "border-destructive/40 bg-destructive/5")} data-testid="rotina-maquina-estado">
          <p className="min-w-0 flex-1 basis-40 text-sm"><strong>{m.nome}</strong><span className="block text-xs text-muted-foreground">{p ? `${MOTIVOS_PARADA.find(x => x.id === p.motivo)?.rotulo ?? p.motivo}${p.descricao ? ` · ${p.descricao}` : ""} · ${p.previsao_retorno ? `volta prevista ${new Date(p.previsao_retorno).toLocaleDateString("pt-BR")}` : "sem previsão de volta"}` : m.em_manutencao ? "Marcada como em manutenção no cadastro da máquina" : rotuloSetor(nomes.setor(m.id))}</span></p>
          {p ? <Button size="sm" variant="outline" onClick={async () => { if (!await avisar({ ...dados, paradas: dados.paradas.filter(x => x.id !== p.id) })) return; fim((await sb.from("producao_paradas").update({ fim: new Date().toISOString() }).eq("id", p.id)).error, "Máquina liberada; o plano foi recalculado"); }}>Voltou a funcionar</Button>
            : m.em_manutencao ? <Chip tom="ruim">Em manutenção</Chip> : <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" onClick={() => setParada({ ...parada, maquina: m.id })}>Informar parada</Button>}
        </div>; })}</div>
        <Titulo lado={<Chip tom="neutro">{(dados.paradasProgramadas ?? []).length}</Chip>}><CalendarClock className="mr-1 inline h-4 w-4" />Manutenções programadas</Titulo>
        {!(dados.paradasProgramadas ?? []).length ? <Vazio>Nenhuma manutenção programada para os próximos dias.</Vazio> : (dados.paradasProgramadas ?? []).map(p => <div key={p.id} className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-2.5" data-testid="rotina-manutencao-programada">
          <p className="min-w-0 flex-1 text-sm"><strong>{nomes.maquina(p.maquina_id)}</strong> · a partir de {new Date(p.inicio).toLocaleDateString("pt-BR")}<span className="block text-xs text-muted-foreground">{MOTIVOS_PARADA.find(x => x.id === p.motivo)?.rotulo ?? p.motivo}{p.descricao ? ` · ${p.descricao}` : ""} · {p.previsao_retorno ? `volta em ${new Date(p.previsao_retorno).toLocaleDateString("pt-BR")}` : "sem previsão de volta"}</span></p>
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Excluir manutenção programada" onClick={() => setExcluir({ tabela: "producao_paradas", id: p.id, nome: `manutenção programada da ${nomes.maquina(p.maquina_id)}` })}><Trash2 className="h-4 w-4" /></Button>
        </div>)}
      </CardContent></Card>
    </div>}
    </div>

    {passo === 2 && <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5 text-sm">
        <p className="min-w-0 flex-1 basis-56">Esta é a sequência que o sistema montou para <strong>{ehHoje ? "hoje" : dataBr(dia)}</strong>, já considerando faltas, máquinas paradas e horas extras. Troque uma pessoa de máquina ou inclua alguém a mais se precisar: a sua escolha vale mais que a sugestão.</p>
        <Button size="sm" variant="outline" onClick={() => irAba("producao")}>Mudar a ordem dos pedidos</Button>
      </div>
      {!!pendencias.length && <div className="space-y-1 rounded-xl border border-warning/50 bg-warning/5 p-2.5 text-sm" data-testid="rotina-pendencias">
        <p className="flex items-center gap-1.5 font-medium"><TriangleAlert className="h-4 w-4 shrink-0 text-warning" />Pontos de atenção {rotuloDia}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-xs sm:text-sm">{pendencias.map(t => <li key={t}>{t}</li>)}</ul>
      </div>}
      <div className="grid gap-3 xl:grid-cols-2">{maquinasDoDia.map(m => {
        const doDia = ciclo.maquinas.find(x => x.maquinaId === m.id), parou = ciclo.paradas.includes(m.id), sem = semOperador(m.id), manuais = escalaDia.filter(x => x.maquina_id === m.id), t = troca[m.id] ?? { pessoa: "", papel: "operador" as const };
        const habilitado = (id: string) => dados.habilitados.some(h => h.maquina_id === m.id && h.usuario_id === id);
        return <Card key={m.id} className={cn(CARTAO_ROTINA, parou && "!border-destructive/50")} data-testid="rotina-maquina"><CardContent className="space-y-2.5 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm font-semibold sm:text-base">{m.nome}</p><p className="truncate text-xs text-muted-foreground">{rotuloSetor(nomes.setor(m.id))}</p></div>
            {parou ? <Chip tom="ruim">Parada {rotuloDia}</Chip> : doDia ? <Chip>{duracao(doDia.minutos)} de {duracao(doDia.capacidade)}</Chip> : sem.length ? <Chip tom="ruim">Sem operador</Chip> : <Chip>Sem serviço</Chip>}
          </div>
          {doDia && doDia.capacidade > 0 && <Progress value={Math.min(100, (doDia.minutos / doDia.capacidade) * 100)} className="h-1.5" />}
          {!doDia ? <p className="rounded-md bg-muted/40 p-2 text-xs text-muted-foreground">{parou ? "Máquina parada: as ordens foram para as alternativas da ficha ou aguardam a volta." : sem.length ? `Sem operador presente: a OP nº ${sem.join(", ")} não roda ${rotuloDia}. Coloque alguém aqui abaixo para ela rodar.` : "Nada planejado para este dia."}</p>
            : doDia.itens.map(i => <div key={i.ordemId + i.etapa + i.inicio} className="space-y-1 rounded-md border bg-background p-2" data-testid="rotina-item">
              <p className="text-sm font-medium"><span className="text-muted-foreground">{i.inicio}–{i.fim}</span> · OP nº {i.numero} · {nomes.produto(i.produtoId)}</p>
              <p className="text-xs text-muted-foreground">Produzir {qtd(i.quantidade)}{i.partes > 1 ? ` de ${qtd(i.total)} (dia ${i.parte} de ${i.partes})` : ""} · {i.etapa}</p>
              <div className="flex flex-wrap gap-1">
                {i.equipe.map((id, n) => <Chip key={id} tom={n === 0 ? "bom" : "neutro"}>{nomes.pessoa(id)}{n === 0 ? " · responsável" : ""}{i.manuais?.includes(id) ? " · definido por você" : ""}</Chip>)}
                {(i.apoios ?? []).map(a => <Chip key={a.id + a.servico}>{nomes.pessoa(a.id)} · {a.servico}</Chip>)}
                {i.faltamPessoas > 0 && <Chip tom="ruim">Falta(m) {i.faltamPessoas} pessoa(s)</Chip>}
              </div>
            </div>)}
          {!!manuais.length && <div className="space-y-1" data-testid="rotina-escala-manual">{manuais.map(x => <div key={x.id} className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-2 py-1 text-xs">
            <p className="min-w-0 flex-1">Você colocou <strong>{nomes.pessoa(x.funcionario_id)}</strong> {x.papel === "extra" ? "como pessoa extra" : "para operar"} aqui{faltou(x.funcionario_id) ? " — mas a pessoa está com falta neste dia" : ""}.</p>
            <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Desfazer esta escolha" onClick={() => setExcluir({ tabela: "producao_escala_dia", id: x.id, nome: `escolha de ${nomes.pessoa(x.funcionario_id)} na ${m.nome}` })}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>)}</div>}
          <div className="grid gap-2 border-t pt-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)_auto]">
            <Select value={t.pessoa} onValueChange={v => setTroca(a => ({ ...a, [m.id]: { ...t, pessoa: v } }))}><SelectTrigger className="h-8" aria-label={`Pessoa para a ${m.nome}`}><SelectValue placeholder="Trocar ou incluir pessoa" /></SelectTrigger>
              <SelectContent>{(t.papel === "extra" ? pessoasParaApoio(dados) : pessoas).filter(p => !faltou(p.id)).map(p => { const onde = lugar(p.id); return <SelectItem key={p.id} value={p.id}>{p.nome} — {onde ? `na ${onde}` : "livre"}{habilitado(p.id) ? "" : " · não habilitado aqui"}</SelectItem>; })}</SelectContent></Select>
            <Select value={t.papel} onValueChange={v => setTroca(a => ({ ...a, [m.id]: { ...t, papel: v as "operador" | "extra" } }))}><SelectTrigger className="h-8" aria-label="Função"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="operador">Operar esta máquina</SelectItem><SelectItem value="extra">Pessoa extra no serviço</SelectItem></SelectContent></Select>
            <Button size="sm" className="h-8" onClick={() => colocar(m.id)} data-testid="rotina-colocar"><UserPlus className="mr-1 h-4 w-4" />Colocar aqui</Button>
          </div>
        </CardContent></Card>;
      })}</div>
      {!dados.maquinas.length && <Vazio>Nenhuma máquina ativa cadastrada.</Vazio>}
    </div>}

    {passo === 3 && <div className="space-y-3">
      <Card className={CARTAO_ROTINA}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5">
        <Titulo lado={aprovacao ? <Chip tom="bom">{aprovacao.automatico ? "Liberada automaticamente" : "Aprovada"}</Chip> : <Chip tom="neutro">{ehHoje ? "Sem serviço liberado" : "Dia futuro"}</Chip>}><CircleCheck className="mr-1 inline h-4 w-4" />Sequência de {ehHoje ? "hoje" : dataBr(dia)}</Titulo>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[["Itens no dia", ciclo.itens.length], ["Máquinas rodando", ciclo.maquinas.length], ["Pessoas no serviço", ciclo.pessoas.length], ["Faltas e paradas", ciclo.ausentes.length + ciclo.paradas.length]].map(([r, v]) => <div key={r} className="rounded-lg border bg-muted/30 p-2"><p className="text-xs text-muted-foreground">{r}</p><p className="text-lg font-semibold">{v}</p></div>)}
        </div>
        {!!pendencias.length && <p className="rounded-md border border-warning/40 bg-warning/5 p-2 text-xs sm:text-sm" data-testid="rotina-aviso-aprovar"><TriangleAlert className="mr-1 inline h-4 w-4 text-warning" />{pendencias.length} ponto(s) de atenção no passo 3: o sistema já replanejou o que foi possível; volte lá para ver o que ficou sem equipe ou sem material.</p>}
        {aprovacao ? <div className="flex flex-wrap items-center gap-2 rounded-lg border border-success/40 bg-success/5 p-2.5 text-sm" data-testid="rotina-aprovada">
          <p className="min-w-0 flex-1 basis-56">{aprovacao.automatico ? "Liberada automaticamente" : `Aprovada${aprovacao.aprovador ? ` por ${aprovacao.aprovador}` : ""}`} em {new Date(aprovacao.aprovado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}. {ehHoje ? "A sequência já aparece na TV da produção e aguarda os apontamentos. Se você lançar uma falta ou máquina parada, ela é refeita e liberada de novo sozinha." : "Ela aparece na TV quando esse dia chegar."}</p>
          <Button size="sm" variant="outline" asChild><Link to="/producao/tv"><Tv className="mr-1 h-4 w-4" />Abrir o Modo TV</Link></Button>
          <DocumentoMetas dados={dados} dia={dia} estabelecimentoId={estabelecimentoId} />
        </div> : !ehHoje ? <p className="rounded-md bg-muted/40 p-2 text-sm text-muted-foreground" data-testid="rotina-futuro">Este dia ainda não chegou: a sequência é liberada sozinha no próprio dia. O que você ajustou nos passos anteriores já vale para o planejamento.</p>
          : <p className="rounded-md bg-muted/40 p-2 text-sm text-muted-foreground" data-testid="rotina-sem-liberacao">{ciclo.itens.length ? "A sequência de hoje vai para a TV assim que a abertura do dia for concluída na Rotina do Dia." : "Não há nada planejado para hoje. Assim que houver pedido ou reposição a produzir, o sistema cria as ordens e libera a sequência sozinho."}</p>}
      </CardContent></Card>

      {aprovacao && <Card className={CARTAO_ROTINA}><CardContent className="space-y-3 p-3 [&>div:first-child]:-mx-3 [&>div:first-child]:-mt-3 [&>div:first-child]:border-b [&>div:first-child]:border-border/50 [&>div:first-child]:bg-muted/30 [&>div:first-child]:px-3 [&>div:first-child]:py-2.5" data-testid="rotina-fechamento">
        <Titulo lado={<Button size="sm" asChild><Link to={`/producao/apontamento?data=${dia}`}><ClipboardPen className="mr-1 h-4 w-4" />Apontar produção e perda</Link></Button>}>Apontamentos do dia</Titulo>
        <p className="text-xs text-muted-foreground">No fim de cada serviço, aponte o que foi produzido, a perda e quem trabalhou. Aqui você vê a meta liberada contra o que já foi apontado; o documento de metas em PDF leva o mesmo acompanhamento para o supervisor.</p>
        {!fechamento.length ? <Vazio>A sequência aprovada não tinha itens.</Vazio> : fechamento.map(l => <div key={l.ordemId + l.maquinaId} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border p-2" data-testid="rotina-fechamento-linha">
          <p className="min-w-0 flex-1 basis-52 text-sm"><strong>OP nº {l.numero}</strong> · {nomes.produto(l.produtoId)}<span className="block text-xs text-muted-foreground">{nomes.maquina(l.maquinaId)}</span></p>
          <p className="text-sm">Meta <strong>{qtd(l.planejado)}</strong> · produzido <strong>{qtd(l.boa)}</strong>{l.perda > 0 && <span className="text-destructive"> · perda {qtd(l.perda)}</span>}</p>
          <Chip tom={APONTAMENTO[l.situacao].tom}>{APONTAMENTO[l.situacao].rotulo}</Chip>
        </div>)}
      </CardContent></Card>}
    </div>}

    {!ocorrencias && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2">
      <span className="min-w-0 flex-1 text-xs text-muted-foreground">Passo {passo + 1} de {PASSOS.length} · {PASSOS[passo].titulo}</span>
      {passo > (acompanhamento ? 2 : 0) && <Button size="sm" variant="outline" onClick={() => ir(passo - 1)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>}
      {passo < PASSOS.length - 1 && <Button size="sm" onClick={() => ir(passo + 1)}>Continuar<ArrowRight className="ml-1 h-4 w-4" /></Button>}
    </div>}

    <Dialog open={!!aviso} onOpenChange={a => { if (!a && aviso) { aviso.responder(false); setAviso(null); } }}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Mudanças previstas</DialogTitle><DialogDescription>Confira o impacto antes de registrar a informação.</DialogDescription></DialogHeader><p className="whitespace-pre-line text-sm">{aviso?.texto}</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { aviso?.responder(false); setAviso(null); }}>Voltar</Button><Button onClick={() => { aviso?.responder(true); setAviso(null); }}>Registrar informação</Button></div></DialogContent></Dialog>
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName={excluir?.nome}
      onConfirm={async () => { const { error } = await sb.from(excluir!.tabela).delete().eq("id", excluir!.id); setExcluir(null); fim(error, "Excluído; o plano foi recalculado"); }} />
  </div>;
}

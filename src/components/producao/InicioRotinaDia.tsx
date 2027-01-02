import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarClock, CalendarOff, Check, CircleCheck, Clock, Lock, RefreshCw, TriangleAlert, Undo2, UserRound, Users, UserX, Wrench, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { dataBr } from '@/lib/estoque/contexto';
import { montarEntrada, rotinaAtivaNoDia, type DadosProducao } from '@/lib/producao/dadosProducao';
import { agendaProducao, cicloDoDia } from '@/lib/producao/agendaProducao';
import { planejar } from '@/lib/producao/planejamento';
import { diasDoQuadro } from '@/lib/producao/chaoDeFabrica';
import { dadosDoInicio, mudancasDoInicio } from '@/lib/producao/inicioRotina';
import { preparoDosDias, type MudancasDoDia, type PreparoDoDia } from '@/lib/producao/preparacaoDias';
import { aberturaPendente, liberacaoDeHoje, pendenciasDaLiberacao, type EquipeIncompleta } from '@/lib/producao/liberacaoRotina';
import { pessoasDaProducao } from '@/lib/producao/rotinaDoDia';
import { ocupacaoPessoasNoDia } from '@/lib/producao/tempoLivreRotina';
import { gravarLiberacaoDoDia } from '@/hooks/usePlanejamentoAutomatico';
import { rodarPilotoAutomatico } from '@/hooks/useProducao';
import { cn } from '@/lib/utils';
import { AuxiliarDepoisDialog } from './AuxiliarDepoisDialog';
import { CompletarEquipeDialog } from './CompletarEquipeDialog';
import { DiasRotinaDialog } from './DiasRotinaDialog';
import { duracao, mensagemErro, nomesDe, sb } from './comum';
import { PlanejarTempoLivreRapido } from './PlanejarTempoLivreRapido';
import { RotinaDoDia } from './RotinaDoDia';

const ETAPAS = [['Quem faltou?', UserX], ['Máquinas paradas', Wrench], ['Equipes', Users], ['Tempo livre', Clock], ['Liberar o dia', CircleCheck]] as const;
const ULTIMA = ETAPAS.length - 1;
/** Days whose opening the supervisor chose to do later: the guide stops opening by itself until the page is reloaded. */
const adiadas = new Set<string>();
type Props = React.ComponentProps<typeof RotinaDoDia> & { children?: React.ReactNode };

/** The next work days as tiles: what is already informed for each one and whether it still needs adjustments. */
function DiasDaRotina({ preparo, hoje, atual, liberadoHoje, aoEscolher }: { preparo: PreparoDoDia[]; hoje: string; atual?: string; liberadoHoje: boolean; aoEscolher: (dia: string) => void }) {
  return <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6" data-testid="dias-antecipar">{preparo.map(p => {
    const informado = [p.faltas && `${p.faltas} falta(s)`, p.paradas && `${p.paradas} parada(s)`, p.atividades && `${p.atividades} atividade(s)`].filter(Boolean).join(' · ');
    const liberado = p.dia === hoje && liberadoHoje;
    return <button key={p.dia} type="button" disabled={p.desativado} aria-pressed={p.dia === atual} onClick={() => aoEscolher(p.dia)} data-testid={`dia-antecipar-${p.dia}`} data-desativado={p.desativado ? 'true' : 'false'} data-situacao={p.desativado ? 'desativado' : p.mudou ? 'mudou' : p.pronto || liberado ? 'pronto' : 'pendente'} className={cn('flex min-w-0 flex-col gap-0.5 rounded-lg border p-2 text-left text-xs transition-colors', p.desativado ? 'cursor-not-allowed border-dashed bg-muted/40 text-muted-foreground opacity-65' : p.mudou ? 'border-destructive/60 bg-destructive/5' : p.dia === atual ? 'border-primary bg-primary/10' : 'bg-background hover:border-primary/50')}>
      <span className="flex min-w-0 items-center justify-between gap-1"><b className="min-w-0 break-words font-semibold capitalize">{p.dia === hoje ? 'Hoje' : new Date(`${p.dia}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} · {dataBr(p.dia).slice(0, 5)}</b>{p.desativado ? <CalendarOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : p.mudou ? <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-destructive" /> : p.pronto || liberado ? <CircleCheck className="h-3.5 w-3.5 shrink-0 text-success" /> : <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warning" />}</span>
      <span className={cn('break-words font-medium', p.desativado ? 'text-muted-foreground' : p.mudou ? 'text-destructive' : p.pronto || liberado ? 'text-success' : 'text-warning')}>{p.desativado ? 'Desativada' : p.mudou ? 'Mudou: conferir de novo' : liberado ? 'Liberado' : p.pronto ? 'Pronto' : `${p.pendencias} ajuste(s) pendente(s)`}</span>
      <span className="break-words text-[11px] text-muted-foreground">{p.desativado ? (p.motivoDesativado || 'Sem produção') : (informado || 'Nada informado ainda')}</span>
    </button>;
  })}</div>;
}

/**
 * The daily opening: one guided pass over absences, stopped machines, short teams and idle time that ends by releasing
 * the day. It opens by itself while today is not released, and is the only way today's sequence reaches the shop floor.
 */
export function InicioRotinaDia(props: Props) {
  const { dados, hoje, estabelecimentoId, usuarioId, recarregar, irAba } = props;
  const [params, setParams] = useSearchParams();
  const dia = params.get('dia') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia')!) && params.get('dia')! >= hoje ? params.get('dia')! : hoje, ehHoje = dia === hoje;
  const aberto = params.get('abertura') === '1';
  const [passo, setPasso] = useState(0), [faltas, setFaltas] = useState<string[]>([]), [paradas, setParadas] = useState<string[]>([]);
  // Saved absences (employee ids) and current stops (machine ids) being taken back, applied together with the new ones.
  const [semFaltas, setSemFaltas] = useState<string[]>([]), [semParadas, setSemParadas] = useState<string[]>([]);
  const [desfazer, setDesfazer] = useState<{ tabela: 'producao_escala_dia' | 'producao_rotina_atividades'; id: string; nome: string } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [resumo, setResumo] = useState(''), [salvando, setSalvando] = useState(false);
  const [completando, setCompletando] = useState<EquipeIncompleta | null>(null), [adiando, setAdiando] = useState<EquipeIncompleta | null>(null);
  const [gerenciarDias, setGerenciarDias] = useState(false);
  const nomes = nomesDe(dados), pessoas = pessoasDaProducao(dados);
  const info = useMemo(() => ({ faltas, substitutos: {}, paradas, desfazerFaltas: semFaltas, desfazerParadas: semParadas }), [faltas, paradas, semFaltas, semParadas]);
  const calcular = (d: DadosProducao, quando: string) => { const entrada = montarEntrada(d, hoje), plano = planejar(entrada); return { plano, ciclo: cicloDoDia(agendaProducao(plano, entrada), entrada, quando, d.requisicoes) }; };
  const base = useMemo(() => calcular(dados, dia), [dados, hoje, dia]); // eslint-disable-line react-hooks/exhaustive-deps
  const marcou = faltas.length + paradas.length + semFaltas.length + semParadas.length > 0;
  const simulados = useMemo(() => dadosDoInicio(dados, dia, info), [dados, dia, info]);
  const novo = useMemo(() => (marcou ? calcular(simulados, dia) : base), [simulados, marcou, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const mudancas = mudancasDoInicio(base.plano, novo.plano, base.ciclo.itens, novo.ciclo.itens);
  const ausentes = new Set(simulados.faltas.filter(f => f.data === dia).map(f => f.funcionario_id));
  // What is still open on the saved data: the same gate the release and the TV read.
  const statusDia = useMemo(() => rotinaAtivaNoDia(dados, dia), [dados, dia]);
  const pendencias = useMemo(() => pendenciasDaLiberacao(base.ciclo, dados.config, dia, dados.atividadesRotina ?? [], dados.auxiliosAdiados ?? [], dados.diasCalendario), [base, dados, dia]);
  const ocupacao = useMemo(() => ocupacaoPessoasNoDia(base.ciclo, dados.config, dia, dados.atividadesRotina ?? [], dados.diasCalendario), [base, dados, dia]);
  const livres = useMemo(() => new Map(ocupacao.pessoas.map(p => [p.id, p.minutosLivres] as [string, number])), [ocupacao]);
  const servicosHoje = useMemo(() => (ehHoje ? base.ciclo.itens.length : calcular(dados, hoje).ciclo.itens.length), [dados, hoje, ehHoje, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const liberacao = liberacaoDeHoje(dados, hoje), pendenteHoje = aberturaPendente(dados, hoje, servicosHoje);
  const aprovadaAMao = (dados.diasAprovados ?? []).some(a => a.data === hoje && !a.automatico);
  const chave = `${estabelecimentoId}:${hoje}`;
  // Next work days (plus the chosen one) with what was already informed ahead for each.
  const preparo = useMemo(() => { const lista = diasDoQuadro(hoje, dados.config.dias_semana, 6, dados.diasCalendario); return preparoDosDias(dados, hoje, lista.includes(dia) ? lista : [...lista, dia].sort()); }, [dados, hoje, dia]);
  const doDia = preparo.find(p => p.dia === dia);
  const chaveDia = `${estabelecimentoId}:${hoje}:${dia}`;
  /** A stop informed ahead that covers the chosen day and has not started yet. */
  const programada = (maquinaId: string) => (dados.paradasProgramadas ?? []).find(p => p.maquina_id === maquinaId && p.inicio.slice(0, 10) <= dia && (!p.previsao_retorno || p.previsao_retorno.slice(0, 10) > dia));

  const definirAbertura = (abrir: boolean, paraHoje = false) => setParams(p => { const n = new URLSearchParams(p); if (abrir) n.set('abertura', '1'); else n.delete('abertura'); if (paraHoje) n.delete('dia'); return n; }, { replace: true });
  // While today is not released the guide opens by itself, unless the supervisor already chose to do it later.
  useEffect(() => { if (pendenteHoje && !aberto && !adiadas.has(chave)) definirAbertura(true, true); }, [pendenteHoje, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  // A day that was ready and whose plan changed since then goes back to the guide: it has to be checked again.
  const mudouDia = !!doDia?.mudou;
  useEffect(() => { if (mudouDia && !aberto && !adiadas.has(chaveDia)) definirAbertura(true); }, [mudouDia, chaveDia]); // eslint-disable-line react-hooks/exhaustive-deps

  const alternar = (ids: string[], id: string) => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
  const limpar = () => { setFaltas([]); setParadas([]); setSemFaltas([]); setSemParadas([]); };
  const fechar = () => { if (pendenteHoje) adiadas.add(chave); if (mudouDia) adiadas.add(chaveDia); definirAbertura(false); };
  const abrir = (paraHoje: boolean) => { adiadas.delete(chave); setPasso(0); limpar(); definirAbertura(true, paraHoje); };
  /** Saves how the day looks now, so a later change in its plan is noticed and sends the supervisor back to the guide. */
  const gravarRetrato = async (d: string) => {
    const retrato = preparo.find(p => p.dia === d)?.retrato;
    if (!retrato) return null;
    const { error } = await sb.from('producao_dias_preparados').upsert({ estabelecimento_id: estabelecimentoId, data: d, retrato, preparado_por: usuarioId ?? null, preparado_em: new Date().toISOString() }, { onConflict: 'estabelecimento_id,data' });
    return error ?? null;
  };
  /** A ready day opens straight on its calendar ("Para onde vai o tempo do dia"); any other day, or an explicit request, opens the guide. */
  const abrirDia = (d: string, passoAPasso = false) => {
    const p = preparo.find(x => x.dia === d), pronto = !passoAPasso && !!p?.pronto && (d !== hoje || !!liberacao);
    setPasso(0); limpar(); setResumo('');
    if (pronto && !p!.preparado && d > hoje) void gravarRetrato(d).then(erro => { if (!erro) recarregar(); });
    setParams(q => { const n = new URLSearchParams(q); if (pronto) n.delete('abertura'); else n.set('abertura', '1'); if (d === hoje) n.delete('dia'); else n.set('dia', d); return n; }, { replace: true });
  };
  const op = (id: string) => { const o = dados.ordens.find(x => x.id === id); return o ? `OP nº ${o.numero}` : 'nova necessidade'; };
  const textoMudanca = (m: MudancasDoDia) => [
    m.paradas.length ? `máquina parada ou liberada (${m.paradas.map(nomes.maquina).join(', ')})` : '',
    m.faltas ? 'faltas informadas' : '',
    m.entraram.length ? `entrou no dia: ${[...new Set(m.entraram.map(op))].join(', ')}` : '',
    m.sairam.length ? `saiu do dia: ${[...new Set(m.sairam.map(op))].join(', ')}` : '',
    m.tempo.length ? `tempo de produção diferente: ${[...new Set(m.tempo.map(op))].join(', ')}` : '',
  ].filter(Boolean).join(' · ');
  const alterados = preparo.filter(p => p.mudou);

  const registrar = async (confirmado = false) => {
    if (salvando) return;
    if (!marcou) return setPasso(2);
    // Taking back a saved absence or stop removes a record, so it is confirmed first.
    if (!confirmado && semFaltas.length + semParadas.length > 0) return setConfirmando(true);
    setConfirmando(false);
    setSalvando(true);
    try {
      if (faltas.length) {
        const { error } = await sb.from('producao_faltas').upsert(faltas.map(funcionario_id => ({ funcionario_id, data: dia, motivo: ehHoje ? 'Informada no início do dia' : 'Avisada com antecedência' })), { onConflict: 'funcionario_id,data', ignoreDuplicates: true });
        if (error) throw error;
      }
      if (paradas.length) {
        const { data: existentes, error: erroLeitura } = await sb.from('producao_paradas').select('maquina_id').in('maquina_id', paradas).is('fim', null);
        if (erroLeitura) throw erroLeitura;
        const novas = paradas.filter(id => !existentes.some((p: any) => p.maquina_id === id));
        if (novas.length) { const { error } = await sb.from('producao_paradas').insert(novas.map(maquina_id => ({ maquina_id, motivo: 'manutencao', descricao: ehHoje ? 'Informada no início do dia' : 'Informada com antecedência', inicio: ehHoje ? new Date().toISOString() : new Date(`${dia}T00:00:00`).toISOString() }))); if (error) throw error; }
      }
      if (semFaltas.length) {
        const ids = dados.faltas.filter(f => f.data === dia && semFaltas.includes(f.funcionario_id)).map(f => f.id);
        const { error } = await sb.from('producao_faltas').delete().in('id', ids);
        if (error) throw error;
      }
      if (semParadas.length) {
        // A stop in progress is ended now; one informed ahead never started, so it is simply removed.
        const atuais = ehHoje ? dados.paradas.filter(p => semParadas.includes(p.maquina_id)).map(p => p.id) : [];
        if (atuais.length) { const { error } = await sb.from('producao_paradas').update({ fim: new Date().toISOString() }).in('id', atuais); if (error) throw error; }
        const futuras = semParadas.map(id => programada(id)?.id).filter(Boolean);
        if (futuras.length) { const { error } = await sb.from('producao_paradas').delete().in('id', futuras); if (error) throw error; }
      }
      const r = await rodarPilotoAutomatico();
      if (r.erro) throw new Error(`Informações registradas, mas o replanejamento não foi confirmado. ${r.erro}`);
      setResumo(`Registrado e reprocessado: ${mudancas.ordens.length} ordem(ns) com mudança${mudancas.equipeMudou ? ' e equipe ou sequência do dia atualizadas' : ''}.`);
      await recarregar();
      limpar(); setPasso(2);
      toast.success('Informações registradas e ordens reprocessadas.');
    } catch (e) { toast.error(mensagemErro(e, 'Não foi possível concluir. Pode haver informações já registradas; revise e tente novamente.')); await recarregar(); }
    finally { setSalvando(false); }
  };
  const liberar = async () => {
    if (salvando) return;
    if (!ehHoje) {
      if (pendencias.liberavel) {
        setSalvando(true);
        const erro = await gravarRetrato(dia);
        setSalvando(false);
        if (erro) return void toast.error(mensagemErro(erro, 'Não foi possível salvar a preparação do dia. Tente novamente.'));
        await recarregar();
      }
      setResumo(pendencias.liberavel ? `Dia ${dataBr(dia)} preparado com antecedência. Na abertura desse dia tudo aparece para conferir e ainda pode ser alterado.` : `Preparação de ${dataBr(dia)} salva, mas ainda há ajustes pendentes de equipe ou tempo livre. Você pode completar depois ou na abertura do dia.`); definirAbertura(false); return; }
    if (aprovadaAMao) { definirAbertura(false); return; }
    if (!pendencias.liberavel) return;
    setSalvando(true);
    try {
      const { erro } = await gravarLiberacaoDoDia(dados, hoje, estabelecimentoId, true);
      if (erro) throw erro;
      await recarregar();
      setResumo('Abertura do dia concluída: a produção de hoje foi liberada e a sequência já aparece na TV da produção.');
      definirAbertura(false);
      toast.success('Produção de hoje liberada.');
    } catch (e) { toast.error(mensagemErro(e, 'Não foi possível liberar a produção de hoje. Tente novamente.')); }
    finally { setSalvando(false); }
  };

  if (!aberto) return <div className="min-w-0 space-y-3">
    {pendenteHoje
      ? <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border-2 border-destructive/50 bg-destructive/5 p-3" data-testid="abertura-pendente">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive"><Lock className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-cardTitle text-sm font-semibold sm:text-base">Abertura do dia pendente</h2>
          <p className="text-xs text-muted-foreground">A produção de hoje só é liberada, e só vai para a TV, depois da abertura: faltas, máquinas paradas, equipes e tempo livre dos funcionários.</p>
        </div>
        <Button size="sm" onClick={() => abrir(true)} data-testid="abrir-inicio-rotina" className="h-8 shrink-0 gap-1.5 text-xs"><CircleCheck className="h-3.5 w-3.5" />Fazer a abertura do dia</Button>
      </div>
      : !ehHoje && doDia && !doDia.desativado ? <div className={cn('flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border-2 p-3', doDia.mudou ? 'border-destructive/50 bg-destructive/5' : doDia.pronto ? 'border-success/40 bg-success/5' : 'border-warning/50 bg-warning/5')} data-testid="dia-escolhido" data-situacao={doDia.mudou ? 'mudou' : doDia.pronto ? 'pronto' : 'pendente'}>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="flex items-center gap-1.5 font-cardTitle text-sm font-semibold sm:text-base">{doDia.pronto ? <CircleCheck className="h-4 w-4 shrink-0 text-success" /> : <TriangleAlert className={cn('h-4 w-4 shrink-0', doDia.mudou ? 'text-destructive' : 'text-warning')} />}{dataBr(dia)} · {doDia.mudou ? 'o planejamento mudou' : doDia.pronto ? 'dia pronto' : `${doDia.pendencias} ajuste(s) pendente(s)`}</h2>
          <p className="text-xs text-muted-foreground">{doDia.mudou ? `Mudou desde que o dia ficou pronto: ${textoMudanca(doDia.mudou)}. Refaça o passo a passo para conferir.` : doDia.pronto ? 'Nada a ajustar: abaixo está para onde vai o tempo do dia. Se alguém avisar falta ou uma máquina for parar, volte ao passo a passo.' : 'Faça o passo a passo para deixar este dia pronto com antecedência.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setGerenciarDias(true)} data-testid="inicio-gerenciar-dias" className="h-8 shrink-0 gap-1.5 text-xs"><CalendarOff className="h-3.5 w-3.5" />Desativar / habilitar dia</Button>
          <Button size="sm" variant={doDia.pronto ? 'outline' : 'default'} onClick={() => abrirDia(dia, true)} data-testid="voltar-passo-a-passo" className="h-8 shrink-0 gap-1.5 text-xs"><ArrowLeft className="h-3.5 w-3.5" />Voltar ao passo a passo: quem faltou neste dia</Button>
        </div>
      </div>
      : <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card p-3">
        <div className="min-w-0">
          <h2 className="font-cardTitle text-sm font-semibold sm:text-base">Rotina do Dia</h2>
          <p className="text-xs text-muted-foreground">{liberacao?.conferido_em ? `Abertura de hoje concluída às ${new Date(liberacao.conferido_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. ` : ''}Se surgir uma falta ou máquina parada, refaça o passo a passo para reprocessar as ordens.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setGerenciarDias(true)} data-testid="inicio-gerenciar-dias" className="h-8 shrink-0 gap-1.5 text-xs"><CalendarOff className="h-3.5 w-3.5" />Desativar / habilitar dia</Button>
          <Button size="sm" variant="outline" onClick={() => abrir(false)} data-testid="abrir-inicio-rotina" className="h-8 shrink-0 gap-1.5 text-xs"><RefreshCw className="h-3.5 w-3.5" />Informar faltas/paradas e reprocessar</Button>
        </div>
      </div>}
    <div className="min-w-0 space-y-2 rounded-xl border border-border/70 bg-card p-3" data-testid="antecipar-dias">
      <div className="min-w-0">
        <h3 className="flex items-center gap-1.5 font-cardTitle text-sm font-semibold"><CalendarClock className="h-4 w-4 shrink-0 text-primary" />Antecipar os próximos dias</h3>
        <p className="text-xs text-muted-foreground">Toque em um dia para já informar a falta avisada, a máquina que vai parar e as atividades de quem terá tempo livre. No dia, a abertura mostra o que foi preparado e você ainda pode mudar tudo.</p>
      </div>
      {alterados.length > 0 && <div className="space-y-1 rounded-lg border border-destructive/50 bg-destructive/5 p-2.5 text-xs" role="alert" data-testid="dias-alterados"><p className="flex items-center gap-1.5 font-semibold text-destructive"><TriangleAlert className="h-3.5 w-3.5 shrink-0" />{alterados.length} dia(s) que já estavam prontos mudaram e precisam ser conferidos de novo</p>{alterados.map(p => <p key={p.dia} className="min-w-0 break-words"><b className="font-medium">{dataBr(p.dia)}:</b> {textoMudanca(p.mudou!)}</p>)}</div>}
      <DiasDaRotina preparo={preparo.filter(p => p.dia > hoje)} hoje={hoje} atual={ehHoje ? undefined : dia} liberadoHoje={!!liberacao} aoEscolher={d => abrirDia(d)} />
    </div>
    {resumo && <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs" role="status"><p className="min-w-0 flex-1">{resumo}</p><button type="button" onClick={() => setResumo('')} aria-label="Fechar aviso" className="shrink-0 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button></div>}
    {props.children}
    <DiasRotinaDialog open={gerenciarDias} onOpenChange={setGerenciarDias} dados={dados} hoje={hoje} dataInicial={dia} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId ?? null} recarregar={recarregar} />
  </div>;

  const situacao = [null, null, pendencias.equipe.length, pendencias.tempoLivre.length, null] as const;
  const escolhas = (dados.escala ?? []).filter(e => e.data === dia);
  const confirmarDesfazer = async () => {
    const alvo = desfazer; setDesfazer(null);
    if (!alvo) return;
    const { error } = await sb.from(alvo.tabela).delete().eq('id', alvo.id);
    if (error) return void toast.error(mensagemErro(error, 'Não foi possível desfazer. Tente novamente.'));
    if (alvo.tabela === 'producao_escala_dia') await rodarPilotoAutomatico();
    await recarregar();
    toast.success('Desfeito. Confira as pendências do dia.');
  };
  const ok = (texto: string) => <p className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/5 p-3 text-xs"><CircleCheck className="h-4 w-4 shrink-0 text-success" />{texto}</p>;
  return <section className="min-w-0 space-y-3 rounded-xl border bg-card p-3" data-testid="inicio-rotina">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="text-sm font-semibold sm:text-base">{ehHoje ? `Abertura do dia · ${dataBr(dia)}` : `Preparar o dia ${dataBr(dia)}`}</h2>
        <p className="text-xs text-muted-foreground">{ehHoje ? 'Passe pelas etapas para liberar a produção de hoje. Sem novidades, é só continuar até o fim.' : 'Deixe o dia ajustado com antecedência. A liberação é feita na abertura do próprio dia.'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" aria-label="Dia de preparação" min={hoje} value={dia} className="h-8 w-36 rounded-full" onChange={e => setParams(p => { const n = new URLSearchParams(p); n.set('dia', e.target.value || hoje); return n; }, { replace: true })} />
        <Button variant="outline" size="sm" onClick={() => setGerenciarDias(true)} className="gap-1.5"><CalendarOff className="h-3.5 w-3.5" />Desativar / habilitar dia</Button>
        <Button variant="outline" size="sm" onClick={() => irAba('ocorrencias')}>Paradas e faltas futuras</Button>
        <Button variant="ghost" size="sm" disabled={salvando} onClick={fechar} data-testid="fechar-inicio-rotina">{pendenteHoje && ehHoje ? 'Ver o calendário sem liberar' : mudouDia ? 'Ver o calendário sem conferir' : 'Fechar'}</Button>
      </div>
    </div>
    <DiasDaRotina preparo={preparo} hoje={hoje} atual={dia} liberadoHoje={!!liberacao} aoEscolher={d => abrirDia(d, d === dia)} />
    {doDia?.mudou && <p className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/5 p-2.5 text-xs" role="alert" data-testid="inicio-dia-mudou"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" /><span className="min-w-0 break-words"><b className="font-semibold">O planejamento deste dia mudou desde que ele ficou pronto:</b> {textoMudanca(doDia.mudou)}. Passe pelas etapas e conclua para confirmar o dia de novo.</span></p>}
    {!statusDia.ativa && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed bg-muted/40 p-3 text-xs" data-testid="inicio-dia-desativado"><CalendarOff className="h-4 w-4 shrink-0 text-muted-foreground" /><p className="min-w-0 flex-1">Rotina de produção desativada em <b>{dataBr(dia)}</b> ({statusDia.observacao || (statusDia.motivo === 'fim_de_semana' ? 'fim de semana' : 'desativada manualmente')}).</p><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setGerenciarDias(true)}>Habilitar esta data</Button></div>}
    {doDia && doDia.faltas + doDia.paradas + doDia.atividades > 0 && <p className="flex items-start gap-2 rounded-lg border border-info/40 bg-info/10 p-2.5 text-xs" data-testid="inicio-ja-informado"><CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" /><span className="min-w-0 break-words"><b className="font-semibold">{ehHoje ? 'Já informado para hoje' : 'Já informado para este dia'}:</b> {doDia.faltas} falta(s), {doDia.paradas} máquina(s) parada(s) e {doDia.atividades} atividade(s) de tempo livre. {ehHoje ? 'Confira em cada etapa e altere o que tiver mudado.' : 'Tudo poderá ser alterado de novo na abertura do dia.'}</span></p>}
    <ol className="grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1 sm:grid-cols-3 lg:grid-cols-5" aria-label="Etapas da abertura do dia">{ETAPAS.map(([titulo, Icone], i) => <li key={titulo} className="min-w-0">
      <button type="button" disabled={salvando || (i > 1 && marcou)} onClick={() => setPasso(i)} aria-current={i === passo ? 'step' : undefined} className={cn('flex min-h-10 w-full min-w-0 items-center gap-2 rounded-md p-2 text-left text-xs disabled:opacity-60', i === passo ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:bg-background')}>
        <Icone className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 break-words">{i + 1}. {i === ULTIMA && !ehHoje ? 'Conferir o dia' : titulo}</span>
        {situacao[i] !== null && (situacao[i] ? <span className="shrink-0 rounded-full bg-destructive/15 px-1.5 text-[11px] font-semibold text-destructive">{situacao[i]}</span> : <CircleCheck className="h-3.5 w-3.5 shrink-0 text-success" />)}
      </button>
    </li>)}</ol>
    {resumo && <p className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-xs" role="status">{resumo}</p>}

    {passo === 0 && <div className="space-y-3"><h3 className="text-sm font-semibold">{ehHoje ? 'Quem faltou neste dia?' : 'Quem já avisou que vai faltar neste dia?'}</h3><p className="text-xs text-muted-foreground">{ehHoje ? 'Marque as novas faltas.' : 'Marque quem avisou com antecedência.'} Para voltar atrás em uma falta já informada, toque nela: a pessoa volta como presente ao registrar.</p><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{pessoas.map(p => { const salva = dados.faltas.some(f => f.data === dia && f.funcionario_id === p.id); const desfeita = semFaltas.includes(p.id); return <button key={p.id} type="button" aria-pressed={ausentes.has(p.id)} onClick={() => salva ? setSemFaltas(alternar(semFaltas, p.id)) : setFaltas(alternar(faltas, p.id))} className={cn('flex min-w-0 items-center gap-2 rounded-lg border p-3 text-left', desfeita ? 'border-primary/40 bg-primary/5' : ausentes.has(p.id) ? 'border-destructive/40 bg-destructive/5' : 'bg-background')}>{desfeita ? <Undo2 className="h-4 w-4 shrink-0 text-primary" /> : <UserX className="h-4 w-4 shrink-0" />}<span className="min-w-0 break-words text-xs"><strong>{p.nome}</strong><span className="block text-muted-foreground">{desfeita ? 'Falta será desfeita' : salva ? 'Falta já informada · toque para desfazer' : faltas.includes(p.id) ? 'Falta a registrar' : 'Presente'}</span></span></button>; })}</div>{!pessoas.length && <p className="text-xs text-muted-foreground">Não há pessoas cadastradas na produção.</p>}</div>}

    {passo === 1 && <div className="space-y-3"><h3 className="text-sm font-semibold">{ehHoje ? 'Há alguma nova máquina parada?' : 'Alguma máquina vai estar parada neste dia?'}</h3><p className="text-xs text-muted-foreground">{ehHoje ? 'Marque as novas paradas (ficam sem previsão de retorno).' : 'Marque as máquinas que estarão paradas a partir deste dia (ficam sem previsão de retorno).'} Para voltar atrás em uma parada já informada, toque nela: a máquina volta a funcionar ao registrar. Manutenções programadas são alteradas em Paradas e faltas futuras.</p><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{dados.maquinas.map(m => { const atual = dados.paradas.some(p => p.maquina_id === m.id), informada = m.em_manutencao || atual || !!programada(m.id); const reversivel = atual ? ehHoje : !!programada(m.id), liberada = semParadas.includes(m.id); return <button key={m.id} type="button" disabled={informada && !reversivel} aria-pressed={(informada && !liberada) || paradas.includes(m.id)} onClick={() => reversivel ? setSemParadas(alternar(semParadas, m.id)) : setParadas(alternar(paradas, m.id))} className={cn('flex min-w-0 items-center gap-2 rounded-lg border p-3 text-left', liberada ? 'border-primary/40 bg-primary/5' : informada || paradas.includes(m.id) ? 'border-warning/40 bg-warning/5' : 'bg-background')}>{liberada ? <Undo2 className="h-4 w-4 shrink-0 text-primary" /> : <Wrench className="h-4 w-4 shrink-0" />}<span className="min-w-0 break-words text-xs"><strong>{m.nome}</strong><span className="block text-muted-foreground">{liberada ? 'Parada será desfeita' : reversivel ? 'Parada já informada · toque para desfazer' : atual ? 'Parada em andamento · desfaça na abertura de hoje' : informada ? 'Parada já informada' : paradas.includes(m.id) ? 'Nova parada a registrar' : 'Funcionando'}</span></span></button>; })}</div>
      <div className="space-y-2 rounded-lg border bg-muted/30 p-3" data-testid="inicio-impacto">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold"><RefreshCw className="h-3.5 w-3.5 text-primary" />O que vai mudar no planejamento</h4>
        <p className="text-xs text-muted-foreground">{faltas.length} nova(s) falta(s) · {paradas.length} nova(s) parada(s){semFaltas.length ? ` · ${semFaltas.length} falta(s) desfeita(s)` : ''}{semParadas.length ? ` · ${semParadas.length} parada(s) desfeita(s)` : ''}. As entregas programadas continuam protegidas.</p>
        {!marcou && <p className="text-xs">Nenhuma novidade marcada: nada será alterado nesta etapa.</p>}
        {mudancas.ordens.map(o => <div key={o.numero} className="rounded-lg border bg-background p-2.5 text-xs"><strong>OP nº {o.numero}</strong><p>Conclusão: {o.antes ? dataBr(o.antes) : 'sem previsão'} → {o.depois ? dataBr(o.depois) : 'sem previsão'}</p><p>Máquinas: {o.maquinasAntes.map(nomes.maquina).join(', ') || 'sem alocação'} → {o.maquinasDepois.map(nomes.maquina).join(', ') || 'aguardando'}</p>{(o.atraso || o.bloqueio) && <p className="text-warning">{o.bloqueio ? 'Produção com impedimento' : 'Prazo em risco'}</p>}</div>)}
        {mudancas.equipeMudou && <p className="text-xs text-primary">A equipe, os horários ou a sequência do dia serão atualizados; as equipes são conferidas na próxima etapa.</p>}
        {marcou && !mudancas.ordens.length && !mudancas.equipeMudou && <p className="text-xs">Sem alteração prevista nas datas, máquinas ou sequência.</p>}
        {marcou && novo.plano.alertas.map((a, index) => <p key={index} className="flex gap-2 rounded-md bg-warning/5 p-2 text-xs"><TriangleAlert className="h-4 w-4 shrink-0 text-warning" />{`OP nº ${novo.plano.ordens.find(o => o.id === a.ordemId)?.numero ?? '—'}: ${{ materia_prima: 'falta de matéria-prima', funcionario: 'equipe insuficiente', maquina_parada: 'máquina parada', sem_ficha: 'ficha incompleta', atraso: 'prazo em risco' }[a.tipo]}`}</p>)}
      </div>
    </div>}

    {passo === 2 && <div className="space-y-3" data-testid="inicio-equipes"><h3 className="text-sm font-semibold">As equipes das máquinas estão completas?</h3><p className="text-xs text-muted-foreground">O sistema já remanejou quem estava disponível. Complete o que ainda ficou sem gente, ou deixe o serviço do auxiliar para depois.</p>
      {!pendencias.equipe.length && ok(base.ciclo.itens.length ? 'Todas as equipes do dia estão completas.' : 'Nenhum serviço de produção agendado neste dia.')}
      {pendencias.equipe.map(x => <div key={`${x.ordemId}-${x.maquinaId}-${x.etapa}-${x.inicio}`} className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs" data-testid="inicio-equipe-pendente">
        <p className="min-w-0 flex-1 basis-48 break-words"><b className="font-semibold">{nomes.maquina(x.maquinaId)}</b> · OP nº {x.numero} · {nomes.produto(x.produtoId)} · {x.inicio} – {x.fim}<span className="block font-semibold text-destructive">Faltam {x.faltam} pessoa(s) na equipe</span></p>
        <Button size="sm" className="h-8 text-xs" onClick={() => setCompletando(x)}><UserRound className="mr-1 h-3.5 w-3.5" />Completar equipe</Button>
        {x.faltamAjudantes > 0 && <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAdiando(x)}><CalendarClock className="mr-1 h-3.5 w-3.5" />Auxiliar faz depois</Button>}
      </div>)}
      {escolhas.length > 0 && <div className="space-y-1.5" data-testid="inicio-escolhas-equipe"><h4 className="text-xs font-semibold">Pessoas colocadas à mão neste dia</h4>{escolhas.map(x => <div key={x.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs">
        <p className="min-w-0 flex-1 basis-40 break-words"><b className="font-medium">{nomes.pessoa(x.funcionario_id)}</b> na {nomes.maquina(x.maquina_id)} · {x.papel === 'operador' ? 'operador' : 'apoio'}</p>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDesfazer({ tabela: 'producao_escala_dia', id: x.id, nome: `escolha de ${nomes.pessoa(x.funcionario_id)} na ${nomes.maquina(x.maquina_id)}` })}><Undo2 className="mr-1 h-3.5 w-3.5" />Desfazer</Button>
      </div>)}</div>}
      {pendencias.equipeAdiada.map(x => <p key={x.auxilio.id} className="rounded-lg border bg-muted/30 p-2.5 text-xs"><b className="font-medium">{nomes.maquina(x.maquinaId)}</b> · OP nº {x.numero}: sem ajudante, o serviço do auxiliar ({x.auxilio.titulo}) fica para {dataBr(x.auxilio.data_prevista)} com {nomes.pessoa(x.auxilio.funcionario_id)}.</p>)}
    </div>}

    {passo === 3 && <div className="space-y-3" data-testid="inicio-tempo-livre"><h3 className="text-sm font-semibold">O que cada funcionário com tempo livre vai fazer?</h3><p className="text-xs text-muted-foreground">Defina um serviço avulso, adiante um estoque mínimo ou lance uma Nova Ordem. Sobras menores que 30 minutos não impedem a liberação.</p>
      {!pendencias.tempoLivre.length ? ok('Todo o tempo dos funcionários está planejado.') : <p className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs"><TriangleAlert className="h-4 w-4 shrink-0 text-destructive" /><span className="min-w-0 break-words"><b className="font-semibold">{pendencias.tempoLivre.length} funcionário(s) sem atividade definida ({duracao(pendencias.minutosLivres)}):</b> {pendencias.tempoLivre.map(p => `${nomes.pessoa(p.id)} (${duracao(p.minutosLivres)})`).join(', ')}</span></p>}
      <PlanejarTempoLivreRapido dados={dados} dia={dia} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId ?? null} pessoas={ocupacao.pessoas} recarregar={recarregar} />
    </div>}

    {passo === ULTIMA && <div className="space-y-3" data-testid="inicio-liberar"><h3 className="text-sm font-semibold">{ehHoje ? 'Conferir e liberar a produção de hoje' : 'Conferir a preparação do dia'}</h3>
      <ul className="space-y-1.5 text-xs">
        <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><UserX className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">Faltas informadas neste dia: <b>{base.ciclo.ausentes.length}</b>{base.ciclo.ausentes.length ? ` — ${base.ciclo.ausentes.map(nomes.pessoa).join(', ')}` : ''}</span><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPasso(0)}>Alterar</Button></li>
        <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2"><Wrench className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">Máquinas paradas neste dia: <b>{base.ciclo.paradas.length}</b>{base.ciclo.paradas.length ? ` — ${base.ciclo.paradas.map(nomes.maquina).join(', ')}` : ''}</span><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPasso(1)}>Alterar</Button></li>
        <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2">{pendencias.equipe.length ? <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" /> : <CircleCheck className="h-4 w-4 shrink-0 text-success" />}<span className="min-w-0 flex-1">Equipes das máquinas: <b>{pendencias.equipe.length ? `${pendencias.equipe.length} serviço(s) com gente faltando` : 'completas'}</b> · {base.ciclo.itens.length} serviço(s) no dia</span>{pendencias.equipe.length > 0 && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPasso(2)}>Ajustar equipes</Button>}</li>
        <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-background px-2.5 py-2">{pendencias.tempoLivre.length ? <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" /> : <CircleCheck className="h-4 w-4 shrink-0 text-success" />}<span className="min-w-0 flex-1">Tempo livre dos funcionários: <b>{pendencias.tempoLivre.length ? `${pendencias.tempoLivre.length} sem atividade definida` : 'todo planejado'}</b></span>{pendencias.tempoLivre.length > 0 && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPasso(3)}>Planejar tempo livre</Button>}</li>
      </ul>
      <p className={cn('rounded-lg p-2.5 text-xs', pendencias.liberavel ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive')} data-testid="inicio-situacao">{!pendencias.liberavel ? 'Ainda há ajustes pendentes: resolva os itens acima para liberar.' : !ehHoje ? 'Tudo ajustado. Este dia será liberado na abertura do próprio dia.' : aprovadaAMao ? 'A sequência de hoje já foi aprovada.' : 'Tudo ajustado. Ao liberar, a sequência de hoje vai para a TV da produção.'}</p>
    </div>}

    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
      <span className="mr-auto text-xs text-muted-foreground">Etapa {passo + 1} de {ETAPAS.length}</span>
      {passo > 0 && <Button size="sm" variant="outline" disabled={salvando} onClick={() => setPasso(passo - 1)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>}
      {passo === 1 ? <Button size="sm" disabled={salvando} onClick={() => registrar()} data-testid="inicio-registrar">{marcou ? <><Check className="mr-1 h-4 w-4" />{salvando ? 'Reprocessando…' : 'Registrar e reprocessar'}</> : <>Sem novidades: continuar<ArrowRight className="ml-1 h-4 w-4" /></>}</Button>
        : passo < ULTIMA ? <Button size="sm" onClick={() => setPasso(passo + 1)}>Continuar<ArrowRight className="ml-1 h-4 w-4" /></Button>
        : <Button size="sm" disabled={salvando || (ehHoje && !aprovadaAMao && !pendencias.liberavel)} onClick={liberar} data-testid="inicio-liberar-botao"><Check className="mr-1 h-4 w-4" />{!ehHoje || aprovadaAMao ? 'Concluir' : salvando ? 'Liberando…' : 'Liberar produção de hoje'}</Button>}
    </div>
    <CompletarEquipeDialog item={completando} aoFechar={() => setCompletando(null)} dados={dados} dia={dia} hoje={hoje} estabelecimentoId={estabelecimentoId} livres={livres} recarregar={recarregar} />
    <DeleteConfirmDialog open={!!desfazer} onOpenChange={a => !a && setDesfazer(null)} onConfirm={confirmarDesfazer} title="Desfazer esta escolha?" description={`A ${desfazer?.nome ?? 'escolha'} será removida e as pendências do dia serão conferidas de novo.`} confirmLabel="Desfazer" loadingLabel="Desfazendo..." />
    <DeleteConfirmDialog open={confirmando} onOpenChange={a => !a && setConfirmando(false)} onConfirm={() => registrar(true)} title="Voltar atrás no que foi informado?" confirmLabel="Desfazer e reprocessar" loadingLabel="Reprocessando..."
      description={[semFaltas.length ? `Falta desfeita: ${semFaltas.map(nomes.pessoa).join(', ')} (volta como presente em ${dataBr(dia)}).` : '', semParadas.length ? `Parada desfeita: ${semParadas.map(nomes.maquina).join(', ')} (volta a funcionar).` : '', 'As ordens serão reprocessadas com essas mudanças.'].filter(Boolean).join(' ')} />
    <AuxiliarDepoisDialog item={adiando} aoFechar={() => setAdiando(null)} dados={dados} dia={dia} hoje={hoje} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId ?? null} recarregar={recarregar} />
    <DiasRotinaDialog open={gerenciarDias} onOpenChange={setGerenciarDias} dados={dados} hoje={hoje} dataInicial={dia} estabelecimentoId={estabelecimentoId} usuarioId={usuarioId ?? null} recarregar={recarregar} />
  </section>;
}

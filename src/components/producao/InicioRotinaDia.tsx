import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Users, Wrench, UserX, RefreshCw, TriangleAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { dataBr } from '@/lib/estoque/contexto';
import { montarEntrada, type DadosProducao } from '@/lib/producao/dadosProducao';
import { agendaProducao, cicloDoDia } from '@/lib/producao/agendaProducao';
import { planejar } from '@/lib/producao/planejamento';
import { dadosDoInicio, mudancasDoInicio, substitutosLivres } from '@/lib/producao/inicioRotina';
import { pessoasDaProducao } from '@/lib/producao/rotinaDoDia';
import { rodarPilotoAutomatico } from '@/hooks/useProducao';
import { cn } from '@/lib/utils';
import { mensagemErro, nomesDe, sb } from './comum';
import { RotinaDoDia } from './RotinaDoDia';

const ETAPAS = [['Quem faltou?', UserX], ['Quem pode substituir?', Users], ['Novas máquinas paradas', Wrench], ['Mudanças previstas', RefreshCw]] as const;
type Props = React.ComponentProps<typeof RotinaDoDia> & { children?: React.ReactNode };

export function InicioRotinaDia(props: Props) {
  const { dados, hoje, estabelecimentoId, recarregar, irAba } = props;
  const [params, setParams] = useSearchParams();
  const dia = params.get('dia') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia')!) && params.get('dia')! >= hoje ? params.get('dia')! : hoje;
  const [passo, setPasso] = useState(0), [faltas, setFaltas] = useState<string[]>([]), [substitutos, setSubstitutos] = useState<Record<string, string>>({}), [paradas, setParadas] = useState<string[]>([]);
  const [resumo, setResumo] = useState('');
  const [aberto, setAberto] = useState(false), [salvando, setSalvando] = useState(false);
  const nomes = nomesDe(dados), pessoas = pessoasDaProducao(dados);
  const info = useMemo(() => ({ faltas, substitutos, paradas }), [faltas, substitutos, paradas]);
  const simulados = useMemo(() => dadosDoInicio(dados, dia, info), [dados, dia, info]);
  const calcular = (d: DadosProducao) => { const entrada = montarEntrada(d, hoje), plano = planejar(entrada); return { plano, ciclo: cicloDoDia(agendaProducao(plano, entrada), entrada, dia, d.requisicoes) }; };
  const base = useMemo(() => calcular(dados), [dados, hoje, dia]);
  const novo = useMemo(() => calcular(simulados), [simulados, hoje, dia]);
  const mudancas = mudancasDoInicio(base.plano, novo.plano, base.ciclo.itens, novo.ciclo.itens);
  const ausentes = new Set(simulados.faltas.filter(f => f.data === dia).map(f => f.funcionario_id));
  const cobertura = dados.maquinas.filter(m => !m.em_manutencao && !paradas.includes(m.id) && !dados.paradas.some(p => p.maquina_id === m.id) && (dados.habilitados.some(h => h.maquina_id === m.id && ausentes.has(h.usuario_id)) || dados.escala?.some(e => e.data === dia && e.maquina_id === m.id && ausentes.has(e.funcionario_id))));
  const alternar = (ids: string[], id: string) => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
  const salvar = async () => {
    if (salvando) return;
    setSalvando(true);
    try {
      for (const [maquina, pessoa] of Object.entries(substitutos)) if (pessoa && !substitutosLivres(dados, hoje, dia, maquina, info).some(p => p.id === pessoa)) throw new Error('Um substituto não está mais livre ou habilitado. Revise a equipe.');
      if (faltas.length) {
        const { error } = await sb.from('producao_faltas').upsert(faltas.map(funcionario_id => ({ funcionario_id, data: dia, motivo: 'Informada no início do dia' })), { onConflict: 'funcionario_id,data', ignoreDuplicates: true });
        if (error) throw error;
      }
      const escala = Object.entries(substitutos).filter(([, id]) => !!id).map(([maquina_id, funcionario_id]) => ({ estabelecimento_id: estabelecimentoId, data: dia, maquina_id, funcionario_id, papel: 'operador' }));
      if (escala.length) { const { error } = await sb.from('producao_escala_dia').upsert(escala, { onConflict: 'funcionario_id,data' }); if (error) throw error; }
      if (paradas.length) {
        const { data: existentes, error: erroLeitura } = await sb.from('producao_paradas').select('maquina_id').in('maquina_id', paradas).is('fim', null);
        if (erroLeitura) throw erroLeitura;
        const novas = paradas.filter(id => !existentes.some((p: any) => p.maquina_id === id));
        if (novas.length) { const { error } = await sb.from('producao_paradas').insert(novas.map(maquina_id => ({ maquina_id, motivo: 'manutencao', descricao: 'Informada no início do dia', inicio: dia === hoje ? new Date().toISOString() : `${dia}T00:00:00` }))); if (error) throw error; }
      }
      const r = await rodarPilotoAutomatico();
      if (r.erro) throw new Error(`Informações registradas, mas o replanejamento não foi confirmado. ${r.erro}`);
      setResumo(`${mudancas.ordens.length} ordem(ns) com mudança prevista${mudancas.equipeMudou ? ' e atualização da equipe ou sequência' : ''}. Confira abaixo o resultado com os registros atuais.`);
      await recarregar();
      setAberto(false);
      toast.success('Informações registradas e ordens reprocessadas.');
    } catch (e) { toast.error(mensagemErro(e, 'Não foi possível concluir. Pode haver informações já registradas; revise e tente novamente.')); await recarregar(); }
    finally { setSalvando(false); }
  };
  const abrir = () => { setAberto(true); setPasso(0); setFaltas([]); setSubstitutos({}); setParadas([]); };
  if (!aberto) return <div className="min-w-0 space-y-3">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-card p-3">
      <div className="min-w-0">
        <h2 className="font-cardTitle text-sm font-semibold sm:text-base">Rotina do Dia</h2>
        <p className="text-xs text-muted-foreground">Acompanhe o calendário completo das ordens e o histórico. Informe faltas ou novas paradas apenas quando precisar reprocessar.</p>
      </div>
      <Button size="sm" onClick={abrir} data-testid="abrir-inicio-rotina" className="h-8 shrink-0 gap-1.5 text-xs"><RefreshCw className="h-3.5 w-3.5" />Informar faltas/paradas e reprocessar</Button>
    </div>
    {resumo && <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs" role="status"><p className="min-w-0 flex-1">{resumo}</p><button type="button" onClick={() => setResumo('')} aria-label="Fechar aviso" className="shrink-0 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button></div>}
    {props.children}
  </div>;
  return <section className="min-w-0 space-y-3 rounded-lg border bg-card p-3" data-testid="inicio-rotina">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"><div><h2 className="text-sm font-semibold">Informar faltas/paradas de {dataBr(dia)}</h2><p className="text-xs text-muted-foreground">Confira a equipe e as novas paradas. As ordens só serão reprocessadas após você confirmar.</p></div><div className="flex flex-wrap items-center gap-2"><Input type="date" aria-label="Dia de preparação" min={hoje} value={dia} className="h-8 w-36 rounded-full" onChange={e => setParams(p => { const n = new URLSearchParams(p); n.set('dia', e.target.value || hoje); return n; }, { replace: true })} /><Button variant="outline" size="sm" onClick={() => irAba('ocorrencias')}>Paradas e faltas futuras</Button><Button variant="ghost" size="sm" disabled={salvando} onClick={() => setAberto(false)}>Cancelar</Button></div></div>
    <ol className="grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1 lg:grid-cols-4" aria-label="Etapas de abertura da rotina">{ETAPAS.map(([titulo, Icone], i) => <li key={titulo}><div aria-current={i === passo ? 'step' : undefined} className={cn('flex min-h-10 items-center gap-2 rounded-md p-2 text-xs', i === passo ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground')}><Icone className="h-4 w-4 shrink-0" /><span>{i + 1}. {titulo}</span></div></li>)}</ol>
    {passo === 0 && <div className="space-y-3"><h3 className="text-sm font-semibold">Quem faltou neste dia?</h3><p className="text-xs text-muted-foreground">Marque somente as novas faltas. As já informadas estão identificadas e serão consideradas.</p><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{pessoas.map(p => { const salva = dados.faltas.some(f => f.data === dia && f.funcionario_id === p.id); return <button key={p.id} type="button" disabled={salva} aria-pressed={ausentes.has(p.id)} onClick={() => { setFaltas(alternar(faltas, p.id)); setSubstitutos({}); }} className={cn('flex min-w-0 items-center gap-2 rounded-lg border p-3 text-left', ausentes.has(p.id) ? 'border-destructive/40 bg-destructive/5' : 'bg-background')}><UserX className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words text-xs"><strong>{p.nome}</strong><span className="block text-muted-foreground">{salva ? 'Falta já informada' : faltas.includes(p.id) ? 'Falta a registrar' : 'Presente'}</span></span></button>; })}</div>{!pessoas.length && <p className="text-xs text-muted-foreground">Não há pessoas cadastradas na produção.</p>}</div>}
    {passo === 1 && <div className="space-y-3"><h3 className="text-sm font-semibold">Alguém livre do setor pode substituir?</h3><p className="text-xs text-muted-foreground">São oferecidas pessoas presentes, habilitadas nesta máquina e sem serviço no dia. Ninguém será retirado de outro serviço.</p>{!cobertura.length && <p className="rounded-lg bg-muted/40 p-3 text-xs">Nenhuma máquina com operador ausente neste dia.</p>}{cobertura.map(m => { const livres = substitutosLivres(dados, hoje, dia, m.id, info); return <div key={m.id} className="space-y-2 rounded-lg border p-3"><p className="text-sm font-semibold">{m.nome} <span className="text-xs font-normal text-muted-foreground">· {dados.setores?.find(s => s.id === m.setor_id)?.nome ?? 'Sem setor'}</span></p><Select value={substitutos[m.id] || 'automatico'} onValueChange={v => setSubstitutos(a => ({ ...a, [m.id]: v === 'automatico' ? '' : v }))}><SelectTrigger aria-label={`Substituto para ${m.nome}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="automatico">Deixar o sistema realocar</SelectItem>{livres.map(p => <SelectItem key={p.id} value={p.id}>{p.nome} · livre</SelectItem>)}</SelectContent></Select>{!livres.length && <p className="text-xs text-warning">Nenhum substituto livre e habilitado no setor. O sistema avaliará alternativas e avisará os impedimentos.</p>}</div>; })}</div>}
    {passo === 2 && <div className="space-y-3"><h3 className="text-sm font-semibold">Há alguma nova máquina parada?</h3><p className="text-xs text-muted-foreground">Marque somente as que ainda não foram informadas. A parada ficará sem previsão de retorno; os detalhes e a liberação ficam em Paradas e faltas futuras.</p><div className="grid gap-2 sm:grid-cols-2">{dados.maquinas.map(m => { const informada = m.em_manutencao || dados.paradas.some(p => p.maquina_id === m.id) || dados.paradasProgramadas?.some(p => p.maquina_id === m.id && p.inicio.slice(0, 10) <= dia && (!p.previsao_retorno || p.previsao_retorno.slice(0, 10) > dia)); return <button key={m.id} type="button" disabled={informada} aria-pressed={!!informada || paradas.includes(m.id)} onClick={() => { setParadas(alternar(paradas, m.id)); setSubstitutos(a => ({ ...a, [m.id]: '' })); }} className={cn('flex min-w-0 items-center gap-2 rounded-lg border p-3 text-left', informada || paradas.includes(m.id) ? 'border-warning/40 bg-warning/5' : 'bg-background')}><Wrench className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words text-xs"><strong>{m.nome}</strong><span className="block text-muted-foreground">{informada ? 'Parada já informada' : paradas.includes(m.id) ? 'Nova parada a registrar' : 'Funcionando'}</span></span></button>; })}</div></div>}
    {passo === 3 && <div className="space-y-3" data-testid="inicio-impacto"><h3 className="text-sm font-semibold">O que vai mudar no planejamento</h3><p className="text-xs text-muted-foreground">{faltas.length} nova(s) falta(s) · {Object.values(substitutos).filter(Boolean).length} substituição(ões) · {paradas.length} nova(s) parada(s). As entregas programadas continuam protegidas.</p>{Object.entries(substitutos).filter(([, id]) => !!id).map(([m, id]) => <p key={m} className="rounded-md bg-primary/5 p-2 text-xs">{nomes.pessoa(id)} irá operar {nomes.maquina(m)}.</p>)}{mudancas.ordens.map(o => <div key={o.numero} className="rounded-lg border p-3 text-xs"><strong>OP nº {o.numero}</strong><p>Conclusão: {o.antes ? dataBr(o.antes) : 'sem previsão'} → {o.depois ? dataBr(o.depois) : 'sem previsão'}</p><p>Máquinas: {o.maquinasAntes.map(nomes.maquina).join(', ') || 'sem alocação'} → {o.maquinasDepois.map(nomes.maquina).join(', ') || 'aguardando'}</p>{(o.atraso || o.bloqueio) && <p className="text-warning">{o.bloqueio ? 'Produção com impedimento' : 'Prazo em risco'}</p>}</div>)}{mudancas.equipeMudou && <p className="text-xs text-primary">A equipe, os horários ou a sequência do dia serão atualizados. Confira máquina por máquina após registrar.</p>}{!mudancas.ordens.length && !mudancas.equipeMudou && <p className="rounded-lg bg-muted/40 p-3 text-xs">Sem alteração prevista nas datas, máquinas ou sequência com as informações selecionadas.</p>}{novo.plano.alertas.map((a, index) => <p key={index} className="flex gap-2 rounded-md bg-warning/5 p-2 text-xs"><TriangleAlert className="h-4 w-4 shrink-0 text-warning" />{`OP nº ${novo.plano.ordens.find(o => o.id === a.ordemId)?.numero ?? "—"}: ${{ materia_prima: "falta de matéria-prima", funcionario: "equipe insuficiente", maquina_parada: "máquina parada", sem_ficha: "ficha incompleta", atraso: "prazo em risco" }[a.tipo]}`}</p>)}</div>}
    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3"><span className="mr-auto text-xs text-muted-foreground">Etapa {passo + 1} de 4</span>{passo > 0 && <Button size="sm" variant="outline" disabled={salvando} onClick={() => setPasso(passo - 1)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>}{passo < 3 ? <Button size="sm" onClick={() => setPasso(passo + 1)}>{passo === 2 ? 'Ver mudanças previstas' : 'Continuar'}<ArrowRight className="ml-1 h-4 w-4" /></Button> : <Button size="sm" disabled={salvando} onClick={salvar}><Check className="mr-1 h-4 w-4" />{salvando ? 'Reprocessando…' : 'Registrar e reprocessar'}</Button>}</div>
  </section>;
}
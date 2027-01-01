import { montarEntrada, type DadosProducao } from './dadosProducao';
import { agendaProducao, cicloDoDia } from './agendaProducao';
import { planejar, type Plano } from './planejamento';
import { pessoasDaProducao } from './rotinaDoDia';

export interface InformacoesInicio { faltas: string[]; substitutos: Record<string, string>; paradas: string[]; /** Saved absences of the day (employee ids) and current stops (machine ids) the supervisor is taking back. */ desfazerFaltas?: string[]; desfazerParadas?: string[] }
export function dadosDoInicio(d: DadosProducao, dia: string, i: InformacoesInicio): DadosProducao {
  const semFalta = new Set(i.desfazerFaltas ?? []), semParada = new Set(i.desfazerParadas ?? []);
  d = { ...d, faltas: d.faltas.filter(f => f.data !== dia || !semFalta.has(f.funcionario_id)), paradas: d.paradas.filter(p => !semParada.has(p.maquina_id)),
    // A stop informed ahead for this day has not started yet, so taking it back drops it from the scheduled ones too.
    paradasProgramadas: d.paradasProgramadas?.filter(p => !semParada.has(p.maquina_id) || p.inicio.slice(0, 10) > dia || (!!p.previsao_retorno && p.previsao_retorno.slice(0, 10) <= dia)) };
  return { ...d,
    faltas: [...d.faltas, ...i.faltas.filter(id => !d.faltas.some(f => f.data === dia && f.funcionario_id === id)).map(id => ({ id: `inicio-${id}`, data: dia, funcionario_id: id, motivo: 'Informada no início do dia' }))],
    escala: [...(d.escala ?? []).filter(e => e.data !== dia || !Object.values(i.substitutos).includes(e.funcionario_id)), ...Object.entries(i.substitutos).filter(([, id]) => !!id).map(([maquina_id, funcionario_id]) => ({ id: `inicio-${funcionario_id}`, data: dia, maquina_id, funcionario_id, papel: 'operador' as const }))],
    paradas: [...d.paradas, ...i.paradas.filter(id => !d.paradas.some(p => p.maquina_id === id)).map(maquina_id => ({ id: `inicio-${maquina_id}`, maquina_id, inicio: `${dia}T00:00:00`, previsao_retorno: null, motivo: 'manutencao', descricao: 'Informada no início do dia' }))],
  };
}

/** Only present, qualified people from the target sector, without work or another replacement that day. */
export function substitutosLivres(d: DadosProducao, hoje: string, dia: string, maquinaId: string, i: InformacoesInicio) {
  const maquina = d.maquinas.find(m => m.id === maquinaId);
  if (!maquina?.setor_id) return [];
  const entrada = montarEntrada(d, hoje);
  const ciclo = cicloDoDia(agendaProducao(planejar(entrada), entrada), entrada, dia, d.requisicoes);
  const ocupados = new Set(ciclo.pessoas.filter(p => p.itens.length).map(p => p.id));
  for (const e of d.escala ?? []) if (e.data === dia) ocupados.add(e.funcionario_id);
  for (const [m, id] of Object.entries(i.substitutos)) if (m !== maquinaId && id) ocupados.add(id);
  const atual = i.substitutos[maquinaId];
  if (atual && d.escala?.some(e => e.data === dia && e.maquina_id === maquinaId && e.funcionario_id === atual)) ocupados.delete(atual);
  const ausentes = new Set([...i.faltas, ...d.faltas.filter(f => f.data === dia).map(f => f.funcionario_id)]);
  const habilitados = new Set(d.habilitados.filter(h => h.maquina_id === maquinaId).map(h => h.usuario_id));
  return pessoasDaProducao(d).filter(p => !ausentes.has(p.id) && !ocupados.has(p.id) && habilitados.has(p.id));
}

/** Compare dates, blocking, machine allocation and complete daily slices, including team and times. */
export function mudancasDoInicio(antes: Plano, depois: Plano, equipeAntes: unknown[], equipeDepois: unknown[]) {
  const mudancas: { numero: number; antes: string | null; depois: string | null; maquinasAntes: string[]; maquinasDepois: string[]; atraso: boolean; bloqueio: boolean }[] = [];
  for (const o of depois.ordens) {
    const a = antes.ordens.find(x => x.id === o.id);
    const etapas = (x: typeof o | undefined) => JSON.stringify(x?.etapas.map(e => [e.maquinaId, e.inicio, e.fim, e.fatias]));
    if (a?.fim !== o.fim || a?.bloqueio !== o.bloqueio || etapas(a) !== etapas(o)) mudancas.push({ numero: o.numero, antes: a?.fim ?? null, depois: o.fim, maquinasAntes: [...new Set(a?.etapas.map(e => e.maquinaId) ?? [])], maquinasDepois: [...new Set(o.etapas.map(e => e.maquinaId))], atraso: o.atrasoDias > 0, bloqueio: !!o.bloqueio });
  }
  return { ordens: mudancas, equipeMudou: JSON.stringify(equipeAntes) !== JSON.stringify(equipeDepois) };
}
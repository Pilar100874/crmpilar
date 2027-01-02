import { agendaProducao, cicloDoDia, type CicloDia } from './agendaProducao';
import { montarEntrada, rotinaAtivaNoDia, type DadosProducao } from './dadosProducao';
import { liberacaoDeHoje, pendenciasDaLiberacao } from './liberacaoRotina';
import { planejar } from './planejamento';

/** Production time is compared in blocks of this size, so a shift of a few minutes is not reported as a change. */
export const BLOCO_RETRATO_MIN = 30;

/** What a day looked like when the supervisor left it ready: absences, stopped machines and each order's time per machine. */
export interface RetratoDoDia { faltas: string[]; paradas: string[]; itens: Record<string, number> }
/** What differs between the saved snapshot and the live plan (order ids and machine ids). */
export interface MudancasDoDia { faltas: boolean; paradas: string[]; entraram: string[]; sairam: string[]; tempo: string[] }

export function retratoDoDia(dados: Pick<DadosProducao, 'faltas'>, dia: string, ciclo: Pick<CicloDia, 'itens' | 'paradas'>): RetratoDoDia {
  const minutos: Record<string, number> = {};
  for (const i of ciclo.itens) { const k = `${i.ordemId}@${i.maquinaId}`; minutos[k] = (minutos[k] ?? 0) + i.minutos; }
  return {
    faltas: [...new Set(dados.faltas.filter(f => f.data === dia).map(f => f.funcionario_id))].sort(),
    paradas: [...new Set(ciclo.paradas)].sort(),
    itens: Object.fromEntries(Object.keys(minutos).sort().map(k => [k, Math.round(minutos[k] / BLOCO_RETRATO_MIN)])),
  };
}

export function lerRetrato(v: unknown): RetratoDoDia | null {
  const r = v as Partial<RetratoDoDia> | null;
  return r && Array.isArray(r.faltas) && Array.isArray(r.paradas) && r.itens && typeof r.itens === 'object' ? (r as RetratoDoDia) : null;
}

/** Null while the live plan of the day still matches what was prepared. */
export function mudancasDoRetrato(salvo: RetratoDoDia, atual: RetratoDoDia): MudancasDoDia | null {
  const ordem = (k: string) => k.split('@')[0], unicos = (v: string[]) => [...new Set(v)];
  const antes = Object.keys(salvo.itens), depois = Object.keys(atual.itens);
  const m: MudancasDoDia = {
    faltas: salvo.faltas.join(',') !== atual.faltas.join(','),
    paradas: unicos([...atual.paradas.filter(x => !salvo.paradas.includes(x)), ...salvo.paradas.filter(x => !atual.paradas.includes(x))]),
    entraram: unicos(depois.filter(k => !(k in salvo.itens)).map(ordem)),
    sairam: unicos(antes.filter(k => !(k in atual.itens)).map(ordem)),
    tempo: unicos(depois.filter(k => k in salvo.itens && salvo.itens[k] !== atual.itens[k]).map(ordem)),
  };
  return m.faltas || m.paradas.length || m.entraram.length || m.sairam.length || m.tempo.length ? m : null;
}

export interface PreparoDoDia {
  dia: string;
  /** What is already saved for the day: absences, machines stopped on it and ad-hoc activities. */
  faltas: number; paradas: number; atividades: number;
  servicos: number;
  /** Short teams plus employees with unassigned shift time: what the day's opening would still ask for. */
  pendencias: number;
  /** Nothing left to adjust and, when the day was prepared before, nothing changed since then. */
  pronto: boolean;
  /** True when the date is a weekend without work enabled or was manually disabled by the user. */
  desativado: boolean;
  motivoDesativado: string | null;
  /** The supervisor already left this day ready once. */
  preparado: boolean;
  /** What changed in the plan since the day was left ready: the guided pass is owed again. */
  mudou: MudancasDoDia | null;
  /** The day as the plan has it now, to save when the supervisor leaves it ready. */
  retrato: RetratoDoDia | null;
}

/** How far each day is already prepared, read from the same plan and release gate the daily opening uses. */
export function preparoDosDias(dados: DadosProducao, hoje: string, dias: string[]): PreparoDoDia[] {
  const e = montarEntrada(dados, hoje), agenda = agendaProducao(planejar(e), e);
  const liberadoHoje = !!liberacaoDeHoje(dados, hoje);
  return dias.map(dia => {
    const status = rotinaAtivaNoDia(dados, dia);
    if (!status.ativa) {
      return {
        dia, faltas: 0, paradas: 0, atividades: 0, servicos: 0, pendencias: 0, pronto: true,
        desativado: true, motivoDesativado: status.observacao || (status.motivo === 'fim_de_semana' ? 'Fim de semana' : 'Rotina desativada'),
        preparado: false, mudou: null, retrato: null,
      };
    }
    const ciclo = cicloDoDia(agenda, e, dia, dados.requisicoes);
    const p = pendenciasDaLiberacao(ciclo, dados.config, dia, dados.atividadesRotina ?? [], dados.auxiliosAdiados ?? [], dados.diasCalendario);
    const retrato = retratoDoDia(dados, dia, ciclo);
    const salvo = lerRetrato((dados.diasPreparados ?? []).find(x => x.data === dia)?.retrato);
    // Once today is released its plan only shrinks as production is noted, which the release itself already follows.
    const mudou = salvo && !(dia === hoje && liberadoHoje) ? mudancasDoRetrato(salvo, retrato) : null;
    return {
      dia, faltas: dados.faltas.filter(f => f.data === dia).length, paradas: ciclo.paradas.length,
      atividades: (dados.atividadesRotina ?? []).filter(a => a.data === dia).length,
      servicos: ciclo.itens.length, pendencias: p.equipe.length + p.tempoLivre.length, pronto: p.liberavel && !mudou,
      desativado: false, motivoDesativado: null, preparado: !!salvo, mudou, retrato,
    };
  });
}

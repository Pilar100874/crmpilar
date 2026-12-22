import { diasEntre, type OrdemPlanejada, type Plano } from './planejamento';

/** Something that stops an order from running as planned. `data` = until when (missing = no forecast). */
export interface QuebraProducao { tipo: 'sem_ficha' | 'sem_maquina' | 'sem_materia' | 'aguarda_materia' | 'sem_operador'; produtoId?: string; falta?: number; unidade?: string; data?: string; maquinaId?: string; datas?: string[] }
export interface TemposSequencia { setup: number; trocas: number; reposicoes: number; producao: number; limpeza: number; total: number }
export interface LinhaSequencia {
  posicao: number; ordem: OrdemPlanejada; tempos: TemposSequencia; quebras: QuebraProducao[];
  /** Requested date against the forecast: positive `dias` = late, negative = slack; `prevista` null = cannot be produced. */
  prazo: { solicitada: string; prevista: string | null; dias: number | null; emRisco: boolean };
}
const soma = (a: TemposSequencia, b: TemposSequencia): TemposSequencia => ({ setup: a.setup + b.setup, trocas: a.trocas + b.trocas, reposicoes: a.reposicoes + b.reposicoes, producao: a.producao + b.producao, limpeza: a.limpeza + b.limpeza, total: a.total + b.total });
const ZERO: TemposSequencia = { setup: 0, trocas: 0, reposicoes: 0, producao: 0, limpeza: 0, total: 0 };

/**
 * The complete production sheet of a plan, order by order in queue sequence: where the time goes, what each raw
 * material had before and leaves for the next order (already in the plan), what will break production and the
 * requested date against the forecast. Pure reading of the plan, so it always matches the queue on screen.
 */
export function fichaDaSequencia(plano: Plano, hoje: string): { linhas: LinhaSequencia[]; tempos: TemposSequencia; comQuebra: number; prazosEmRisco: number } {
  const linhas = plano.ordens.map((ordem, i): LinhaSequencia => {
    const tempos = ordem.etapas.reduce((t, e) => soma(t, { setup: e.setup ?? 0, trocas: (e.trocaMaterial ?? 0) + (e.minutosReposicao ?? 0), reposicoes: e.reposicoes ?? 0, producao: e.producao ?? 0, limpeza: e.limpeza, total: e.minutos }), ZERO);
    const quebras: QuebraProducao[] = [];
    if (ordem.bloqueio === 'sem_ficha' || ordem.bloqueio === 'sem_maquina') quebras.push({ tipo: ordem.bloqueio });
    for (const m of ordem.materiais) {
      const falta = Math.max(0, -(m.saldoDepois ?? 0));
      if (m.disponivelEm == null) quebras.push({ tipo: 'sem_materia', produtoId: m.produtoId, falta, unidade: m.unidade });
      else if (m.disponivelEm > hoje) quebras.push({ tipo: 'aguarda_materia', produtoId: m.produtoId, falta, unidade: m.unidade, data: m.disponivelEm });
    }
    for (const e of ordem.etapas) if (e.semOperador.length) quebras.push({ tipo: 'sem_operador', maquinaId: e.maquinaId, datas: e.semOperador });
    const dias = ordem.fim ? diasEntre(ordem.dataNecessaria, ordem.fim) : null;
    return { posicao: i + 1, ordem, tempos, quebras, prazo: { solicitada: ordem.dataNecessaria, prevista: ordem.fim, dias, emRisco: dias == null || dias > 0 } };
  });
  return { linhas, tempos: linhas.reduce((t, l) => soma(t, l.tempos), ZERO), comQuebra: linhas.filter(l => l.quebras.length).length, prazosEmRisco: linhas.filter(l => l.prazo.emRisco).length };
}

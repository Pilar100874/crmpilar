import { quadroProducao, type ItemQuadro } from './chaoDeFabrica';
import { compararPlanos, planejar, type CompraPlano, type EntradaPlano, type HoraExtraPlano, type ImpactoOrdem, type OrdemPlanejada, type Plano } from './planejamento';

/**
 * Follow-up readings of the plan for whoever runs the PCP: what each day holds, which raw material will run out
 * before it stops production, and what a hypothetical overtime would recover. Pure readings: nothing here writes.
 */

/** What is planned for one day: the machines that run and the orders on each. */
export interface DiaAcompanhado { dia: string; maquinas: { maquinaId: string; itens: ItemQuadro[] }[]; ordens: number; /** Orders of the day whose raw material is not on hand that day. */ semMateria: number; atrasadas: number }
export function agendaDosDias(plano: Plano, requisicoes: { ordem_id: string; produto_id: string; status: string }[], dias: string[]): DiaAcompanhado[] {
  const quadro = quadroProducao(plano.ordens, requisicoes, dias);
  return dias.map(dia => {
    const maquinas = Object.entries(quadro).flatMap(([maquinaId, porDia]) => (porDia[dia]?.length ? [{ maquinaId, itens: porDia[dia] }] : []));
    const itens = maquinas.flatMap(m => m.itens), unicas = [...new Map(itens.map(i => [i.ordemId, i])).values()];
    return { dia, maquinas, ordens: unicas.length, semMateria: unicas.filter(i => i.materiais.some(m => m.situacao === 'sem_saldo')).length, atrasadas: unicas.filter(i => i.atrasoDias > 0).length };
  });
}

export type SituacaoFalta = 'sem_compra' | 'compra_atrasa' | 'compra_cobre';
export interface FaltaMaterial {
  produtoId: string; unidade: string; situacao: SituacaoFalta;
  /** Stock today, what the whole queue needs and what open purchases bring. */
  saldo: number; necessario: number; aCaminho: number;
  /** Still missing after every open purchase arrives: what has to be bought. */
  falta: number;
  /** Day the stock stops covering the queue: the material has to be at the plant by then. */
  acabaEm: string;
  /** Arrival that covers the first order left without material; null = no purchase covers it. */
  chegaEm: string | null;
  /** Orders that do not find enough stock, in queue order. */
  ordens: { id: string; numero: number; falta: number; espera: string | null; atrasoDias: number }[];
}
const PESO: Record<SituacaoFalta, number> = { sem_compra: 0, compra_atrasa: 1, compra_cobre: 2 };
/**
 * Raw materials that will not cover the queue, seen in advance: the running balance of the plan says which order
 * is the first left short, the earlier orders say when the stock ends, and the open purchases say whether it is
 * already solved (arrives in time), late (arrives after a deadline) or still has to be bought.
 */
export function faltasDeMaterial(plano: Plano, compras: CompraPlano[], hoje: string): FaltaMaterial[] {
  const porProduto = new Map<string, FaltaMaterial & { ultimoFim: string }>();
  for (const o of plano.ordens) for (const m of o.materiais) {
    let f = porProduto.get(m.produtoId);
    if (!f) porProduto.set(m.produtoId, f = { produtoId: m.produtoId, unidade: m.unidade, situacao: 'compra_cobre', saldo: m.saldoAntes ?? 0, necessario: 0, aCaminho: compras.filter(c => c.produtoId === m.produtoId).reduce((s, c) => s + c.quantidade, 0), falta: 0, acabaEm: hoje, chegaEm: null, ordens: [], ultimoFim: hoje });
    f.necessario += m.quantidade;
    const curto = (m.saldoDepois ?? 0) < -1e-9;
    if (!curto) { if (!f.ordens.length && o.fim && o.fim > f.ultimoFim) f.ultimoFim = o.fim; continue; }
    if (!f.ordens.length) { f.acabaEm = f.ultimoFim; f.chegaEm = m.disponivelEm; }
    f.ordens.push({ id: o.id, numero: o.numero, falta: Math.min(m.quantidade, -(m.saldoDepois ?? 0)), espera: m.disponivelEm, atrasoDias: o.atrasoDias });
  }
  return [...porProduto.values()].filter(f => f.ordens.length).map(({ ultimoFim: _u, ...f }) => ({
    ...f, falta: Math.max(0, f.necessario - f.saldo - f.aCaminho),
    situacao: (f.ordens.some(o => o.espera == null) ? 'sem_compra' : f.ordens.some(o => o.atrasoDias > 0) ? 'compra_atrasa' : 'compra_cobre') as SituacaoFalta,
  })).sort((a, b) => PESO[a.situacao] - PESO[b.situacao] || a.acabaEm.localeCompare(b.acabaEm));
}

export interface SimulacaoHoraExtra {
  antes: Plano; depois: Plano; minutos: number;
  /** Orders that were late and end on time with the overtime. */
  recuperadas: ImpactoOrdem[];
  /** Orders that end earlier without changing their on-time/late situation. */
  adiantadas: ImpactoOrdem[];
  /** Orders still late after the overtime (blocked ones are a material or machine problem, not hours). */
  continuamAtrasadas: OrdemPlanejada[];
  /** True when the overtime moves no date at all. */
  semEfeito: boolean;
}
/** What-if of overtime on any day, today or ahead, on top of what is already scheduled; nothing is saved. */
export function simularHorasExtras(e: EntradaPlano, extras: HoraExtraPlano[]): SimulacaoHoraExtra {
  const antes = planejar(e), depois = planejar({ ...e, horasExtras: [...e.horasExtras, ...extras] }), impacto = compararPlanos(antes, depois);
  return {
    antes, depois, minutos: extras.reduce((s, h) => s + h.minutos, 0), recuperadas: impacto.recuperadas,
    adiantadas: impacto.alteradas.filter(i => i.dias < 0 && !i.deixouDeAtrasar),
    continuamAtrasadas: depois.ordens.filter(o => o.atrasoDias > 0 && !o.bloqueio), semEfeito: !impacto.alteradas.length,
  };
}

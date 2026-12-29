import { montarEntrada, restante, type DadosProducao } from './dadosProducao';
import { idNovaReposicao, reposicoesSugeridas, simularGeracao } from './geracaoAutomatica';
import { comPedidosSemOrdem, idNovaDoPedido, necessidadesDePedidos } from './necessidadesPedidos';
import { diasEntre, planejar, type Plano, type OrdemPlanejada, type MaterialPlanejado } from './planejamento';

export interface LinhaAgenda {
  id: string; produtoId: string; cliente: string; reposicao: boolean;
  quantidade: number; numero: number | null; posicao: number | null;
  /** Short code of the customer order the item belongs to. */
  pedido?: string | null;
  plano?: OrdemPlanejada; necessidade?: string;
  /** Set on a customer item that still has no production order. */
  pedidoId?: string; prazo?: string;
  /** For an item without an order: how it would run if the order were created now, after the queue. Never saved. */
  simulado?: OrdemPlanejada;
  /** The whole quantity was already noted, but the order was not concluded yet: it stays listed until it is. */
  faltaFinalizar?: boolean;
  /** Raw materials of the item with the running balance left by everything ahead of it. */
  materiais: MaterialPlanejado[];
}
type Fila = { id: string; maquinaId: string | null; nivel?: number | null; nivelAutomatico?: number | null }[];

/**
 * The queue, then the customer items still without an order (right after the last customer order), then every
 * minimum-stock need without an order, so the raw-material balance cascades through all of them. Read-only:
 * the needs are never saved and never move a real order.
 */
export function planoComNecessidades(d: DadosProducao, hoje: string, fila?: Fila): { dados: DadosProducao; plano: Plano } {
  const p = comPedidosSemOrdem(d, hoje);
  const { dados, novasOrdens } = simularGeracao(p.dados, hoje, { ausentes: [], emManutencao: [], reposicoes: reposicoesSugeridas(d) });
  const base: Fila = fila ?? montarEntrada(d, hoje).ordens.map(o => ({ id: o.id, maquinaId: null, nivel: o.nivel ?? null, nivelAutomatico: o.nivelAutomatico ?? null }));
  const novas = (l: { id: string }[]) => l.map(o => ({ id: o.id, maquinaId: null, nivel: null }));
  const corte = base.reduce((ultimo, f, n) => (d.ordens.find(o => o.id === f.id)?.motivo === 'reposicao_estoque' ? ultimo : n + 1), 0);
  return { dados, plano: planejar(montarEntrada(dados, hoje, [...base.slice(0, corte), ...novas(p.novasOrdens), ...base.slice(corte), ...novas(novasOrdens)])) };
}

/** Read-only union of the actual queue and uncovered stock needs; customer items first, minimum-stock items always after. */
export function linhasDaAgenda(d: DadosProducao, p: Plano, comNecessidades?: Plano): LinhaAgenda[] {
  const clienteReposicao = (id: string | null) => `Reposição de estoque · Unidade ${d.unidades.find(u => u.id === id)?.nome || 'não informada'}`;
  const linhas: LinhaAgenda[] = p.ordens.flatMap((plano, n) => {
    const o = d.ordens.find(o => o.id === plano.id);
    if (!o) return [];
    const reposicao = o.motivo === 'reposicao_estoque';
    return [{ id: o.id, produtoId: o.produto_id, cliente: reposicao ? clienteReposicao(o.reposicao_unidade_id ?? o.unidade_id) : d.pedidos.find(p => p.id === o.orcamento_id)?.cliente || (o.motivo === 'amostra' ? 'Amostra' : o.motivo === 'uso_interno' ? 'Uso interno' : 'Cliente não informado'), reposicao, quantidade: restante(o), numero: o.numero, posicao: n + 1, pedido: o.orcamento_id ? o.orcamento_id.slice(0, 8).toUpperCase() : null, plano, materiais: plano.materiais }];
  });
  // An open order leaves the list only when it is concluded, never just because its quantity was reached.
  const noPlano = new Set(p.ordens.map(o => o.id));
  for (const o of d.ordens) if (!noPlano.has(o.id) && restante(o) <= 0) {
    const reposicao = o.motivo === 'reposicao_estoque';
    linhas.push({ id: o.id, produtoId: o.produto_id, cliente: reposicao ? clienteReposicao(o.reposicao_unidade_id ?? o.unidade_id) : d.pedidos.find(p => p.id === o.orcamento_id)?.cliente || (o.motivo === 'amostra' ? 'Amostra' : o.motivo === 'uso_interno' ? 'Uso interno' : 'Cliente não informado'), reposicao, quantidade: 0, numero: o.numero, posicao: null, pedido: o.orcamento_id ? o.orcamento_id.slice(0, 8).toUpperCase() : null, faltaFinalizar: true, materiais: [] });
  }
  const dosPedidos: LinhaAgenda[] = necessidadesDePedidos(d).map(n => {
    const virtual = comNecessidades?.ordens.find(o => o.id === idNovaDoPedido(n));
    return { id: `necessidade-pedido:${n.pedidoId}:${n.produtoId}`, produtoId: n.produtoId, cliente: n.cliente, reposicao: false, quantidade: n.quantidade, numero: null, posicao: null, pedido: n.pedidoId.slice(0, 8).toUpperCase(), pedidoId: n.pedidoId, prazo: virtual?.dataNecessaria, simulado: virtual, necessidade: n.detalhe, materiais: virtual?.materiais ?? [] };
  });
  return [...linhas.filter(l => !l.reposicao), ...dosPedidos, ...linhas.filter(l => l.reposicao), ...reposicoesSugeridas(d).map(s => ({ id: `necessidade:${s.produtoId}:${s.unidadeId}`, produtoId: s.produtoId, cliente: clienteReposicao(s.unidadeId), reposicao: true, quantidade: s.sugerido, numero: null, posicao: null, necessidade: s.detalhe, prazo: d.ajustesItens?.find(a => a.item_id === `necessidade:${s.produtoId}:${s.unidadeId}`)?.data_producao, simulado: comNecessidades?.ordens.find(o => o.id === idNovaReposicao(s)), materiais: comNecessidades?.ordens.find(o => o.id === idNovaReposicao(s))?.materiais ?? [] }))];
}

export type SituacaoMateriaLinha = 'cobre' | 'aguarda_compra' | 'falta' | 'sem_dados';
/** Whether the item finds its raw material after everything ahead of it took theirs. */
export function materiaDaLinha(l: Pick<LinhaAgenda, 'materiais'>): { situacao: SituacaoMateriaLinha; faltas: { produtoId: string; falta: number; unidade: string; chegaEm: string | null }[] } {
  if (!l.materiais.length) return { situacao: 'sem_dados', faltas: [] };
  const faltas = l.materiais.filter(m => (m.saldoDepois ?? 0) < -1e-9).map(m => ({ produtoId: m.produtoId, falta: Math.min(m.quantidade, -(m.saldoDepois ?? 0)), unidade: m.unidade, chegaEm: m.disponivelEm ?? null }));
  return { situacao: !faltas.length ? 'cobre' : faltas.every(f => f.chegaEm) ? 'aguarda_compra' : 'falta', faltas };
}

export type SituacaoPrazoLinha = 'atrasado' | 'risco' | 'no_prazo' | 'sem_prazo';
/** Why an item still inside its deadline is forecast to miss it. */
export type MotivoRisco = 'fila' | 'tempo' | 'bloqueio';
/**
 * Deadline alert of a line: late when the deadline already passed; at risk when the forecast ends after it —
 * because of what runs ahead on the same machines, the time the item itself takes, or something blocking it.
 */
export function prazoDaLinha(l: Pick<LinhaAgenda, 'plano' | 'simulado' | 'prazo' | 'faltaFinalizar' | 'pedidoId' | 'necessidade'>, hoje: string, plano?: Plano): { situacao: SituacaoPrazoLinha; dias: number; motivo?: MotivoRisco } {
  // An unsaved minimum-stock need has no deadline until the supervisor sets its production date.
  if (l.necessidade != null && !l.pedidoId && !l.prazo) return { situacao: 'sem_prazo', dias: 0 };
  const p = l.plano ?? l.simulado, prazo = p?.dataNecessaria ?? l.prazo;
  if (!prazo) return { situacao: 'sem_prazo', dias: 0 };
  if (prazo < hoje) return { situacao: 'atrasado', dias: diasEntre(prazo, hoje) };
  if (l.faltaFinalizar || !p) return { situacao: 'no_prazo', dias: 0 };
  if (p.bloqueio || !p.fim) return { situacao: 'risco', dias: 0, motivo: 'bloqueio' };
  if (p.atrasoDias <= 0) return { situacao: 'no_prazo', dias: 0 };
  const maquinas = new Set(p.etapas.map(e => e.maquinaId)), posicao = plano?.ordens.findIndex(o => o.id === p.id) ?? -1;
  const filaNaFrente = posicao > 0 && plano!.ordens.slice(0, posicao).some(o => o.etapas.some(e => maquinas.has(e.maquinaId)));
  return { situacao: 'risco', dias: p.atrasoDias, motivo: filaNaFrente ? 'fila' : 'tempo' };
}

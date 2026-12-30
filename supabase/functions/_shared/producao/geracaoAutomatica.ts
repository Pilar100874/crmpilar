import { sugerirReposicao, type SugestaoReposicao } from './reposicao.ts';
import { ajusteAutomatico, fichasDe, pedidoPrioritario, restante, type DadosProducao, type OrdemProducao } from './dadosProducao.ts';
import { somarDias } from './planejamento.ts';
import { necessidadesDePedidos } from './necessidadesPedidos.ts';

/** Days given to a replenishment order created from a minimum-stock suggestion. */
export const PRAZO_REPOSICAO_DIAS = 7;
export const idNovaReposicao = (s: Pick<SugestaoReposicao, 'produtoId' | 'unidadeId'>) => `nova:${s.produtoId}:${s.unidadeId}`;

/** Minimum-stock replenishments still without a production order. */
export function reposicoesSugeridas(d: DadosProducao): SugestaoReposicao[] {
  const fichas = fichasDe(d);
  const unidadeUnica = (produtoId: string) => { const u = d.saldosUnidade.filter(s => s.produto_id === produtoId && Number(s.estoque_minimo) > 0); return u.length === 1 ? u[0].unidade_id : null; };
  // An order made for a customer order covers the unit that order is sold from (where its quantity is committed),
  // not the unit that produces it; an order without unit counts for the product's only unit with a minimum.
  const unidadeDoPedido = (o: OrdemProducao) => {
    const pedido = o.orcamento_id ? d.pedidos.find(p => p.id === o.orcamento_id) ?? d.pedidosAbertos?.find(p => p.id === o.orcamento_id) : undefined;
    return pedido && 'unidadeId' in pedido && pedido.unidadeId !== undefined ? pedido.unidadeId ?? unidadeUnica(o.produto_id) : o.unidade_id;
  };
  // A quantity the supervisor set on an open replenishment order is a decision: nothing tops it up while it is open.
  const fixadas = new Set(d.ordens.filter(o => o.motivo === 'reposicao_estoque' && d.ajustesItens?.some(a => a.item_id === o.id && a.quantidade != null))
    .map(o => `${o.produto_id}:${o.reposicao_unidade_id ?? unidadeUnica(o.produto_id)}`));
  return sugerirReposicao(
    d.saldosUnidade.map(s => ({ produtoId: s.produto_id, unidadeId: s.unidade_id, saldo: Number(s.saldo), minimo: Number(s.estoque_minimo) })),
    // Everything being produced into the unit's stock: replenishment and what customer orders are waiting for.
    [...d.ordens.filter(o => o.motivo === 'reposicao_estoque' || pedidoPrioritario(o)).map(o => ({ produtoId: o.produto_id, reposicaoUnidadeId: o.reposicao_unidade_id ?? unidadeDoPedido(o), restante: restante(o) })),
      // Customer items still without an order are listed on their own, so they are not asked again as replenishment.
      ...necessidadesDePedidos(d).map(n => ({ produtoId: n.produtoId, reposicaoUnidadeId: n.unidadeId ?? unidadeUnica(n.produtoId), restante: n.quantidade }))],
    Object.fromEntries(Object.entries(fichas).map(([id, f]) => [id, f.quantidade_base])),
    d.comprometidos ?? [],
    d.config.reposicao_limite_percentual ?? 50,
  ).filter(s => !fixadas.has(`${s.produtoId}:${s.unidadeId}`)).map(s => { const ajuste = d.ajustesItens?.find(a => a.item_id === `necessidade:${s.produtoId}:${s.unidadeId}`); return ajuste?.quantidade != null ? { ...s, sugerido: Number(ajuste.quantidade) } : s; });
}

export interface RespostasGeracao { /** People who did not come to work today. */ ausentes: string[]; /** Machines under maintenance today. */ emManutencao: string[]; /** Minimum-stock replenishments to turn into orders. */ reposicoes: SugestaoReposicao[] }
/**
 * "Generate everything": the plan the system builds by itself from two answers — who came to work and which
 * machines are under maintenance. Pure: nothing is written; the screen saves only what the user approves.
 */
export function simularGeracao(d: DadosProducao, hoje: string, r: RespostasGeracao) {
  const jaFaltou = new Set(d.faltas.filter(f => f.data === hoje).map(f => f.funcionario_id));
  const jaParada = new Set([...d.paradas.map(p => p.maquina_id), ...d.maquinas.filter(m => m.em_manutencao).map(m => m.id)]);
  const novasFaltas = [...new Set(r.ausentes)].filter(id => !jaFaltou.has(id)), novasParadas = [...new Set(r.emManutencao)].filter(id => !jaParada.has(id));
  const fichas = fichasDe(d), prazo = somarDias(hoje, PRAZO_REPOSICAO_DIAS);
  const novasOrdens: OrdemProducao[] = r.reposicoes.map(s => ({
    id: idNovaReposicao(s), numero: 0, produto_id: s.produtoId, quantidade: s.sugerido, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: d.ajustesItens?.find(a => a.item_id === `necessidade:${s.produtoId}:${s.unidadeId}`)?.data_producao ?? prazo, data_necessaria: d.ajustesItens?.find(a => a.item_id === `necessidade:${s.produtoId}:${s.unidadeId}`)?.data_producao ?? prazo,
    status: 'aberta', orcamento_id: null, motivo: 'reposicao_estoque', motivo_detalhe: s.detalhe, unidade_id: fichas[s.produtoId]?.unidade_id ?? null, reposicao_unidade_id: s.unidadeId,
    sequencia: Number.MAX_SAFE_INTEGER, sequencia_aprovada: false, maquina_id: null, observacoes: null, created_at: `${hoje}T00:00:00`,
  }));
  const dados: DadosProducao = {
    ...d, ordens: [...d.ordens, ...novasOrdens],
    faltas: [...d.faltas, ...novasFaltas.map(id => ({ id: `nova:${id}`, funcionario_id: id, data: hoje, motivo: null }))],
    paradas: [...d.paradas, ...novasParadas.map(id => ({ id: `nova:${id}`, maquina_id: id, motivo: 'manutencao', descricao: null, inicio: `${hoje}T00:00:00`, previsao_retorno: null }))],
  };
  return { dados, novasFaltas, novasParadas, novasOrdens, prazoReposicao: prazo, ...ajusteAutomatico(dados, hoje) };
}

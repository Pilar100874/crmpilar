import { montarEntrada, restante, type DadosProducao } from './dadosProducao';
import { idNovaReposicao, reposicoesSugeridas, simularGeracao } from './geracaoAutomatica';
import { planejar, type Plano, type OrdemPlanejada, type MaterialPlanejado } from './planejamento';

export interface LinhaAgenda {
  id: string; produtoId: string; cliente: string; reposicao: boolean;
  quantidade: number; numero: number | null; posicao: number | null;
  /** Short code of the customer order the item belongs to. */
  pedido?: string | null;
  plano?: OrdemPlanejada; necessidade?: string;
  /** Raw materials of the item with the running balance left by everything ahead of it. */
  materiais: MaterialPlanejado[];
}
type Fila = { id: string; maquinaId: string | null; nivel?: number | null }[];

/**
 * The queue followed by every minimum-stock need still without an order, so the raw-material balance cascades
 * through both. Read-only: the needs are never saved and never move a real order.
 */
export function planoComNecessidades(d: DadosProducao, hoje: string, fila?: Fila): { dados: DadosProducao; plano: Plano } {
  const { dados, novasOrdens } = simularGeracao(d, hoje, { ausentes: [], emManutencao: [], reposicoes: reposicoesSugeridas(d) });
  const base: Fila = fila ?? montarEntrada(d, hoje).ordens.map(o => ({ id: o.id, maquinaId: null, nivel: o.nivel ?? null }));
  return { dados, plano: planejar(montarEntrada(dados, hoje, [...base, ...novasOrdens.map(o => ({ id: o.id, maquinaId: null, nivel: null }))])) };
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
  return [...linhas.filter(l => !l.reposicao), ...linhas.filter(l => l.reposicao), ...reposicoesSugeridas(d).map(s => ({ id: `necessidade:${s.produtoId}:${s.unidadeId}`, produtoId: s.produtoId, cliente: clienteReposicao(s.unidadeId), reposicao: true, quantidade: s.sugerido, numero: null, posicao: null, necessidade: s.detalhe, materiais: comNecessidades?.ordens.find(o => o.id === idNovaReposicao(s))?.materiais ?? [] }))];
}

export type SituacaoMateriaLinha = 'cobre' | 'aguarda_compra' | 'falta' | 'sem_dados';
/** Whether the item finds its raw material after everything ahead of it took theirs. */
export function materiaDaLinha(l: Pick<LinhaAgenda, 'materiais'>): { situacao: SituacaoMateriaLinha; faltas: { produtoId: string; falta: number; unidade: string; chegaEm: string | null }[] } {
  if (!l.materiais.length) return { situacao: 'sem_dados', faltas: [] };
  const faltas = l.materiais.filter(m => (m.saldoDepois ?? 0) < -1e-9).map(m => ({ produtoId: m.produtoId, falta: Math.min(m.quantidade, -(m.saldoDepois ?? 0)), unidade: m.unidade, chegaEm: m.disponivelEm ?? null }));
  return { situacao: !faltas.length ? 'cobre' : faltas.every(f => f.chegaEm) ? 'aguarda_compra' : 'falta', faltas };
}

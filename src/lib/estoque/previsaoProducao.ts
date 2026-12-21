/** An open internal production order (status aberta / em_producao). */
export interface OrdemProducaoAberta { id?: string; numero: number; produtoId: string; pedidoId: string | null; quantidade: number; dataPrevista: string }
export interface PrevisaoProducao {
  /** Expected end of production (YYYY-MM-DD); null when no open order serves this item. */
  data: string | null; ordens: number[];
  /** The orders found cover the whole missing quantity. */
  cobre: boolean; atrasada: boolean;
}

/**
 * When the missing quantity of an internally produced item should be ready to pick.
 * Orders opened for this order come first; then stock orders (no order linked), oldest date first.
 * Orders reserved for another customer order are never counted.
 */
export function previsaoProducao(falta: { pedidoId: string; produtoId: string; quantidade: number }, ordens: OrdemProducaoAberta[], hoje = new Date().toLocaleDateString('en-CA')): PrevisaoProducao {
  const doProduto = ordens.filter(o => o.produtoId === falta.produtoId && o.quantidade > 0);
  const fila = [
    ...doProduto.filter(o => o.pedidoId === falta.pedidoId),
    ...doProduto.filter(o => o.pedidoId === null),
  ].sort((a, b) => Number(b.pedidoId === falta.pedidoId) - Number(a.pedidoId === falta.pedidoId) || a.dataPrevista.localeCompare(b.dataPrevista) || a.numero - b.numero);
  let coberto = 0, data: string | null = null; const usados: number[] = [];
  for (const o of fila) {
    if (coberto >= falta.quantidade - 1e-6) break;
    coberto += o.quantidade; usados.push(o.numero);
    // Production ends when the last order needed is done.
    if (!data || o.dataPrevista > data) data = o.dataPrevista;
  }
  return { data, ordens: usados, cobre: coberto >= falta.quantidade - 1e-6, atrasada: !!data && data < hoje };
}
/** YYYY-MM-DD → dd/mm/aaaa without time-zone shifts. */
export const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
/** One plain sentence for the operator. */
export function textoPrevisao(p: PrevisaoProducao): string {
  if (!p.data) return 'Produção interna: ainda não há ordem de produção aberta para este item, sem data prevista.';
  const ordens = `ordem${p.ordens.length > 1 ? 's' : ''} nº ${p.ordens.join(', ')}`;
  const base = p.atrasada ? `Produção interna atrasada: o término estava previsto para ${dataBr(p.data)} (${ordens}). Confirme a nova data com a produção.`
    : `Produção interna: término previsto para ${dataBr(p.data)} (${ordens}). Separe este item depois dessa data.`;
  return p.cobre ? base : `${base} As ordens abertas não cobrem toda a quantidade em falta.`;
}

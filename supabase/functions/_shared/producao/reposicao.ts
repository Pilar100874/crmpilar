export interface SaldoReposicao { produtoId: string; unidadeId: string; saldo: number; minimo: number }
export interface SugestaoReposicao extends SaldoReposicao { emProducao: number; /** Promised to released customer orders not invoiced yet. */ comprometido: number; sugerido: number; detalhe: string }
export interface ComprometidoPedidos { produtoId: string; unidadeId: string | null; quantidade: number }
/**
 * Stock replenishment: a product is suggested when what is on hand, minus what released customer orders already
 * took, plus what is being produced into that unit, is below the unit's minimum; rounded up to the production lot.
 * An order without unit counts against the product's only unit with a minimum, never against several.
 */
export function sugerirReposicao(saldos: SaldoReposicao[], abertas: { produtoId: string; reposicaoUnidadeId: string | null; restante: number }[], lotes: Record<string, number> = {}, comprometidos: ComprometidoPedidos[] = [], limitePercentual = 100): SugestaoReposicao[] {
  const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  const comMinimo = saldos.filter(s => s.minimo > 0);
  return comMinimo.flatMap(s => {
    const emProducao = abertas.reduce((t, o) => t + (o.produtoId === s.produtoId && o.reposicaoUnidadeId === s.unidadeId ? Math.max(0, o.restante) : 0), 0);
    const unica = comMinimo.filter(x => x.produtoId === s.produtoId).length === 1;
    const comprometido = comprometidos.reduce((t, c) => t + (c.produtoId === s.produtoId && (c.unidadeId === s.unidadeId || (c.unidadeId == null && unica)) ? Math.max(0, c.quantidade) : 0), 0);
    const falta = s.minimo - s.saldo + comprometido - emProducao;
    if (falta <= 1e-9) return [];
    const saldoConsiderado = s.saldo - comprometido + emProducao;
    if (saldoConsiderado > s.minimo * limitePercentual / 100 + 1e-9) return [];
    const lote = lotes[s.produtoId] > 0 ? lotes[s.produtoId] : 1;
    return [{ ...s, emProducao, comprometido, sugerido: Math.ceil(falta / lote - 1e-9) * lote, detalhe: `Saldo ${n(s.saldo)}${comprometido ? ` − ${n(comprometido)} em pedidos aprovados` : ''}${emProducao ? ` + ${n(emProducao)} em produção` : ''} · mínimo ${n(s.minimo)}` }];
  });
}

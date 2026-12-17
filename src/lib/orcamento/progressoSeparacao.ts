/**
 * How far the picking of an order went, item by item and sector by sector, and what was left as balance.
 * Percentages are always measured against the quantity the customer ordered.
 */
export interface ItemProgresso { produtoId: string; nome?: string | null; unidade?: string | null; quantidade: number; quantidadeOriginal?: number | null }
export interface ColetaProgresso { produtoId: string; setor: string | null; quantidade: number }
export interface SaldoProgresso { produtoId: string; quantidade: number; pedidoId: string }
export interface SetorProgresso { setor: string; quantidade: number; percentual: number }
export interface LinhaProgresso {
  produtoId: string; nome: string; unidade: string | null;
  pedida: number; separada: number; percentual: number;
  setores: SetorProgresso[];
  /** Quantity moved to balance orders still open. */
  saldo: number; pedidosSaldo: string[];
  /** Still to pick in this order. */
  falta: number;
}
export interface ProgressoPedido { linhas: LinhaProgresso[]; percentual: number; temSeparacao: boolean; temSaldo: boolean }

export const SETOR_NAO_IDENTIFICADO = "Depósito não identificado";
const arredondar = (n: number) => Math.round(n * 1e6) / 1e6;
const pct = (parte: number, total: number) => total > 0 ? Math.round((parte / total) * 100) : 0;

export function progressoSeparacao(itens: ItemProgresso[], coletas: ColetaProgresso[], saldos: SaldoProgresso[] = []): ProgressoPedido {
  const porProduto = new Map<string, LinhaProgresso>();
  for (const i of itens) {
    const pedida = Number(i.quantidadeOriginal ?? i.quantidade) || 0;
    const atual = porProduto.get(i.produtoId);
    if (atual) atual.pedida = arredondar(atual.pedida + pedida);
    else porProduto.set(i.produtoId, { produtoId: i.produtoId, nome: i.nome ?? "Produto", unidade: i.unidade ?? null, pedida, separada: 0, percentual: 0, setores: [], saldo: 0, pedidosSaldo: [], falta: 0 });
  }
  for (const l of porProduto.values()) {
    const porSetor = new Map<string, number>();
    for (const c of coletas) if (c.produtoId === l.produtoId && c.quantidade > 0) porSetor.set(c.setor ?? SETOR_NAO_IDENTIFICADO, arredondar((porSetor.get(c.setor ?? SETOR_NAO_IDENTIFICADO) ?? 0) + c.quantidade));
    l.setores = [...porSetor].map(([setor, quantidade]) => ({ setor, quantidade, percentual: pct(quantidade, l.pedida) })).sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR", { numeric: true }));
    l.separada = arredondar(l.setores.reduce((s, x) => s + x.quantidade, 0));
    l.percentual = pct(l.separada, l.pedida);
    const doProduto = saldos.filter(s => s.produtoId === l.produtoId && s.quantidade > 0);
    l.saldo = arredondar(doProduto.reduce((s, x) => s + x.quantidade, 0));
    l.pedidosSaldo = [...new Set(doProduto.map(s => s.pedidoId))];
    // A line zeroed by a partial invoicing without its original quantity: what was ordered is what was picked plus the balance.
    if (l.pedida < l.separada + l.saldo && l.saldo > 0) { l.pedida = arredondar(l.separada + l.saldo); l.percentual = pct(l.separada, l.pedida); l.setores = l.setores.map(x => ({ ...x, percentual: pct(x.quantidade, l.pedida) })); }
    l.falta = Math.max(0, arredondar(l.pedida - l.separada - l.saldo));
  }
  const linhas = [...porProduto.values()].filter(l => l.pedida > 0 || l.separada > 0 || l.saldo > 0);
  // Units differ between items, so the order's percentage is the average of its items, each capped at 100%.
  const percentual = linhas.length ? Math.round(linhas.reduce((s, l) => s + Math.min(100, l.percentual), 0) / linhas.length) : 0;
  return { linhas, percentual, temSeparacao: linhas.some(l => l.separada > 0), temSaldo: linhas.some(l => l.saldo > 0) };
}

/**
 * Partial picking of an order: what is already picked stays in the order and can be invoiced,
 * what is missing goes to a balance order. Mirrors the split done by estoque_faturar_separado.
 */
export interface ItemDoPedidoParcial { produtoId: string; nome: string; unidade?: string | null; quantidade: number }
export interface ColetaDoPedido { produtoId: string; quantidade: number }
export interface LinhaDivisao { produtoId: string; nome: string; unidade: string | null; pedida: number; separada: number; saldo: number }
export interface DivisaoPedido {
  linhas: LinhaDivisao[];
  /** Items with something picked: they stay in the order. */
  fica: LinhaDivisao[];
  /** Items with something missing: they go to the balance order. */
  saldo: LinhaDivisao[];
  completos: number; total: number;
  /** Only an order with something picked and something missing can be invoiced partially. */
  pode: boolean;
  /** Why it cannot, in the operator's words. */
  motivo: string;
}

const EPS = 1e-6;
const arredondar = (n: number) => Math.round(n * 1e6) / 1e6;

export function dividirPedido(itens: ItemDoPedidoParcial[], coletas: ColetaDoPedido[]): DivisaoPedido {
  const porProduto = new Map<string, LinhaDivisao>();
  for (const i of itens) {
    if (!(i.quantidade > 0)) continue;
    const atual = porProduto.get(i.produtoId);
    if (atual) atual.pedida = arredondar(atual.pedida + i.quantidade);
    else porProduto.set(i.produtoId, { produtoId: i.produtoId, nome: i.nome, unidade: i.unidade ?? null, pedida: i.quantidade, separada: 0, saldo: 0 });
  }
  for (const linha of porProduto.values()) {
    linha.separada = arredondar(coletas.filter(c => c.produtoId === linha.produtoId).reduce((s, c) => s + c.quantidade, 0));
    linha.saldo = Math.max(0, arredondar(linha.pedida - linha.separada));
  }
  const linhas = [...porProduto.values()];
  const fica = linhas.filter(l => l.separada > EPS), saldo = linhas.filter(l => l.saldo > EPS);
  const motivo = !linhas.length ? "Este pedido não tem itens." : !fica.length ? "Nada deste pedido foi separado ainda." : !saldo.length ? "Este pedido já está separado por inteiro." : "";
  return { linhas, fica, saldo, completos: linhas.length - saldo.length, total: linhas.length, pode: !motivo, motivo };
}

/** "2 de 5 itens separados por inteiro". */
export function descreverProgresso(d: Pick<DivisaoPedido, "completos" | "total">) {
  return `${d.completos} de ${d.total} ${d.total === 1 ? "item separado" : "itens separados"} por inteiro`;
}

import { necessidades, type PedidoPicking, type ColetaFeita, type EstoqueEndereco } from './picking';

export interface ItemDeposito { orcamento_id: string; produto_id: string; setor_id: string }
export function pedidoNosDepositos(id: string, escolhidos: string[], itens: ItemDeposito[]) {
  return !escolhidos.length || itens.some(i => i.orcamento_id === id && escolhidos.includes(i.setor_id));
}

/** Limits the walk, not the original order or its completion: other warehouses remain pending. */
export function recortarPicking(pedidos: PedidoPicking[], coletas: ColetaFeita[], estoque: EstoqueEndereco[], depositos?: string[]) {
  if (!depositos?.length) return { pedidos, estoque, externos: [] as ReturnType<typeof necessidades> };
  const local = estoque.filter(e => depositos.includes(e.setorId));
  const disponivel = new Map<string, number>();
  local.forEach(e => disponivel.set(e.produtoId, (disponivel.get(e.produtoId) ?? 0) + e.quantidade));
  const limites = new Map<string, number>();
  const externos = necessidades(pedidos, coletas).filter(f => {
    const dentro = disponivel.get(f.produtoId) ?? 0;
    const usar = Math.min(dentro, f.quantidade);
    disponivel.set(f.produtoId, dentro - usar);
    const externo = usar + 1e-6 < f.quantidade && estoque.some(e => e.produtoId === f.produtoId && !depositos.includes(e.setorId));
    if (externo) limites.set(`${f.pedidoId}:${f.produtoId}`, usar);
    return externo;
  });
  const externosIds = new Set(externos.map(f => `${f.pedidoId}:${f.produtoId}`));
  return { estoque: local, externos, pedidos: pedidos.map(p => ({ ...p, itens: p.itens.map(i => {
    if (!externosIds.has(`${p.id}:${i.produtoId}`)) return i;
    const pedido = p.itens.filter(x => x.produtoId === i.produtoId).reduce((s, x) => s + x.quantidade, 0);
    const coletado = coletas.filter(c => c.pedidoId === p.id && c.produtoId === i.produtoId).reduce((s, c) => s + c.quantidade, 0);
    const permitido = limites.get(`${p.id}:${i.produtoId}`) ?? 0;
    return { ...i, quantidade: pedido > 0 ? i.quantidade * Math.min(pedido, coletado + permitido) / pedido : 0 };
  }) })) };
}
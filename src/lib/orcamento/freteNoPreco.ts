/** Parte do preço dos itens que corresponde a frete, pelo percentual definido no grupo de cada produto. */
export interface ItemFreteNoPreco {
  grupoId?: string | null;
  quantidade: number;
  preco: number;
}

export function calcularFreteNoPreco(
  itens: ItemFreteNoPreco[],
  percentualPorGrupo: Map<string, number>,
): { valor: number; percentualDoTotal: number } {
  let valor = 0;
  let total = 0;
  for (const item of itens) {
    const subtotal = (Number(item.quantidade) || 0) * (Number(item.preco) || 0);
    total += subtotal;
    const pct = item.grupoId ? Number(percentualPorGrupo.get(item.grupoId)) || 0 : 0;
    valor += subtotal * Math.min(100, Math.max(0, pct)) / 100;
  }
  valor = Math.round(valor * 100) / 100;
  return { valor, percentualDoTotal: total > 0 ? (valor / total) * 100 : 0 };
}

/** Frete CIF só fecha quando o frete embutido no preço cobre pedágios + custo do veículo pela fórmula do cadastro. */
export function avaliarFreteCif(freteNoPreco: number, pedagios: number, custoVeiculo: number) {
  const minimo = Math.round(((Number(pedagios) || 0) + (Number(custoVeiculo) || 0)) * 100) / 100;
  const falta = Math.max(0, Math.round((minimo - (Number(freteNoPreco) || 0)) * 100) / 100);
  return { minimo, falta, cobre: falta === 0 };
}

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

/** Lê um valor em reais digitado pelo vendedor ("1.250,50", "1250.5"); inválido ou negativo vira zero. */
export function lerValorFrete(texto: string | number | null | undefined): number {
  if (typeof texto === "number") return Number.isFinite(texto) && texto > 0 ? Math.round(texto * 100) / 100 : 0;
  const limpo = String(texto ?? "").replace(/[^\d.,]/g, "");
  if (!limpo) return 0;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const valor = Number(normalizado);
  return Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) / 100 : 0;
}

/**
 * Frete CIF só fecha quando o frete embutido no preço, somado ao frete que o vendedor cobra à parte,
 * cobre pedágios + custo do veículo pela fórmula do cadastro.
 */
export function avaliarFreteCif(freteNoPreco: number, pedagios: number, custoVeiculo: number, freteCobrado = 0) {
  const minimo = Math.round(((Number(pedagios) || 0) + (Number(custoVeiculo) || 0)) * 100) / 100;
  const receita = (Number(freteNoPreco) || 0) + (Number(freteCobrado) || 0);
  const falta = Math.max(0, Math.round((minimo - receita) * 100) / 100);
  // Frete no preço + frete cobrado menos o custo do frete: positivo sobra, negativo falta
  const saldo = Math.round((receita - minimo) * 100) / 100;
  return { minimo, falta, saldo, cobre: falta === 0 };
}

/** Frete sugerido para cobrar do cliente no CIF: o que falta do frete no preço para cobrir o custo do frete. */
export function freteCifSugerido(freteNoPreco: number, custoFrete: number): number {
  return Math.max(0, Math.round(((Number(custoFrete) || 0) - (Number(freteNoPreco) || 0)) * 100) / 100);
}

/**
 * Botão do orçamento no frete CIF: enquanto o custo do frete não foi calculado para o pedido
 * exatamente como está, o botão é "Calcular custo do frete"; qualquer alteração volta a ele.
 */
export function etapaFreteCif(dados: {
  tipoFrete: "cif" | "fob" | null;
  temItens: boolean;
  assinaturaPedido: string;
  assinaturaCalculada: string | null;
  custoCalculado: boolean;
}): "livre" | "calcular" | "calculado" {
  if (dados.tipoFrete !== "cif" || !dados.temItens) return "livre";
  return dados.custoCalculado && dados.assinaturaCalculada === dados.assinaturaPedido ? "calculado" : "calcular";
}

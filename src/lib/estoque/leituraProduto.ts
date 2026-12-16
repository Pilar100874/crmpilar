/** Reading a product's QR or barcode before picking it: which codes count as the product. Pure; the database checks the same codes. */
export interface ProdutoLegivel { id: string; codigo?: string | null; sku_secundario?: string | null; ean_13?: string | null; ean_14_1?: string | null; ean_14_2?: string | null; gtin?: string | null }

const limpar = (texto?: string | null) => (texto ?? "").trim().toLowerCase();
/** Every code printed on the product or its packages that identifies it. */
export const codigosDoProduto = (p: ProdutoLegivel) => [...new Set([p.codigo, p.sku_secundario, p.ean_13, p.ean_14_1, p.ean_14_2, p.gtin].map(limpar).filter(Boolean))];
/** Whether the text read is one of the product's codes, or carries the product's id as a QR link does. */
export function leituraConfere(lido: string, produto: { id: string; codigos: string[] }) {
  const texto = limpar(lido);
  return !!texto && (texto.includes(produto.id.toLowerCase()) || produto.codigos.includes(texto));
}
/** The products of a stop the text read belongs to; several orders can ask the same product. */
export function produtosLidos<T extends { id: string; codigos: string[] }>(lido: string, produtos: T[]): T[] {
  return produtos.filter(p => leituraConfere(lido, p));
}

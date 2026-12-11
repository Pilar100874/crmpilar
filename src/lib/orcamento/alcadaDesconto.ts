/** Alçada de desconto do vendedor: quanto ele pode baixar o preço de tabela sem pedir aprovação. */
const TOLERANCIA = 0.004;
const duasCasas = (n: number) => Math.round(n * 100) / 100;

/** Desconto (%) do preço praticado sobre o preço de tabela; 0 sem tabela ou quando o preço é maior. */
export function descontoPercentual(precoTabela: number, preco: number): number {
  if (!(precoTabela > 0) || !(preco >= 0) || preco >= precoTabela) return 0;
  return duasCasas(((precoTabela - preco) / precoTabela) * 100);
}

/** Menor preço que o vendedor pode praticar sem aprovação. */
export function precoMinimoDaAlcada(precoTabela: number, descontoMaximo: number): number {
  const max = Math.min(100, Math.max(0, Number(descontoMaximo) || 0));
  return duasCasas(Math.max(0, precoTabela) * (1 - max / 100));
}

/** Sem preço de tabela não há como medir desconto, então o item nunca fica fora da alçada. */
export function foraDaAlcada(precoTabela: number, preco: number, descontoMaximo: number): boolean {
  if (!(precoTabela > 0)) return false;
  return preco < precoMinimoDaAlcada(precoTabela, descontoMaximo) - TOLERANCIA;
}

/** Lê o percentual digitado ("7,5" ou "7.5"); `null` quando não é um valor de 0 a 100. */
export function lerPercentualDesconto(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null;
  const limpo = String(texto).trim().replace("%", "").replace(",", ".");
  if (limpo === "") return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/** Lê um preço digitado em reais ("1.234,56", "1234.56"); `null` quando inválido ou negativo. */
export function lerPrecoDigitado(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null;
  let limpo = String(texto).trim().replace(/[R$\s]/g, "");
  if (limpo === "") return null;
  if (limpo.includes(",")) limpo = limpo.replace(/\./g, "").replace(",", ".");
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? duasCasas(n) : null;
}

/** Preço com que o item entra no carrinho: o de tabela; sem tabela, o valor provisório de sempre. */
export const PRECO_SEM_TABELA = 10;
export const precoInicialDoItem = (precoTabela: number) => (precoTabela > 0 ? precoTabela : PRECO_SEM_TABELA);

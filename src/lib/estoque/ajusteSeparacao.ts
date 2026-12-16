/** Picking a quantity different from the ordered one: what is allowed and what it does to the order. Pure. */

/** Units sold by weight or measure; only these may be picked above the order (the database keeps the same list). */
export const UNIDADES_MEDIDA = ["kg", "g", "gr", "t", "ton", "tn", "m", "mt", "mts", "m2", "m²", "m3", "m³", "l", "lt", "ml", "cm", "mm", "km"];
export const unidadePorMedida = (unidade?: string | null) => UNIDADES_MEDIDA.includes((unidade ?? "").trim().toLowerCase());

const EPS = 1e-6;
const arredondar = (v: number) => Math.round(v * 1000) / 1000;
const numero = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const com = (v: number, unidade?: string | null) => `${numero(v)}${unidade ? ` ${unidade}` : ""}`;

export interface EntradaColeta {
  /** What the order asks of the product today. */
  pedida: number;
  /** What the order still needs of it (asked minus already picked). */
  falta: number;
  /** What the address holds of the product, as far as the system knows. */
  noEndereco: number;
  /** What the operator says he took here. */
  digitada: number;
  unidade?: string | null;
  /** The operator closes the item with what was picked instead of fetching the rest elsewhere. */
  fechar?: boolean;
}
export interface AvaliacaoColeta {
  /** nada: took nothing here; igual: exactly what was missing; menos/mais: below or above it. */
  situacao: "nada" | "igual" | "menos" | "mais";
  /** Why the pick cannot be confirmed as typed. */
  erro?: string;
  /** What the order still needs after this pick (zero when the item is closed). */
  resta: number;
  /** The order's new quantity when this pick changes it. */
  pedidoDepois?: number;
}

/** Judges one pick: less is always allowed, more only for products sold by weight or measure and never beyond the address. */
export function avaliarColeta(e: EntradaColeta): AvaliacaoColeta {
  const q = e.digitada;
  if (!Number.isFinite(q) || q < 0) return { situacao: "nada", erro: "Digite a quantidade que você pegou.", resta: e.falta };
  if (q <= EPS) return { situacao: "nada", resta: e.falta };
  if (q > e.noEndereco + EPS) return { situacao: q > e.falta ? "mais" : "menos", erro: `Este endereço só tem ${com(e.noEndereco, e.unidade)}.`, resta: e.falta };
  const coletada = arredondar(e.pedida - e.falta);
  if (q > e.falta + EPS) {
    if (!unidadePorMedida(e.unidade)) return { situacao: "mais", erro: `Este pedido só precisa de ${com(e.falta, e.unidade)}.`, resta: e.falta };
    return { situacao: "mais", resta: 0, pedidoDepois: arredondar(coletada + q) };
  }
  if (q < e.falta - EPS) return e.fechar ? { situacao: "menos", resta: 0, pedidoDepois: arredondar(coletada + q) } : { situacao: "menos", resta: arredondar(e.falta - q) };
  return { situacao: "igual", resta: 0 };
}

/** "Pedido original: 200 kg · separado: 180 kg" for an order item whose quantity picking changed; empty when untouched. */
export function descreverAjuste(original: number | null | undefined, atual: number, unidade?: string | null): string {
  if (original == null || Math.abs(Number(original) - atual) <= EPS) return "";
  return `Pedido original: ${com(Number(original), unidade)} · separado: ${com(atual, unidade)}`;
}

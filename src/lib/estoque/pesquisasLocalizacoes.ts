export type TipoPesquisaLocalizacoes = "endereco" | "produto" | "leitura" | "contagem" | "picking";

/** Only the incoming search survives; null clears every search. */
export function pesquisasParaLimpar(proxima: TipoPesquisaLocalizacoes | null) {
  return (["endereco", "produto", "leitura", "contagem", "picking"] as const).filter(tipo => tipo !== proxima);
}
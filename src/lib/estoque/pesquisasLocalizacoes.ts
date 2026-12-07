export type TipoPesquisaLocalizacoes = "endereco" | "produto" | "leitura" | "contagem";

/** Only the incoming search survives; null clears every search. */
export function pesquisasParaLimpar(proxima: TipoPesquisaLocalizacoes | null) {
  return (["endereco", "produto", "leitura", "contagem"] as const).filter(tipo => tipo !== proxima);
}
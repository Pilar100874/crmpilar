/**
 * Valor fixo de pedágio: usado no cálculo do frete só quando nenhum provedor de pedágio está ativo.
 * Fica na mesma tabela dos provedores (provider = "valor_fixo", sempre com ativo = false para não
 * disputar o provedor ativo); a consulta `pedagio_valor_fixo_vigente` aplica a mesma regra no banco.
 */
export const PROVIDER_VALOR_FIXO = "valor_fixo";

export interface ConfigPedagioLinha {
  provider: string;
  ativo: boolean | null;
  configuracoes?: unknown;
}

/** Lê "1.234,56", "1234.56" ou número; null quando vazio, negativo ou inválido. */
export function lerValorFixoDigitado(texto: string | number | null | undefined): number | null {
  if (typeof texto === "number") return Number.isFinite(texto) && texto >= 0 ? texto : null;
  const limpo = String(texto ?? "").trim().replace(/[R$\s]/g, "");
  if (!limpo) return null;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  if (!/^\d+(\.\d+)?$/.test(normalizado)) return null;
  return Number(normalizado);
}

export function lerConfigValorFixo(configuracoes: unknown): { usar: boolean; valor: number | null } {
  const c = (configuracoes && typeof configuracoes === "object" ? configuracoes : {}) as Record<string, unknown>;
  const valor = typeof c.valor === "number" || typeof c.valor === "string" ? lerValorFixoDigitado(c.valor as number | string) : null;
  return { usar: c.usar === true, valor };
}

/** Valor fixo em uso agora, ou null quando há provedor ativo, o uso está desligado ou não há valor. */
export function valorFixoVigente(linhas: ConfigPedagioLinha[]): number | null {
  if (linhas.some((l) => l.provider !== PROVIDER_VALOR_FIXO && l.ativo === true)) return null;
  const linha = linhas.find((l) => l.provider === PROVIDER_VALOR_FIXO);
  if (!linha) return null;
  const { usar, valor } = lerConfigValorFixo(linha.configuracoes);
  return usar ? valor : null;
}

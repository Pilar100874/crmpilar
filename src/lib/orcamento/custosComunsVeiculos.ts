export const CAMPOS_CUSTOS_COMUNS = [
  { chave: "horas_mensais", rotulo: "Horas de trabalho (h/mês)", minimo: 1, passo: "1", padrao: 220 },
  { chave: "valor_ajudante", rotulo: "Diária por ajudante (R$)", minimo: 0, passo: "0.01", padrao: 0 },
  { chave: "valor_refeicao", rotulo: "Refeição por pessoa (R$)", minimo: 0, passo: "0.01", padrao: 0 },
  { chave: "jornada_base_dia", rotulo: "Jornada normal (h/dia)", minimo: 0.5, passo: "0.5", padrao: 8 },
  { chave: "adic_hora_extra_perc", rotulo: "Adicional de hora extra (%)", minimo: 0, passo: "1", padrao: 50 },
] as const;
export type CampoCustoComum = typeof CAMPOS_CUSTOS_COMUNS[number]["chave"];
export type CustosComunsVeiculos = Record<CampoCustoComum, number>;
export type RascunhoCustosComuns = Record<CampoCustoComum, string>;

export function rascunhoCustosComuns(linhas: Partial<CustosComunsVeiculos>[]): RascunhoCustosComuns {
  return Object.fromEntries(CAMPOS_CUSTOS_COMUNS.map(c => {
    const valores = [...new Set(linhas.map(l => l[c.chave]))];
    return [c.chave, !linhas.length ? String(c.padrao) : valores.length === 1 && valores[0] != null ? String(valores[0]) : ""];
  })) as RascunhoCustosComuns;
}

export function lerCustosComuns(rascunho: RascunhoCustosComuns): CustosComunsVeiculos | null {
  const entradas = CAMPOS_CUSTOS_COMUNS.map(c => [c.chave, Number(rascunho[c.chave].replace(",", "."))] as const);
  if (CAMPOS_CUSTOS_COMUNS.some((c, i) => !rascunho[c.chave].trim() || !Number.isFinite(entradas[i][1]) || entradas[i][1] < c.minimo)) return null;
  return Object.fromEntries(entradas) as CustosComunsVeiculos;
}

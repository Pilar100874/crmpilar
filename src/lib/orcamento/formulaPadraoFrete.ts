/**
 * Fórmula padrão do frete editável por empresa.
 * A versão da empresa é uma linha marcada como padrão na biblioteca de fórmulas; os custos de veículo
 * sem fórmula própria guardam uma cópia dela, e por isso o orçamento continua lendo só o custo.
 */
export const ID_FORMULA_PADRAO_FRETE = "default_frete_completo";

interface FormulaComId { id: string }

/** Fórmula que o custo usa na tela: sem cópia, ou com a cópia da padrão da empresa, é a padrão. */
export function idFormulaDoCusto(gravada: FormulaComId | null | undefined, padraoSalva: FormulaComId | null): string {
  if (!gravada || gravada.id === ID_FORMULA_PADRAO_FRETE || gravada.id === padraoSalva?.id) return ID_FORMULA_PADRAO_FRETE;
  return gravada.id;
}

/** O que gravar no custo: a fórmula própria escolhida; na padrão, a versão da empresa (ou nada, se nunca foi editada). */
export function formulaParaGravarNoCusto<T extends FormulaComId>(
  escolhida: T | null | undefined,
  padraoSalva: T | null,
): T | null {
  if (idFormulaDoCusto(escolhida, padraoSalva) === ID_FORMULA_PADRAO_FRETE) return padraoSalva;
  return escolhida ?? null;
}

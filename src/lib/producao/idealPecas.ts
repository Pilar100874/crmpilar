/** Quantidade ideal de uma peça de manutenção em uma máquina. */
export interface IdealMaquina { maquina: string; unidadeId: string | null; quantidade: number }

export interface SomaIdeal {
  /** Soma do ideal de todas as máquinas. */
  total: number;
  /** Soma do ideal das máquinas de cada unidade da empresa. */
  porUnidade: Record<string, number>;
  /** Ideal de máquinas sem unidade: entra no total, mas não em nenhuma filial. */
  semUnidade: number;
}

const arredondar = (n: number) => Math.round(n * 10000) / 10000;

/**
 * Soma o ideal por máquina de uma peça. É apenas uma sugestão para o usuário
 * analisar: o estoque mínimo é sempre o valor que ele definir e salvar.
 */
export function somarIdealPecas(itens: IdealMaquina[]): SomaIdeal {
  const soma: SomaIdeal = { total: 0, porUnidade: {}, semUnidade: 0 };
  for (const i of itens) {
    const q = Number(i.quantidade);
    if (!Number.isFinite(q) || q <= 0) continue;
    soma.total += q;
    if (i.unidadeId) soma.porUnidade[i.unidadeId] = (soma.porUnidade[i.unidadeId] || 0) + q;
    else soma.semUnidade += q;
  }
  soma.total = arredondar(soma.total);
  soma.semUnidade = arredondar(soma.semUnidade);
  for (const k of Object.keys(soma.porUnidade)) soma.porUnidade[k] = arredondar(soma.porUnidade[k]);
  return soma;
}

export interface ClassificacaoProduto {
  peca_manutencao: boolean;
  comercializavel: boolean;
  materia_prima: boolean;
  produzido: boolean;
}

/** Peças de manutenção não são produtos de venda, consumo ou fabricação. */
export function normalizarClassificacaoProduto<T extends ClassificacaoProduto>(produto: T): T {
  return produto.peca_manutencao
    ? { ...produto, comercializavel: false, materia_prima: false, produzido: false }
    : produto;
}
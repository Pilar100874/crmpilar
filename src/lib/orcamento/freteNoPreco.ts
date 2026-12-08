/** Parte do preço dos itens que corresponde a frete, pelo percentual definido no grupo de cada produto. */
export interface ItemFreteNoPreco {
  grupoId?: string | null;
  quantidade: number;
  preco: number;
}

export function calcularFreteNoPreco(
  itens: ItemFreteNoPreco[],
  percentualPorGrupo: Map<string, number>,
): { valor: number; percentualDoTotal: number } {
  let valor = 0;
  let total = 0;
  for (const item of itens) {
    const subtotal = (Number(item.quantidade) || 0) * (Number(item.preco) || 0);
    total += subtotal;
    const pct = item.grupoId ? Number(percentualPorGrupo.get(item.grupoId)) || 0 : 0;
    valor += subtotal * Math.min(100, Math.max(0, pct)) / 100;
  }
  valor = Math.round(valor * 100) / 100;
  return { valor, percentualDoTotal: total > 0 ? (valor / total) * 100 : 0 };
}

export interface CustoDiaVeiculoConfig {
  manutencaoMensal: number;
  extrasMensais: number;
  salarioMotorista: number;
  valorAjudanteDia: number;
  jornadaBaseDia: number;
  horasMensais: number;
}

/**
 * Custo do veículo referente a um dia: custos fixos e motorista rateados pela jornada do dia,
 * mais a diária de cada ajudante quando a entrega usa ajudante.
 */
export function custoVeiculoDia(config: CustoDiaVeiculoConfig, numAjudantes: number) {
  const horasMensais = Number(config.horasMensais) > 0 ? Number(config.horasMensais) : 220;
  const jornada = Number(config.jornadaBaseDia) > 0 ? Number(config.jornadaBaseDia) : 8;
  const mensal = (Number(config.manutencaoMensal) || 0) + (Number(config.extrasMensais) || 0) + (Number(config.salarioMotorista) || 0);
  const veiculo = Math.round((mensal / horasMensais) * jornada * 100) / 100;
  const ajudantes = Math.round((Number(config.valorAjudanteDia) || 0) * Math.max(0, Math.round(Number(numAjudantes) || 0)) * 100) / 100;
  return { veiculo, ajudantes, total: Math.round((veiculo + ajudantes) * 100) / 100 };
}

/** Frete CIF só fecha quando o frete embutido no preço cobre pedágios + custo do veículo no dia. */
export function avaliarFreteCif(freteNoPreco: number, pedagios: number, custoDia: number) {
  const minimo = Math.round(((Number(pedagios) || 0) + (Number(custoDia) || 0)) * 100) / 100;
  const falta = Math.max(0, Math.round((minimo - (Number(freteNoPreco) || 0)) * 100) / 100);
  return { minimo, falta, cobre: falta === 0 };
}

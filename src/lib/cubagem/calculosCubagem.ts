export type FormatoGeometrico = "retangular" | "cilindrico";
export type TipoAgrupamento = "individual" | "caixa" | "palete";
export type NumeroInformado = string | number | null | undefined;

export interface DadosCubagemProduto {
  formato_geometrico?: string;
  comprimento?: NumeroInformado;
  largura?: NumeroInformado;
  altura?: NumeroInformado;
  diametro?: NumeroInformado;
  peso_unitario?: NumeroInformado;
  tipo_agrupamento?: string;
  quantidade_por_agrupamento?: NumeroInformado;
  embalagem_comprimento?: NumeroInformado;
  embalagem_largura?: NumeroInformado;
  embalagem_altura?: NumeroInformado;
  embalagem_peso?: NumeroInformado;
  permite_empilhamento_acima?: boolean;
  sem_limite_peso_empilhamento?: boolean;
  peso_maximo_empilhamento_kg?: NumeroInformado;
  /** false = manter lado para cima (altura fixa na vertical); true = permite armazenar/carregar em qualquer ângulo. */
  permite_girar_qualquer_angulo?: boolean;
}

export interface DadosCubagemVeiculo {
  comprimento_interno_cm?: NumeroInformado;
  largura_interna_cm?: NumeroInformado;
  altura_interna_cm?: NumeroInformado;
  capacidade_peso_kg?: NumeroInformado;
  tara_kg?: NumeroInformado;
  peso_bruto_maximo_kg?: NumeroInformado;
}

export interface FalhaCubagem {
  campo: string;
  mensagem: string;
}

export function numeroPositivo(valor: NumeroInformado): number | null {
  if (valor === null || valor === undefined || String(valor).trim() === "") return null;
  const numero = Number(String(valor).replace(",", "."));
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

function numeroNaoNegativo(valor: NumeroInformado): number | null {
  if (valor === null || valor === undefined || String(valor).trim() === "") return null;
  const numero = Number(String(valor).replace(",", "."));
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function preenchido(valor: NumeroInformado): boolean {
  return valor !== null && valor !== undefined && String(valor).trim() !== "";
}

export function volumeRetangularM3(comprimento: NumeroInformado, largura: NumeroInformado, altura: NumeroInformado): number | null {
  const c = numeroPositivo(comprimento);
  const l = numeroPositivo(largura);
  const a = numeroPositivo(altura);
  if (c === null || l === null || a === null) return null;
  return (c * l * a) / 1_000_000;
}

export function volumeCilindroM3(diametro: NumeroInformado, altura: NumeroInformado): number | null {
  const d = numeroPositivo(diametro);
  const a = numeroPositivo(altura);
  if (d === null || a === null) return null;
  return (Math.PI * (d / 2) ** 2 * a) / 1_000_000;
}

export function volumeProdutoM3(dados: DadosCubagemProduto): number | null {
  return dados.formato_geometrico === "cilindrico"
    ? volumeCilindroM3(dados.diametro, dados.altura)
    : volumeRetangularM3(dados.comprimento, dados.largura, dados.altura);
}

export function volumeEmbalagemM3(dados: DadosCubagemProduto): number | null {
  return volumeRetangularM3(dados.embalagem_comprimento, dados.embalagem_largura, dados.embalagem_altura);
}

export function resumoCubagemProduto(dados: DadosCubagemProduto) {
  const agrupado = dados.tipo_agrupamento === "caixa" || dados.tipo_agrupamento === "palete";
  const quantidade = agrupado ? numeroPositivo(dados.quantidade_por_agrupamento) ?? 1 : 1;
  const volumeItemM3 = volumeProdutoM3(dados);
  const volumeSeparacaoM3 = agrupado ? volumeEmbalagemM3(dados) : volumeItemM3;
  const cubagemPorItemM3 = agrupado && volumeSeparacaoM3 !== null
    ? volumeSeparacaoM3 / quantidade
    : volumeSeparacaoM3;
  const pesoUnitarioKg = numeroPositivo(dados.peso_unitario);
  const pesoEmbalagemKg = numeroPositivo(dados.embalagem_peso);
  const pesoSeparacaoKg = agrupado
    ? pesoEmbalagemKg ?? (pesoUnitarioKg !== null ? pesoUnitarioKg * quantidade : null)
    : pesoUnitarioKg;

  return {
    agrupado,
    quantidade,
    volumeItemM3,
    volumeSeparacaoM3,
    cubagemPorItemM3,
    pesoSeparacaoKg,
  };
}

type CampoNumericoProduto =
  | "comprimento"
  | "largura"
  | "altura"
  | "diametro"
  | "peso_unitario"
  | "quantidade_por_agrupamento"
  | "embalagem_comprimento"
  | "embalagem_largura"
  | "embalagem_altura"
  | "embalagem_peso"
  | "peso_maximo_empilhamento_kg";

function validarPositivo(dados: DadosCubagemProduto, campo: CampoNumericoProduto, titulo: string): FalhaCubagem | null {
  const valor = dados[campo];
  if (preenchido(valor) && numeroPositivo(valor) === null) {
    return { campo, mensagem: `${titulo} deve ser maior que zero.` };
  }
  return null;
}

export function validarCubagemProduto(dados: DadosCubagemProduto): FalhaCubagem | null {
  const agrupado = dados.tipo_agrupamento === "caixa" || dados.tipo_agrupamento === "palete";
  // Medidas e peso são obrigatórios: sem eles o produto não entra no orçamento nem no planejamento de carga
  const pesoPelaEmbalagem = agrupado && numeroPositivo(dados.embalagem_peso) !== null;
  if (!preenchido(dados.peso_unitario) && !pesoPelaEmbalagem) return { campo: "peso_unitario", mensagem: "Informe o peso unitário (kg) do produto." };
  const pesoInvalido = validarPositivo(dados, "peso_unitario", "O peso unitário");
  if (pesoInvalido) return pesoInvalido;

  if (dados.permite_empilhamento_acima && !dados.sem_limite_peso_empilhamento) {
    if (!preenchido(dados.peso_maximo_empilhamento_kg)) {
      return { campo: "peso_maximo_empilhamento_kg", mensagem: "Informe o peso máximo suportado em cima (kg) ou selecione Sem limite." };
    }
    const pesoEmpInvalido = validarPositivo(dados, "peso_maximo_empilhamento_kg", "O peso máximo suportado em cima");
    if (pesoEmpInvalido) return pesoEmpInvalido;
  }

  if (agrupado) {
    const quantidade = Number(dados.quantidade_por_agrupamento);
    if (!Number.isInteger(quantidade) || quantidade < 1) {
      return { campo: "quantidade_por_agrupamento", mensagem: "Informe uma quantidade inteira de itens por volume, igual ou maior que 1." };
    }
    const campos: [CampoNumericoProduto, string][] = [
      ["embalagem_comprimento", "Comprimento da caixa/palete"],
      ["embalagem_largura", "Largura da caixa/palete"],
      ["embalagem_altura", "Altura da caixa/palete"],
    ];
    for (const [campo, titulo] of campos) {
      if (!preenchido(dados[campo])) return { campo, mensagem: `${titulo} é obrigatório para a separação consolidada.` };
      const invalido = validarPositivo(dados, campo, titulo);
      if (invalido) return invalido;
    }
    return validarPositivo(dados, "embalagem_peso", "O peso bruto da caixa/palete");
  }

  const campos: [CampoNumericoProduto, string][] = dados.formato_geometrico === "cilindrico"
    ? [["diametro", "Diâmetro"], ["altura", "Altura"]]
    : [["comprimento", "Comprimento"], ["largura", "Largura"], ["altura", "Altura"]];
  for (const [campo, titulo] of campos) {
    if (!preenchido(dados[campo])) return { campo, mensagem: `Informe ${titulo.toLowerCase()} (cm): a cubagem do produto é obrigatória.` };
    const invalido = validarPositivo(dados, campo, titulo);
    if (invalido) return invalido;
  }
  return null;
}

/** Produto com medidas e peso suficientes para cubagem: só esses aparecem para venda no orçamento. */
export function cubagemProdutoCompleta(dados: DadosCubagemProduto): boolean {
  const resumo = resumoCubagemProduto(dados);
  return resumo.volumeSeparacaoM3 !== null && resumo.pesoSeparacaoKg !== null;
}

export function volumeVeiculoM3(dados: DadosCubagemVeiculo): number | null {
  return volumeRetangularM3(dados.comprimento_interno_cm, dados.largura_interna_cm, dados.altura_interna_cm);
}

/** Veículo com as três medidas internas preenchidas: só esses entram nos cálculos de carga. */
export function cubagemVeiculoCompleta(dados: DadosCubagemVeiculo): boolean {
  return volumeVeiculoM3(dados) !== null;
}

export function capacidadeEfetivaPesoKg(dados: DadosCubagemVeiculo): number | null {
  const capacidade = numeroNaoNegativo(dados.capacidade_peso_kg);
  const tara = numeroNaoNegativo(dados.tara_kg);
  const pbt = numeroNaoNegativo(dados.peso_bruto_maximo_kg);
  const peloPbt = tara !== null && pbt !== null ? Math.max(0, pbt - tara) : null;
  if (capacidade === null) return peloPbt;
  if (peloPbt === null) return capacidade;
  return Math.min(capacidade, peloPbt);
}

export function validarCubagemVeiculo(dados: DadosCubagemVeiculo): string | null {
  const campos = ["comprimento_interno_cm", "largura_interna_cm", "altura_interna_cm"] as const;
  for (const campo of campos) {
    if (numeroPositivo(dados[campo]) === null) return "Informe comprimento, largura e altura internos com valores maiores que zero.";
  }
  for (const campo of ["capacidade_peso_kg", "tara_kg", "peso_bruto_maximo_kg"] as const) {
    if (preenchido(dados[campo]) && numeroNaoNegativo(dados[campo]) === null) return "Os campos de peso devem ter valores válidos iguais ou maiores que zero.";
  }
  return null;
}

export function formatarCubagem(volume: number | null): string {
  if (volume === null) return "—";
  return `${volume.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 6 })} m³`;
}

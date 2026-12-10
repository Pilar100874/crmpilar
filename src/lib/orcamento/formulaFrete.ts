import { calculateFreteCost, type VeiculoConfig, type ViagemInput } from "@/hooks/useFreteCalculation";

export interface TokenFormulaFrete {
  tipo: "variavel" | "operador" | "parentese" | "numero";
  valor: string;
}

/** Condição por tempo: quando a viagem passa de `horas`, os itens de custo são somados ao resultado da fórmula. */
export interface CondicaoTempoFrete {
  horas: number;
  itens: string[];
  /** Valor total de pernoite desta condição; ausente apenas em fórmulas antigas. */
  valorPernoite?: number;
}

export interface FormulaFreteGravada {
  tokens: TokenFormulaFrete[];
  condicoes?: CondicaoTempoFrete[] | null;
}

/** Itens de custo que uma condição por tempo pode somar. */
export const ITENS_CONDICAO_TEMPO = [
  { id: "custoPernoite", nome: "Pernoite" },
  { id: "custoRefeicao", nome: "Refeição" },
  { id: "custoAjudantes", nome: "Ajudantes" },
  { id: "custoHorasExtras", nome: "Horas extras" },
  { id: "custoHorasNormais", nome: "Horas normais" },
  { id: "custoFixosViagem", nome: "Custos fixos" },
  { id: "custoCombustivel", nome: "Combustível" },
] as const;

/** Condição da fórmula padrão do sistema: pernoite só em viagem acima de 12 horas. */
export const CONDICOES_PADRAO_FRETE: CondicaoTempoFrete[] = [{ horas: 12, itens: ["custoPernoite"], valorPernoite: 0 }];

/** O editor atual oferece somente pernoite com valor próprio; não altera fórmulas salvas até salvar. */
export function condicoesPernoiteParaEditar(condicoes: CondicaoTempoFrete[] | null | undefined): CondicaoTempoFrete[] {
  return normalizarCondicoesTempo(condicoes)
    .filter(c => c.itens.includes("custoPernoite"))
    .map(c => ({ horas: c.horas, itens: ["custoPernoite"], valorPernoite: c.valorPernoite ?? 0 }));
}

/** Mantém só condições utilizáveis (horas maiores que zero e ao menos um item conhecido), da menor para a maior. */
export function normalizarCondicoesTempo(condicoes: CondicaoTempoFrete[] | null | undefined): CondicaoTempoFrete[] {
  const conhecidos = new Set<string>(ITENS_CONDICAO_TEMPO.map(i => i.id));
  return (Array.isArray(condicoes) ? condicoes : [])
    .map(c => ({ horas: Number(c?.horas), itens: [...new Set((c?.itens ?? []).filter(i => conhecidos.has(i)))],
      ...(c.valorPernoite === undefined ? {} : { valorPernoite: Number(c.valorPernoite) }) }))
    .filter(c => Number.isFinite(c.horas) && c.horas > 0 && c.itens.length > 0)
    .sort((a, b) => a.horas - b.horas);
}

/** Motivo que impede salvar as condições, ou null quando estão completas. */
export function erroCondicoesTempo(condicoes: CondicaoTempoFrete[]): string | null {
  for (const c of condicoes) {
    if (!(Number(c.horas) > 0)) return "Informe a partir de quantas horas de viagem cada condição vale.";
    if (!c.itens.length) return "Escolha ao menos um item de custo em cada condição.";
    if (c.valorPernoite !== undefined && (!Number.isFinite(c.valorPernoite) || c.valorPernoite < 0)) return "Informe um valor de pernoite igual ou maior que zero.";
  }
  return null;
}

/** Soma os itens das condições cujo tempo foi ultrapassado (a viagem precisa passar das horas, não igualar). */
export function avaliarCondicoesTempo(condicoes: CondicaoTempoFrete[] | null | undefined, variaveis: Record<string, number>) {
  const aplicadas = normalizarCondicoesTempo(condicoes)
    .filter(c => (Number(variaveis.tempoViagem) || 0) > c.horas)
    .map(c => ({ ...c, valor: c.valorPernoite === undefined
      ? c.itens.reduce((s, i) => s + (Number(variaveis[i]) || 0), 0)
      : Math.max(0, Number(c.valorPernoite) || 0) }));
  return { valor: aplicadas.reduce((s, c) => s + c.valor, 0), aplicadas };
}

/** Texto de uma condição: "Acima de 12 h de viagem: Pernoite". */
export function descreverCondicaoTempo(c: CondicaoTempoFrete): string {
  if (c.valorPernoite !== undefined) return `Acima de ${String(c.horas).replace(".", ",")} h de viagem: Pernoite (${c.valorPernoite.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })})`;
  const nomes = c.itens.map(i => ITENS_CONDICAO_TEMPO.find(x => x.id === i)?.nome ?? i).join(" + ");
  return `Acima de ${String(c.horas).replace(".", ",")} h de viagem: ${nomes}`;
}

/** Resultado da fórmula com as condições por tempo; null quando a fórmula é inválida. */
export function avaliarFormulaComCondicoes(formula: FormulaFreteGravada, variaveis: Record<string, number>) {
  // A pernoite só entra pela condição por tempo: fórmulas antigas que ainda a citam nos itens leem zero
  const base = avaliarFormulaFrete(formula.tokens, { ...variaveis, custoPernoite: 0 });
  if (base === null) return null;
  const condicoes = avaliarCondicoesTempo(formula.condicoes, variaveis);
  return { valor: base + condicoes.valor, aplicadas: condicoes.aplicadas };
}

/** Linha do cadastro de custo de veículo, como está gravada (a tela chama o consumo de "consumo médio"). */
export interface CustoVeiculoCadastro {
  custo_manutencao_mensal?: number | null;
  extras?: number | null;
  custo_funcionario_mensal?: number | null;
  valor_ajudante?: number | null;
  valor_refeicao?: number | null;
  pernoite?: number | null;
  consumo_medio?: number | null;
  consumo_cidade?: number | null;
  consumo_estrada?: number | null;
  adic_hora_extra_perc?: number | null;
  jornada_base_dia?: number | null;
  horas_mensais?: number | null;
}

const valor = (n: number | null | undefined) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : 0);

/**
 * Dados do custo de veículo usados no cálculo, iguais no orçamento e na simulação.
 * Valores em reais valem como estão cadastrados (zero continua zero); o consumo é o "consumo médio"
 * da tela de custos. Só jornada e horas mensais ganham o padrão quando vazias, por serem divisores.
 */
export function configDoCustoVeiculo(custo: CustoVeiculoCadastro, precoCombustivel: number): VeiculoConfig {
  return {
    manutencaoMensal: valor(custo.custo_manutencao_mensal),
    extrasMensais: valor(custo.extras),
    salarioMotorista: valor(custo.custo_funcionario_mensal),
    valorAjudanteDia: valor(custo.valor_ajudante),
    valorRefeicao: valor(custo.valor_refeicao),
    valorCombustivel: valor(precoCombustivel),
    mediaConsumo: valor(custo.consumo_medio) || valor(custo.consumo_cidade) || valor(custo.consumo_estrada),
    pernoite: valor(custo.pernoite),
    adicHoraExtraPerc: valor(custo.adic_hora_extra_perc),
    jornadaBaseDia: valor(custo.jornada_base_dia) || 8,
    horasMensais: valor(custo.horas_mensais) || 220,
  };
}

/** Valores das variáveis que a fórmula do custo do veículo pode usar (mesmos nomes do construtor de fórmulas). */
export function variaveisFormulaFrete(config: VeiculoConfig, viagem: ViagemInput): Record<string, number> {
  const r = calculateFreteCost(config, viagem);
  return {
    ...config,
    tempoViagem: viagem.tempoViagem,
    kmViagem: viagem.kmViagem,
    numAjudantes: viagem.numAjudantes,
    // O pedágio é somado à parte, depois da fórmula; fórmulas antigas que ainda o citam leem zero
    pedagioTotal: 0,
    idaVolta: viagem.consideraIdaVolta ? 2 : 1,
    kmTotal: r.kmTotal,
    custoFixoHora: r.detalhes.custoFixoHora,
    custoHoraMotorista: r.detalhes.custoHoraMotorista,
    horasNormais: r.detalhes.horasNormais,
    horasExtras: r.detalhes.horasExtras,
    fatorExtra: r.detalhes.fatorExtra,
    numFuncionarios: r.detalhes.numFuncionarios,
    refeicoesPorPessoa: r.detalhes.refeicoesPorPessoa,
    custoCombustivel: r.custoCombustivel,
    custoFixosViagem: r.custoFixosViagem,
    custoHorasNormais: r.custoHorasNormais,
    custoHorasExtras: r.custoHorasExtras,
    custoAjudantes: r.custoAjudantes,
    // Pernoite cheia (valor × pessoas): quando ela entra é decidido pela condição por tempo da fórmula
    custoPernoite: config.pernoite * r.detalhes.numFuncionarios,
    custoRefeicao: r.custoRefeicao,
  };
}

const PRECEDENCIA: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2 };

/** Calcula a fórmula (soma, subtração, multiplicação, divisão e parênteses); null quando ela é inválida. */
export function avaliarFormulaFrete(tokens: TokenFormulaFrete[], variaveis: Record<string, number>): number | null {
  const saida: (number | string)[] = [];
  const pilha: string[] = [];
  for (const t of tokens) {
    if (t.tipo === "variavel" || t.tipo === "numero") {
      const n = t.tipo === "variavel" ? variaveis[t.valor] : Number(String(t.valor).replace(",", "."));
      if (typeof n !== "number" || !Number.isFinite(n)) return null;
      saida.push(n);
    } else if (t.valor === "(") {
      pilha.push("(");
    } else if (t.valor === ")") {
      while (pilha.length && pilha[pilha.length - 1] !== "(") saida.push(pilha.pop()!);
      if (pilha.pop() !== "(") return null;
    } else if (t.valor in PRECEDENCIA) {
      while (pilha.length && pilha[pilha.length - 1] !== "(" && PRECEDENCIA[pilha[pilha.length - 1]] >= PRECEDENCIA[t.valor]) saida.push(pilha.pop()!);
      pilha.push(t.valor);
    } else return null;
  }
  while (pilha.length) {
    const op = pilha.pop()!;
    if (op === "(") return null;
    saida.push(op);
  }
  const nums: number[] = [];
  for (const item of saida) {
    if (typeof item === "number") { nums.push(item); continue; }
    const b = nums.pop(); const a = nums.pop();
    if (a === undefined || b === undefined) return null;
    nums.push(item === "+" ? a + b : item === "-" ? a - b : item === "*" ? a * b : a / b);
  }
  return nums.length === 1 && Number.isFinite(nums[0]) ? nums[0] : null;
}

/**
 * Custo do veículo pela fórmula do cadastro de custos, sem pedágio (somado à parte na regra do CIF).
 * Sem fórmula própria, ou com fórmula inválida, usa a fórmula padrão do frete completo.
 */
export function custoVeiculoPelaFormula(
  formula: FormulaFreteGravada | TokenFormulaFrete[] | null | undefined,
  config: VeiculoConfig,
  viagem: ViagemInput,
): { valor: number; formulaPropria: boolean; condicoesAplicadas: (CondicaoTempoFrete & { valor: number })[] } {
  const semPedagio = { ...viagem, pedagioTotal: 0 };
  const variaveis = variaveisFormulaFrete(config, semPedagio);
  const gravada: FormulaFreteGravada | null = Array.isArray(formula) ? { tokens: formula } : formula ?? null;
  const proprio = gravada?.tokens?.length ? avaliarFormulaComCondicoes(gravada, variaveis) : null;
  if (proprio) return { valor: Math.round(proprio.valor * 100) / 100, formulaPropria: true, condicoesAplicadas: proprio.aplicadas };
  const resultadoPadrao = calculateFreteCost(config, semPedagio);
  const padrao = resultadoPadrao.custoTotal - resultadoPadrao.custoPernoite;
  return { valor: Math.round(padrao * 100) / 100, formulaPropria: false, condicoesAplicadas: avaliarCondicoesTempo(CONDICOES_PADRAO_FRETE, variaveis).aplicadas };
}

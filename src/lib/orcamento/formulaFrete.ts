import { calculateFreteCost, type VeiculoConfig, type ViagemInput } from "@/hooks/useFreteCalculation";

export interface TokenFormulaFrete {
  tipo: "variavel" | "operador" | "parentese" | "numero";
  valor: string;
}

/** Valores das variáveis que a fórmula do custo do veículo pode usar (mesmos nomes do construtor de fórmulas). */
export function variaveisFormulaFrete(config: VeiculoConfig, viagem: ViagemInput): Record<string, number> {
  const r = calculateFreteCost(config, viagem);
  return {
    ...config,
    tempoViagem: viagem.tempoViagem,
    kmViagem: viagem.kmViagem,
    numAjudantes: viagem.numAjudantes,
    pedagioTotal: viagem.pedagioTotal,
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
    custoPernoite: r.custoPernoite,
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
  tokens: TokenFormulaFrete[] | null | undefined,
  config: VeiculoConfig,
  viagem: ViagemInput,
): { valor: number; formulaPropria: boolean } {
  const semPedagio = { ...viagem, pedagioTotal: 0 };
  const padrao = calculateFreteCost(config, semPedagio).custoTotal;
  const proprio = tokens?.length ? avaliarFormulaFrete(tokens, variaveisFormulaFrete(config, semPedagio)) : null;
  const valor = proprio ?? padrao;
  return { valor: Math.round(valor * 100) / 100, formulaPropria: proprio !== null };
}

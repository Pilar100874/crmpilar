import { describe, expect, it } from "vitest";
import { avaliarFormulaFrete, configDoCustoVeiculo, custoVeiculoPelaFormula, variaveisFormulaFrete } from "./formulaFrete";

const config = { manutencaoMensal: 1100, extrasMensais: 1100, salarioMotorista: 4400, valorAjudanteDia: 150, valorRefeicao: 30, valorCombustivel: 6, mediaConsumo: 3, pernoite: 100, adicHoraExtraPerc: 50, jornadaBaseDia: 8, horasMensais: 220 };
const viagem = { tempoViagem: 4, kmViagem: 60, consideraIdaVolta: true, numAjudantes: 0, pedagioTotal: 80 };
const v = (valor: string) => ({ tipo: "variavel" as const, valor });
const op = (valor: string) => ({ tipo: (valor === "(" || valor === ")" ? "parentese" : "operador") as "operador" | "parentese", valor });

describe("Custo do veículo pela fórmula do cadastro", () => {
  it("respeita precedência e parênteses", () => {
    expect(avaliarFormulaFrete([{ tipo: "numero", valor: "2" }, op("+"), { tipo: "numero", valor: "3" }, op("*"), { tipo: "numero", valor: "4" }], {})).toBe(14);
    expect(avaliarFormulaFrete([op("("), { tipo: "numero", valor: "2" }, op("+"), { tipo: "numero", valor: "3" }, op(")"), op("*"), { tipo: "numero", valor: "4" }], {})).toBe(20);
  });
  it("fórmula inválida não gera valor", () => {
    expect(avaliarFormulaFrete([v("naoExiste")], {})).toBeNull();
    expect(avaliarFormulaFrete([op("("), { tipo: "numero", valor: "2" }], {})).toBeNull();
  });
  it("sem fórmula própria usa o frete completo padrão, sem pedágio", () => {
    // combustível 240 + fixos 40 + horas 80 + refeição 30
    expect(custoVeiculoPelaFormula(null, config, viagem)).toEqual({ valor: 390, formulaPropria: false });
  });
  it("usa a fórmula do cadastro e nunca soma o pedágio duas vezes", () => {
    const formula = [v("custoCombustivel"), op("+"), v("custoAjudantes"), op("+"), v("pedagioTotal")];
    expect(custoVeiculoPelaFormula(formula, config, viagem)).toEqual({ valor: 240, formulaPropria: true });
  });
  it("considera os ajudantes informados na viagem", () => {
    const formula = [v("custoCombustivel"), op("+"), v("custoAjudantes")];
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, numAjudantes: 2 }).valor).toBe(540);
  });
  it("pedágio fica fora da fórmula: é somado à parte no orçamento e na simulação", () => {
    expect(variaveisFormulaFrete(config, viagem).pedagioTotal).toBe(0);
  });
  it("ida e volta dobra a distância e o combustível", () => {
    const formula = [v("custoCombustivel")];
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, consideraIdaVolta: false }).valor).toBe(120);
    expect(custoVeiculoPelaFormula(formula, config, viagem).valor).toBe(240);
  });
  it("usa os valores do cadastro como estão, com o consumo médio da tela de custos", () => {
    const c = configDoCustoVeiculo({ custo_manutencao_mensal: 100, extras: 10, custo_funcionario_mensal: 100, valor_ajudante: 100, valor_refeicao: 10, pernoite: 0, consumo_cidade: 4, consumo_estrada: 3, adic_hora_extra_perc: 50, jornada_base_dia: 8, horas_mensais: 220 }, 6);
    expect(c.mediaConsumo).toBe(4);
    expect(c.pernoite).toBe(0);
    expect(c.salarioMotorista).toBe(100);
  });
  it("cadastro sem consumo ou sem horas mensais não gera valor infinito", () => {
    const c = configDoCustoVeiculo({}, 6);
    expect(c.horasMensais).toBe(220);
    expect(custoVeiculoPelaFormula(null, c, viagem).valor).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { avaliarFormulaFrete, condicoesPernoiteParaEditar, CONDICOES_PADRAO_FRETE, configDoCustoVeiculo, custoVeiculoPelaFormula, erroCondicoesTempo, variaveisFormulaFrete } from "./formulaFrete";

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
    expect(custoVeiculoPelaFormula(null, config, viagem)).toMatchObject({ valor: 390, formulaPropria: false });
  });
  it("usa a fórmula do cadastro e nunca soma o pedágio duas vezes", () => {
    const formula = [v("custoCombustivel"), op("+"), v("custoAjudantes"), op("+"), v("pedagioTotal")];
    expect(custoVeiculoPelaFormula(formula, config, viagem)).toMatchObject({ valor: 240, formulaPropria: true });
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
  it("condição por tempo: só soma os itens quando a viagem passa das horas configuradas", () => {
    const formula = { tokens: [v("custoCombustivel")], condicoes: [{ horas: 6, itens: ["custoRefeicao", "custoPernoite"] }] };
    // 4 h de viagem: só o combustível
    expect(custoVeiculoPelaFormula(formula, config, viagem).valor).toBe(240);
    // exatamente 6 h ainda não passou
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 6 }).valor).toBe(240);
    // 7 h: combustível 240 + refeição 30 + pernoite 100
    const longa = custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 7 });
    expect(longa.valor).toBe(370);
    expect(longa.condicoesAplicadas).toEqual([{ horas: 6, itens: ["custoRefeicao", "custoPernoite"], valor: 130 }]);
  });
  it("várias condições somam cada uma a partir do seu tempo", () => {
    const formula = { tokens: [v("custoCombustivel")], condicoes: [{ horas: 12, itens: ["custoPernoite"] }, { horas: 5, itens: ["custoRefeicao"] }] };
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 6 }).valor).toBe(270);
    // 13 h: combustível 240 + 2 refeições 60 + pernoite 100
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 13 }).valor).toBe(400);
  });
  it("fórmula padrão com a condição de pernoite acima de 12 h dá o mesmo que o cálculo do sistema", () => {
    const tokens = ["custoCombustivel", "custoFixosViagem", "custoHorasNormais", "custoHorasExtras", "custoAjudantes", "custoRefeicao"]
      .flatMap((id, i) => (i ? [op("+"), v(id)] : [v(id)]));
    for (const tempoViagem of [4, 12, 14]) {
      const longa = { ...viagem, tempoViagem, numAjudantes: 1 };
      expect(custoVeiculoPelaFormula({ tokens, condicoes: CONDICOES_PADRAO_FRETE }, config, longa).valor)
        .toBe(custoVeiculoPelaFormula(null, config, longa).valor);
    }
  });
  it("condição sem horas ou sem item não pode ser salva", () => {
    expect(erroCondicoesTempo([{ horas: 0, itens: ["custoPernoite"] }])).not.toBeNull();
    expect(erroCondicoesTempo([{ horas: 8, itens: [] }])).not.toBeNull();
    expect(erroCondicoesTempo([{ horas: 8, itens: ["custoPernoite"] }])).toBeNull();
  });
  it("soma somente o valor próprio da pernoite quando passa de X horas, sem multiplicar por pessoas", () => {
    const formula = { tokens: [v("custoCombustivel")], condicoes: [{ horas: 6, itens: ["custoPernoite"], valorPernoite: 180 }] };
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 5 }).valor).toBe(240);
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 6 }).valor).toBe(240);
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 7, numAjudantes: 3 }).valor).toBe(420);
  });
  it("fórmula antiga com pernoite nos itens não cobra pernoite em viagem curta", () => {
    const formula = { tokens: [v("custoCombustivel"), { tipo: "operador" as const, valor: "+" }, v("custoPernoite")], condicoes: [{ horas: 12, itens: ["custoPernoite"], valorPernoite: 100 }] };
    const curta = custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 1 });
    const soCombustivel = custoVeiculoPelaFormula([v("custoCombustivel")], config, { ...viagem, tempoViagem: 1 });
    expect(curta.valor).toBe(soCombustivel.valor);
    const longa = custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 13 });
    expect(longa.valor).toBe(custoVeiculoPelaFormula([v("custoCombustivel")], config, { ...viagem, tempoViagem: 13 }).valor + 100);
  });
  it("valor de pernoite zero não usa o antigo custo de pernoite do veículo", () => {
    const formula = { tokens: [v("custoCombustivel")], condicoes: [{ horas: 6, itens: ["custoPernoite"], valorPernoite: 0 }] };
    expect(custoVeiculoPelaFormula(formula, config, { ...viagem, tempoViagem: 14 }).valor).toBe(240);
  });
  it("editor oferece somente pernoite, removendo outros itens das condições antigas", () => {
    expect(condicoesPernoiteParaEditar([{ horas: 6, itens: ["custoPernoite", "custoRefeicao"] }, { horas: 8, itens: ["custoAjudantes"] }]))
      .toEqual([{ horas: 6, itens: ["custoPernoite"], valorPernoite: 0 }]);
  });
  it("recusa valores negativos ou inválidos de pernoite", () => {
    expect(erroCondicoesTempo([{ horas: 6, itens: ["custoPernoite"], valorPernoite: -1 }])).not.toBeNull();
    expect(erroCondicoesTempo([{ horas: 6, itens: ["custoPernoite"], valorPernoite: NaN }])).not.toBeNull();
  });
});

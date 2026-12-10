import { describe, expect, it } from "vitest";
import { lerCustosComuns, rascunhoCustosComuns } from "./custosComunsVeiculos";
import { configDoCustoVeiculo } from "./formulaFrete";

const comuns = { horas_mensais: 220, valor_ajudante: 100, valor_refeicao: 60, jornada_base_dia: 8, adic_hora_extra_perc: 50 };
const custos = [{ consumo_cidade: 3, custo_funcionario_mensal: 4400 }, { consumo_cidade: 5, custo_funcionario_mensal: 2200 }];
describe("Custos comuns da frota", () => {
  for (const [campo, propriedade, esperado] of [
    ["horas_mensais", "horasMensais", 220],
    ["valor_ajudante", "valorAjudanteDia", 100],
    ["valor_refeicao", "valorRefeicao", 60],
    ["jornada_base_dia", "jornadaBaseDia", 8],
    ["adic_hora_extra_perc", "adicHoraExtraPerc", 50],
  ] as const) {
    it(`${campo} é o mesmo para veículos com custos diferentes`, () => {
      const salvos = lerCustosComuns(rascunhoCustosComuns([comuns]));
      expect(salvos).not.toBeNull();
      for (const custo of custos) expect(configDoCustoVeiculo({ ...custo, ...salvos }, 6)[propriedade]).toBe(esperado);
    });
  }
  it("não escolhe silenciosamente entre refeições diferentes", () => {
    const r = rascunhoCustosComuns([{ ...comuns, valor_refeicao: 40 }, { ...comuns, valor_refeicao: 50 }]);
    expect(r.valor_refeicao).toBe("");
    expect(lerCustosComuns(r)).toBeNull();
  });
  it("não aceita horas zeradas ou custos negativos e preserva taxas de zero", () => {
    const r = rascunhoCustosComuns([comuns]);
    expect(lerCustosComuns({ ...r, horas_mensais: "0" })).toBeNull();
    expect(lerCustosComuns({ ...r, jornada_base_dia: "0" })).toBeNull();
    expect(lerCustosComuns({ ...r, valor_refeicao: "-1" })).toBeNull();
    expect(lerCustosComuns({ ...r, adic_hora_extra_perc: "0" })?.adic_hora_extra_perc).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { escolherCustoPorEixos, selecionarMenorEixos, tipoPedagioPorEixos } from "./eixosFrete";
import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";

const sugestao = (id: string, eixos: number | null, cabeTudo = true, disponivel = true): SugestaoVeiculo => ({
  veiculo: { id, plate: id, name: `Veículo ${id}`, numero_eixos: eixos } as SugestaoVeiculo["veiculo"],
  disponivel, motivoIndisponivel: null, cabeTudo, alocados: cabeTudo ? 10 : 8,
  totalVolumes: 10, pendentes: cabeTudo ? 0 : 2, ocupacaoPct: 60, pesoCargaKg: 500,
  capacidadeKg: 1000, volumeBauM3: 20, soltos: 0, desvioLateralPct: 0,
  recomendado: false, motivoRecomendacao: null, resultado: null,
});

describe("Eixos mínimos para levar a carga", () => {
  it("escolhe o menor número de eixos entre os veículos que levam tudo", () => {
    const r = selecionarMenorEixos([sugestao("carreta", 5), sugestao("truck", 3), sugestao("toco", 2, false)]);
    expect(r).toMatchObject({ ok: true, analise: { veiculoId: "truck", eixos: 3, combustivel: "diesel" } });
  });
  it("em empate de eixos mantém o primeiro da lista (menor veículo ideal)", () => {
    const r = selecionarMenorEixos([sugestao("a", 2), sugestao("b", 2)]);
    expect(r).toMatchObject({ ok: true, analise: { veiculoId: "a" } });
  });
  it("ignora veículo insuficiente ou indisponível mesmo com menos eixos", () => {
    const r = selecionarMenorEixos([sugestao("pequeno", 2, false), sugestao("fora", 2, true, false), sugestao("grande", 4)]);
    expect(r).toMatchObject({ ok: true, analise: { veiculoId: "grande", eixos: 4 } });
  });
  it("informa quando nenhum veículo comporta a carga", () => {
    expect(selecionarMenorEixos([sugestao("pequeno", 2, false)])).toEqual({ ok: false, analise: null, motivo: "Nenhum veículo da frota comporta a carga inteira." });
  });
  it("informa quando falta o cadastro de eixos", () => {
    expect(selecionarMenorEixos([sugestao("sem", null)])).toMatchObject({ ok: false });
  });
});

describe("Pedágio e custo por eixos", () => {
  it("converte eixos no tipo de caminhão da consulta de pedágio", () => {
    expect(tipoPedagioPorEixos(3)).toBe("3AxlesTruck");
    expect(tipoPedagioPorEixos(12)).toBe("9AxlesTruck");
  });
  it("usa o custo cadastrado para os mesmos eixos, preferindo caminhão", () => {
    const custos = [{ tipo_veiculo: "2AxlesTruck" }, { tipo_veiculo: "3AxlesAuto" }, { tipo_veiculo: "3AxlesTruck" }];
    expect(escolherCustoPorEixos(custos, 3)).toEqual({ custo: { tipo_veiculo: "3AxlesTruck" }, corresponde: true });
  });
  it("avisa quando não há custo para os eixos e usa o primeiro", () => {
    expect(escolherCustoPorEixos([{ tipo_veiculo: "2AxlesTruck" }], 5)).toEqual({ custo: { tipo_veiculo: "2AxlesTruck" }, corresponde: false });
  });
});

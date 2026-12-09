import { describe, expect, it } from "vitest";
import { escolherCustoDoVeiculo, selecionarMenorEixos, tipoPedagioPorEixos } from "./eixosFrete";
import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";

const sugestao = (id: string, eixos: number | null, cabeTudo = true, disponivel = true): SugestaoVeiculo => ({
  veiculo: { id, plate: id, name: `Veículo ${id}`, numero_eixos: eixos, vehicle_type: "truck" } as SugestaoVeiculo["veiculo"],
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

  it("leva para o pedágio a TAG cadastrada no veículo escolhido", () => {
    const comTag = sugestao("truck", 3);
    (comTag.veiculo as { possui_tag?: boolean }).possui_tag = true;
    expect(selecionarMenorEixos([comTag]).analise?.possuiTag).toBe(true);
    expect(selecionarMenorEixos([sugestao("toco", 2)]).analise?.possuiTag).toBe(false);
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
  const custo = (categoria_veiculo: string, numero_eixos: number, tipo_combustivel: string) => ({ categoria_veiculo, numero_eixos, tipo_combustivel });
  const custos = [custo("truck", 2, "diesel"), custo("truck", 3, "gasolina"), custo("truck", 3, "diesel"), custo("carreta", 5, "diesel")];
  it("vincula o custo pelo mesmo tipo, eixos e combustível do veículo", () => {
    expect(escolherCustoDoVeiculo(custos, { tipo: "truck", eixos: 3, combustivel: "diesel" }))
      .toEqual({ custo: custo("truck", 3, "diesel"), corresponde: true });
  });
  it("sem cadastro exato usa o mais próximo e avisa que não corresponde", () => {
    expect(escolherCustoDoVeiculo(custos, { tipo: "carreta", eixos: 5, combustivel: "gasolina" }))
      .toEqual({ custo: custo("carreta", 5, "diesel"), corresponde: false });
    expect(escolherCustoDoVeiculo(custos, { tipo: "vuc", eixos: 4, combustivel: "diesel" }))
      .toEqual({ custo: custo("truck", 2, "diesel"), corresponde: false });
  });
  it("sem carga analisada usa o primeiro custo", () => {
    expect(escolherCustoDoVeiculo(custos, null)).toEqual({ custo: custo("truck", 2, "diesel"), corresponde: true });
  });
});

describe("veículo sem custo configurado", () => {
  const custos = [{ categoria_veiculo: "truck", numero_eixos: 3, tipo_combustivel: "diesel" }];

  it("não marca o veículo que tem custo com o mesmo tipo, eixos e combustível", async () => {
    const { veiculoSemCusto } = await import("./eixosFrete");
    expect(veiculoSemCusto({ vehicle_type: "truck", numero_eixos: 3, tipo_combustivel: "diesel" }, custos)).toBe(false);
  });

  it("marca quando muda o tipo, os eixos ou o combustível, ou quando não há custo nenhum", async () => {
    const { veiculoSemCusto } = await import("./eixosFrete");
    expect(veiculoSemCusto({ vehicle_type: "vuc", numero_eixos: 3, tipo_combustivel: "diesel" }, custos)).toBe(true);
    expect(veiculoSemCusto({ vehicle_type: "truck", numero_eixos: 2, tipo_combustivel: "diesel" }, custos)).toBe(true);
    expect(veiculoSemCusto({ vehicle_type: "truck", numero_eixos: 3, tipo_combustivel: "gasolina" }, custos)).toBe(true);
    expect(veiculoSemCusto({ vehicle_type: "truck", numero_eixos: null, tipo_combustivel: "diesel" }, custos)).toBe(true);
    expect(veiculoSemCusto({ vehicle_type: "truck", numero_eixos: 3, tipo_combustivel: "diesel" }, [])).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { selecionarVeiculoPadraoPedido } from "./veiculoPadraoOrcamento";
import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";

const sugestao = (id: string, recomendado: boolean, cabeTudo = true): SugestaoVeiculo => ({
  veiculo: { id, plate: id, name: `Veículo ${id}` },
  disponivel: true, motivoIndisponivel: null, cabeTudo, alocados: cabeTudo ? 10 : 8,
  totalVolumes: 10, pendentes: cabeTudo ? 0 : 2, ocupacaoPct: 60, pesoCargaKg: 500,
  capacidadeKg: 1000, volumeBauM3: 20, soltos: 0, desvioLateralPct: 0,
  recomendado, motivoRecomendacao: null, resultado: null,
});

describe("Veículo padrão ao salvar pedido", () => {
  it("grava automaticamente o veículo recomendado com o resumo da carga", () => {
    expect(selecionarVeiculoPadraoPedido([sugestao("maior", false), sugestao("ideal", true)]))
      .toEqual({ veiculoId: "ideal", placa: "ideal", nome: "Veículo ideal", origem: "automatica", volumes: 10, pesoKg: 500, ocupacaoPct: 60 });
  });
  it("preserva a escolha manual quando ela comporta a carga inteira", () => {
    expect(selecionarVeiculoPadraoPedido([sugestao("ideal", true), sugestao("manual", false)], "manual"))
      .toMatchObject({ veiculoId: "manual", origem: "manual" });
  });
  it("não salva um veículo insuficiente como padrão", () => {
    expect(selecionarVeiculoPadraoPedido([sugestao("pequeno", false, false)])).toBeNull();
  });
  it("não sugere transporte para carga com produtos sem medidas", () => {
    expect(selecionarVeiculoPadraoPedido([sugestao("ideal", true)], null, false)).toBeNull();
  });
});
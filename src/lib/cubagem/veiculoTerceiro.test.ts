import { describe, expect, it } from "vitest";
import { ID_VEICULO_TERCEIRO, lerVeiculoTerceiro, montarVeiculoTerceiro, validarVeiculoTerceiro, veiculoTerceiroVazio, type DadosVeiculoTerceiro, numeroTerceiro } from "./veiculoTerceiro";

const completo: DadosVeiculoTerceiro = {
  transportadora: "Transportes Silva",
  placa: "abc1d23",
  tipoVeiculo: "truck",
  numeroEixos: "3",
  tipoCarroceria: "bau",
  comprimentoCm: "850",
  larguraCm: "245",
  alturaCm: "260",
  capacidadeKg: "14000",
};

describe("veículo de terceiros no planejamento de carga", () => {
  it("exige identificação, tipo, eixos, carroceria, as três medidas e a capacidade", () => {
    expect(validarVeiculoTerceiro(veiculoTerceiroVazio())?.campo).toBe("transportadora");
    const obrigatorios: (keyof DadosVeiculoTerceiro)[] = [
      "transportadora", "tipoVeiculo", "numeroEixos", "tipoCarroceria", "comprimentoCm", "larguraCm", "alturaCm", "capacidadeKg",
    ];
    for (const campo of obrigatorios) {
      expect(validarVeiculoTerceiro({ ...completo, [campo]: "" })?.campo).toBe(campo);
      expect(montarVeiculoTerceiro({ ...completo, [campo]: "" })).toBeNull();
    }
    expect(validarVeiculoTerceiro({ ...completo, larguraCm: "0" })?.campo).toBe("larguraCm");
  });

  it("aceita o caminhão completo, com a placa opcional", () => {
    expect(validarVeiculoTerceiro(completo)).toBeNull();
    expect(validarVeiculoTerceiro({ ...completo, placa: "" })).toBeNull();
    expect(montarVeiculoTerceiro({ ...completo, placa: "" })?.plate).toBe("TERCEIRO");
  });

  it("monta o veículo no mesmo formato da frota", () => {
    expect(montarVeiculoTerceiro(completo)).toMatchObject({
      id: ID_VEICULO_TERCEIRO,
      name: "Transportes Silva",
      plate: "ABC1D23",
      vehicle_type: "truck",
      numero_eixos: 3,
      tipo_carroceria: "bau",
      comprimento_interno_cm: 850,
      largura_interna_cm: 245,
      altura_interna_cm: 260,
      capacidade_peso_kg: 14000,
    });
  });

  it("recupera os dados gravados com o planejamento", () => {
    expect(lerVeiculoTerceiro(JSON.parse(JSON.stringify(completo)))).toEqual(completo);
    expect(lerVeiculoTerceiro(null)).toBeNull();
    expect(lerVeiculoTerceiro({ transportadora: "X", comprimentoCm: 600 })).toMatchObject({ transportadora: "X", comprimentoCm: "600", placa: "" });
  });

  it("aceita números digitados no jeito brasileiro", () => {
    expect(numeroTerceiro("14.000")).toBe(14000);
    expect(numeroTerceiro("14.000,5")).toBe(14000.5);
    expect(numeroTerceiro("1.234.567")).toBe(1234567);
    expect(numeroTerceiro("8,5")).toBe(8.5);
    expect(numeroTerceiro("8.5")).toBe(8.5);
    expect(numeroTerceiro("850")).toBe(850);
    expect(numeroTerceiro("0")).toBeNull();
    expect(numeroTerceiro("")).toBeNull();
  });
});

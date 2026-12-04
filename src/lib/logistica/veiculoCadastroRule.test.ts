import { describe, expect, it } from "vitest";
import {
  normalizarPlaca,
  validarInsercaoRastreamento,
  veiculosDisponiveisParaRastreamento,
  type CvVehicleResumo,
} from "./veiculoCadastroRule";

const cvList: CvVehicleResumo[] = [
  { id: "cv-1", name: "Fiorino 01", plate: "ABC1D23", vehicle_type: "carro", fleet_type: "Carro", veiculo_id: null },
  { id: "cv-2", name: "Truck 02", plate: "DEF-4567", vehicle_type: "truck", fleet_type: "Caminhão Pesado", veiculo_id: "r-2" },
];

describe("veiculoCadastroRule", () => {
  it("normaliza placa removendo hífen e espaços", () => {
    expect(normalizarPlaca("abc-1d23")).toBe("ABC1D23");
    expect(normalizarPlaca("DEF 4567")).toBe("DEF4567");
  });

  it("bloqueia inserção de veículo que não está cadastrado na tela de Veículos", () => {
    const res = validarInsercaoRastreamento({
      tipoVeiculo: "Carro",
      placa: "ZZZ-9999",
      cvVehicleId: "",
      cvVehicles: cvList,
    });
    expect(res.ok).toBe(false);
  });

  it("permite inserção de veículo cadastrado na tela de Veículos", () => {
    const res = validarInsercaoRastreamento({
      tipoVeiculo: "Carro",
      placa: "ABC-1D23",
      cvVehicleId: "cv-1",
      cvVehicles: cvList,
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.cvVehicle?.id).toBe("cv-1");
  });

  it("permite inserir Pessoa sem precisar estar na tela de Veículos", () => {
    const res = validarInsercaoRastreamento({
      tipoVeiculo: "Pessoa",
      placa: "Carlos Vendedor",
      cvVehicleId: "",
      cvVehicles: cvList,
    });
    expect(res.ok).toBe(true);
  });

  it("filtra veículos já presentes no Rastreamento da lista disponível", () => {
    const disp = veiculosDisponiveisParaRastreamento(cvList, [
      { id: "r-2", placa: "DEF-4567", tipo_veiculo: "Caminhão Pesado" },
    ]);
    expect(disp.map(v => v.id)).toEqual(["cv-1"]);
  });
});
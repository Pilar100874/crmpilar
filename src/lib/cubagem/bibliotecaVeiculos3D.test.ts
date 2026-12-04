import { describe, expect, it } from "vitest";
import {
  BIBLIOTECA_VEICULOS_3D,
  CABINES_GLB,
  CAVALOS_MECANICOS,
  inferirConfigVeiculo3D,
  obterModeloBiblioteca,
} from "./bibliotecaVeiculos3D";

describe("bibliotecaVeiculos3D", () => {
  it("contém todos os 9 modelos solicitados com créditos e licenças preenchidos", () => {
    const codigos = BIBLIOTECA_VEICULOS_3D.map((m) => m.codigo);
    expect(codigos).toEqual([
      "van_furgao",
      "van_aberta",
      "toco_bau_4x2",
      "toco_aberta_4x2",
      "truck_bau_6x2",
      "truck_aberta_6x2",
      "carreta_bau",
      "carreta_aberta",
      "carreta_sider",
    ]);
    for (const m of BIBLIOTECA_VEICULOS_3D) {
      expect(m.credito.length).toBeGreaterThan(5);
      expect(m.licenca).toBe("CC BY 4.0");
      expect(CABINES_GLB[m.cabinePadraoId]).toBeDefined();
      expect(m.glbReferenciaUrl).toContain(".glb");
    }
  });

  it("respeita 2 eixos para toco 4x2, 3 eixos para truck 6x2 e separa cavalo + semirreboque nas carretas", () => {
    expect(obterModeloBiblioteca("toco_bau_4x2").eixosTotais).toBe(2);
    expect(obterModeloBiblioteca("toco_aberta_4x2").eixosTotais).toBe(2);
    expect(obterModeloBiblioteca("truck_bau_6x2").eixosTotais).toBe(3);
    expect(obterModeloBiblioteca("truck_aberta_6x2").eixosTotais).toBe(3);
    expect(obterModeloBiblioteca("carreta_bau").ehCarreta).toBe(true);
    expect(obterModeloBiblioteca("carreta_aberta").ehCarreta).toBe(true);
    expect(obterModeloBiblioteca("carreta_sider").ehCarreta).toBe(true);
    expect(CAVALOS_MECANICOS.length).toBeGreaterThanOrEqual(2);
  });

  it("infere corretamente van, toco, truck e carretas (baú, aberta e sider) pelo nome e comprimento", () => {
    expect(inferirConfigVeiculo3D({ nome: "Sprinter Furgão", comprimentoCm: 340 }).modeloCodigo).toBe("van_furgao");
    expect(inferirConfigVeiculo3D({ nome: "HR Carroceria Aberta", comprimentoCm: 310 }).modeloCodigo).toBe("van_aberta");
    expect(inferirConfigVeiculo3D({ nome: "Caminhão Toco Baú", comprimentoCm: 600 }).modeloCodigo).toBe("toco_bau_4x2");
    expect(inferirConfigVeiculo3D({ nome: "Truck Grade Aberta", comprimentoCm: 820 }).modeloCodigo).toBe("truck_aberta_6x2");
    expect(inferirConfigVeiculo3D({ nome: "Carreta Sider 14m", comprimentoCm: 1460 }).modeloCodigo).toBe("carreta_sider");
  });
});
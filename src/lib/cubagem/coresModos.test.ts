import { describe, expect, it } from "vitest";
import { calcularPosicoesEspera, corPorPeso, progressoVolumeAnimado, resolverCorModo } from "./coresModos";
import { inferirTipoMercadoria, type PosicaoCarga } from "./planejamentoCarga";
import { opacidadePadraoRaioX } from "./simuladorStore";

const amostra: PosicaoCarga = {
  id: "v1",
  linhaId: "l1",
  nome: "Caixa A",
  x: 0,
  y: 0,
  z: 0,
  comprimento: 80,
  largura: 60,
  altura: 50,
  peso: 25,
  formato: "retangular",
  tipo: "caixa",
  destino: "São Paulo",
  cliente: "Cliente Alpha",
  fragil: true,
  sequencia: 1,
};

describe("Visualização 3D - modos, cores e animação", () => {
  it("calcula mapa de calor por peso de verde a vermelho", () => {
    expect(corPorPeso(10, 10, 100)).toBe("#22c55e");
    expect(corPorPeso(55, 10, 100)).toBe("#f59e0b");
    expect(corPorPeso(100, 10, 100)).toBe("#ef4444");
  });

  it("resolve cores por modo de visualização preservando texturas no realista e raio-X", () => {
    expect(resolverCorModo(amostra, "realista", 10, 100)).toBeNull();
    expect(resolverCorModo(amostra, "raiox", 10, 100)).toBeNull();
    expect(resolverCorModo(amostra, "fragilidade", 10, 100)).toBe("#ef4444");
    expect(resolverCorModo({ ...amostra, fragil: false }, "fragilidade", 10, 100)).toBe("#334155");
    expect(resolverCorModo(amostra, "destino", 10, 100)).toBeTruthy();
    expect(resolverCorModo(amostra, "cliente", 10, 100)).toBeTruthy();
    expect(resolverCorModo(amostra, "sequencia", 10, 100)).toBeTruthy();
  });

  it("organiza os volumes iniciais fora da traseira do veículo no piso do galpão", () => {
    const espera = calcularPosicoesEspera([amostra, { ...amostra, id: "v2" }], 2.4, 6.0, 0.01);
    expect(espera).toHaveLength(2);
    expect(espera[0]!.z).toBeGreaterThan(3.0);
    expect(espera[0]!.y).toBeCloseTo(0.25, 3);
  });

  it("interpola suavemente cada volume na sequência de animação", () => {
    expect(progressoVolumeAnimado(0, 4, 0)).toBe(0);
    expect(progressoVolumeAnimado(0, 4, 0.25)).toBe(1);
    expect(progressoVolumeAnimado(1, 4, 0.25)).toBe(0);
    expect(progressoVolumeAnimado(3, 4, 1)).toBe(1);
  });

  it("infere corretamente os tipos de mercadoria e opacidades de raio-X", () => {
    expect(inferirTipoMercadoria("cilindrico", "individual")).toBe("tambor");
    expect(inferirTipoMercadoria("retangular", "palete")).toBe("palete_stretch");
    expect(inferirTipoMercadoria("retangular", "caixa")).toBe("caixa_papelao");
    expect(opacidadePadraoRaioX("fechado")).toBe(0);
    expect(opacidadePadraoRaioX("somente_piso")).toBe(100);
  });
});
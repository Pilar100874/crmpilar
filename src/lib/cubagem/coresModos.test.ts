import { describe, expect, it } from "vitest";
import {
  calcularDistribuicaoPesoPorMetro,
  calcularMetricasCarregamentoAoVivo,
  calcularLayoutEsperaPedidos,
  calcularPosicoesEspera,
  corPorPeso,
  montarResumoSimulacao,
  progressoVolumeAnimado,
  resolverCorModo,
} from "./coresModos";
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

  it("organiza os volumes iniciais ao lado direito do veículo no piso do galpão", () => {
    const espera = calcularPosicoesEspera([amostra, { ...amostra, id: "v2" }], 2.4, 6.0, 0.01);
    expect(espera).toHaveLength(2);
    expect(espera[0]!.x).toBeGreaterThan(2.4 / 2 + 1.0);
    expect(espera[1]!.x).toBeGreaterThan(2.4 / 2 + 1.0);
    expect(espera[0]!.y).toBeCloseTo(0.25, 3);
  });

  it("mantém 100% dos volumes de cada pedido estritamente dentro dos limites da sua baia no piso", () => {
    const escala = 0.01;
    const cargaGrande: PosicaoCarga[] = [
      ...Array.from({ length: 40 }, (_, i) => ({
        ...amostra,
        id: `p1-${i}`,
        largura: 40,
        altura: 40,
        comprimento: 200,
        ordemEntrega: 1,
      })),
      ...Array.from({ length: 20 }, (_, i) => ({
        ...amostra,
        id: `p2-${i}`,
        largura: 60,
        altura: 50,
        comprimento: 80,
        ordemEntrega: 2,
      })),
    ];

    const layout = calcularLayoutEsperaPedidos(cargaGrande, 2.4, 6.0, escala);
    expect(layout.baias).toHaveLength(2);
    expect(layout.baias[0]!.rotulo).toBe("PEDIDO 01");
    expect(layout.baias[1]!.rotulo).toBe("PEDIDO 02");

    cargaGrande.forEach((vol, idx) => {
      const ponto = layout.pontos[idx]!;
      const baia = layout.baias.find((b) => b.ordemEntrega === vol.ordemEntrega)!;
      const meiaLarg = (vol.largura * escala) / 2;
      const meiaComp = (vol.comprimento * escala) / 2;
      expect(ponto.x - meiaLarg).toBeGreaterThanOrEqual(baia.xMin);
      expect(ponto.x + meiaLarg).toBeLessThanOrEqual(baia.xMax);
      expect(ponto.z - meiaComp).toBeGreaterThanOrEqual(baia.zMin);
      expect(ponto.z + meiaComp).toBeLessThanOrEqual(baia.zMax);
    });
  });

  it("calcula as métricas ao vivo dos quadros durante o carregamento um a um", () => {
    const lista: PosicaoCarga[] = [
      amostra,
      { ...amostra, id: "v2", peso: 35 },
      { ...amostra, id: "v3", peso: 40 },
    ];
    const inicio = calcularMetricasCarregamentoAoVivo(lista, 0, 1000, 10, 0);
    expect(inicio.carregados).toBe(0);
    expect(inicio.restantes).toBe(3);
    expect(inicio.pesoCarregadoKg).toBe(0);
    expect(inicio.volumeCarregadoM3).toBe(0);

    const parcial = calcularMetricasCarregamentoAoVivo(lista, 2, 1000, 10, 1);
    expect(parcial.carregados).toBe(2);
    expect(parcial.restantes).toBe(1);
    expect(parcial.pesoCarregadoKg).toBe(60);
    expect(parcial.volumeCarregadoM3).toBeCloseTo(0.48, 3);
    expect(parcial.aproveitamentoPct).toBeCloseTo(4.8, 2);
    expect(parcial.naoAlocadas).toBe(1);

    const fim = calcularMetricasCarregamentoAoVivo(lista, 3, 1000, 10, 0);
    expect(fim.carregados).toBe(3);
    expect(fim.restantes).toBe(0);
    expect(fim.pesoCarregadoKg).toBe(100);
  });

  it("monta o texto do resumo da simulação com e sem volumes pendentes", () => {
    const completo = montarResumoSimulacao({
      alocados: 180,
      totalVolumes: 180,
      nomeCompartimento: "no semirreboque",
      pesoTotalKg: 15119,
      ocupacaoTotalPct: 58,
      naoAlocadas: 0,
    });
    expect(completo).toBe(
      "Carga calculada. 180 de 180 volumes no semirreboque, 15.119 kg e 58% do volume. Nada ficou de fora.",
    );

    const parcial = montarResumoSimulacao({
      alocados: 10,
      totalVolumes: 12,
      nomeCompartimento: "no baú",
      pesoTotalKg: 500,
      ocupacaoTotalPct: 92,
      naoAlocadas: 2,
    });
    expect(parcial).toContain("2 volumes ficaram de fora.");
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

  it("calcula a distribuição de peso a cada 1 metro com rateio proporcional entre faixas", () => {
    const volumes: PosicaoCarga[] = [
      // Volume de 120 cm com 300 kg cruzando a divisa de 1 m (40 cm em 0-1m = 100 kg; 80 cm em 1-2m = 200 kg)
      { ...amostra, id: "m1", z: 60, comprimento: 120, peso: 300 },
      // Volume de 100 cm com 600 kg totalmente em 2-3m
      { ...amostra, id: "m2", z: 200, comprimento: 100, peso: 600 },
    ];
    const resumo = calcularDistribuicaoPesoPorMetro(volumes, 450, 2000);
    expect(resumo.faixas).toHaveLength(5);
    expect(resumo.faixas[0]!.rotulo).toBe("0–1 m");
    expect(resumo.faixas[4]!.rotulo).toBe("4–4,5 m");
    expect(resumo.faixas[0]!.pesoKg).toBeCloseTo(100, 1);
    expect(resumo.faixas[1]!.pesoKg).toBeCloseTo(200, 1);
    expect(resumo.faixas[2]!.pesoKg).toBeCloseTo(600, 1);
    expect(resumo.faixas[3]!.pesoKg).toBe(0);
    expect(resumo.faixas[4]!.pesoKg).toBe(0);
    expect(resumo.pesoTotalKg).toBeCloseTo(900, 1);
    expect(resumo.faixas[2]!.nivel).toBe("pesado");
    expect(resumo.faixas[2]!.cor).toBe("#ef4444");
    expect(resumo.faixas[0]!.nivel).toBe("leve");
    expect(resumo.faixas[0]!.cor).toBe("#22c55e");
    expect(resumo.faixas[3]!.nivel).toBe("vazio");
  });
});
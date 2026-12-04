import { describe, expect, it } from "vitest";
import { sugerirVeiculosParaCarga, type VeiculoParaSugestao } from "./sugerirVeiculoCarga";
import type { VolumeCarga } from "./planejamentoCarga";

const fiorino: VeiculoParaSugestao = {
  id: "v-fiorino",
  name: "Fiorino",
  plate: "AAA-1111",
  comprimento_interno_cm: 180,
  largura_interna_cm: 120,
  altura_interna_cm: 120,
  capacidade_peso_kg: 650,
};

const vuc: VeiculoParaSugestao = {
  id: "v-vuc",
  name: "VUC Baú",
  plate: "BBB-2222",
  comprimento_interno_cm: 350,
  largura_interna_cm: 200,
  altura_interna_cm: 200,
  capacidade_peso_kg: 3000,
};

const carreta: VeiculoParaSugestao = {
  id: "v-carreta",
  name: "Carreta 12m",
  plate: "CCC-3333",
  comprimento_interno_cm: 1200,
  largura_interna_cm: 240,
  altura_interna_cm: 250,
  capacidade_peso_kg: 25000,
};

const semMedidas: VeiculoParaSugestao = {
  id: "v-sem",
  name: "Sem cubagem",
  plate: "DDD-4444",
  comprimento_interno_cm: null,
  largura_interna_cm: null,
  altura_interna_cm: null,
  capacidade_peso_kg: null,
};

const caixaBase: VolumeCarga = {
  id: "cx1",
  nome: "Caixa padrão",
  sku: "CX1",
  produtoIds: [],
  quantidade: 4,
  comprimento: 60,
  largura: 60,
  altura: 50,
  peso: 25,
  formato: "retangular",
  tipo: "caixa",
  destino: "",
  permiteEmpilharEmCima: true,
  pesoMaximoEmCimaKg: null,
};

describe("sugerirVeiculosParaCarga", () => {
  it("recomenda o menor veículo em que 100% da carga cabe (Fiorino em vez de Carreta)", () => {
    const sugestoes = sugerirVeiculosParaCarga([carreta, vuc, fiorino, semMedidas], [caixaBase]);
    expect(sugestoes[0]?.veiculo.id).toBe("v-fiorino");
    expect(sugestoes[0]?.recomendado).toBe(true);
    expect(sugestoes[0]?.cabeTudo).toBe(true);
    expect(sugestoes[0]?.alocados).toBe(4);
    // Veículo sem medidas vai para o final como indisponível
    expect(sugestoes[sugestoes.length - 1]?.veiculo.id).toBe("v-sem");
    expect(sugestoes[sugestoes.length - 1]?.disponivel).toBe(false);
  });

  it("sobe para o VUC quando a carga excede o peso ou espaço da Fiorino", () => {
    const cargaMedia: VolumeCarga = { ...caixaBase, quantidade: 20, peso: 60 }; // 1200 kg > 650 kg da Fiorino
    const sugestoes = sugerirVeiculosParaCarga([carreta, fiorino, vuc], [cargaMedia]);
    expect(sugestoes[0]?.veiculo.id).toBe("v-vuc");
    expect(sugestoes[0]?.recomendado).toBe(true);
    expect(sugestoes[0]?.cabeTudo).toBe(true);
    const sugFiorino = sugestoes.find((s) => s.veiculo.id === "v-fiorino")!;
    expect(sugFiorino.cabeTudo).toBe(false);
    expect(sugFiorino.pendentes).toBeGreaterThan(0);
  });

  it("quando nenhum veículo comporta 100%, recomenda o que mais leva volumes e informa os excedentes", () => {
    const cargaGigante: VolumeCarga = { ...caixaBase, quantidade: 500, peso: 100 }; // 50.000 kg > Carreta
    const sugestoes = sugerirVeiculosParaCarga([fiorino, vuc, carreta], [cargaGigante]);
    expect(sugestoes[0]?.veiculo.id).toBe("v-carreta");
    expect(sugestoes[0]?.recomendado).toBe(true);
    expect(sugestoes[0]?.cabeTudo).toBe(false);
    expect(sugestoes[0]?.pendentes).toBeGreaterThan(0);
    expect(sugestoes[0]?.motivoRecomendacao).toContain("excedente");
  });

  it("reporta o progresso em porcentagem veículo a veículo até 100%", () => {
    const eventos: number[] = [];
    sugerirVeiculosParaCarga([fiorino, vuc, carreta], [caixaBase], (p) => {
      eventos.push(p.porcentagem);
    });
    expect(eventos[0]).toBe(0);
    expect(eventos[eventos.length - 1]).toBe(100);
    expect(eventos.some((pct) => pct > 0 && pct < 100)).toBe(true);
  });
});
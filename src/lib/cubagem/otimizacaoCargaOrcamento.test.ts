import { describe, expect, it } from "vitest";
import {
  analisarCargaOrcamento,
  calcularSugestoesAumentoItem,
} from "./otimizacaoCargaOrcamento";
import type { VolumeCarga } from "./planejamentoCarga";
import type { VeiculoParaSugestao } from "./sugerirVeiculoCarga";

const veiculoMenor: VeiculoParaSugestao = {
  id: "v-menor",
  name: "Fiorino / VUC",
  plate: "VUC-1000",
  comprimento_interno_cm: 200,
  largura_interna_cm: 200,
  altura_interna_cm: 100,
  capacidade_peso_kg: 1500,
};

const veiculoMaior: VeiculoParaSugestao = {
  id: "v-maior",
  name: "Toco Baú",
  plate: "TOC-2000",
  comprimento_interno_cm: 500,
  largura_interna_cm: 200,
  altura_interna_cm: 200,
  capacidade_peso_kg: 6000,
};

const caixaBase: VolumeCarga = {
  id: "item-1",
  produtoIds: ["prod-1"],
  nome: "Caixa 100×100×50",
  sku: "CX-100",
  quantidade: 10,
  comprimento: 100,
  largura: 100,
  altura: 50,
  peso: 50,
  formato: "retangular",
  tipo: "caixa",
  destino: "",
  permiteEmpilharEmCima: true,
};

describe("otimizacaoCargaOrcamento", () => {
  it("sugere reduzir 2 volumes para caber no caminhão menor quando o seguinte ficaria com espaço ocioso muito grande", () => {
    // No veículo menor (200×200×100 = 4 m³), cabem exatamente 8 caixas de 100×100×50 (0,5 m³ cada).
    // Com 10 caixas, faltam exatamente 2 volumes para caber no menor, e o maior (20 m³) ficaria com apenas 25% de ocupação (75% ocioso).
    const analise = analisarCargaOrcamento([veiculoMenor, veiculoMaior], [caixaBase]);

    expect(analise.melhorVeiculo?.veiculo.id).toBe("v-maior");
    expect(analise.sugestaoReducao).not.toBeNull();
    expect(analise.sugestaoReducao?.veiculoMenor.id).toBe("v-menor");
    expect(analise.sugestaoReducao?.totalVolumesReduzir).toBe(2);
    expect(analise.sugestaoReducao?.reducoes).toEqual([
      expect.objectContaining({
        produtoId: "prod-1",
        reduzirVolumes: 2,
        novaQuantidade: 8,
      }),
    ]);
    expect(analise.sugestaoReducao?.ocupacaoMenorPct).toBe(100);
    expect(analise.sugestaoReducao?.espacoOciosoAtualPct).toBe(75);
  });

  it("calcula quantos volumes extras de cada item cabem respeitando cubagem 3D e peso útil", () => {
    // Veículo menor comporta 8 caixas por volume (4 m³) e 1500 kg.
    // Com 5 caixas de 50 kg (250 kg, 2,5 m³), cabem mais 3 caixas por espaço.
    const sugestoesEspaco = calcularSugestoesAumentoItem(veiculoMenor, [{ ...caixaBase, quantidade: 5 }]);
    expect(sugestoesEspaco[0]?.volumesExtras).toBe(3);
    expect(sugestoesEspaco[0]?.novaQuantidade).toBe(8);
    expect(sugestoesEspaco[0]?.limitante).toBe("espaco");

    // Com 5 caixas pesadas de 250 kg (1250 kg de 1500 kg), só cabe +1 caixa pelo limite de peso.
    const sugestoesPeso = calcularSugestoesAumentoItem(veiculoMenor, [{ ...caixaBase, quantidade: 5, peso: 250 }]);
    expect(sugestoesPeso[0]?.volumesExtras).toBe(1);
    expect(sugestoesPeso[0]?.novaQuantidade).toBe(6);
    expect(sugestoesPeso[0]?.limitante).toBe("peso");
  });

  it("não sugere redução quando o veículo recomendado já está bem aproveitado", () => {
    // 16 caixas no veículo maior (20 m³) ocupam 40% — mas com 30 caixas ocupam 75% (sem espaço ocioso grande).
    const analise = analisarCargaOrcamento([veiculoMenor, veiculoMaior], [{ ...caixaBase, quantidade: 30 }]);
    expect(analise.melhorVeiculo?.veiculo.id).toBe("v-maior");
    expect(analise.sugestaoReducao).toBeNull();
  });
});
import { describe, expect, it } from "vitest";
import {
  capacidadeEfetivaPesoKg,
  cubagemProdutoCompleta,
  cubagemVeiculoCompleta,
  resumoCubagemProduto,
  validarCubagemProduto,
  validarCubagemVeiculo,
  volumeCilindroM3,
  volumeRetangularM3,
  volumeVeiculoM3,
} from "./calculosCubagem";

describe("cubagem de produtos", () => {
  it("calcula volume retangular em m³ a partir de centímetros", () => {
    expect(volumeRetangularM3(100, 50, 40)).toBeCloseTo(0.2, 8);
  });

  it("calcula volume cilíndrico por diâmetro e altura", () => {
    expect(volumeCilindroM3(50, 100)).toBeCloseTo(0.19634954, 8);
  });

  it("usa somente a caixa na separação e divide sua cubagem pelos 12 itens", () => {
    const resumo = resumoCubagemProduto({
      formato_geometrico: "retangular",
      comprimento: 10,
      largura: 10,
      altura: 10,
      peso_unitario: 1,
      tipo_agrupamento: "caixa",
      quantidade_por_agrupamento: 12,
      embalagem_comprimento: 120,
      embalagem_largura: 100,
      embalagem_altura: 80,
      embalagem_peso: 30,
    });
    expect(resumo.volumeSeparacaoM3).toBeCloseTo(0.96, 8);
    expect(resumo.cubagemPorItemM3).toBeCloseTo(0.08, 8);
    expect(resumo.pesoSeparacaoKg).toBe(30);
  });

  it("permite um único item formando um palete", () => {
    const dados = {
      peso_unitario: 1,
      tipo_agrupamento: "palete",
      quantidade_por_agrupamento: 1,
      embalagem_comprimento: 120,
      embalagem_largura: 100,
      embalagem_altura: 140,
    };
    expect(validarCubagemProduto(dados)).toBeNull();
    expect(resumoCubagemProduto(dados).volumeSeparacaoM3).toBeCloseTo(1.68, 8);
  });

  it("exige todas as medidas da embalagem quando a separação é consolidada", () => {
    expect(validarCubagemProduto({
      peso_unitario: 1,
      tipo_agrupamento: "caixa",
      quantidade_por_agrupamento: 4,
      embalagem_comprimento: 60,
      embalagem_largura: 40,
    })?.campo).toBe("embalagem_altura");
  });

  it("não exige as medidas individuais quando a embalagem prevalece", () => {
    expect(validarCubagemProduto({
      comprimento: 20,
      peso_unitario: 1,
      tipo_agrupamento: "palete",
      quantidade_por_agrupamento: 8,
      embalagem_comprimento: 120,
      embalagem_largura: 100,
      embalagem_altura: 150,
    })).toBeNull();
  });

  it("calcula o peso consolidado pelos itens quando o peso bruto não foi informado", () => {
    expect(resumoCubagemProduto({
      peso_unitario: 2.5,
      tipo_agrupamento: "caixa",
      quantidade_por_agrupamento: 4,
    }).pesoSeparacaoKg).toBe(10);
  });

  it("permite empilhar em cima sem limite de peso sem exigir valor em kg", () => {
    expect(validarCubagemProduto({
      comprimento: 10, largura: 10, altura: 10, peso_unitario: 1,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: true,
      peso_maximo_empilhamento_kg: "",
    })).toBeNull();
  });

  it("exige peso máximo maior que zero quando permite empilhar com limite", () => {
    expect(validarCubagemProduto({
      comprimento: 10, largura: 10, altura: 10, peso_unitario: 1,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: false,
      peso_maximo_empilhamento_kg: "",
    })?.campo).toBe("peso_maximo_empilhamento_kg");

    expect(validarCubagemProduto({
      comprimento: 10, largura: 10, altura: 10, peso_unitario: 1,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: false,
      peso_maximo_empilhamento_kg: "0",
    })?.campo).toBe("peso_maximo_empilhamento_kg");

    expect(validarCubagemProduto({
      comprimento: 10, largura: 10, altura: 10, peso_unitario: 1,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: false,
      peso_maximo_empilhamento_kg: "-10",
    })?.campo).toBe("peso_maximo_empilhamento_kg");

    expect(validarCubagemProduto({
      comprimento: 10, largura: 10, altura: 10, peso_unitario: 1,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: false,
      peso_maximo_empilhamento_kg: "120.5",
    })).toBeNull();
  });

  it("não exige peso máximo quando o material não permite empilhamento em cima", () => {
    expect(validarCubagemProduto({
      comprimento: 10, largura: 10, altura: 10, peso_unitario: 1,
      permite_empilhamento_acima: false,
      sem_limite_peso_empilhamento: false,
      peso_maximo_empilhamento_kg: "",
    })).toBeNull();
  });
});

describe("cubagem e peso obrigatórios no produto", () => {
  it("exige o peso unitário", () => {
    expect(validarCubagemProduto({ comprimento: 10, largura: 10, altura: 10 })?.campo).toBe("peso_unitario");
  });
  it("exige todas as medidas do item retangular e do cilíndrico", () => {
    expect(validarCubagemProduto({ peso_unitario: 1 })?.campo).toBe("comprimento");
    expect(validarCubagemProduto({ peso_unitario: 1, comprimento: 10, largura: 10 })?.campo).toBe("altura");
    expect(validarCubagemProduto({ peso_unitario: 1, formato_geometrico: "cilindrico", altura: 10 })?.campo).toBe("diametro");
  });
  it("só considera completa a cubagem com medidas e peso", () => {
    expect(cubagemProdutoCompleta({ comprimento: 10, largura: 10, altura: 10, peso_unitario: 1 })).toBe(true);
    expect(cubagemProdutoCompleta({ formato_geometrico: "cilindrico", diametro: 10, altura: 10, peso_unitario: 1 })).toBe(true);
    expect(cubagemProdutoCompleta({ comprimento: 10, largura: 10, altura: 10 })).toBe(false);
    expect(cubagemProdutoCompleta({ peso_unitario: 1 })).toBe(false);
    expect(cubagemProdutoCompleta({ comprimento: 10, largura: 0, altura: 10, peso_unitario: 1 })).toBe(false);
  });
});

describe("cubagem e peso do veículo", () => {
  it("calcula o volume interno útil", () => {
    expect(volumeVeiculoM3({ comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220 })).toBeCloseTo(31.68, 8);
  });

  it("limita a carga útil pelo menor valor entre capacidade e PBT menos tara", () => {
    expect(capacidadeEfetivaPesoKg({ capacidade_peso_kg: 8000, tara_kg: 7000, peso_bruto_maximo_kg: 16000 })).toBe(8000);
    expect(capacidadeEfetivaPesoKg({ capacidade_peso_kg: 10000, tara_kg: 7000, peso_bruto_maximo_kg: 16000 })).toBe(9000);
  });

  it("não deixa salvar dimensões internas incompletas", () => {
    expect(validarCubagemVeiculo({ comprimento_interno_cm: 600, largura_interna_cm: 240 })).toContain("altura internos");
  });

  it("exige a cubagem no cadastro do veículo e só considera veículos com as três medidas", () => {
    expect(validarCubagemVeiculo({})).toContain("altura internos");
    expect(validarCubagemVeiculo({ comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220 })).toBeNull();
    expect(cubagemVeiculoCompleta({})).toBe(false);
    expect(cubagemVeiculoCompleta({ comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 0 })).toBe(false);
    expect(cubagemVeiculoCompleta({ comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220 })).toBe(true);
  });
});

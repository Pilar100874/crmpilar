import { describe, expect, it } from "vitest";
import {
  analisarPedidoNosVeiculos,
  calcularCapacidadeNosVeiculos,
  type VeiculoParaCapacidade,
} from "./capacidadeVeiculosProduto";

const vuc: VeiculoParaCapacidade = {
  id: "vuc", name: "VUC Baú", plate: "AAA-1111", vehicle_type: "vuc",
  comprimento_interno_cm: 360, largura_interna_cm: 200, altura_interna_cm: 200, capacidade_peso_kg: 3000,
};
const truck: VeiculoParaCapacidade = {
  id: "truck", name: "Truck 6m", plate: "BBB-2222", vehicle_type: "truck",
  comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220, capacidade_peso_kg: 8000,
};
const semCubagem: VeiculoParaCapacidade = {
  id: "sem", name: "Sem Medidas", plate: "CCC-3333", vehicle_type: "carro",
};

describe("capacidade máxima do produto nos veículos", () => {
  it("calcula somente veículos com cubagem e peso cadastrados e respeita empilhamento", () => {
    // Caixa 120x100x80, 30 kg, 10 itens por caixa, sem empilhamento
    const prodSemEmp = {
      tipo_agrupamento: "caixa",
      quantidade_por_agrupamento: 10,
      embalagem_comprimento: 120,
      embalagem_largura: 100,
      embalagem_altura: 80,
      embalagem_peso: 30,
      permite_empilhamento_acima: false,
    };
    const caps = calcularCapacidadeNosVeiculos(prodSemEmp, [truck, semCubagem, vuc]);
    expect(caps).toHaveLength(2);
    expect(caps[0]!.veiculo.id).toBe("vuc");
    // VUC 360x200: 3x2 = 6 caixas no piso, 1 camada = 6 caixas = 60 unidades
    expect(caps[0]!.maxVolumes).toBe(6);
    expect(caps[0]!.maxUnidades).toBe(60);
    // Truck 600x240: 6x2 = 12 caixas no piso, 1 camada = 12 caixas = 120 unidades
    expect(caps[1]!.maxVolumes).toBe(12);
    expect(caps[1]!.maxUnidades).toBe(120);

    // Com empilhamento sem limite: 2 camadas de 80cm cabem em 200cm (VUC) e 220cm (Truck)
    const capsEmp = calcularCapacidadeNosVeiculos({ ...prodSemEmp, permite_empilhamento_acima: true, sem_limite_peso_empilhamento: true }, [vuc, truck]);
    expect(capsEmp[0]!.maxVolumes).toBe(12);
    expect(capsEmp[1]!.maxVolumes).toBe(24);
  });

  it("limita camadas pelo peso máximo suportado em cima e pela capacidade do veículo", () => {
    // Altura 300cm comportaria 3 camadas de 80cm, mas limite de 50kg em cima só permite 1 camada acima (30kg <= 50kg, 60kg > 50kg) -> 2 camadas
    const bauAlto: VeiculoParaCapacidade = {
      id: "alto", name: "Baú Alto", plate: "DDD-4444",
      comprimento_interno_cm: 120, largura_interna_cm: 100, altura_interna_cm: 300, capacidade_peso_kg: 1000,
    };
    const caps = calcularCapacidadeNosVeiculos({
      formato_geometrico: "retangular",
      comprimento: 120, largura: 100, altura: 80, peso_unitario: 30,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: false,
      peso_maximo_empilhamento_kg: 50,
    }, [bauAlto]);
    expect(caps[0]!.maxCamadas).toBe(2);
    expect(caps[0]!.maxVolumes).toBe(2);
  });

  it("escolhe o menor veículo ideal para o pedido e informa quanto falta para completar a carga", () => {
    const caps = calcularCapacidadeNosVeiculos({
      tipo_agrupamento: "caixa",
      quantidade_por_agrupamento: 10,
      embalagem_comprimento: 120,
      embalagem_largura: 100,
      embalagem_altura: 80,
      embalagem_peso: 30,
      permite_empilhamento_acima: true,
      sem_limite_peso_empilhamento: true,
    }, [vuc, truck]);
    // VUC cabe 120 un (12 cx), Truck cabe 240 un (24 cx)
    const analise1 = analisarPedidoNosVeiculos(100, 10, caps)!;
    expect(analise1.veiculoIdeal?.veiculo.id).toBe("vuc");
    expect(analise1.cabeEmUmaViagem).toBe(true);
    expect(analise1.faltamUnidades).toBe(20);
    expect(analise1.faltamVolumes).toBe(2);

    // Pedido de 150 un não cabe no VUC (120), então ideal é o Truck (240), faltando 90 un (9 cx)
    const analise2 = analisarPedidoNosVeiculos(150, 10, caps)!;
    expect(analise2.veiculoIdeal?.veiculo.id).toBe("truck");
    expect(analise2.cabeEmUmaViagem).toBe(true);
    expect(analise2.faltamUnidades).toBe(90);
    expect(analise2.faltamVolumes).toBe(9);

    // Pedido de 300 un excede o Truck (240) -> 2 viagens no Truck, faltando 180 un para completar a 2ª viagem
    const analise3 = analisarPedidoNosVeiculos(300, 10, caps)!;
    expect(analise3.veiculoIdeal?.veiculo.id).toBe("truck");
    expect(analise3.cabeEmUmaViagem).toBe(false);
    expect(analise3.viagensNecessarias).toBe(2);
    expect(analise3.faltamUnidades).toBe(180);
  });

  it("considera orientação em qualquer ângulo para acomodar produto mais alto que o baú", () => {
    const produtoAlto = {
      tipo_agrupamento: "individual",
      formato_geometrico: "retangular",
      comprimento: 50,
      largura: 50,
      altura: 250,
      peso_unitario: 20,
      permite_empilhamento_acima: false,
      permite_girar_qualquer_angulo: false,
    };
    const capsTravado = calcularCapacidadeNosVeiculos(produtoAlto, [vuc]);
    expect(capsTravado[0].maxVolumes).toBe(0);
    expect(capsTravado[0].limitante).toBe("dimensao");

    const capsLivre = calcularCapacidadeNosVeiculos({ ...produtoAlto, permite_girar_qualquer_angulo: true }, [vuc]);
    expect(capsLivre[0].maxVolumes).toBeGreaterThan(0);
  });

  it("inclui veículos com medidas lançadas mesmo quando PBT <= tara ou sem peso, com aviso explícito", () => {
    const veiculoPbtIgualTara: VeiculoParaCapacidade = {
      id: "bwz", name: "BWZ7131 - VW7110", plate: "BWZ7131", vehicle_type: "truck",
      comprimento_interno_cm: 300, largura_interna_cm: 200, altura_interna_cm: 200,
      capacidade_peso_kg: 4000, tara_kg: 4000, peso_bruto_maximo_kg: 4000,
    };
    const prod = {
      formato_geometrico: "retangular",
      comprimento: 50, largura: 50, altura: 50, peso_unitario: 10,
      permite_empilhamento_acima: false,
    };
    const caps = calcularCapacidadeNosVeiculos(prod, [veiculoPbtIgualTara, vuc]);
    expect(caps).toHaveLength(2);
    expect(caps[0]!.veiculo.id).toBe("vuc");
    expect(caps[1]!.veiculo.id).toBe("bwz");
    expect(caps[1]!.maxUnidades).toBe(0);
    expect(caps[1]!.maxUnidadesPorEspaco).toBe(24);
    expect(caps[1]!.limitante).toBe("peso_invalido");
    expect(caps[1]!.avisoPeso).toContain("PBT");

    const analise = analisarPedidoNosVeiculos(10, 1, caps)!;
    expect(analise.veiculoIdeal?.veiculo.id).toBe("vuc");
  });
});
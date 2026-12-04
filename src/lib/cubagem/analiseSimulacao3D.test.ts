import { describe, expect, it } from "vitest";
import {
  calcularAnalisePesoCarga,
  calcularEntregasEAcessibilidade,
  calcularMetricasComparacao,
  contarConflitosOrdemEntrega,
  filtrarVeiculosCompativeisComparacao,
  simularCargaSimples,
} from "./analiseSimulacao3D";
import { simularCarga, type PosicaoCarga, type VolumeCarga } from "./planejamentoCarga";

function criarPos(overrides: Partial<PosicaoCarga> & { id: string }): PosicaoCarga {
  return {
    linhaId: "l1",
    nome: "Caixa A",
    x: 0,
    y: 0,
    z: 0,
    comprimento: 100,
    largura: 100,
    altura: 100,
    peso: 500,
    formato: "retangular",
    tipo: "caixa",
    embalagem: "caixa_papelao",
    ordemEntrega: 1,
    ...overrides,
  };
}

describe("analiseSimulacao3D", () => {
  it("calcula centro de massa, lados esquerdo/direito, seções e grupos de eixos para carreta", () => {
    const posicoes: PosicaoCarga[] = [
      criarPos({ id: "p1", nome: "ENG-006", x: 0, y: 0, z: 100, peso: 850 }),
      criarPos({ id: "p2", nome: "PLT-004", x: 140, y: 0, z: 600, peso: 770 }),
      criarPos({ id: "p3", nome: "ENG-001", x: 20, y: 100, z: 900, peso: 740 }),
    ];
    const analise = calcularAnalisePesoCarga(
      { comprimento: 1360, largura: 240, altura: 260 },
      posicoes,
      { ehCarreta: true, tipoCarroceria: "bau" },
    );

    expect(analise.pesoTotalKg).toBe(2360);
    expect(analise.pesoEsquerdoKg).toBeGreaterThan(analise.pesoDireitoKg);
    expect(analise.ladoCentroMassa).toBe("à esquerda");
    expect(analise.secoes).toHaveLength(8);
    expect(analise.gruposEixos).toHaveLength(3);
    expect(analise.gruposEixos[0]?.rotulo).toBe("Eixo dianteiro do cavalo");
    expect(analise.volumesMaisPesados[0]?.rotulo).toBe("ENG-006");
    expect(analise.volumesMaisPesados[0]?.pesoKg).toBe(850);
  });

  it("identifica volumes acessíveis sem mover outra carga e atualiza contagem após descarga virtual", () => {
    // 1ª entrega perto das portas (z = 200), 2ª entrega ao fundo (z = 0)
    const posicoes: PosicaoCarga[] = [
      criarPos({ id: "e2-1", ordemEntrega: 2, destino: "Brasília", x: 0, y: 0, z: 0 }),
      criarPos({ id: "e1-1", ordemEntrega: 1, destino: "Campinas", x: 0, y: 0, z: 200 }),
      criarPos({ id: "e1-2", ordemEntrega: 1, destino: "Campinas", x: 0, y: 100, z: 200 }),
    ];

    const inicial = calcularEntregasEAcessibilidade(posicoes, [], 1);
    expect(inicial.entregas).toHaveLength(2);
    expect(inicial.entregas[0]?.rotuloDestino).toBe("Campinas");
    expect(inicial.acessiveisIds).toHaveLength(2);
    expect(inicial.exigemMovimentacao).toBe(0);

    const aposDescarga = calcularEntregasEAcessibilidade(posicoes, inicial.acessiveisIds, 1);
    expect(aposDescarga.entregas[0]?.volumesABordo).toBe(0);
    expect(aposDescarga.totalDescarregados).toBe(2);
  });

  it("detecta conflitos com a ordem de entrega quando entrega posterior bloqueia a 1ª entrega", () => {
    const posicoes: PosicaoCarga[] = [
      // 1ª entrega no fundo (z=0), 2ª entrega atrás bloqueando o caminho até as portas (z=100)
      criarPos({ id: "e1", ordemEntrega: 1, x: 0, y: 0, z: 0 }),
      criarPos({ id: "e2", ordemEntrega: 2, x: 0, y: 0, z: 100 }),
    ];
    expect(contarConflitosOrdemEntrega(posicoes)).toBe(1);
  });

  it("compara heurística simples vs otimização avançada com mesmas mercadorias", () => {
    const veiculo = {
      comprimento_interno_cm: 600,
      largura_interna_cm: 220,
      altura_interna_cm: 220,
      capacidade_peso_kg: 10000,
      peso_maximo_kg: 10000,
    };
    const linhas: VolumeCarga[] = [
      {
        id: "l1",
        nome: "Pedido 1",
        sku: "P1",
        produtoIds: ["prod-1"],
        tipo: "caixa",
        formato: "retangular",
        comprimento: 100,
        largura: 100,
        altura: 100,
        peso: 200,
        quantidade: 4,
        permiteEmpilharEmCima: true,
        ordemEntrega: 1,
        destino: "Campinas",
      },
      {
        id: "l2",
        nome: "Pedido 2",
        sku: "P2",
        produtoIds: ["prod-2"],
        tipo: "caixa",
        formato: "retangular",
        comprimento: 100,
        largura: 100,
        altura: 100,
        peso: 200,
        quantidade: 4,
        permiteEmpilharEmCima: true,
        ordemEntrega: 2,
        destino: "Goiânia",
      },
    ];

    const simples = simularCargaSimples(veiculo, linhas);
    const avancado = simularCarga(veiculo, linhas);
    const metA = calcularMetricasComparacao("A SIMPLES", simples, 8, 12);
    const metB = calcularMetricasComparacao("B AVANÇADO", avancado, 8, 45);

    expect(metA.volumesTransportados).toBe(8);
    expect(metB.volumesTransportados).toBe(8);
    expect(metB.conflitosOrdemEntrega).toBe(0);
    expect(metA.conflitosOrdemEntrega).toBeGreaterThan(0);
  });

  it("lista na Comparação apenas outros veículos em que 100% da carga cabe", () => {
    const sugestoes = [
      { veiculo: { id: "v1", plate: "AAA-1111", name: "Van" }, cabeTudo: false, ocupacaoPct: 100, recomendado: false },
      { veiculo: { id: "v2", plate: "BBB-2222", name: "Toco" }, cabeTudo: true, ocupacaoPct: 82.4, recomendado: true },
      { veiculo: { id: "v3", plate: "CCC-3333", name: "Truck" }, cabeTudo: true, ocupacaoPct: 54.6, recomendado: false },
    ];
    const opcoes = filtrarVeiculosCompativeisComparacao(sugestoes, "v2");
    expect(opcoes).toEqual([
      { id: "v3", placa: "CCC-3333", nome: "Truck", ocupacaoPct: 55, recomendado: false },
    ]);
  });
});
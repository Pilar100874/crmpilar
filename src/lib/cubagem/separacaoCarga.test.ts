import { describe, expect, it } from "vitest";
import { simularCarga, type VolumeCarga } from "./planejamentoCarga";
import { linhasDoPedido, moverPedidoNaEntrega, pedidosNaCarga, prepararLinhasSeparacao } from "./separacaoCarga";

const bau = { comprimento_interno_cm: 300, largura_interna_cm: 200, altura_interna_cm: 220, capacidade_peso_kg: 8000 };
const caixa = (d: Partial<VolumeCarga> & { id: string }): VolumeCarga => ({
  nome: d.id, sku: "", produtoIds: [d.id], quantidade: 1, comprimento: 100, largura: 100, altura: 100, peso: 50,
  formato: "retangular", tipo: "caixa", destino: "", ordemEntrega: 1, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null,
  ...d,
});

describe("separação da carga", () => {
  it("por pedido: aproveita a cubagem empilhando o pedido que sai antes sobre o que sai depois", () => {
    // Piso comporta 6 caixas; os dois pedidos somam 12, então o pedido 1 precisa subir no pedido 2
    const linhas = [
      caixa({ id: "p2", quantidade: 6, ordemEntrega: 2, pedidoId: "B", pedidoRotulo: "Pedido B" }),
      caixa({ id: "p1", quantidade: 6, ordemEntrega: 1, pedidoId: "A", pedidoRotulo: "Pedido A" }),
    ];
    const r = simularCarga(bau, prepararLinhasSeparacao(linhas, "pedido"));
    expect(r.posicoes).toHaveLength(12);
    expect(r.pendentes).toHaveLength(0);
    const emCima = r.posicoes.filter((p) => p.y > 1);
    expect(emCima.length).toBeGreaterThan(0);
    // Quem está em cima é sempre o pedido que sai antes (ordem 1), nunca o contrário
    for (const topo of emCima) {
      const base = r.posicoes.find((b) => Math.abs(b.y + b.altura - topo.y) < 1 && Math.abs(b.x - topo.x) < 1 && Math.abs(b.z - topo.z) < 1);
      expect((topo.ordemEntrega ?? 1) <= (base?.ordemEntrega ?? 1)).toBe(true);
    }
    expect(r.posicoes.find((p) => p.linhaId === "p1")?.pedidoRotulo).toBe("Pedido A");
  });

  it("por produto: junta o mesmo produto de pedidos diferentes e empilha um produto sobre o outro", () => {
    // Produto A (150 cm) ocupa todo o piso; o produto B (70 cm) só cabe em cima dele
    const linhas = [
      caixa({ id: "a1", produtoIds: ["A"], quantidade: 3, altura: 150, ordemEntrega: 1, pedidoId: "P1" }),
      caixa({ id: "b1", produtoIds: ["B"], quantidade: 6, altura: 70, ordemEntrega: 1, pedidoId: "P1", peso: 20 }),
      caixa({ id: "a2", produtoIds: ["A"], quantidade: 3, altura: 150, ordemEntrega: 2, pedidoId: "P2" }),
    ];
    const preparadas = prepararLinhasSeparacao(linhas, "produto");
    expect(preparadas[0]!.grupoId).toBe(preparadas[2]!.grupoId);
    expect(preparadas[0]!.grupoId).not.toBe(preparadas[1]!.grupoId);
    const r = simularCarga(bau, preparadas);
    expect(r.posicoes).toHaveLength(12);
    expect(r.pendentes).toHaveLength(0);
    const a = r.posicoes.filter((p) => p.linhaId === "a1" || p.linhaId === "a2");
    const b = r.posicoes.filter((p) => p.linhaId === "b1");
    expect(a.every((p) => p.y < 1)).toBe(true);
    expect(b.every((p) => p.y > 1)).toBe(true);
    // A ordem de entrega de cada pedido continua registrada no volume
    expect(new Set(a.map((p) => p.ordemEntrega))).toEqual(new Set([1, 2]));
  });

  it("monta as linhas do pedido somando itens repetidos e contando os que não têm produto", () => {
    const produto = { id: "x", nome: "Caixa X", comprimento: 50, largura: 40, altura: 30, peso_unitario: 5 } as never;
    const { linhas, ignorados } = linhasDoPedido(
      { id: "ped", rotulo: "Pedido #1", cliente: "ACME" },
      [{ produtoId: "x", quantidade: 2 }, { produtoId: "x", quantidade: 3 }, { produtoId: null, quantidade: 1 }, { produtoId: "sumiu", quantidade: 1 }],
      new Map([["x", produto]]),
      3,
    );
    expect(ignorados).toBe(2);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ quantidade: 5, pedidoId: "ped", cliente: "ACME", ordemEntrega: 3 });
  });

  it("troca a ordem de entrega entre pedidos vizinhos", () => {
    const linhas = [
      caixa({ id: "1", pedidoId: "A", ordemEntrega: 1 }),
      caixa({ id: "2", pedidoId: "B", ordemEntrega: 2 }),
      caixa({ id: "3", pedidoId: "B", ordemEntrega: 2 }),
    ];
    const novas = moverPedidoNaEntrega(linhas, "B", -1);
    expect(pedidosNaCarga(novas).map((p) => p.id)).toEqual(["B", "A"]);
    expect(novas.filter((l) => l.pedidoId === "B").every((l) => l.ordemEntrega === 1)).toBe(true);
  });
});

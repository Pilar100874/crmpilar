import { describe, expect, it } from "vitest";
import { calcularAnaliseEstoquePorFilial, isStatusProducao } from "./analiseEstoqueFilial";

describe("calcularAnaliseEstoquePorFilial", () => {
  const unidades = [
    { id: "u1", nome: "SP Embu", cidade: "Embu das Artes", uf: "SP" },
    { id: "u2", nome: "GO", cidade: "Goiânia", uf: "GO" },
  ];

  it("calcula saldo disponível, produção em andamento, pedidos por status e necessidade do mínimo por filial", () => {
    const res = calcularAnaliseEstoquePorFilial(
      unidades,
      [
        { unidade_id: "u1", saldo: 50, estoque_minimo: 40 },
        { unidade_id: "u2", saldo: 10, estoque_minimo: 25 },
      ],
      [
        { unidade_id: "u1", status: "finalizado", quantidade: 30, comprometido: true, em_producao: true },
        { unidade_id: "u1", status: "negociacao", quantidade: 15, comprometido: false },
        { unidade_id: "u2", status: "finalizado", quantidade: 12, comprometido: true },
      ],
    );

    const sp = res.filiais[0];
    expect(sp.saldoAtual).toBe(50);
    expect(sp.producaoEmAndamento).toBe(30);
    expect(sp.pedidosComprometidos).toBe(30);
    expect(sp.pedidosEmAberto).toBe(15);
    expect(sp.saldoDisponivel).toBe(50);
    expect(sp.saldoComAbertos).toBe(35);
    expect(sp.necessidadeMinimo).toBe(0);
    expect(sp.situacao).toBe("ok");
    expect(sp.porStatus.map((s) => [s.status, s.quantidade])).toEqual([
      ["finalizado", 30],
      ["negociacao", 15],
    ]);

    const go = res.filiais[1];
    expect(go.saldoDisponivel).toBe(-2);
    expect(go.necessidadeMinimo).toBe(27);
    expect(go.situacao).toBe("critico");

    expect(res.totais.saldoAtual).toBe(60);
    expect(res.totais.estoqueMinimo).toBe(65);
    expect(res.totais.saldoDisponivel).toBe(48);
    expect(res.totais.necessidadeMinimo).toBe(17);
  });

  it("preserva pedidos sem filial no consolidado e detecta status de produção", () => {
    const res = calcularAnaliseEstoquePorFilial(
      unidades,
      [{ unidade_id: "u1", saldo: 20, estoque_minimo: 15 }],
      [{ unidade_id: null, status: "pendente", quantidade: 8, comprometido: true }],
    );

    expect(res.semFilial.pedidosComprometidos).toBe(8);
    expect(res.totais.saldoDisponivel).toBe(12);
    expect(res.totais.necessidadeMinimo).toBe(3);
    expect(isStatusProducao("em_producao")).toBe(true);
    expect(isStatusProducao("entregue")).toBe(false);
  });
});
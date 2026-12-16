import { describe, expect, it } from "vitest";
import { progressoSeparacao } from "./progressoSeparacao";
import { acoesDoEstagio, estagioDoPedido } from "./estagiosPedido";

describe("percentual de separação do item por setor", () => {
  it("item pego em dois setores mostra o percentual de cada um sobre o pedido", () => {
    const p = progressoSeparacao([{ produtoId: "a", nome: "Bobina", quantidade: 10 }], [
      { produtoId: "a", setor: "SL", quantidade: 4 }, { produtoId: "a", setor: "Bobinas", quantidade: 2 }, { produtoId: "a", setor: "SL", quantidade: 1 },
    ]);
    expect(p.linhas[0].setores).toEqual([{ setor: "Bobinas", quantidade: 2, percentual: 20 }, { setor: "SL", quantidade: 5, percentual: 50 }]);
    expect(p.linhas[0].percentual).toBe(70);
    expect(p.linhas[0].falta).toBe(3);
  });
  it("o percentual do pedido é a média dos itens", () => {
    const p = progressoSeparacao([{ produtoId: "a", quantidade: 10 }, { produtoId: "b", quantidade: 4 }], [{ produtoId: "a", setor: "SL", quantidade: 10 }]);
    expect(p.percentual).toBe(50);
  });
  it("depois do faturamento parcial, o que faltou aparece como saldo e não como falta", () => {
    // Pedido de 10: 4 separados e faturados, 6 foram para o pedido de saldo.
    const p = progressoSeparacao([{ produtoId: "a", quantidade: 4, quantidadeOriginal: 10 }], [{ produtoId: "a", setor: "SL", quantidade: 4 }], [{ produtoId: "a", quantidade: 6, pedidoId: "s1" }]);
    expect(p.linhas[0]).toMatchObject({ pedida: 10, separada: 4, percentual: 40, saldo: 6, falta: 0, pedidosSaldo: ["s1"] });
    expect(p.temSaldo).toBe(true);
  });
  it("pedido sem nada separado fica em 0%", () => {
    const p = progressoSeparacao([{ produtoId: "a", quantidade: 3 }], []);
    expect(p.percentual).toBe(0);
    expect(p.temSeparacao).toBe(false);
  });
});

describe("etapa Saldo", () => {
  it("pedido de saldo liberado fica na etapa Saldo", () => {
    expect(estagioDoPedido({ etapa: "pedido", saldo_do_pedido_id: "x" })).toBe("saldo");
  });
  it("pedido comum continua em Pedido", () => {
    expect(estagioDoPedido({ etapa: "pedido", saldo_do_pedido_id: null })).toBe("pedido");
  });
  it("saldo enviado para faturar sai da etapa Saldo", () => {
    expect(estagioDoPedido({ etapa: "a_faturar", saldo_do_pedido_id: "x" })).toBe("a_faturar");
  });
  it("da etapa Saldo o pedido só segue para faturar", () => {
    expect(acoesDoEstagio("saldo").map(a => a.para)).toEqual(["a_faturar"]);
  });
});

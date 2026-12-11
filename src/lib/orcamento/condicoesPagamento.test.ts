import { describe, expect, it } from "vitest";
import { simularCondicao, ajustarPreco, condicaoAVista, condicoesDoTipo, descreverAjuste, motivoForaDaRegra, opcoesDeCondicao, pendenciaCondicao, trocarAjuste } from "./condicoesPagamento";
import { pendenciasPrevistas } from "./pendenciasAprovacao";

const aVista = { id: "v", nome: "À vista", valor_minimo: 0, valor_maximo: null, ativo: true, a_vista: true };
const d30 = { id: "30", nome: "30 dias", valor_minimo: 0, valor_maximo: 1000, ativo: true, a_vista: false };
const d60 = { id: "60", nome: "60 dias", valor_minimo: 1000, valor_maximo: null, ativo: true, a_vista: false };
const lista = [aVista, d30, d60];
const ids = (o: { id: string }[]) => o.map((x) => x.id);

describe("condições de pagamento do pedido", () => {
  it("mostra somente as condições dentro do valor mínimo e máximo", () => {
    expect(ids(opcoesDeCondicao(lista, 500, false, false))).toEqual(["v", "30"]);
    expect(ids(opcoesDeCondicao(lista, 1000, false, false))).toEqual(["v", "30", "60"]);
    expect(ids(opcoesDeCondicao(lista, 1000.01, false, false))).toEqual(["v", "60"]);
  });
  it("na primeira compra só oferece pagamento à vista", () => {
    expect(ids(opcoesDeCondicao(lista, 500, true, false))).toEqual(["v"]);
    expect(condicaoAVista(lista)?.id).toBe("v");
    expect(motivoForaDaRegra(d30, 500, true)).toBe("Primeira compra exige pagamento à vista");
  });
  it("com mostrar todas, lista as demais marcadas como fora da regra", () => {
    const todas = opcoesDeCondicao(lista, 500, true, true);
    expect(ids(todas)).toEqual(["v", "30", "60"]);
    expect(todas.map((o) => !!o.foraDaRegra)).toEqual([false, true, true]);
  });
  it("condição fora da regra manda o pedido para aprovação; dentro da regra não", () => {
    expect(pendenciaCondicao(d60, 500, false)?.tipo).toBe("condicao_fora_regra");
    expect(pendenciaCondicao(d30, 500, true)?.tipo).toBe("condicao_fora_regra");
    expect(pendenciaCondicao(d30, 500, false)).toBeNull();
    expect(pendenciaCondicao(aVista, 500, true)).toBeNull();
    const p = pendenciasPrevistas({ itens: [], descontoMaximo: 0, valorTotal: 500, condicao: pendenciaCondicao(d60, 500, false) });
    expect(p.map((x) => x.tipo)).toEqual(["condicao_fora_regra"]);
  });
  it("sem tipo de pagamento não oferece condição; com tipo, só as cadastradas nele", () => {
    const semTipo = { ...d30, id: "s" };
    const comTipo = [aVista, semTipo, { ...d30, tipo_pagamento_id: "boleto" }, { ...d60, tipo_pagamento_id: "cartao" }];
    expect(condicoesDoTipo(comTipo, "")).toEqual([]);
    expect(ids(condicoesDoTipo(comTipo, "boleto"))).toEqual(["v", "30"]);
    expect(ids(condicoesDoTipo([{ ...aVista, tipo_pagamento_id: "pix" }, semTipo], "boleto"))).toEqual([]);
  });
  it("aplica acréscimo ou desconto da condição no preço e troca um pelo outro", () => {
    expect(ajustarPreco(100, 3)).toBe(103);
    expect(ajustarPreco(100, -2)).toBe(98);
    expect(ajustarPreco(100, 0)).toBe(100);
    expect(trocarAjuste(103, 3, -2)).toBe(98);
    expect(trocarAjuste(trocarAjuste(10.01, 0, -5), -5, 0)).toBe(10.01);
    expect(descreverAjuste(3)).toBe("acréscimo de 3%");
    expect(descreverAjuste(-2.5)).toBe("desconto de 2,5%");
    expect(descreverAjuste(0)).toBe("");
  });
  it("mantém na lista a condição já escolhida, mesmo fora da regra", () => {
    expect(ids(opcoesDeCondicao(lista, 500, false, false, "60"))).toEqual(["v", "30", "60"]);
  });
  it("simula a condição sobre o pedido: troca o ajuste, divide as parcelas e avisa quando sai da regra", () => {
    const tres = { ...d60, ajuste_preco_percentual: 5, parcelas: 3, intervalo_dias: 30 };
    // pedido de 1.030 já com 3% embutido = 1.000 sem ajuste
    const s = simularCondicao(tres, 1030, 3, false);
    expect(s.total).toBe(1050);
    expect(s.diferenca).toBe(50);
    expect(s.parcelas).toEqual([{ numero: 1, valor: 350, dias: 30 }, { numero: 2, valor: 350, dias: 60 }, { numero: 3, valor: 350, dias: 90 }]);
    expect(s.foraDaRegra).toBeNull();
    const centavo = simularCondicao({ ...tres, ajuste_preco_percentual: 0, valor_minimo: 0 }, 100, 0, false);
    expect(centavo.parcelas.map((p) => p.valor)).toEqual([33.33, 33.33, 33.34]);
    const vista = simularCondicao({ ...aVista, ajuste_preco_percentual: -2 }, 1000, 0, true);
    expect(vista).toMatchObject({ total: 980, diferenca: -20, parcelas: [{ numero: 1, valor: 980, dias: 0 }], foraDaRegra: null });
    expect(simularCondicao(tres, 1000, 0, true).foraDaRegra).toBe("Primeira compra exige pagamento à vista");
  });
});

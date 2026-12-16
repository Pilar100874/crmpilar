import { describe, expect, it } from "vitest";
import { avaliarColeta, descreverAjuste, unidadePorMedida } from "./ajusteSeparacao";

describe("separar quantidade diferente do pedido", () => {
  it("pegar menos em um endereço deixa o resto para outro local", () => {
    expect(avaliarColeta({ pedida: 5, falta: 5, noEndereco: 10, digitada: 2, unidade: "un" })).toEqual({ situacao: "menos", resta: 3 });
  });
  it("fechar o item com menos ajusta o pedido para o que foi separado", () => {
    // 200 kg pedidos, 100 já separados, mais 80 agora: o pedido passa a 180 kg.
    expect(avaliarColeta({ pedida: 200, falta: 100, noEndereco: 500, digitada: 80, unidade: "kg", fechar: true })).toEqual({ situacao: "menos", resta: 0, pedidoDepois: 180 });
  });
  it("produto por peso pode passar do pedido: 200 kg pedidos, 210 kg separados", () => {
    expect(avaliarColeta({ pedida: 200, falta: 200, noEndereco: 500, digitada: 210, unidade: "KG" })).toEqual({ situacao: "mais", resta: 0, pedidoDepois: 210 });
  });
  it("produto contado por unidade nunca passa do pedido", () => {
    const r = avaliarColeta({ pedida: 5, falta: 5, noEndereco: 10, digitada: 6, unidade: "un" });
    expect(r.erro).toBe("Este pedido só precisa de 5 un.");
    expect(r.pedidoDepois).toBeUndefined();
  });
  it("não deixa pegar mais do que o endereço tem", () => {
    expect(avaliarColeta({ pedida: 200, falta: 200, noEndereco: 150, digitada: 180, unidade: "kg" }).erro).toBe("Este endereço só tem 150 kg.");
  });
  it("quantidade exata não muda o pedido e zero não é coleta", () => {
    expect(avaliarColeta({ pedida: 5, falta: 5, noEndereco: 10, digitada: 5, unidade: "un" })).toEqual({ situacao: "igual", resta: 0 });
    expect(avaliarColeta({ pedida: 5, falta: 5, noEndereco: 10, digitada: 0, unidade: "un", fechar: true })).toEqual({ situacao: "nada", resta: 5 });
  });
  it("só peso ou medida conta como unidade que pode exceder", () => {
    expect(["kg", " M ", "l", "m²"].every(unidadePorMedida)).toBe(true);
    expect(["un", "cx", "pc", "", null].some(unidadePorMedida)).toBe(false);
  });
  it("mostra o pedido original ao lado do que foi separado", () => {
    expect(descreverAjuste(200, 180, "kg")).toBe("Pedido original: 200 kg · separado: 180 kg");
    expect(descreverAjuste(null, 180, "kg")).toBe("");
    expect(descreverAjuste(180, 180, "kg")).toBe("");
  });
});

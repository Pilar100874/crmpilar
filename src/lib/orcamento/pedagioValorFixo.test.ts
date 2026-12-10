import { describe, expect, it } from "vitest";
import { lerValorFixoDigitado, valorFixoVigente } from "./pedagioValorFixo";

const fixo = (usar: boolean, valor: unknown) => ({ provider: "valor_fixo", ativo: false, configuracoes: { usar, valor } });

describe("valor fixo de pedágio", () => {
  it("vale quando nenhum provedor está ativo", () => {
    expect(valorFixoVigente([fixo(true, 150)])).toBe(150);
    expect(valorFixoVigente([fixo(true, 150), { provider: "simplesapi", ativo: false }])).toBe(150);
  });

  it("não vale com um provedor ativo", () => {
    expect(valorFixoVigente([fixo(true, 150), { provider: "simplesapi", ativo: true }])).toBeNull();
  });

  it("não vale desligado ou sem valor", () => {
    expect(valorFixoVigente([fixo(false, 150)])).toBeNull();
    expect(valorFixoVigente([fixo(true, null)])).toBeNull();
    expect(valorFixoVigente([])).toBeNull();
  });

  it("lê o valor digitado em reais", () => {
    expect(lerValorFixoDigitado("1.234,56")).toBe(1234.56);
    expect(lerValorFixoDigitado("80")).toBe(80);
    expect(lerValorFixoDigitado("0")).toBe(0);
    expect(lerValorFixoDigitado("-5")).toBeNull();
    expect(lerValorFixoDigitado("abc")).toBeNull();
    expect(lerValorFixoDigitado("")).toBeNull();
  });
});

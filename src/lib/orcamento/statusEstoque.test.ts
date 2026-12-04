import { describe, expect, it } from "vitest";
import { statusEstoqueProduto } from "./statusEstoque";

describe("statusEstoqueProduto", () => {
  it("classifica saldo zerado ou negativo como sem estoque", () => {
    expect(statusEstoqueProduto(0, 5)).toBe("sem_estoque");
    expect(statusEstoqueProduto(-2, 5)).toBe("sem_estoque");
    expect(statusEstoqueProduto(0, null)).toBe("sem_estoque");
  });

  it("marca estoque baixo quando o saldo atinge ou fica abaixo do mínimo", () => {
    expect(statusEstoqueProduto(3, 5)).toBe("baixo");
    expect(statusEstoqueProduto(5, 5)).toBe("baixo");
  });

  it("considera o saldo normal quando passa do mínimo informado", () => {
    expect(statusEstoqueProduto(6, 5)).toBe("ok");
    expect(statusEstoqueProduto(120, 0)).toBe("ok");
    expect(statusEstoqueProduto(120, null)).toBe("ok");
  });

  it("não inventa status quando o saldo não foi carregado", () => {
    expect(statusEstoqueProduto(null, 5)).toBe("desconhecido");
    expect(statusEstoqueProduto(undefined, 5)).toBe("desconhecido");
    expect(statusEstoqueProduto(Number.NaN, 5)).toBe("desconhecido");
  });
});

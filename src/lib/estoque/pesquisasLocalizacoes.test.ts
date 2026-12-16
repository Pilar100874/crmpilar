import { describe, expect, it } from "vitest";
import { pesquisasParaLimpar } from "./pesquisasLocalizacoes";

describe("pesquisas das localizações", () => {
  it("limpa todas as pesquisas pelo botão geral", () => {
    expect(pesquisasParaLimpar(null)).toEqual(["endereco", "produto", "leitura", "contagem", "picking"]);
  });
  it.each([
    ["endereco", ["produto", "leitura", "contagem", "picking"]],
    ["produto", ["endereco", "leitura", "contagem", "picking"]],
    ["leitura", ["endereco", "produto", "contagem", "picking"]],
    ["contagem", ["endereco", "produto", "leitura", "picking"]],
    ["picking", ["endereco", "produto", "leitura", "contagem"]],
  ] as const)("ao usar %s elimina somente as pesquisas anteriores", (tipo, anteriores) => {
    expect(pesquisasParaLimpar(tipo)).toEqual(anteriores);
  });
});
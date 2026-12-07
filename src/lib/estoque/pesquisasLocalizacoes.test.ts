import { describe, expect, it } from "vitest";
import { pesquisasParaLimpar } from "./pesquisasLocalizacoes";

describe("pesquisas das localizações", () => {
  it("limpa todas as pesquisas pelo botão geral", () => {
    expect(pesquisasParaLimpar(null)).toEqual(["endereco", "produto", "leitura", "contagem"]);
  });
  it.each([
    ["endereco", ["produto", "leitura", "contagem"]],
    ["produto", ["endereco", "leitura", "contagem"]],
    ["leitura", ["endereco", "produto", "contagem"]],
    ["contagem", ["endereco", "produto", "leitura"]],
  ] as const)("ao usar %s elimina somente as pesquisas anteriores", (tipo, anteriores) => {
    expect(pesquisasParaLimpar(tipo)).toEqual(anteriores);
  });
});
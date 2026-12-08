import { describe, expect, it } from "vitest";
import { alternarSelecao, origensParaMover } from "./selecaoPosicoes";

describe("seleção de várias posições", () => {
  it("Ctrl/⌘ + clique inclui a posição e um segundo clique a retira", () => {
    expect(alternarSelecao(["a"], "b")).toEqual(["a", "b"]);
    expect(alternarSelecao(["a", "b"], "a")).toEqual(["b"]);
  });
  it("move só o conteúdo das posições com produto e nunca do próprio destino", () => {
    expect(origensParaMover(["a", "b", "c"], new Set(["a", "c"]), "c")).toEqual(["a"]);
    expect(origensParaMover(["a", "b"], new Set(["a", "b"]))).toEqual(["a", "b"]);
  });
});

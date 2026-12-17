import { describe, expect, it } from "vitest";
import { filialInicial, podeTrocarUnidade } from "./unidadeSelecionada";

describe("unidade escolhida no menu principal", () => {
  const opcoes = [{ id: "embu" }, { id: "pr" }];

  it("a tela abre na unidade escolhida pelo usuário", () => {
    expect(filialInicial("pr", opcoes, "todas")).toBe("pr");
  });

  it("sem unidade escolhida, ou com uma que a tela não oferece, a tela abre sem filtro", () => {
    expect(filialInicial(null, opcoes, "todas")).toBe("todas");
    expect(filialInicial("go", opcoes, "todas")).toBe("todas");
  });

  it("só troca de unidade quem tem outra unidade liberada além da atual", () => {
    expect(podeTrocarUnidade([{ id: "embu", nome: "SP Embu", atual: true }])).toBe(false);
    expect(podeTrocarUnidade([{ id: "embu", nome: "SP Embu", atual: true }, { id: "pr", nome: "PR", atual: false }])).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { deveFecharDetalhesNoClique } from "./fecharDetalhesAoClicarFora";

function criarElemento(seletorQueCombina: string | null) {
  return {
    closest(seletor: string) {
      if (!seletorQueCombina) return null;
      return seletor.includes(seletorQueCombina) ? {} : null;
    },
  } as unknown as Element;
}

describe("deveFecharDetalhesNoClique", () => {
  it("fecha ao clicar em qualquer elemento fora do painel de detalhes", () => {
    expect(deveFecharDetalhesNoClique(criarElemento(null))).toBe(true);
  });

  it("nao fecha ao clicar dentro do proprio painel de detalhes", () => {
    expect(deveFecharDetalhesNoClique(criarElemento("[data-painel-detalhes-cliente]"))).toBe(false);
  });

  it("nao fecha ao clicar no botao de alternar detalhes para evitar reabertura", () => {
    expect(deveFecharDetalhesNoClique(criarElemento("[data-toggle-detalhes-cliente]"))).toBe(false);
  });

  it("nao fecha ao clicar em dialogos, portais Radix ou toasts abertos sobre os detalhes", () => {
    expect(deveFecharDetalhesNoClique(criarElemento('[role="dialog"]'))).toBe(false);
    expect(deveFecharDetalhesNoClique(criarElemento('[role="alertdialog"]'))).toBe(false);
    expect(deveFecharDetalhesNoClique(criarElemento("[data-radix-portal]"))).toBe(false);
    expect(deveFecharDetalhesNoClique(criarElemento("[data-radix-popper-content-wrapper]"))).toBe(false);
    expect(deveFecharDetalhesNoClique(criarElemento("[data-sonner-toaster]"))).toBe(false);
  });

  it("ignora alvo nulo ou sem closest", () => {
    expect(deveFecharDetalhesNoClique(null)).toBe(false);
    expect(deveFecharDetalhesNoClique({} as EventTarget)).toBe(false);
  });
});
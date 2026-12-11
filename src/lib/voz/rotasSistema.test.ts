import { describe, expect, it } from "vitest";
import { matchRotaPorFala, ROTAS_SISTEMA } from "./rotasSistema";

describe("acesso a orçamentos por voz", () => {
  it("leva o pedido de abrir orçamento para o Atendimento", () => {
    expect(matchRotaPorFala("abrir orçamento")?.path).toBe("/atendimento");
  });

  it("não oferece a antiga tela independente", () => {
    expect(ROTAS_SISTEMA.some(rota => rota.path === "/orcamentos")).toBe(false);
  });
});

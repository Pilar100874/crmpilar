import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));

import { conciliarPendencias } from "./pendenciasNoSistema";

describe("pendências de atendimento salvas no sistema", () => {
  it("mostra em outro aparelho o cliente que ficou a finalizar, com o resultado escolhido", () => {
    const r = conciliarPendencias([{ customer_id: "maria", flag_id: "f1", resultado_nome: "Sem interesse" }, { customer_id: "joao", flag_id: null, resultado_nome: null }], {}, {});
    expect(r.ids).toEqual(["maria", "joao"]);
    expect(r.resultados).toEqual({ maria: { flagId: "f1", nome: "Sem interesse" } });
  });

  it("tira da lista o cliente finalizado em outro aparelho", () => {
    expect(conciliarPendencias([], {}, { maria: { flagId: null, nome: "x" } })).toEqual({ ids: [], resultados: {} });
  });

  it("não devolve o cliente finalizado aqui enquanto a remoção não chega ao sistema", () => {
    const r = conciliarPendencias([{ customer_id: "maria", flag_id: null, resultado_nome: null }], { maria: "remover" }, {});
    expect(r.ids).toEqual([]);
  });

  it("mantém a pendência marcada sem rede até ser gravada", () => {
    const r = conciliarPendencias([], { ana: "salvar" }, { ana: { flagId: "f2", nome: "Retornar" } });
    expect(r.ids).toEqual(["ana"]);
    expect(r.resultados.ana).toEqual({ flagId: "f2", nome: "Retornar" });
  });
});

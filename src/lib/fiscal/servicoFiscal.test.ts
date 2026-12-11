import { beforeEach, describe, expect, it, vi } from "vitest";
import { FunctionsHttpError } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: mocks.getSession, refreshSession: mocks.refreshSession },
    functions: { invoke: mocks.invoke },
  },
}));

import { chamarFiscal } from "./servicoFiscal";

const sessao = (token: string, expires_at = Math.floor(Date.now() / 1000) + 3600) => ({
  access_token: token,
  expires_at,
});

describe("chamadas autenticadas dos serviços fiscais", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: sessao("token-atual") }, error: null });
    mocks.refreshSession.mockResolvedValue({ data: { session: sessao("token-renovado") }, error: null });
    mocks.invoke.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it("envia o token atual sem renovar uma sessão ainda válida", async () => {
    await expect(chamarFiscal("fiscal-engine", { acao: "testar" })).resolves.toEqual({ ok: true });
    expect(mocks.refreshSession).not.toHaveBeenCalled();
    expect(mocks.invoke).toHaveBeenCalledWith("fiscal-engine", {
      body: { acao: "testar" },
      headers: { Authorization: "Bearer token-atual" },
    });
  });

  it("renova antes da chamada quando faltam menos de 60 segundos para expirar", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: sessao("token-antigo", Math.floor(Date.now() / 1000) + 30) },
      error: null,
    });
    await chamarFiscal("fiscal-engine", { acao: "testar" });
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith("fiscal-engine", expect.objectContaining({
      headers: { Authorization: "Bearer token-renovado" },
    }));
  });

  it("renova e tenta apenas mais uma vez quando a função responde 401", async () => {
    mocks.invoke
      .mockResolvedValueOnce({ data: null, error: new FunctionsHttpError(new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401 })) })
      .mockResolvedValueOnce({ data: { coletor_online: true }, error: null });
    await expect(chamarFiscal("fiscal-engine", { acao: "testar" })).resolves.toEqual({ coletor_online: true });
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
    expect(mocks.invoke).toHaveBeenLastCalledWith("fiscal-engine", expect.objectContaining({
      headers: { Authorization: "Bearer token-renovado" },
    }));
  });

  it("não entra em repetição se a sessão renovada também for recusada", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401 })),
    });
    await expect(chamarFiscal("fiscal-engine", { acao: "testar" })).rejects.toThrow("Sua sessão expirou. Entre novamente para continuar.");
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("não chama a função sem uma sessão", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await expect(chamarFiscal("fiscal-engine", { acao: "testar" })).rejects.toThrow("Sua sessão expirou. Entre novamente para continuar.");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});

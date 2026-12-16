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

import { chamarFuncaoAutenticada, ERRO_SESSAO } from "./chamarFuncaoAutenticada";

const sessao = (token: string, expires_at = Math.floor(Date.now() / 1000) + 3600) => ({
  access_token: token,
  expires_at,
});

const erroHttp = (status: number, mensagem: string) => new FunctionsHttpError(
  new Response(JSON.stringify({ error: mensagem, success: false, emails: [] }), { status }),
);

describe("chamadas autenticadas de funções", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: sessao("token-atual") }, error: null });
    mocks.refreshSession.mockResolvedValue({ data: { session: sessao("token-renovado") }, error: null });
    mocks.invoke.mockResolvedValue({ data: { success: true, emails: [] }, error: null });
  });

  it("renova uma sessão prestes a expirar antes de consultar", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: sessao("token-antigo", Math.floor(Date.now() / 1000) + 30) },
      error: null,
    });

    await chamarFuncaoAutenticada("gmail-fetch-emails", { folder: "INBOX" });

    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith("gmail-fetch-emails", {
      body: { folder: "INBOX" },
      headers: { Authorization: "Bearer token-renovado" },
    });
  });

  it("renova e repete uma vez quando a função responde 401", async () => {
    mocks.invoke
      .mockResolvedValueOnce({ data: null, error: erroHttp(401, "Unauthorized") })
      .mockResolvedValueOnce({ data: { success: true, emails: [{ id: "email-1" }] }, error: null });

    await expect(chamarFuncaoAutenticada("gmail-fetch-emails", {})).resolves.toEqual({
      success: true,
      emails: [{ id: "email-1" }],
    });
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });

  it("também recupera o erro Unauthorized devolvido como 500 pela versão anterior", async () => {
    mocks.invoke
      .mockResolvedValueOnce({ data: null, error: erroHttp(500, "Unauthorized") })
      .mockResolvedValueOnce({ data: { success: true, emails: [] }, error: null });

    await expect(chamarFuncaoAutenticada("gmail-fetch-emails", {})).resolves.toEqual({ success: true, emails: [] });
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });

  it("não repete indefinidamente quando a sessão renovada também é recusada", async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: erroHttp(401, "Unauthorized") });

    await expect(chamarFuncaoAutenticada("gmail-fetch-emails", {})).rejects.toThrow(ERRO_SESSAO);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("mostra o motivo real de uma falha do Gmail sem renovar a sessão", async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: erroHttp(500, "Erro ao listar emails: permissão insuficiente") });

    await expect(chamarFuncaoAutenticada("gmail-fetch-emails", {})).rejects.toThrow(
      "Erro ao listar emails: permissão insuficiente",
    );
    expect(mocks.refreshSession).not.toHaveBeenCalled();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });
});

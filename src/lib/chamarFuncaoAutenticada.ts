import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const MARGEM_RENOVACAO_MS = 60_000;
export const ERRO_SESSAO = "Sua sessão expirou. Entre novamente para continuar.";

async function sessaoParaFuncao() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(ERRO_SESSAO);

  let sessao = data.session;
  const expiraEm = (sessao?.expires_at ?? 0) * 1000;
  if (sessao && expiraEm - Date.now() < MARGEM_RENOVACAO_MS) {
    const { data: renovada, error: erroRenovacao } = await supabase.auth.refreshSession();
    if (erroRenovacao || !renovada.session?.access_token) throw new Error(ERRO_SESSAO);
    sessao = renovada.session;
  }

  if (!sessao?.access_token) throw new Error(ERRO_SESSAO);
  return sessao;
}

async function analisarErro(error: unknown) {
  if (!(error instanceof Error)) {
    return { mensagem: "Falha ao consultar o serviço.", sessaoRecusada: false };
  }

  let mensagem = error.message;
  let status: number | null = null;
  let codigo = "";

  if (error instanceof FunctionsHttpError) {
    status = error.context.status;
    try {
      const corpo = await error.context.text();
      const resposta = JSON.parse(corpo) as { error?: unknown; message?: unknown };
      codigo = typeof resposta.error === "string" ? resposta.error : "";
      mensagem = codigo || (typeof resposta.message === "string" ? resposta.message : mensagem);
    } catch {
      // Mantém a mensagem original quando a resposta não trouxer JSON.
    }
  }

  // Durante a transição, a função podia devolver a sessão recusada como 500.
  const sessaoRecusada = status === 401 || (
    status === 500 && ["unauthorized", "authorization header required"].includes(codigo.toLowerCase())
  );

  return { mensagem: sessaoRecusada ? ERRO_SESSAO : mensagem, sessaoRecusada };
}

/** Envia sempre o token atual e renova a sessão uma única vez se ela for recusada. */
export async function chamarFuncaoAutenticada<T = unknown>(fn: string, body: unknown): Promise<T> {
  let sessao = await sessaoParaFuncao();

  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const { data, error } = await supabase.functions.invoke(fn, {
      body,
      headers: { Authorization: `Bearer ${sessao.access_token}` },
    });

    if (!error) {
      if (data && typeof data === "object" && "error" in data && data.error) {
        throw new Error(typeof data.error === "string" ? data.error : "Falha ao consultar o serviço.");
      }
      return data as T;
    }

    const causa = await analisarErro(error);
    if (causa.sessaoRecusada && tentativa === 0) {
      const { data: renovada, error: erroRenovacao } = await supabase.auth.refreshSession();
      if (!erroRenovacao && renovada.session?.access_token) {
        sessao = renovada.session;
        continue;
      }
    }

    throw new Error(causa.sessaoRecusada ? ERRO_SESSAO : causa.mensagem);
  }

  throw new Error(ERRO_SESSAO);
}

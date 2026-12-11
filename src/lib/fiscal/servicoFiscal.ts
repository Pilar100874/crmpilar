import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";

const MARGEM_RENOVACAO_MS = 60_000;
const ERRO_SESSAO = "Sua sessão expirou. Entre novamente para continuar.";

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

async function mensagemDoErro(error: unknown) {
  if (!(error instanceof Error)) return "Falha ao consultar o serviço fiscal.";
  let mensagem = error.message;
  if (error instanceof FunctionsHttpError) {
    try {
      const r = await error.context.json();
      mensagem = typeof r.error === "string" ? r.error : JSON.stringify(r.error);
    } catch { /* retorno sem JSON */ }
  }
  return mensagem;
}

export async function chamarFiscal(fn: string, body: unknown) {
  let sessao = await sessaoParaFuncao();
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const { data, error } = await supabase.functions.invoke(fn, {
      body,
      headers: { Authorization: `Bearer ${sessao.access_token}` },
    });
    if (!error) {
      if (data?.error) throw new Error(data.error);
      return data;
    }
    const sessaoRecusada = error instanceof FunctionsHttpError && error.context.status === 401;
    if (sessaoRecusada && tentativa === 0) {
      const { data: renovada, error: erroRenovacao } = await supabase.auth.refreshSession();
      if (!erroRenovacao && renovada.session?.access_token) {
        sessao = renovada.session;
        continue;
      }
      throw new Error(ERRO_SESSAO);
    }
    if (sessaoRecusada) throw new Error(ERRO_SESSAO);
    throw new Error(await mensagemDoErro(error));
  }
  throw new Error(ERRO_SESSAO);
}

/** Contrato com motor fiscal próprio; não produz autorizações simuladas. */
export const FiscalEmissionEngine = { executar: (body: unknown) => chamarFiscal("fiscal-engine", body) };
export const SystaxTaxService = { calcular: (body: unknown) => chamarFiscal("systax-calcular", body) };

export async function baixarArquivoFiscal(nota_id: string, tipo: "xml" | "danfe") {
  let data: unknown;
  try {
    data = await chamarFiscal("fiscal-engine", { acao: "arquivo", nota_id });
  } catch (error) {
    if (error instanceof Error && error.message === ERRO_SESSAO) throw error;
    throw new Error("XML autorizado indisponível. Consulte a situação da nota.");
  }
  const xml = typeof data === "string" ? data : data instanceof Blob ? await data.text() : "";
  if (!xml.includes("<nfeProc")) throw new Error("A nota ainda não tem XML autorizado.");
  if (tipo === "danfe") {
    const { gerarDanfe } = await import("./danfe");
    gerarDanfe(xml).save(`DANFE-${nota_id}.pdf`);
    return;
  }
  const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `NFe-${nota_id}.xml`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

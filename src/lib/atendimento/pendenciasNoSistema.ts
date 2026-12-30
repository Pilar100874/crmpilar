import { supabase } from "@/integrations/supabase/client";

/**
 * Clientes com interação registrada e sem data de próximo contato.
 * A lista vale para o atendente em qualquer aparelho: o sistema guarda cada
 * pendência e o navegador mantém só uma cópia para leitura imediata, mais a
 * fila do que ainda não chegou ao sistema (sem rede, por exemplo).
 */
const CHAVE_PENDENTES = "atendimento_pendentes_finalizar";
const CHAVE_RESULTADOS = "atendimento_resultados_pendentes";
const CHAVE_FILA = "atendimento_pendencias_fila";
const CHAVE_DONO = "atendimento_pendencias_dono";
const TABELA = "atendimento_pendencias_finalizacao";
export const EVENTO_PENDENCIAS = "atendimento:pendencias-alteradas";
export const EVENTO_RESULTADO = "atendimento:resultado-selecionado";

export interface ResultadoPendente {
  flagId: string | null;
  nome: string;
}
export type OperacaoPendencia = "salvar" | "remover";
export type FilaPendencias = Record<string, OperacaoPendencia>;
export interface PendenciaSalva {
  customer_id: string;
  flag_id: string | null;
  resultado_nome: string | null;
}

/**
 * Junta o que está salvo no sistema com o que este aparelho ainda não conseguiu
 * enviar: o sistema manda, exceto no que a fila local ainda está por gravar.
 */
export function conciliarPendencias(
  salvas: readonly PendenciaSalva[],
  fila: FilaPendencias,
  resultadosLocais: Record<string, ResultadoPendente>,
): { ids: string[]; resultados: Record<string, ResultadoPendente> } {
  const ids: string[] = [];
  const resultados: Record<string, ResultadoPendente> = {};
  for (const s of salvas) {
    if (fila[s.customer_id] || ids.includes(s.customer_id)) continue;
    ids.push(s.customer_id);
    if (s.flag_id || s.resultado_nome) resultados[s.customer_id] = { flagId: s.flag_id, nome: s.resultado_nome ?? "" };
  }
  for (const [id, op] of Object.entries(fila)) {
    if (op !== "salvar") continue;
    ids.push(id);
    if (resultadosLocais[id]) resultados[id] = resultadosLocais[id];
  }
  return { ids, resultados };
}

function lerJson<T>(chave: string, padrao: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(chave) || "null");
    return v ?? padrao;
  } catch {
    return padrao;
  }
}
const gravarJson = (chave: string, valor: unknown) => {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* armazenamento indisponível */ }
};
const lerResultados = () => lerJson<Record<string, ResultadoPendente>>(CHAVE_RESULTADOS, {});
const lerFila = () => lerJson<FilaPendencias>(CHAVE_FILA, {});
const avisar = () => window.dispatchEvent(new CustomEvent(EVENTO_PENDENCIAS));

export function lerPendencias(): string[] {
  const v = lerJson<unknown>(CHAVE_PENDENTES, []);
  return Array.isArray(v) ? (v as string[]) : [];
}

export function lerResultadoPendente(contactId?: string | null): ResultadoPendente | null {
  if (!contactId) return null;
  return lerResultados()[contactId] ?? null;
}

function enfileirar(contactId: string, op: OperacaoPendencia) {
  gravarJson(CHAVE_FILA, { ...lerFila(), [contactId]: op });
  void enviarFila();
}

export function marcarPendencia(contactId?: string | null) {
  if (!contactId) return;
  const atual = lerPendencias();
  if (atual.includes(contactId)) return;
  gravarJson(CHAVE_PENDENTES, [...atual, contactId]);
  avisar();
  enfileirar(contactId, "salvar");
}

export function salvarResultadoPendente(contactId: string, resultado: ResultadoPendente) {
  gravarJson(CHAVE_RESULTADOS, { ...lerResultados(), [contactId]: resultado });
  const atual = lerPendencias();
  if (!atual.includes(contactId)) { gravarJson(CHAVE_PENDENTES, [...atual, contactId]); avisar(); }
  enfileirar(contactId, "salvar");
  window.dispatchEvent(new CustomEvent(EVENTO_RESULTADO, { detail: { contactId, ...resultado } }));
}

export function limparPendencia(contactId: string) {
  const resultados = lerResultados();
  delete resultados[contactId];
  gravarJson(CHAVE_RESULTADOS, resultados);
  gravarJson(CHAVE_PENDENTES, lerPendencias().filter((id) => id !== contactId));
  avisar();
  enfileirar(contactId, "remover");
}

// ---------- Envio e leitura no sistema ----------
const tabela = () => (supabase as any).from(TABELA);

/** Usuário conectado; troca de usuário no mesmo navegador zera a cópia local. */
async function prepararDono(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data?.session?.user?.id ?? null;
  if (!uid) return null;
  const dono = localStorage.getItem(CHAVE_DONO);
  if (dono === uid) return uid;
  if (dono) {
    gravarJson(CHAVE_PENDENTES, []);
    gravarJson(CHAVE_RESULTADOS, {});
    gravarJson(CHAVE_FILA, {});
    avisar();
  } else {
    // Primeira vez neste navegador: o que só existia aqui sobe para o sistema.
    const fila = lerFila();
    for (const id of lerPendencias()) if (!fila[id]) fila[id] = "salvar";
    gravarJson(CHAVE_FILA, fila);
  }
  localStorage.setItem(CHAVE_DONO, uid);
  return uid;
}

let envio: Promise<void> = Promise.resolve();
/** Envia, em ordem, o que este aparelho ainda não gravou no sistema. */
export function enviarFila(): Promise<void> {
  envio = envio.then(async () => {
    try {
      if (!(await prepararDono())) return;
      for (const [id, op] of Object.entries(lerFila())) {
        const r = lerResultados()[id];
        const { error } = op === "salvar"
          ? await tabela().upsert({ customer_id: id, flag_id: r?.flagId ?? null, resultado_nome: r?.nome || null, updated_at: new Date().toISOString() }, { onConflict: "usuario_id,customer_id" })
          : await tabela().delete().eq("customer_id", id);
        // 23503: o cliente não existe mais; não há o que guardar.
        if (error && error.code !== "23503") continue;
        const fila = lerFila();
        if (fila[id] === op) { delete fila[id]; gravarJson(CHAVE_FILA, fila); }
      }
    } catch { /* tenta de novo na próxima sincronização */ }
  });
  return envio;
}

let leitura: Promise<void> | null = null;
/** Traz as pendências salvas no sistema para este aparelho. */
export function sincronizarPendencias(): Promise<void> {
  if (leitura) return leitura;
  leitura = (async () => {
    try {
      await enviarFila();
      if (!localStorage.getItem(CHAVE_DONO) || !(await supabase.auth.getSession()).data?.session) return;
      const { data, error } = await tabela().select("customer_id, flag_id, resultado_nome").order("created_at", { ascending: true }).limit(1000);
      if (error) return;
      const { ids, resultados } = conciliarPendencias((data ?? []) as PendenciaSalva[], lerFila(), lerResultados());
      const mudou = JSON.stringify(ids) !== JSON.stringify(lerPendencias()) || JSON.stringify(resultados) !== JSON.stringify(lerResultados());
      if (!mudou) return;
      gravarJson(CHAVE_PENDENTES, ids);
      gravarJson(CHAVE_RESULTADOS, resultados);
      avisar();
    } catch { /* mantém a cópia local */ } finally {
      leitura = null;
    }
  })();
  return leitura;
}

let iniciado = false;
/** Mantém a lista em dia: ao abrir, ao voltar para a aba, ao entrar na conta e a cada 2 minutos. */
export function iniciarSincronizacaoPendencias() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  const sincronizar = () => { if (document.visibilityState === "visible") void sincronizarPendencias(); };
  void sincronizarPendencias();
  window.addEventListener("focus", sincronizar);
  window.addEventListener("online", sincronizar);
  document.addEventListener("visibilitychange", sincronizar);
  window.setInterval(sincronizar, 120_000);
  try { supabase.auth.onAuthStateChange((evento) => { if (evento === "SIGNED_IN") setTimeout(() => void sincronizarPendencias(), 0); }); } catch { /* sem sessão */ }
}

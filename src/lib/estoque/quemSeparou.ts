/** Reads who picked each order: the people who confirmed its picks, or who started it when no pick was logged. */
import { supabase } from "@/integrations/supabase/client";
import { quemSeparou } from "./vagasSeparacao";

const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

/** User id → name, for the internal users of the company. */
export async function lerNomesUsuarios(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const nomes = new Map<string, string>();
  for (const lote of emLotes([...new Set(ids.filter((id): id is string => !!id))])) {
    const { data, error } = await supabase.from("usuarios").select("id,nome").in("id", lote);
    if (error) throw error;
    for (const u of data ?? []) if (u.nome) nomes.set(u.id, u.nome);
  }
  return nomes;
}

/** Picking record id → names of who picked it. */
export async function lerQuemSeparou(separacoes: { id: string; criado_por?: string | null }[]): Promise<Map<string, string[]>> {
  const coletores = new Map<string, string[]>();
  for (const lote of emLotes(separacoes.map(s => s.id))) {
    for (let inicio = 0; ; inicio += 1000) {
      const { data, error } = await supabase.from("estoque_separacao_coletas").select("id,separacao_id,coletado_por").in("separacao_id", lote).order("id").range(inicio, inicio + 999);
      if (error) throw error;
      for (const c of data ?? []) if (c.coletado_por) coletores.set(c.separacao_id, [...(coletores.get(c.separacao_id) ?? []), c.coletado_por]);
      if ((data ?? []).length < 1000) break;
    }
  }
  const nomes = await lerNomesUsuarios([...separacoes.map(s => s.criado_por), ...[...coletores.values()].flat()]);
  return new Map(separacoes.map(s => [s.id, quemSeparou(s.criado_por, coletores.get(s.id) ?? [], nomes)]));
}

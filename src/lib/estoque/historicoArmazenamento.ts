import type { ConfigSetor } from "./localizacoes";
import { mesmaLongarina, type AjusteLongarina } from "./longarinas";
import { alteracaoAtingeOcupados } from "./protecaoArmazenamento";

export interface EstadoArmazenamento {
  form: ConfigSetor;
  longarinas: AjusteLongarina[];
  medidasNovas: Record<"fixa" | "temporaria", { largura_cm: number; profundidade_cm: number }>;
}
export interface HistoricoArmazenamento { anteriores: EstadoArmazenamento[]; atual: EstadoArmazenamento }
export const criarHistoricoArmazenamento = (atual: EstadoArmazenamento): HistoricoArmazenamento => ({ anteriores: [], atual: structuredClone(atual) });

/** One pointer gesture is one undo step, regardless of its number of previews. */
export function registrarArmazenamento(h: HistoricoArmazenamento, novo: EstadoArmazenamento, mesmoGesto = false): HistoricoArmazenamento {
  if (JSON.stringify(h.atual) === JSON.stringify(novo)) return h;
  return { anteriores: mesmoGesto ? h.anteriores : [...h.anteriores, h.atual].slice(-100), atual: structuredClone(novo) };
}
export function desfazerArmazenamento(h: HistoricoArmazenamento): HistoricoArmazenamento {
  const anterior = h.anteriores[h.anteriores.length - 1];
  return anterior ? { anteriores: h.anteriores.slice(0, -1), atual: anterior } : h;
}
/** Undo obeys the same occupied-object protection as ordinary edits. */
export function restauracaoAtingeOcupados(antes: EstadoArmazenamento, depois: EstadoArmazenamento, ocupados: ReadonlySet<string>) {
  if (alteracaoAtingeOcupados(antes.form, depois.form, ocupados)) return true;
  return [...antes.longarinas, ...depois.longarinas].some(a => {
    if (!ocupados.has(`${a.rua}:${a.modulo}`)) return false;
    const b = antes.longarinas.find(x => mesmaLongarina(x, a));
    const c = depois.longarinas.find(x => mesmaLongarina(x, a));
    return b?.altura_cm !== c?.altura_cm || b?.removida !== c?.removida;
  });
}
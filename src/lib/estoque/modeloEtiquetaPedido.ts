import { supabase } from "@/integrations/supabase/client";
import { faltasDoModelo, lerModeloEtiqueta, linhasDoModelo, modeloVazio, type ClienteDaEtiqueta } from "@/lib/orcamento/exigenciasCliente";
import { comModeloDoCliente, type EtiquetaVolume } from "./etiquetaSeparacao";

const sb = supabase as any;
/** Customer of the order with its dispatch-label model; null when the customer has no model. */
export async function carregarClienteDaEtiqueta(pedidoId: string): Promise<ClienteDaEtiqueta | null> {
  const { data, error } = await sb.from("orcamentos").select("empresa_id, orcamento_itens(produto_id), empresas:empresas!orcamentos_empresa_id_fkey(cnpj, endereco, numero, bairro, cidade, estado, cep, etiqueta_despacho)").eq("id", pedidoId).maybeSingle();
  if (error) throw error;
  const e = data?.empresas, modelo = lerModeloEtiqueta(e?.etiqueta_despacho);
  if (!e || modeloVazio(modelo)) return null;
  const regras = await sb.from("empresa_regras_envio").select("produto_id, codigo_no_cliente").eq("empresa_id", data.empresa_id).limit(1000);
  if (regras.error) throw regras.error;
  const rua = [e.endereco, e.numero].filter(Boolean).join(", "), cidade = [e.cidade, e.estado].filter(Boolean).join("/");
  return {
    modelo, cnpj: (e.cnpj ?? "").trim(), endereco: [rua, e.bairro, cidade, e.cep && `CEP ${e.cep}`].filter(Boolean).join(" - "),
    codigos: Object.fromEntries(((regras.data as any[]) ?? []).filter(r => (r.codigo_no_cliente ?? "").trim()).map(r => [r.produto_id, r.codigo_no_cliente.trim()])),
    produtos: [...new Set(((data.orcamento_itens as any[]) ?? []).map(i => i.produto_id).filter(Boolean))] as string[],
  };
}
/**
 * Labels of the order with what the customer's model demands, plus the demanded information still missing.
 * A model that cannot be read is reported as missing instead of being silently left out.
 */
export async function aplicarModeloDoCliente(pedidoId: string, etiquetas: EtiquetaVolume[], d: { ordemCompra?: string | null; nfe?: string | null }, produtosPorVolume?: string[][]): Promise<{ etiquetas: EtiquetaVolume[]; faltas: string[] }> {
  try {
    const cliente = await carregarClienteDaEtiqueta(pedidoId);
    if (!cliente) return { etiquetas, faltas: [] };
    return { etiquetas: comModeloDoCliente(etiquetas, i => linhasDoModelo(cliente, produtosPorVolume?.[i])), faltas: faltasDoModelo(cliente, { ...d, semPeso: etiquetas.some(e => !e.peso) }) };
  } catch { return { etiquetas, faltas: ["modelo de etiqueta do cliente (não foi possível ler)"] }; }
}
export const avisoDoModelo = (faltas: string[]) => `O modelo de etiqueta deste cliente exige e ainda falta: ${faltas.join(", ")}.`;

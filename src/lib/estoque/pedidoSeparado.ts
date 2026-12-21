/** Reads what was picked for an order plus the boxes and pallets already built from it; shared by the packing bench and the pallet assembly. */
import { supabase } from "@/integrations/supabase/client";
import { medidasDoProduto } from "./arranjoCaixa";
import { carregarTodosPaginado } from "./contexto";
import { MAX_VOLUMES_PEDIDO, type ItemSeparado, type VolumePedido } from "./embalagem";
import { numeroNfeDoPedido } from "./etiquetaSeparacao";
import { codigosDoProduto } from "./leituraProduto";
import { MAX_PALETES_PEDIDO, type PaletePedido } from "./montagemPalete";

export interface PedidoSeparado { itens: ItemSeparado[]; volumes: VolumePedido[]; paletes: PaletePedido[]; nfe: string }
const sb = supabase as any;
export const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));
/** Loose quantity per product over every pallet of the order. */
export function soltoEmPaletes(paletes: PaletePedido[]): Record<string, number> {
  const soma: Record<string, number> = {};
  for (const p of paletes) for (const i of p.itens) if (i.produtoId) soma[i.produtoId] = Math.round(((soma[i.produtoId] ?? 0) + i.quantidade) * 1000) / 1000;
  return soma;
}

export async function carregarPedidoSeparado(pedidoId: string): Promise<PedidoSeparado> {
  const pronto = await sb.from('pedidos_separacao_completa').select('id').eq('id', pedidoId).maybeSingle();
  if (pronto.error) throw pronto.error;
  if (!pronto.data) throw new Error('Separe todos os itens de todos os depósitos antes de embalar ou paletizar.');
  const sep = await sb.from("estoque_separacoes").select("id").eq("orcamento_id", pedidoId).limit(50);
  if (sep.error) throw sep.error;
  const coletas: any[] = [];
  for (const lote of emLotes((sep.data as any[]).map(s => s.id as string)))
    coletas.push(...await carregarTodosPaginado<any>((a, b) => sb.from("estoque_separacao_coletas").select("id,produto_id,quantidade").in("separacao_id", lote).order("id").range(a, b)));
  const somas = new Map<string, number>();
  coletas.forEach(c => somas.set(c.produto_id, (somas.get(c.produto_id) ?? 0) + (Number(c.quantidade) || 0)));
  const produtos: any[] = [];
  for (const lote of emLotes([...somas.keys()])) {
    const r = await sb.from("produtos").select("id,nome,codigo,unidade,foto_url,peso_unitario,exige_leitura_separacao,sku_secundario,ean_13,ean_14_1,ean_14_2,gtin,formato_geometrico,comprimento,largura,altura,diametro,permite_girar_qualquer_angulo,permite_empilhamento_acima,peso_maximo_empilhamento_kg").in("id", lote);
    if (r.error) throw r.error; produtos.push(...r.data);
  }
  const [vol, pal, notas] = await Promise.all([
    sb.from("estoque_separacao_volumes").select("id,numero,embalagem_id,embalagem_nome,peso_kg,fechado_em,estoque_separacao_volume_itens(produto_id,quantidade,lido)").eq("orcamento_id", pedidoId).order("numero").limit(MAX_VOLUMES_PEDIDO),
    sb.from("estoque_separacao_paletes").select("id,numero,base_id,base_nome,peso_kg,peso_medido,fechado_em,estoque_separacao_palete_itens(volume_id,produto_id,quantidade,lido)").eq("orcamento_id", pedidoId).order("numero").limit(MAX_PALETES_PEDIDO),
    sb.from("notas_fiscais").select("numero,serie,situacao,created_at").eq("orcamento_id", pedidoId).eq("tipo", "saida"),
  ]);
  if (vol.error || pal.error) throw vol.error ?? pal.error;
  return {
    itens: produtos.map(p => ({ produtoId: p.id, nome: p.nome, codigo: p.codigo, unidade: p.unidade, separado: Math.round((somas.get(p.id) ?? 0) * 1000) / 1000, pesoUnitario: p.peso_unitario == null ? null : Number(p.peso_unitario), exigeLeitura: !!p.exige_leitura_separacao, codigos: codigosDoProduto(p), foto: p.foto_url, medidas: medidasDoProduto(p) })).sort((a, b) => a.nome.localeCompare(b.nome)),
    volumes: (vol.data as any[]).map(v => ({ id: v.id, numero: v.numero, embalagemId: v.embalagem_id, embalagemNome: v.embalagem_nome, pesoKg: v.peso_kg == null ? null : Number(v.peso_kg), fechadoEm: v.fechado_em, itens: (v.estoque_separacao_volume_itens ?? []).map((i: any) => ({ produtoId: i.produto_id, quantidade: Number(i.quantidade), lido: !!i.lido })) })),
    paletes: (pal.data as any[]).map(p => ({ id: p.id, numero: p.numero, baseId: p.base_id, baseNome: p.base_nome, pesoKg: p.peso_kg == null ? null : Number(p.peso_kg), pesoMedido: !!p.peso_medido, fechadoEm: p.fechado_em, itens: (p.estoque_separacao_palete_itens ?? []).map((i: any) => ({ volumeId: i.volume_id, produtoId: i.produto_id, quantidade: Number(i.quantidade), lido: !!i.lido })) })),
    nfe: numeroNfeDoPedido(notas.data ?? []),
  };
}

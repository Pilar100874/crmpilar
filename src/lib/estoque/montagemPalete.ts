/** Optional second step after packing: closed boxes and/or loose picked products are stacked on a pallet. Pure; the database checks the same limits. */
import type { ItemArranjo, UnidadeColocada } from "./arranjoCaixa";
import type { ItemSeparado, VolumePedido } from "./embalagem";
import { produtosLidos } from "./leituraProduto";

export const MAX_PALETES_PEDIDO = 200;
/** A pallet type: base (length × width), maximum load height and the weight of the empty pallet. */
export interface BasePalete { id: string; nome: string; comprimento_cm: number; largura_cm: number; /** Maximum height of the load. */ altura_cm: number; peso_kg: number; ativo: boolean }
export interface ItemPalete { volumeId: string | null; produtoId: string | null; quantidade: number; /** Entered by reading the box label or the product code. */ lido?: boolean }
export interface PaletePedido { id: string; numero: number; baseId: string | null; baseNome: string | null; pesoKg: number | null; /** The weight came from the scale, not from the estimate. */ pesoMedido?: boolean; fechadoEm: string | null; itens: ItemPalete[] }
/** Outside measures of a box, from its package type; null when the volume has no package with measures. */
export interface MedidasCaixa { comprimento_cm: number; largura_cm: number; altura_cm: number }

const TOLERANCIA = 1e-6;
const arredondar = (valor: number) => Math.round(valor * 1000) / 1000;
export const idCaixa = (volumeId: string) => `caixa:${volumeId}`;
export const ehCaixa = (id: string) => id.startsWith("caixa:");

/** Closed boxes of the order that are not on any pallet yet. */
export function caixasLivres(volumes: VolumePedido[], paletes: PaletePedido[]): VolumePedido[] {
  const usadas = new Set(paletes.flatMap(p => p.itens.map(i => i.volumeId)));
  return volumes.filter(v => v.fechadoEm && v.itens.length > 0 && !usadas.has(v.id)).sort((a, b) => a.numero - b.numero);
}
/** Per picked product: what is neither inside a box nor loose on a pallet. */
export function soltoDisponivel(itens: ItemSeparado[], volumes: VolumePedido[], paletes: PaletePedido[]): { produtoId: string; disponivel: number }[] {
  const usado = new Map<string, number>();
  for (const v of volumes) for (const i of v.itens) usado.set(i.produtoId, (usado.get(i.produtoId) ?? 0) + i.quantidade);
  for (const p of paletes) for (const i of p.itens) if (i.produtoId) usado.set(i.produtoId, (usado.get(i.produtoId) ?? 0) + i.quantidade);
  return itens.map(i => ({ produtoId: i.produtoId, disponivel: Math.max(0, arredondar(i.separado - (usado.get(i.produtoId) ?? 0))) }));
}
/** Whether a typed loose quantity may go on the open pallet. */
export function avaliarSoltoPalete(disponivel: number, digitada: number): string | null {
  if (!Number.isFinite(digitada) || digitada <= 0) return "Informe a quantidade que vai neste palete.";
  if (digitada > disponivel + TOLERANCIA) return disponivel > 0 ? `Só há ${disponivel.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} fora de caixas e paletes.` : "Este produto já está todo em caixas ou paletes.";
  return null;
}
/** What the stacking simulation receives: each box is one unit with its package measures and real weight; loose products use their register measures. */
export function itensDoPalete(palete: Pick<PaletePedido, "itens">, volumes: VolumePedido[], medidasDaCaixa: (volume: VolumePedido) => MedidasCaixa | null, itens: ItemSeparado[]): ItemArranjo[] {
  return palete.itens.map(i => {
    if (i.volumeId) {
      const v = volumes.find(x => x.id === i.volumeId), m = v ? medidasDaCaixa(v) : null;
      return { produtoId: idCaixa(i.volumeId), quantidade: 1, medidas: m ? { comprimento: m.comprimento_cm, largura: m.largura_cm, altura: m.altura_cm, pesoKg: v?.pesoKg ?? 0, podeTombar: false, aceitaEmCima: true, pesoMaxEmCima: null } : null };
    }
    return { produtoId: i.produtoId!, quantidade: i.quantidade, medidas: itens.find(p => p.produtoId === i.produtoId)?.medidas ?? null };
  });
}
/** Assembly order: bottom layer first, then back to front, left to right. */
export const ordemDeMontagem = (colocadas: UnidadeColocada[]) => [...colocadas].sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
export const alturaDaCarga = (colocadas: UnidadeColocada[]) => arredondar(colocadas.reduce((maior, u) => Math.max(maior, u.z + u.cz), 0));
export interface CamadaPalete { numero: number; /** Height above the pallet where the layer starts, in cm. */ base: number; itens: { id: string; quantidade: number }[] }
/** Stacking guide: the units grouped by the height they rest on, bottom up. */
export function camadasDoPalete(colocadas: UnidadeColocada[]): CamadaPalete[] {
  const porBase = new Map<number, Map<string, number>>();
  for (const u of ordemDeMontagem(colocadas)) {
    const base = Math.round(u.z * 10) / 10, camada = porBase.get(base) ?? new Map<string, number>();
    camada.set(u.produtoId, (camada.get(u.produtoId) ?? 0) + 1); porBase.set(base, camada);
  }
  return [...porBase].sort((a, b) => a[0] - b[0]).map(([base, camada], i) => ({ numero: i + 1, base, itens: [...camada].map(([id, quantidade]) => ({ id, quantidade })) }));
}
/** Empty pallet plus the boxes (their closed weight) and the loose products; products without weight count as zero. */
export function pesoDoPalete(palete: Pick<PaletePedido, "itens" | "baseId">, volumes: VolumePedido[], itens: ItemSeparado[], bases: BasePalete[]): number {
  const tara = bases.find(b => b.id === palete.baseId)?.peso_kg ?? 0;
  return arredondar(palete.itens.reduce((soma, i) => soma + (i.volumeId ? volumes.find(v => v.id === i.volumeId)?.pesoKg ?? 0 : i.quantidade * (itens.find(p => p.produtoId === i.produtoId)?.pesoUnitario ?? 0)), tara));
}
export const proximoPalete = (paletes: Pick<PaletePedido, "numero">[]) => paletes.reduce((maior, p) => Math.max(maior, p.numero), 0) + 1;

/** Text of the QR on a box label: the order's packing link plus the volume number, so the pallet station knows which box was read. */
export const qrDoVolume = (linkDoPedido: string, numero: number) => `${linkDoPedido}&volume=${numero}`;
export type LeituraPalete = { tipo: "caixa"; volume: VolumePedido } | { tipo: "produto"; produtoId: string; disponivel: number } | { erro: string };
/** What a code read at the pallet station means: a closed box of this order (its label, or "V3" typed) or a loose picked product. */
export function interpretarLeituraPalete(texto: string, pedidoId: string, itens: ItemSeparado[], volumes: VolumePedido[], paletes: PaletePedido[]): LeituraPalete {
  const lido = texto.trim(), digitado = /^v(?:ol(?:ume)?)?\s*(\d{1,3})$/i.exec(lido), daEtiqueta = /[?&]pedido=([0-9a-f-]{36})/i.exec(lido);
  if (digitado || daEtiqueta) {
    if (daEtiqueta && daEtiqueta[1].toLowerCase() !== pedidoId.toLowerCase()) return { erro: "Caixa errada: esta etiqueta é de outro pedido." };
    const n = digitado ? Number(digitado[1]) : Number(/[?&]volume=(\d{1,3})(?:&|$)/.exec(lido)?.[1]);
    if (!Number.isInteger(n)) return { erro: "Esta etiqueta não traz o número do volume. Emita a etiqueta de novo na embalagem ou digite V e o número do volume (ex.: V3)." };
    const volume = volumes.find(v => v.numero === n);
    if (!volume) return { erro: `Este pedido não tem o volume ${n}.` };
    if (!volume.fechadoEm) return { erro: `O volume ${n} ainda está aberto: feche-o na embalagem antes de colocar no palete.` };
    const onde = paletes.find(p => p.itens.some(i => i.volumeId === volume.id));
    if (onde) return { erro: `O volume ${n} já está no palete ${onde.numero}.` };
    return { tipo: "caixa", volume };
  }
  const produto = produtosLidos(lido, itens.map(i => ({ ...i, id: i.produtoId })))[0];
  if (!produto) return { erro: "Item errado: este código não é de caixa nem de produto separado para este pedido." };
  const disponivel = soltoDisponivel([produto], volumes, paletes)[0].disponivel;
  if (!(disponivel > 0)) return { erro: `${produto.nome} já está todo em caixas ou paletes.` };
  return { tipo: "produto", produtoId: produto.produtoId, disponivel };
}
/** How far the scale is from the estimate, as a share of the estimate; null when there is nothing to compare. */
export function diferencaDePeso(medido: number, estimado: number): number | null {
  return Number.isFinite(medido) && estimado > 0 ? (medido - estimado) / estimado : null;
}
/** Above this share the screen asks the operator to check what is on the pallet. */
export const TOLERANCIA_PESO_PALETE = 0.05;

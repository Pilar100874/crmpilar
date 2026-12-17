/** Packing a picked order into volumes: what is still to pack, the weight of a volume and whether a quantity may enter it. Pure; the database checks the same limits. */
import type { MedidasProduto } from "./arranjoCaixa";
export const MAX_VOLUMES_PEDIDO = 500;
export interface Embalagem { id: string; nome: string; comprimento_cm: number; largura_cm: number; altura_cm: number; /** Weight of the empty package. */ peso_kg: number; ativo: boolean }
export interface ItemSeparado { produtoId: string; nome: string; codigo: string | null; unidade: string | null; /** Picked for the order. */ separado: number; pesoUnitario: number | null; exigeLeitura: boolean; codigos: string[]; foto?: string | null; /** Measures of one unit for the packing simulation; null when the register has none. */ medidas?: MedidasProduto | null }
export interface ItemVolume { produtoId: string; quantidade: number; lido: boolean }
export interface VolumePedido { id: string; numero: number; embalagemId: string | null; embalagemNome: string | null; pesoKg: number | null; fechadoEm: string | null; itens: ItemVolume[] }
export interface FaltaEmbalar { produtoId: string; separado: number; embalado: number; /** Loose on a pallet, without a box. */ noPalete: number; falta: number }

const TOLERANCIA = 1e-6;
const arredondar = (valor: number) => Math.round(valor * 1000) / 1000;
/** Capacity of a package in litres. */
export const litrosDaEmbalagem = (e: Pick<Embalagem, "comprimento_cm" | "largura_cm" | "altura_cm">) => arredondar((e.comprimento_cm * e.largura_cm * e.altura_cm) / 1000);
export const medidasDaEmbalagem = (e: Pick<Embalagem, "comprimento_cm" | "largura_cm" | "altura_cm">) => `${e.comprimento_cm} × ${e.largura_cm} × ${e.altura_cm} cm`;

/** Per picked product: how much is already in volumes and how much is still loose. What went loose onto a pallet no longer waits for a box. */
export function faltaEmbalar(itens: ItemSeparado[], volumes: VolumePedido[], soltoEmPalete: Record<string, number> = {}): FaltaEmbalar[] {
  const embalado = new Map<string, number>();
  for (const v of volumes) for (const i of v.itens) embalado.set(i.produtoId, (embalado.get(i.produtoId) ?? 0) + i.quantidade);
  return itens.map(i => { const dentro = arredondar(embalado.get(i.produtoId) ?? 0), noPalete = arredondar(soltoEmPalete[i.produtoId] ?? 0); return { produtoId: i.produtoId, separado: i.separado, embalado: dentro, noPalete, falta: Math.max(0, arredondar(i.separado - dentro - noPalete)) }; });
}
/** Whether a typed quantity of a product may enter the open volume. */
export function avaliarItemVolume(e: { falta: number; digitada: number; exigeLeitura: boolean; lido: boolean }): string | null {
  if (!Number.isFinite(e.digitada) || e.digitada <= 0) return "Informe a quantidade que vai neste volume.";
  if (e.digitada > e.falta + TOLERANCIA) return e.falta > 0 ? `Só faltam ${e.falta.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} para embalar.` : "Este item já está todo embalado.";
  if (e.exigeLeitura && !e.lido) return "Leia o código deste produto para colocar no volume.";
  return null;
}
/** Empty package plus what is inside; products without weight in the register count as zero. */
export function pesoDoVolume(volume: Pick<VolumePedido, "itens" | "embalagemId">, itens: ItemSeparado[], embalagens: Embalagem[]): number {
  const tara = embalagens.find(e => e.id === volume.embalagemId)?.peso_kg ?? 0;
  return arredondar(volume.itens.reduce((soma, i) => soma + i.quantidade * (itens.find(p => p.produtoId === i.produtoId)?.pesoUnitario ?? 0), tara));
}
/** Products inside the volume whose weight is not registered, so the estimate is incomplete. */
export const semPesoNoVolume = (volume: Pick<VolumePedido, "itens">, itens: ItemSeparado[]) => volume.itens.map(i => itens.find(p => p.produtoId === i.produtoId)).filter((p): p is ItemSeparado => !!p && !(Number(p.pesoUnitario) > 0));
export const proximoNumero = (volumes: Pick<VolumePedido, "numero">[]) => volumes.reduce((maior, v) => Math.max(maior, v.numero), 0) + 1;
export interface ResumoEmbalagem { linhas: number; linhasEmbaladas: number; /** Everything picked is inside a volume. */ tudoEmbalado: boolean; abertos: number; fechados: number; /** Everything packed and every volume closed: labels can be printed. */ pronto: boolean }
export function resumoEmbalagem(itens: ItemSeparado[], volumes: VolumePedido[], soltoEmPalete: Record<string, number> = {}): ResumoEmbalagem {
  const faltas = faltaEmbalar(itens, volumes, soltoEmPalete), comItens = volumes.filter(v => v.itens.length > 0);
  const linhasEmbaladas = faltas.filter(f => f.falta <= TOLERANCIA).length, tudoEmbalado = itens.length > 0 && linhasEmbaladas === itens.length;
  const fechados = volumes.filter(v => v.fechadoEm).length, abertos = volumes.length - fechados;
  return { linhas: itens.length, linhasEmbaladas, tudoEmbalado, abertos, fechados, pronto: tudoEmbalado && comItens.every(v => v.fechadoEm) };
}
/** Volumes that go on labels: the closed ones, renumbered 1..N in their own order so labels never skip a number. */
export function volumesParaEtiqueta(volumes: VolumePedido[]) {
  return volumes.filter(v => v.fechadoEm && v.itens.length > 0).sort((a, b) => a.numero - b.numero);
}

/** A measured weight survives reopening; only a never-weighed or invalidated volume uses the estimate. */
export function pesoParaFechar(pesoSalvo: number | null | undefined, estimado: number): number {
  return pesoSalvo != null && Number.isFinite(pesoSalvo) && pesoSalvo >= 0 ? pesoSalvo : estimado;
}

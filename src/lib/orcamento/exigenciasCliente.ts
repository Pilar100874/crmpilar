import { lerRecebimentoPalete } from './exigenciasRecebimento';

/** What a customer demands for one product: shipped on pallets or in boxes, and how it must be stacked. */
export interface RegraEnvio { id?: string; empresa_id: string; produto_id: string; forma: 'palete' | 'caixa'; por_camada: number | null; camadas: number | null; quantidade_por_caixa: number | null; codigo_no_cliente: string | null; orientacao: string | null }
export const FORMAS_ENVIO = [{ id: 'palete', rotulo: 'Em paletes' }, { id: 'caixa', rotulo: 'Em caixas' }] as const;

const n = (v: unknown) => (Number(v) > 0 ? Number(v) : 0);
/** "Em caixas · 12 por caixa · 5 por camada × 4 camadas (20 caixas por palete) · orientação". */
export function descreverRegra(r: Pick<RegraEnvio, 'forma' | 'por_camada' | 'camadas' | 'quantidade_por_caixa' | 'orientacao'>): string {
  const caixa = r.forma === 'caixa', pc = n(r.por_camada), c = n(r.camadas), q = n(r.quantidade_por_caixa);
  const empilhamento = pc && c ? `${pc} por camada × ${c} ${c === 1 ? 'camada' : 'camadas'} (${pc * c} ${caixa ? 'caixas' : 'unidades'} por palete)` : pc ? `${pc} por camada` : c ? `${c} ${c === 1 ? 'camada' : 'camadas'}` : '';
  return [caixa ? 'Em caixas' : 'Em paletes', caixa && q ? `${q.toLocaleString('pt-BR')} por caixa` : '', empilhamento, (r.orientacao ?? '').trim()].filter(Boolean).join(' · ');
}
const PALETE: Record<string, string> = { palete: 'Recebe somente em paletes', pbr: 'Recebe somente em paletes PBR', descartavel: 'Recebe somente em paletes descartáveis' };
/** What production must know about the customer of an order: the pallet demand of the order plus the product rule. */
export function exigenciaDoCliente(recebimentoPalete: unknown, regra?: RegraEnvio | null): string | null {
  const partes = [PALETE[lerRecebimentoPalete(recebimentoPalete)], regra ? descreverRegra(regra) : ''].filter(Boolean);
  return partes.length ? partes.join(' · ') : null;
}

/** Dispatch-label model of a customer: what must be printed on every label. */
export const CAMPOS_ETIQUETA = [
  { id: 'ordem_compra', rotulo: 'Ordem de compra' }, { id: 'nfe', rotulo: 'Número da NF-e' }, { id: 'peso', rotulo: 'Peso do volume' },
  { id: 'cnpj', rotulo: 'CNPJ do cliente' }, { id: 'endereco', rotulo: 'Endereço de entrega' }, { id: 'codigo_cliente', rotulo: 'Código do produto no cliente' },
] as const;
export type CampoEtiqueta = typeof CAMPOS_ETIQUETA[number]['id'];
export interface ModeloEtiqueta { campos: CampoEtiqueta[]; texto: string }
export function lerModeloEtiqueta(v: unknown): ModeloEtiqueta {
  const o = (v && typeof v === 'object' ? v : {}) as { campos?: unknown; texto?: unknown };
  return { campos: CAMPOS_ETIQUETA.map(c => c.id).filter(id => Array.isArray(o.campos) && o.campos.includes(id)), texto: typeof o.texto === 'string' ? o.texto.trim().slice(0, 120) : '' };
}
export const modeloVazio = (m: ModeloEtiqueta) => !m.campos.length && !m.texto;

export interface ClienteDaEtiqueta { modelo: ModeloEtiqueta; cnpj: string; endereco: string; /** Customer's code of each product. */ codigos: Record<string, string>; /** Products of the whole order. */ produtos: string[] }
/** Extra lines the customer's model adds to a label; `produtos` narrows the customer codes to what is inside that volume. */
export function linhasDoModelo(c: ClienteDaEtiqueta, produtos?: string[]): string[] {
  const tem = (id: CampoEtiqueta) => c.modelo.campos.includes(id);
  const codigos = [...new Set((produtos?.length ? produtos : c.produtos).map(p => c.codigos[p]).filter(Boolean))];
  return [tem('cnpj') && c.cnpj && `CNPJ ${c.cnpj}`, tem('endereco') && c.endereco, tem('codigo_cliente') && codigos.length > 0 && `CÓD. NO CLIENTE ${codigos.join(', ')}`, c.modelo.texto].filter(Boolean) as string[];
}
/** Required information of the model that is still missing, in the customer's order. */
export function faltasDoModelo(c: ClienteDaEtiqueta, d: { ordemCompra?: string | null; nfe?: string | null; semPeso?: boolean }): string[] {
  const vazio = (v?: string | null) => !(v ?? '').trim();
  const falta: Record<CampoEtiqueta, boolean> = {
    ordem_compra: vazio(d.ordemCompra), nfe: vazio(d.nfe), peso: !!d.semPeso, cnpj: vazio(c.cnpj), endereco: vazio(c.endereco),
    codigo_cliente: c.produtos.some(p => !c.codigos[p]),
  };
  return CAMPOS_ETIQUETA.filter(x => c.modelo.campos.includes(x.id) && falta[x.id]).map(x => x.rotulo);
}

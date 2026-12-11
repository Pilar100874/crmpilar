import { foraDaAlcada } from "./alcadaDesconto";

/** Motivos que mandam um pedido para "Aguardando aprovação". O servidor é quem decide; aqui é a prévia da tela. */
export type TipoPendencia =
  | "preco_abaixo_alcada" | "frete_nao_coberto" | "titulos_vencidos"
  | "limite_excedido" | "sem_limite" | "credito_bloqueado" | "condicao_fora_regra";

export interface PendenciaAprovacao { tipo: TipoPendencia; detalhe?: string; valor?: number; limite?: number }

export const SINALIZADORES: Record<TipoPendencia, { area: "Comercial" | "Frete" | "Financeiro"; rotulo: string; classe: string }> = {
  preco_abaixo_alcada: { area: "Comercial", rotulo: "Valor abaixo do autorizado", classe: "bg-warning/10 text-warning border-warning/40" },
  condicao_fora_regra: { area: "Comercial", rotulo: "Condição de pagamento", classe: "bg-warning/10 text-warning border-warning/40" },
  frete_nao_coberto: { area: "Frete", rotulo: "Frete não coberto", classe: "bg-accent text-accent-foreground border-border" },
  titulos_vencidos: { area: "Financeiro", rotulo: "Valores em aberto", classe: "bg-destructive/10 text-destructive border-destructive/40" },
  limite_excedido: { area: "Financeiro", rotulo: "Limite de crédito", classe: "bg-destructive/10 text-destructive border-destructive/40" },
  sem_limite: { area: "Financeiro", rotulo: "Sem limite de crédito", classe: "bg-destructive/10 text-destructive border-destructive/40" },
  credito_bloqueado: { area: "Financeiro", rotulo: "Bloqueado no financeiro", classe: "bg-destructive/10 text-destructive border-destructive/40" },
};

/** Lê o que está gravado no pedido, descartando qualquer coisa fora do formato. */
export function lerPendencias(bruto: unknown): PendenciaAprovacao[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((p: any) => (p && typeof p === "object" && p.tipo in SINALIZADORES
    ? [{ tipo: p.tipo as TipoPendencia, detalhe: typeof p.detalhe === "string" ? p.detalhe : undefined,
        valor: Number.isFinite(Number(p.valor)) && p.valor != null ? Number(p.valor) : undefined,
        limite: Number.isFinite(Number(p.limite)) && p.limite != null ? Number(p.limite) : undefined }]
    : []));
}

/** Frete CIF: pendência quando o frete no preço mais o frete cobrado não cobrem o custo calculado. */
export function pendenciaFrete(tipoFrete: "cif" | "fob" | null | undefined, custoCalculado: boolean, saldo: number): PendenciaAprovacao | null {
  if (tipoFrete !== "cif" || !custoCalculado || !(saldo < -0.004)) return null;
  const falta = Math.abs(saldo).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return { tipo: "frete_nao_coberto", detalhe: `Frete CIF não coberto: faltam ${falta}` };
}

export interface DadosPendencias {
  itens: { precoTabela: number; preco: number }[];
  descontoMaximo: number;
  valorTotal: number;
  frete?: PendenciaAprovacao | null;
  /** Condição de pagamento fora da regra (valor mínimo/máximo ou primeira compra sem ser à vista). */
  condicao?: PendenciaAprovacao | null;
  /** `undefined` quando o pedido não tem empresa (nada financeiro a conferir). */
  financeiro?: { vencido: number; emAberto: number; limite: number | null; situacao?: string | null };
}

/** Mesmas regras conferidas no servidor ao virar pedido. Lista vazia = vira pedido direto. */
export function pendenciasPrevistas(d: DadosPendencias): PendenciaAprovacao[] {
  const r: PendenciaAprovacao[] = [];
  const fora = d.itens.filter((i) => foraDaAlcada(i.precoTabela, i.preco, d.descontoMaximo)).length;
  if (fora > 0) r.push({ tipo: "preco_abaixo_alcada", detalhe: `${fora} item(ns) com desconto acima de ${String(d.descontoMaximo).replace(".", ",")}%` });
  const f = d.financeiro;
  if (f) {
    if (f.vencido > 0) r.push({ tipo: "titulos_vencidos", detalhe: "Títulos vencidos em aberto", valor: f.vencido });
    if (f.situacao === "bloqueado") r.push({ tipo: "credito_bloqueado", detalhe: "Cliente bloqueado no financeiro" });
    if (f.limite === null || f.limite === undefined) r.push({ tipo: "sem_limite", detalhe: "Cliente sem limite de crédito informado" });
    else if (f.emAberto + d.valorTotal > f.limite) r.push({ tipo: "limite_excedido", detalhe: "Em aberto mais este pedido passam do limite", valor: f.emAberto + d.valorTotal, limite: f.limite });
  }
  if (d.condicao) r.push(d.condicao);
  if (d.frete) r.push(d.frete);
  return r;
}

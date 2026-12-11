/** Situação das parcelas (títulos) de um cliente e o resumo do crédito, para a aba Financeiro do cadastro. */
export type SituacaoParcela = "em_aberto" | "vencida" | "paga" | "cancelada";

export interface ParcelaCliente {
  id: string;
  tipo: "receber" | "pagar";
  parcela: string;
  vencimento: string; // AAAA-MM-DD
  valor: number;
  situacao: string;
  recebido_em: string | null;
  nota?: { numero: string | null; serie: string | null } | null;
}

export const ROTULO_SITUACAO_PARCELA: Record<SituacaoParcela, string> = {
  em_aberto: "Em aberto",
  vencida: "Vencida",
  paga: "Paga",
  cancelada: "Cancelada",
};

export function situacaoDaParcela(p: Pick<ParcelaCliente, "situacao" | "recebido_em" | "vencimento">, hoje: string): SituacaoParcela {
  if (p.situacao === "cancelado") return "cancelada";
  if (p.recebido_em) return "paga";
  return p.vencimento < hoje ? "vencida" : "em_aberto";
}

export interface ResumoCredito {
  limite: number | null;
  /** A receber ainda não pago, incluindo o vencido — o mesmo valor comparado com o limite no pedido. */
  emAberto: number;
  vencido: number;
  pago: number;
  /** Limite menos o em aberto; null quando o cliente não tem limite informado. */
  disponivel: number | null;
}

export function resumirCredito(parcelas: ParcelaCliente[], limite: number | null, hoje: string): ResumoCredito {
  let emAberto = 0, vencido = 0, pago = 0;
  for (const p of parcelas) {
    if (p.tipo !== "receber") continue;
    const s = situacaoDaParcela(p, hoje);
    const v = Number(p.valor) || 0;
    if (s === "paga") pago += v;
    else if (s !== "cancelada") { emAberto += v; if (s === "vencida") vencido += v; }
  }
  return { limite, emAberto, vencido, pago, disponivel: limite == null ? null : limite - emAberto };
}

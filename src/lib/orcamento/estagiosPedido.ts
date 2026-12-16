/**
 * Estágios do pedido, do orçamento até o faturamento. O valor fica em `orcamentos.etapa`;
 * valores antigos (negociação, aprovação da gerência) são lidos como orçamento.
 */
export type EstagioPedido = "orcamento" | "aguardando_aprovacao" | "pedido" | "saldo" | "a_faturar" | "finalizado";

export const ESTAGIOS_PEDIDO: { id: EstagioPedido; rotulo: string; plural: string }[] = [
  { id: "orcamento", rotulo: "Orçamento", plural: "Orçamentos" },
  { id: "aguardando_aprovacao", rotulo: "Aguardando aprovação", plural: "Aguardando aprovação" },
  { id: "pedido", rotulo: "Pedido", plural: "Pedidos" },
  { id: "saldo", rotulo: "Saldo", plural: "Saldos" },
  { id: "a_faturar", rotulo: "A faturar", plural: "A faturar" },
  { id: "finalizado", rotulo: "Finalizado", plural: "Finalizados" },
];

/** Etapas em que a venda já foi fechada com o cliente e liberada (contam como compra do cliente). */
export const ETAPAS_VENDA = ["pedido", "a_faturar", "finalizado"] as const;
export const etapaEhVenda = (etapa?: string | null) => !!etapa && (ETAPAS_VENDA as readonly string[]).includes(etapa);

const ANTIGAS_ABERTAS = ["negociacao", "aprovacao_gerencia"];

/** Estágio mostrado para uma etapa gravada; `null` para perdido ou valor desconhecido. */
export function estagioDaEtapa(etapa?: string | null): EstagioPedido | null {
  if (!etapa) return null;
  if (ANTIGAS_ABERTAS.includes(etapa)) return "orcamento";
  return ESTAGIOS_PEDIDO.some((e) => e.id === etapa) ? (etapa as EstagioPedido) : null;
}

/**
 * Stage shown for a saved document. "Saldo" is not stored: it is a released order (`pedido`) created from what was
 * left of a partially invoiced order, so stock, picking and invoicing keep treating it as any other order.
 */
export function estagioDoPedido(o: { etapa?: string | null; saldo_do_pedido_id?: string | null }): EstagioPedido | null {
  const estagio = estagioDaEtapa(o.etapa);
  return estagio === "pedido" && o.saldo_do_pedido_id ? "saldo" : estagio;
}

export const rotuloEstagio = (etapa?: string | null) => {
  if (etapa === "perdido") return "Perdido";
  const estagio = estagioDaEtapa(etapa);
  return ESTAGIOS_PEDIDO.find((e) => e.id === estagio)?.rotulo ?? "Sem status";
};

/** Os dois tipos que o vendedor escolhe na tela: tudo que passou de orçamento é pedido. */
export type TipoDocumento = "orcamento" | "pedido";
export const tipoDoDocumento = (etapa?: string | null): TipoDocumento =>
  estagioDaEtapa(etapa) === "orcamento" || !estagioDaEtapa(etapa) ? "orcamento" : "pedido";

/** O documento só pode ser alterado pelo vendedor enquanto não foi liberado para faturar. */
export const podeEditarDocumento = (etapa?: string | null) => !["a_faturar", "finalizado"].includes(etapa ?? "");

export interface AcaoEstagio { para: EstagioPedido; rotulo: string; exigeAprovador?: boolean }

/** Movimentos oferecidos no monitor para cada estágio. */
export function acoesDoEstagio(etapa?: string | null): AcaoEstagio[] {
  switch (estagioDaEtapa(etapa)) {
    case "orcamento": return [{ para: "pedido", rotulo: "Virar pedido" }];
    case "aguardando_aprovacao": return [
      { para: "pedido", rotulo: "Aprovar", exigeAprovador: true },
      { para: "orcamento", rotulo: "Devolver ao vendedor" },
    ];
    case "pedido": return [{ para: "a_faturar", rotulo: "Enviar para faturar" }, { para: "orcamento", rotulo: "Voltar para orçamento" }];
    case "saldo": return [{ para: "a_faturar", rotulo: "Enviar para faturar" }];
    case "a_faturar": return [{ para: "finalizado", rotulo: "Finalizar" }, { para: "pedido", rotulo: "Voltar para pedido" }];
    case "finalizado": return [{ para: "a_faturar", rotulo: "Voltar para a faturar" }];
    default: return [];
  }
}

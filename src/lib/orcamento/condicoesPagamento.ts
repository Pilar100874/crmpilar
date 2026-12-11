import type { PendenciaAprovacao } from "./pendenciasAprovacao";

/** Regras da condição de pagamento no pedido. O servidor decide (orcamento_pendencia_condicao); aqui é a prévia da tela. */
export interface CondicaoRegra {
  id: string;
  nome: string;
  valor_minimo?: number | null;
  valor_maximo?: number | null;
  ativo?: boolean | null;
  a_vista?: boolean | null;
  /** Tipo de pagamento a que a condição pertence; vazio = vale para qualquer tipo. */
  tipo_pagamento_id?: string | null;
  /** Ajuste no preço dos itens: positivo = acréscimo, negativo = desconto. */
  ajuste_preco_percentual?: number | null;
  parcelas?: number | null;
  /** Dias entre uma parcela e a seguinte (a primeira vence após esse mesmo intervalo). */
  intervalo_dias?: number | null;
}

/**
 * Só as condições cadastradas com o tipo de pagamento escolhido; sem tipo escolhido não há condição a oferecer.
 * A única exceção é a "À vista" do sistema enquanto ela não tiver tipo, para a primeira compra nunca ficar sem saída.
 */
export function condicoesDoTipo<T extends CondicaoRegra>(lista: T[], tipoId?: string | null): T[] {
  return tipoId ? lista.filter((c) => c.tipo_pagamento_id === tipoId || (!c.tipo_pagamento_id && c.a_vista)) : [];
}

const centavos = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const fator = (pct: number) => 1 + (Number(pct) || 0) / 100;

/** Preço com o ajuste da condição aplicado. */
export const ajustarPreco = (preco: number, pct: number) => centavos((Number(preco) || 0) * fator(pct));

/** Troca o ajuste já aplicado a um preço pelo de outra condição, sem perder o preço digitado pelo vendedor. */
export function trocarAjuste(preco: number, pctAnterior: number, pctNovo: number): number {
  const anterior = fator(pctAnterior);
  return anterior > 0 ? centavos(((Number(preco) || 0) / anterior) * fator(pctNovo)) : Number(preco) || 0;
}

/** Texto do ajuste: "acréscimo de 3%", "desconto de 2%" ou vazio quando não há ajuste. */
export function descreverAjuste(pct?: number | null): string {
  const n = Number(pct) || 0;
  if (!n) return "";
  return `${n > 0 ? "acréscimo" : "desconto"} de ${String(Math.abs(n)).replace(".", ",")}%`;
}

/** Primeira compra: o cliente não tem nenhum outro pedido nesta etapa (mesma regra do servidor). */
export const ETAPA_PRIMEIRA_COMPRA = "finalizado";

/** Motivo de a condição estar fora da regra para este pedido; `null` quando pode ser usada sem aprovação. */
export function motivoForaDaRegra(c: CondicaoRegra, valorPedido: number, primeiraCompra: boolean): string | null {
  const valor = Number(valorPedido) || 0;
  if (primeiraCompra && !c.a_vista) return "Primeira compra exige pagamento à vista";
  if (c.ativo === false) return "Condição de pagamento inativa";
  if (valor < (Number(c.valor_minimo) || 0)) return "Valor do pedido abaixo do mínimo da condição";
  if (c.valor_maximo != null && valor > Number(c.valor_maximo)) return "Valor do pedido acima do máximo da condição";
  return null;
}

export interface OpcaoCondicao { id: string; nome: string; foraDaRegra: string | null; ajuste: number }

/**
 * Condições oferecidas ao vendedor: só as que atendem à regra; com "mostrar todas", também as demais ativas.
 * A condição já escolhida continua na lista mesmo fora da regra, para o vendedor ver o que está gravado.
 */
export function opcoesDeCondicao(lista: CondicaoRegra[], valorPedido: number, primeiraCompra: boolean, mostrarTodas: boolean, escolhidaId?: string | null): OpcaoCondicao[] {
  return lista
    .map((c) => ({ c, fora: motivoForaDaRegra(c, valorPedido, primeiraCompra) }))
    .filter(({ c, fora }) => !fora || c.id === escolhidaId || (mostrarTodas && c.ativo !== false))
    .map(({ c, fora }) => ({ id: c.id, nome: c.nome, foraDaRegra: fora, ajuste: Number(c.ajuste_preco_percentual) || 0 }));
}

/** Pendência que manda o pedido para aprovação quando a condição escolhida está fora da regra. */
export function pendenciaCondicao(c: CondicaoRegra | null | undefined, valorPedido: number, primeiraCompra: boolean): PendenciaAprovacao | null {
  if (!c) return null;
  const motivo = motivoForaDaRegra(c, valorPedido, primeiraCompra);
  return motivo ? { tipo: "condicao_fora_regra", detalhe: `${c.nome}: ${motivo}` } : null;
}

/** Condição à vista da empresa, usada como escolha inicial na primeira compra. */
export const condicaoAVista = (lista: CondicaoRegra[]) => lista.find((c) => c.a_vista && c.ativo !== false) ?? null;

/** Quantas condições podem ser comparadas lado a lado. */
export const MAX_CONDICOES_COMPARADAS = 3;

export interface SimulacaoCondicao {
  id: string;
  nome: string;
  ajuste: number;
  /** Total do pedido com o ajuste desta condição. */
  total: number;
  /** Diferença para o pedido sem nenhum ajuste (positivo = paga mais). */
  diferenca: number;
  parcelas: { numero: number; valor: number; dias: number }[];
  foraDaRegra: string | null;
}

/**
 * Simula uma condição sobre o pedido atual: tira o ajuste já embutido nos preços, aplica o da condição
 * e divide em parcelas (os centavos que sobram vão para a última). Só leitura: não muda o pedido.
 */
export function simularCondicao(c: CondicaoRegra, valorAtual: number, ajusteAtual: number, primeiraCompra: boolean): SimulacaoCondicao {
  const ajuste = Number(c.ajuste_preco_percentual) || 0;
  const semAjuste = trocarAjuste(valorAtual, ajusteAtual, 0);
  const total = ajustarPreco(semAjuste, ajuste);
  const n = c.a_vista ? 1 : Math.max(1, Math.floor(Number(c.parcelas) || 1));
  const intervalo = c.a_vista ? 0 : Math.max(0, Number(c.intervalo_dias) || 0);
  const base = Math.floor((total * 100) / n) / 100;
  const parcelas = Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    valor: i === n - 1 ? centavos(total - base * (n - 1)) : base,
    dias: intervalo * (i + 1),
  }));
  return { id: c.id, nome: c.nome, ajuste, total, diferenca: centavos(total - semAjuste), parcelas, foraDaRegra: motivoForaDaRegra(c, total, primeiraCompra) };
}

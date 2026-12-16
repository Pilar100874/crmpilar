/**
 * Sinal de separação do pedido no monitor: em separação ou já separado, com a posição onde o material está.
 * A separação vem do picking das Localizações 3D; ela some sozinha quando a vaga é esvaziada.
 */
import { codigoLocalizacao, type ComPlanta } from "@/lib/estoque/localizacoes";

export type SituacaoSeparacao = "em_separacao" | "separado";
export interface SeparacaoLida {
  orcamento_id: string;
  status: string;
  concluida_em?: string | null;
  /** Nomes de quem fez a separação. */
  separadoPor?: string[];
  vaga?: { rua: number; modulo: number; nivel: number; posicao: number; temporaria: boolean; setor?: (ComPlanta & { nome?: string | null }) | null } | null;
}
export interface SinalSeparacao { situacao: SituacaoSeparacao; posicao: string | null; setor: string | null; concluidaEm: string | null; separadoPor: string[] }

export const ROTULO_SEPARACAO: Record<SituacaoSeparacao, string> = { em_separacao: "Em separação", separado: "Separado" };
/** Só pedidos liberados (Pedido e A faturar) mostram a separação. */
const ETAPAS_COM_SEPARACAO = ["pedido", "a_faturar"];

export function sinalSeparacao(etapa: string | null | undefined, s?: SeparacaoLida | null): SinalSeparacao | null {
  if (!s || !ETAPAS_COM_SEPARACAO.includes(etapa ?? "")) return null;
  const situacao: SituacaoSeparacao = s.status === "concluida" ? "separado" : "em_separacao";
  return {
    situacao,
    posicao: s.vaga ? codigoLocalizacao(s.vaga, s.vaga.setor ?? undefined) : null,
    setor: s.vaga?.setor?.nome ?? null,
    concluidaEm: situacao === "separado" ? s.concluida_em ?? null : null,
    separadoPor: s.separadoPor ?? [],
  };
}

/** Texto do sinal: "Separado · posição CHÃO · F01 (setor SL)". */
export function descreverSeparacao(s: SinalSeparacao) {
  if (!s.posicao) return `${ROTULO_SEPARACAO[s.situacao]} · posição não informada`;
  return `${ROTULO_SEPARACAO[s.situacao]} · posição ${s.posicao}${s.setor ? ` (setor ${s.setor})` : ""}`;
}

/** Quem separou: "Separado por Ana" ou, com a coleta ainda aberta, "Separando: Ana". Vazio quando não há registro. */
export function descreverQuemSeparou(s: Pick<SinalSeparacao, "situacao" | "separadoPor">) {
  if (!s.separadoPor.length) return "";
  return `${s.situacao === "separado" ? "Separado por" : "Separando:"} ${s.separadoPor.join(", ")}`;
}

export interface SeparacaoDesfeita { orcamento_id: string; situacao: string; desfeitaEm: string; desfeitaPor: string | null; separadoPor: string[] }
/** Registro da última separação desfeita de um pedido que voltou ao picking. `data` já vem formatada. */
export function descreverSeparacaoDesfeita(etapa: string | null | undefined, d: SeparacaoDesfeita | null | undefined, data: string) {
  if (!d || !ETAPAS_COM_SEPARACAO.includes(etapa ?? "")) return "";
  const quem = d.separadoPor.length ? ` · ${d.situacao === "concluida" ? "tinha sido separado" : "estava sendo separado"} por ${d.separadoPor.join(", ")}` : "";
  return `Separação desfeita em ${data}${d.desfeitaPor ? ` por ${d.desfeitaPor}` : ""}${quem}`;
}

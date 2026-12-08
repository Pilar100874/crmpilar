import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";

/** Menor veículo, em número de eixos, que leva a carga inteira segundo o planejamento de carga. */
export interface AnaliseEixosCarga {
  veiculoId: string;
  placa: string;
  nome: string;
  eixos: number;
  volumes: number;
  pesoKg: number;
  ocupacaoPct: number;
  /** Combustível cadastrado no veículo escolhido (diesel quando não informado). */
  combustivel: string;
}

/** `analise` preenchida quando há veículo; senão `motivo` explica por quê. */
export interface ResultadoAnaliseEixos {
  ok: boolean;
  analise: AnaliseEixosCarga | null;
  motivo: string | null;
}

export const analiseSemVeiculo = (motivo: string): ResultadoAnaliseEixos => ({ ok: false, analise: null, motivo });

const eixosValidos = (valor: unknown): number | null => {
  const n = Number(valor);
  return Number.isInteger(n) && n >= 2 ? n : null;
};

/**
 * Entre os veículos em que 100% da carga cabe, escolhe o de menor número de eixos.
 * Em empate mantém a ordem recebida (já ordenada do menor veículo ideal ao maior).
 */
export function selecionarMenorEixos(sugestoes: SugestaoVeiculo[]): ResultadoAnaliseEixos {
  const comportam = sugestoes.filter(s => s.disponivel && s.cabeTudo);
  if (!comportam.length) {
    return analiseSemVeiculo("Nenhum veículo da frota comporta a carga inteira.");
  }
  let escolhido: SugestaoVeiculo | null = null;
  let menor = Number.POSITIVE_INFINITY;
  for (const s of comportam) {
    const eixos = eixosValidos((s.veiculo as { numero_eixos?: unknown }).numero_eixos);
    if (eixos !== null && eixos < menor) { menor = eixos; escolhido = s; }
  }
  if (!escolhido) {
    return analiseSemVeiculo("Os veículos que comportam a carga não têm o número de eixos cadastrado.");
  }
  return {
    ok: true,
    motivo: null,
    analise: {
      veiculoId: escolhido.veiculo.id,
      placa: escolhido.veiculo.plate,
      nome: escolhido.veiculo.name,
      eixos: menor,
      volumes: escolhido.totalVolumes,
      pesoKg: escolhido.pesoCargaKg,
      ocupacaoPct: escolhido.ocupacaoPct,
      combustivel: (escolhido.veiculo as { tipo_combustivel?: string | null }).tipo_combustivel || "diesel",
    },
  };
}

export const COMBUSTIVEIS_VEICULO = [
  { valor: "diesel", rotulo: "Diesel" },
  { valor: "gasolina", rotulo: "Gasolina" },
  { valor: "etanol", rotulo: "Etanol" },
  { valor: "flex", rotulo: "Flex" },
  { valor: "gnv", rotulo: "GNV" },
  { valor: "eletrico", rotulo: "Elétrico" },
  { valor: "hibrido", rotulo: "Híbrido" },
] as const;

export const rotuloCombustivel = (valor: string | null | undefined) =>
  COMBUSTIVEIS_VEICULO.find(c => c.valor === valor)?.rotulo ?? "Diesel";

/** Tipo de veículo aceito pela consulta de pedágio (TollGuru vai de 2 a 9 eixos para caminhão). */
export function tipoPedagioPorEixos(eixos: number): string {
  return `${Math.min(9, Math.max(2, Math.round(eixos)))}AxlesTruck`;
}

/** Lê o número de eixos de um tipo como "3AxlesTruck"; null quando não segue o padrão. */
export function eixosDoTipoPedagio(tipo: string | null | undefined): number | null {
  const m = /^(\d+)Axles/.exec(tipo ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * Escolhe o custo de veículo cadastrado para o número de eixos informado, preferindo caminhão.
 * Sem cadastro para esses eixos devolve o primeiro custo e avisa que não corresponde.
 */
export function escolherCustoPorEixos<T extends { tipo_veiculo: string }>(
  custos: T[],
  eixos: number | null,
): { custo: T; corresponde: boolean } | null {
  if (!custos.length) return null;
  if (eixos === null) return { custo: custos[0], corresponde: true };
  const mesmos = custos.filter(c => eixosDoTipoPedagio(c.tipo_veiculo) === eixos);
  const custo = mesmos.find(c => /Truck$/.test(c.tipo_veiculo)) ?? mesmos[0];
  return custo ? { custo, corresponde: true } : { custo: custos[0], corresponde: false };
}

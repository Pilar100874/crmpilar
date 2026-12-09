import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";
import { rotuloCombustivel, type Combustivel } from "./combustiveis";

/** Menor veículo, em número de eixos, que leva a carga inteira segundo o planejamento de carga. */
export interface AnaliseEixosCarga {
  veiculoId: string;
  placa: string;
  nome: string;
  eixos: number;
  /** Tipo cadastrado no veículo (carro, vuc, truck, carreta, outro). */
  tipoVeiculo: string | null;
  volumes: number;
  pesoKg: number;
  ocupacaoPct: number;
  /** Combustível cadastrado no veículo escolhido (diesel quando não informado). */
  combustivel: string;
  /** Veículo cadastrado com TAG de pedágio: a consulta aplica o desconto de TAG. */
  possuiTag: boolean;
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
      tipoVeiculo: (escolhido.veiculo as { vehicle_type?: string | null }).vehicle_type ?? null,
      volumes: escolhido.totalVolumes,
      pesoKg: escolhido.pesoCargaKg,
      ocupacaoPct: escolhido.ocupacaoPct,
      combustivel: (escolhido.veiculo as { tipo_combustivel?: string | null }).tipo_combustivel || "diesel",
      possuiTag: (escolhido.veiculo as { possui_tag?: boolean | null }).possui_tag === true,
    },
  };
}

/** Tipo de veículo aceito pela consulta de pedágio (TollGuru vai de 2 a 9 eixos para caminhão). */
export function tipoPedagioPorEixos(eixos: number): string {
  return `${Math.min(9, Math.max(2, Math.round(eixos)))}AxlesTruck`;
}

/** Lê o número de eixos de um tipo como "3AxlesTruck"; null quando não segue o padrão. */
export function eixosDoTipoPedagio(tipo: string | null | undefined): number | null {
  const m = /^(\d+)Axles/.exec(tipo ?? "");
  return m ? Number(m[1]) : null;
}

export const TIPOS_VEICULO_FROTA = [
  { valor: "carro", rotulo: "Carro" },
  { valor: "vuc", rotulo: "VUC" },
  { valor: "truck", rotulo: "Truck" },
  { valor: "carreta", rotulo: "Carreta" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export const rotuloTipoVeiculo = (valor: string | null | undefined) =>
  TIPOS_VEICULO_FROTA.find(t => t.valor === valor)?.rotulo ?? "Veículo";

/** O que liga um veículo da frota ao seu custo: tipo, eixos e combustível. */
export interface ChaveCustoVeiculo {
  tipo: string | null | undefined;
  eixos: number | null | undefined;
  combustivel: string | null | undefined;
}

export interface CustoVinculavel {
  categoria_veiculo: string | null;
  numero_eixos: number | null;
  tipo_combustivel: string | null;
}

/** Com o cadastro de combustíveis informado, mostra o nome que o usuário deu ao combustível. */
export const descreverChaveCusto = (c: ChaveCustoVeiculo, combustiveis?: readonly Combustivel[] | null) =>
  `${rotuloTipoVeiculo(c.tipo)} · ${c.eixos ?? "?"} eixos · ${rotuloCombustivel(c.combustivel, combustiveis)}`;

export const chaveDoCusto = (c: CustoVinculavel): ChaveCustoVeiculo =>
  ({ tipo: c.categoria_veiculo, eixos: c.numero_eixos, combustivel: c.tipo_combustivel });

export const custoCorresponde = (custo: CustoVinculavel, chave: ChaveCustoVeiculo) =>
  !!chave.tipo && custo.categoria_veiculo === chave.tipo
  && chave.eixos != null && custo.numero_eixos === chave.eixos
  && custo.tipo_combustivel === (chave.combustivel || "diesel");

/** Veículo da frota sem custo configurado: nenhum custo com o mesmo tipo, eixos e combustível. */
export const veiculoSemCusto = (
  veiculo: { vehicle_type?: string | null; numero_eixos?: number | null; tipo_combustivel?: string | null },
  custos: readonly CustoVinculavel[],
) => !custos.some(c => custoCorresponde(c, { tipo: veiculo.vehicle_type, eixos: veiculo.numero_eixos, combustivel: veiculo.tipo_combustivel }));

/**
 * Custo do veículo pela mesma combinação de tipo, eixos e combustível.
 * Sem cadastro exato usa o mais próximo (mesmo tipo e eixos, depois mesmos eixos, depois o primeiro)
 * e avisa que não corresponde. Sem chave (carga ainda não analisada) devolve o primeiro custo.
 */
export function escolherCustoDoVeiculo<T extends CustoVinculavel>(
  custos: T[],
  chave: ChaveCustoVeiculo | null,
): { custo: T; corresponde: boolean } | null {
  if (!custos.length) return null;
  if (!chave) return { custo: custos[0], corresponde: true };
  const exato = custos.find(c => custoCorresponde(c, chave));
  if (exato) return { custo: exato, corresponde: true };
  const proximo = custos.find(c => c.categoria_veiculo === chave.tipo && c.numero_eixos === chave.eixos)
    ?? custos.find(c => c.numero_eixos === chave.eixos)
    ?? custos[0];
  return { custo: proximo, corresponde: false };
}

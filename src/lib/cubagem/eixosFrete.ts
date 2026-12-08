import type { SugestaoVeiculo } from "./sugerirVeiculoCarga";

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

export const descreverChaveCusto = (c: ChaveCustoVeiculo) =>
  `${rotuloTipoVeiculo(c.tipo)} · ${c.eixos ?? "?"} eixos · ${rotuloCombustivel(c.combustivel)}`;

export const chaveDoCusto = (c: CustoVinculavel): ChaveCustoVeiculo =>
  ({ tipo: c.categoria_veiculo, eixos: c.numero_eixos, combustivel: c.tipo_combustivel });

export const custoCorresponde = (custo: CustoVinculavel, chave: ChaveCustoVeiculo) =>
  !!chave.tipo && custo.categoria_veiculo === chave.tipo
  && chave.eixos != null && custo.numero_eixos === chave.eixos
  && custo.tipo_combustivel === (chave.combustivel || "diesel");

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

/** Preço do litro (ou kWh) para o combustível; flex, híbrido e GNV usam o preço da gasolina. */
export function precoDoCombustivel(
  precos: { preco_diesel?: number | null; preco_gasolina?: number | null; preco_etanol?: number | null; preco_eletrico?: number | null } | null | undefined,
  combustivel: string | null | undefined,
): number {
  if (!precos) return 0;
  switch (combustivel) {
    case "diesel": return Number(precos.preco_diesel) || 0;
    case "etanol": return Number(precos.preco_etanol) || 0;
    case "eletrico": return Number(precos.preco_eletrico) || 0;
    default: return Number(precos.preco_gasolina) || 0;
  }
}

import { numeroPositivo, type DadosCubagemVeiculo } from "./calculosCubagem";
import { TIPOS_CARROCERIA_VEICULO, OPCOES_NUMERO_EIXOS } from "./bibliotecaVeiculos3D";
import { TIPOS_VEICULO_FROTA } from "./eixosFrete";

/** De onde vem o veículo do planejamento de carga. Vazio = ainda não escolhido. */
export type OrigemVeiculoCarga = "frota" | "terceiro";

/** Identificador do veículo de terceiros dentro do planejamento (não existe no cadastro da frota). */
export const ID_VEICULO_TERCEIRO = "terceiro";

/** Dados digitados do caminhão de terceiros. Medidas internas em cm e capacidade em kg. */
export interface DadosVeiculoTerceiro {
  transportadora: string;
  placa: string;
  tipoVeiculo: string;
  numeroEixos: string;
  tipoCarroceria: string;
  comprimentoCm: string;
  larguraCm: string;
  alturaCm: string;
  capacidadeKg: string;
}

export const veiculoTerceiroVazio = (): DadosVeiculoTerceiro => ({
  transportadora: "",
  placa: "",
  tipoVeiculo: "",
  numeroEixos: "",
  tipoCarroceria: "",
  comprimentoCm: "",
  larguraCm: "",
  alturaCm: "",
  capacidadeKg: "",
});

/**
 * Número digitado no caminhão de terceiros, no jeito brasileiro: "14.000" e "14.000,5" usam o ponto
 * como milhar e a vírgula como decimal; "8.5" continua valendo como decimal. Nulo quando não é maior que zero.
 */
export function numeroTerceiro(valor: string | number | null | undefined): number | null {
  const texto = String(valor ?? "").replace(/\s/g, "");
  if (!texto) return null;
  const normal = texto.includes(",")
    ? texto.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(texto)
      ? texto.replace(/\./g, "")
      : texto;
  return numeroPositivo(normal);
}

export interface FalhaVeiculoTerceiro {
  campo: keyof DadosVeiculoTerceiro;
  mensagem: string;
}

/** Tudo é obrigatório, menos a placa: sem os dados do caminhão a carga não pode ser calculada nem desenhada. */
export function validarVeiculoTerceiro(d: DadosVeiculoTerceiro): FalhaVeiculoTerceiro | null {
  if (!d.transportadora.trim()) return { campo: "transportadora", mensagem: "Informe a transportadora ou a identificação do caminhão de terceiros." };
  if (!TIPOS_VEICULO_FROTA.some((t) => t.valor === d.tipoVeiculo)) return { campo: "tipoVeiculo", mensagem: "Selecione o tipo de veículo do caminhão de terceiros." };
  if (!OPCOES_NUMERO_EIXOS.some((n) => String(n) === d.numeroEixos)) return { campo: "numeroEixos", mensagem: "Selecione o número de eixos do caminhão de terceiros." };
  if (!TIPOS_CARROCERIA_VEICULO.some((t) => t.valor === d.tipoCarroceria)) return { campo: "tipoCarroceria", mensagem: "Selecione o tipo de carroceria do caminhão de terceiros." };
  if (numeroTerceiro(d.comprimentoCm) === null) return { campo: "comprimentoCm", mensagem: "Informe o comprimento interno do caminhão de terceiros, maior que zero." };
  if (numeroTerceiro(d.larguraCm) === null) return { campo: "larguraCm", mensagem: "Informe a largura interna do caminhão de terceiros, maior que zero." };
  if (numeroTerceiro(d.alturaCm) === null) return { campo: "alturaCm", mensagem: "Informe a altura interna do caminhão de terceiros, maior que zero." };
  if (numeroTerceiro(d.capacidadeKg) === null) return { campo: "capacidadeKg", mensagem: "Informe a capacidade de carga do caminhão de terceiros, maior que zero." };
  return null;
}

/** Mesmo formato dos veículos da frota, para o cálculo e a cena 3D tratarem os dois do mesmo jeito. */
export interface VeiculoTerceiroCarga extends DadosCubagemVeiculo {
  id: typeof ID_VEICULO_TERCEIRO;
  name: string;
  plate: string;
  vehicle_type: string;
  unidade_id: null;
  modelo_3d_config: null;
  numero_eixos: number;
  tipo_carroceria: string;
}

/** Veículo pronto para simular; null enquanto faltar algum dado obrigatório. */
export function montarVeiculoTerceiro(d: DadosVeiculoTerceiro): VeiculoTerceiroCarga | null {
  if (validarVeiculoTerceiro(d)) return null;
  return {
    id: ID_VEICULO_TERCEIRO,
    name: d.transportadora.trim(),
    plate: d.placa.trim().toUpperCase() || "TERCEIRO",
    vehicle_type: d.tipoVeiculo,
    unidade_id: null,
    modelo_3d_config: null,
    numero_eixos: Number(d.numeroEixos),
    tipo_carroceria: d.tipoCarroceria,
    comprimento_interno_cm: numeroTerceiro(d.comprimentoCm),
    largura_interna_cm: numeroTerceiro(d.larguraCm),
    altura_interna_cm: numeroTerceiro(d.alturaCm),
    capacidade_peso_kg: numeroTerceiro(d.capacidadeKg),
    tara_kg: null,
    peso_bruto_maximo_kg: null,
  };
}

/** Lê os dados gravados com o planejamento; campos ausentes voltam vazios. */
export function lerVeiculoTerceiro(valor: unknown): DadosVeiculoTerceiro | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const bruto = valor as Record<string, unknown>;
  const base = veiculoTerceiroVazio();
  for (const campo of Object.keys(base) as (keyof DadosVeiculoTerceiro)[]) {
    const v = bruto[campo];
    if (typeof v === "string" || typeof v === "number") base[campo] = String(v);
  }
  return base;
}

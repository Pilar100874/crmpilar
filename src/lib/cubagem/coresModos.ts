import type { PosicaoCarga } from "./planejamentoCarga";
import type { ModoVisualizacao3D } from "./simuladorStore";

const PALETA_CATEGORICA = [
  "#38bdf8",
  "#a3e635",
  "#f59e0b",
  "#f472b6",
  "#818cf8",
  "#2dd4bf",
  "#fb7185",
  "#facc15",
];

function hashTexto(texto: string): number {
  let h = 0;
  for (let i = 0; i < texto.length; i++) {
    h = (h * 31 + texto.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function corPorPeso(peso: number, minPeso: number, maxPeso: number): string {
  const faixa = Math.max(maxPeso - minPeso, 0.001);
  const t = Math.max(0, Math.min(1, (peso - minPeso) / faixa));
  if (t < 0.33) return "#22c55e";
  if (t < 0.66) return "#f59e0b";
  return "#ef4444";
}

export function resolverCorModo(
  pos: PosicaoCarga,
  modo: ModoVisualizacao3D,
  minPeso: number,
  maxPeso: number,
): string | null {
  switch (modo) {
    case "realista":
    case "raiox":
    case "comparacao":
      return null;
    case "tecnico":
      return "#334155";
    case "destino": {
      const chave = pos.destino?.trim() || `Entrega ${pos.ordemEntrega ?? 1}`;
      return PALETA_CATEGORICA[hashTexto(chave) % PALETA_CATEGORICA.length] ?? "#38bdf8";
    }
    case "cliente": {
      const chave = pos.cliente?.trim() || "Cliente padrão";
      return PALETA_CATEGORICA[hashTexto(chave) % PALETA_CATEGORICA.length] ?? "#818cf8";
    }
    case "peso":
      return corPorPeso(pos.peso, minPeso, maxPeso);
    case "fragilidade":
      return pos.fragil ? "#ef4444" : "#334155";
    case "sequencia": {
      const idx = (pos.sequencia ?? 1) - 1;
      return PALETA_CATEGORICA[idx % PALETA_CATEGORICA.length] ?? "#a3e635";
    }
  }
}

export interface Ponto3D {
  x: number;
  y: number;
  z: number;
}

/**
 * Posiciona os volumes organizados sobre o piso do galpão, ao lado direito (+X) do veículo,
 * para o estado inicial e ponto de partida da animação ilustrativa de carregamento.
 * As fileiras acompanham o comprimento do compartimento (eixo Z) e avançam lateralmente (+X),
 * mantendo todos os volumes visíveis na câmera isométrica e sem nenhum item flutuando ao remover um a um.
 */
export function calcularPosicoesEspera(
  posicoes: PosicaoCarga[],
  bauLarguraM: number,
  bauComprimentoM: number,
  escalaCmParaM: number,
): Ponto3D[] {
  const inicioX = bauLarguraM / 2 + 1.15;
  const comprimentoFaixa = Math.max(bauComprimentoM * 1.05, 4.2);
  const zMin = -comprimentoFaixa / 2;
  const zMax = comprimentoFaixa / 2;
  const folga = 0.14;
  let cursorX = inicioX;
  let cursorZ = zMin;
  let maxLarguraColuna = 0;

  return posicoes.map((p) => {
    const w = p.largura * escalaCmParaM;
    const h = p.altura * escalaCmParaM;
    const d = p.comprimento * escalaCmParaM;
    if (cursorZ + d > zMax && cursorZ > zMin) {
      cursorZ = zMin;
      cursorX += maxLarguraColuna + folga;
      maxLarguraColuna = 0;
    }
    const ponto: Ponto3D = {
      x: cursorX + w / 2,
      y: h / 2,
      z: cursorZ + d / 2,
    };
    cursorZ += d + folga;
    maxLarguraColuna = Math.max(maxLarguraColuna, w);
    return ponto;
  });
}

export interface MetricasCarregamentoAoVivo {
  carregados: number;
  restantes: number;
  totalAlocados: number;
  pesoCarregadoKg: number;
  pesoTotalKg: number;
  capacidadeKg: number | null;
  volumeCarregadoM3: number;
  volumeTotalAlocadoM3: number;
  volumeCompartimentoM3: number | null;
  aproveitamentoPct: number;
  aproveitamentoTotalPct: number;
  naoAlocadas: number;
}

/**
 * Calcula os indicadores ao vivo do quadro de métricas da simulação conforme os volumes
 * são removidos um a um do lado do veículo e colocados no compartimento.
 */
export function calcularMetricasCarregamentoAoVivo(
  posicoes: PosicaoCarga[],
  etapaAtual: number,
  capacidadeKg: number | null,
  volumeCompartimentoM3: number | null,
  naoAlocadas: number,
): MetricasCarregamentoAoVivo {
  const totalAlocados = posicoes.length;
  const carregados = Math.max(0, Math.min(totalAlocados, Math.round(etapaAtual)));
  const restantes = Math.max(0, totalAlocados - carregados);

  let pesoCarregadoKg = 0;
  let pesoTotalKg = 0;
  let volumeCarregadoM3 = 0;
  let volumeTotalAlocadoM3 = 0;

  for (let i = 0; i < totalAlocados; i++) {
    const p = posicoes[i]!;
    const vol = (p.comprimento * p.largura * p.altura) / 1e6;
    pesoTotalKg += p.peso;
    volumeTotalAlocadoM3 += vol;
    if (i < carregados) {
      pesoCarregadoKg += p.peso;
      volumeCarregadoM3 += vol;
    }
  }

  const capVol = volumeCompartimentoM3 && volumeCompartimentoM3 > 0 ? volumeCompartimentoM3 : null;
  const aproveitamentoPct = capVol ? (volumeCarregadoM3 / capVol) * 100 : 0;
  const aproveitamentoTotalPct = capVol ? (volumeTotalAlocadoM3 / capVol) * 100 : 0;

  return {
    carregados,
    restantes,
    totalAlocados,
    pesoCarregadoKg,
    pesoTotalKg,
    capacidadeKg,
    volumeCarregadoM3,
    volumeTotalAlocadoM3,
    volumeCompartimentoM3: capVol,
    aproveitamentoPct,
    aproveitamentoTotalPct,
    naoAlocadas: Math.max(0, Math.round(naoAlocadas)),
  };
}

export function montarResumoSimulacao(params: {
  alocados: number;
  totalVolumes: number;
  nomeCompartimento: string;
  pesoTotalKg: number;
  ocupacaoTotalPct: number;
  naoAlocadas: number;
}): string {
  const pesoFmt = Math.round(params.pesoTotalKg).toLocaleString("pt-BR");
  const ocupacaoFmt = Math.round(params.ocupacaoTotalPct);
  const sufixo =
    params.naoAlocadas <= 0
      ? "Nada ficou de fora."
      : params.naoAlocadas === 1
        ? "1 volume ficou de fora."
        : `${params.naoAlocadas.toLocaleString("pt-BR")} volumes ficaram de fora.`;
  return `Carga calculada. ${params.alocados.toLocaleString("pt-BR")} de ${params.totalVolumes.toLocaleString("pt-BR")} volumes ${params.nomeCompartimento}, ${pesoFmt} kg e ${ocupacaoFmt}% do volume. ${sufixo}`;
}

/**
 * Interpolação cúbica suave para a etapa de animação de cada volume.
 * Retorna t em [0, 1] onde 0 = no piso do galpão e 1 = na posição final validada.
 */
export function progressoVolumeAnimado(indice: number, total: number, progressoGlobal: number): number {
  if (total <= 0) return 1;
  const passo = 1 / total;
  const inicio = indice * passo;
  const bruto = (progressoGlobal - inicio) / passo;
  const clamped = Math.max(0, Math.min(1, bruto));
  return clamped * clamped * (3 - 2 * clamped);
}
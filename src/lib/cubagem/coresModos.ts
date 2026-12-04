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
 * Posiciona os volumes organizados sobre o piso do galpão, atrás da traseira do veículo,
 * para o estado inicial e ponto de partida da animação ilustrativa de carregamento.
 */
export function calcularPosicoesEspera(
  posicoes: PosicaoCarga[],
  bauLarguraM: number,
  bauComprimentoM: number,
  escalaCmParaM: number,
): Ponto3D[] {
  const inicioZ = bauComprimentoM / 2 + 1.15;
  const larguraFaixa = Math.max(bauLarguraM * 1.45, 3.2);
  let cursorX = -larguraFaixa / 2;
  let cursorZ = inicioZ;
  let maxProfLinha = 0;
  const folga = 0.14;

  return posicoes.map((p) => {
    const w = p.largura * escalaCmParaM;
    const h = p.altura * escalaCmParaM;
    const d = p.comprimento * escalaCmParaM;
    if (cursorX + w > larguraFaixa / 2 && cursorX > -larguraFaixa / 2) {
      cursorX = -larguraFaixa / 2;
      cursorZ += maxProfLinha + folga;
      maxProfLinha = 0;
    }
    const ponto: Ponto3D = {
      x: cursorX + w / 2,
      y: h / 2,
      z: cursorZ + d / 2,
    };
    cursorX += w + folga;
    maxProfLinha = Math.max(maxProfLinha, d);
    return ponto;
  });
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
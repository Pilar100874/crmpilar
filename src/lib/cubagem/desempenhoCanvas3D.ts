import type { QualidadeGrafica3D } from "./simuladorStore";

export interface PerfilGraficoCanvas3D {
  recursosLimitados: boolean;
  qualidadeEfetiva: QualidadeGrafica3D;
  dpr: [number, number];
  antialias: boolean;
  shadows: boolean;
}

/**
 * Mantém tablets e celulares em um perfil conservador, inclusive quando o
 * aparelho informa uma densidade de pixels muito alta.
 */
export function perfilGraficoCanvas3D(
  qualidade: QualidadeGrafica3D,
  largura: number,
  ponteiroGrosso = false,
): PerfilGraficoCanvas3D {
  const recursosLimitados = largura < 1024 || ponteiroGrosso;
  const qualidadeEfetiva = recursosLimitados && (qualidade === "alto" || qualidade === "ultra")
    ? "medio"
    : qualidade;

  if (recursosLimitados) {
    return {
      recursosLimitados,
      qualidadeEfetiva,
      dpr: [0.75, 1],
      antialias: false,
      shadows: qualidadeEfetiva !== "baixo",
    };
  }

  return {
    recursosLimitados,
    qualidadeEfetiva,
    dpr: qualidadeEfetiva === "baixo"
      ? [0.75, 1]
      : qualidadeEfetiva === "medio"
        ? [1, 1.25]
        : qualidadeEfetiva === "alto"
          ? [1, 1.5]
          : [1.25, 2],
    antialias: qualidadeEfetiva !== "baixo",
    shadows: qualidadeEfetiva !== "baixo",
  };
}

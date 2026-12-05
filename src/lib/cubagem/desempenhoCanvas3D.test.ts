import { describe, expect, it } from "vitest";
import { perfilGraficoCanvas3D } from "./desempenhoCanvas3D";

describe("perfilGraficoCanvas3D", () => {
  it("limita densidade e efeitos em um celular mesmo com qualidade ultra", () => {
    expect(perfilGraficoCanvas3D("ultra", 390)).toEqual({
      recursosLimitados: true,
      qualidadeEfetiva: "medio",
      dpr: [0.75, 1],
      antialias: false,
      shadows: true,
    });
  });

  it("limita um tablet largo quando o ponteiro principal é por toque", () => {
    const perfil = perfilGraficoCanvas3D("alto", 1280, true);
    expect(perfil.recursosLimitados).toBe(true);
    expect(perfil.qualidadeEfetiva).toBe("medio");
    expect(perfil.dpr).toEqual([0.75, 1]);
  });

  it("mantém a qualidade escolhida em desktop", () => {
    expect(perfilGraficoCanvas3D("alto", 1440)).toMatchObject({
      recursosLimitados: false,
      qualidadeEfetiva: "alto",
      dpr: [1, 1.5],
      antialias: true,
    });
  });
});

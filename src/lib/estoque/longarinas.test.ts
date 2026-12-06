import { describe, expect, it } from "vitest";
import {
  alturaMaximaLongarinaCm,
  alturaPadraoLongarinaCm,
  comAjusteLongarina,
  normalizarAlturaLongarinaCm,
  obterAjusteLongarina,
  type AjusteLongarina,
} from "./longarinas";

const local = { setor_id: "setor", rua: 2, modulo: 3, nivel: 2 };

describe("configuração das longarinas", () => {
  it("usa 125 cm entre níveis e começa o primeiro nível no piso", () => {
    expect(alturaPadraoLongarinaCm(1)).toBe(0);
    expect(alturaPadraoLongarinaCm(2)).toBe(125);
    expect(alturaPadraoLongarinaCm(4)).toBe(375);
  });

  it("mantém a altura reposicionada para todas as posições do mesmo módulo e nível", () => {
    const ajuste: AjusteLongarina = { ...local, altura_cm: 180, removida: false };
    const posicaoUm = { ...local, posicao: 1 };
    const posicaoOito = { ...local, posicao: 8 };
    expect(obterAjusteLongarina([ajuste], posicaoUm).altura_cm).toBe(180);
    expect(obterAjusteLongarina([ajuste], posicaoOito).altura_cm).toBe(180);
  });

  it("remove somente o conjunto escolhido, sem afetar outro nível", () => {
    const ajuste: AjusteLongarina = { ...local, altura_cm: 125, removida: true };
    expect(obterAjusteLongarina([ajuste], local).removida).toBe(true);
    expect(obterAjusteLongarina([ajuste], { ...local, nivel: 3 }).removida).toBe(false);
  });

  it("restaura a altura padrão quando não existe ajuste salvo", () => {
    expect(obterAjusteLongarina([], local)).toMatchObject({ altura_cm: 125, removida: false });
  });

  it("limita a altura ao rack e não aceita valores negativos", () => {
    expect(normalizarAlturaLongarinaCm(-10, 375)).toBe(0);
    expect(normalizarAlturaLongarinaCm(999, 375)).toBe(375);
    expect(alturaMaximaLongarinaCm({ niveis: 3 })).toBe(375);
  });

  it("substitui apenas a prévia do mesmo conjunto", () => {
    const original: AjusteLongarina = { ...local, altura_cm: 125, removida: false };
    const outro: AjusteLongarina = { ...local, nivel: 3, altura_cm: 250, removida: false };
    const novo: AjusteLongarina = { ...local, altura_cm: 170, removida: true };
    expect(comAjusteLongarina([original, outro], novo)).toEqual([outro, novo]);
  });
});

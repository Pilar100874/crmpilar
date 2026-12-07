import { describe, expect, it } from "vitest";
import {
  alturaMaximaLongarinaCm,
  alturaPadraoLongarinaCm,
  comAjusteLongarina,
  normalizarAlturaLongarinaCm,
  obterAjusteLongarina,
  apoioProduto3D,
  alturaBasePosicao,
  type AjusteLongarina,
} from "./longarinas";

const local = { setor_id: "setor", rua: 2, modulo: 3, nivel: 2 };
const endereco = { ...local, id: "endereco", posicao: 1 };
const config = { nome: "Estoque", layout: "tradicional" as const, ruas: 2, modulos: 3, niveis: 3, posicoes: 2 };

describe("configuração das longarinas", () => {
  it("apoia a mercadoria sobre o palete ao reposicionar a longarina", () => {
    const ajuste = { ...local, altura_cm: 180, removida: false };
    expect(apoioProduto3D(config, endereco, [ajuste]).base).toBeCloseTo(2.02);
    expect(apoioProduto3D(config, endereco, [ajuste]).alturaDisponivel).toBeCloseTo(0.45);
  });
  it("respeita a próxima longarina reposicionada sem atravessá-la", () => {
    const ajuste = { ...local, nivel: 3, altura_cm: 170, removida: false };
    const apoio = apoioProduto3D(config, endereco, [ajuste]);
    expect(apoio.base).toBeCloseTo(1.47);
    expect(apoio.base + apoio.alturaDisponivel).toBeCloseTo(1.67);
  });
  it("não deixa produtos suspensos sobre um nível removido", () => {
    const ajuste = { ...local, altura_cm: 125, removida: true };
    expect(alturaBasePosicao(config, endereco, [ajuste])).toBe(0);
    expect(apoioProduto3D(config, endereco, [ajuste]).base).toBeCloseTo(0.22);
  });
  it("mantém materiais no chão sem acrescentar palete", () => {
    expect(apoioProduto3D({ ...config, tipo_armazenagem: "chao", altura_util_cm: 300 }, endereco, []).base).toBe(0.035);
  });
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

import { describe, expect, it } from "vitest";
import {
  alturaMaximaLongarinaCm,
  alturaPadraoLongarinaCm,
  comAjusteLongarina,
  normalizarAlturaLongarinaCm,
  obterAjusteLongarina,
  apoioProduto3D,
  alturaBasePosicao,
  adicionarLongarina,
  longarinasDoModulo,
  numeroLongarina,
  temLongarina,
  type AjusteLongarina,
} from "./longarinas";

const local = { setor_id: "setor", rua: 2, modulo: 3, nivel: 2 };
const endereco = { ...local, id: "endereco", posicao: 1 };
const config = { nome: "Estoque", layout: "tradicional" as const, ruas: 2, modulos: 3, niveis: 3, posicoes: 2 };

describe("configuração das longarinas", () => {
  it("o nível do piso não tem longarina: não é numerado e o palete fica direto no chão", () => {
    const todas = longarinasDoModulo(config, local, []);
    expect(todas.map(temLongarina)).toEqual([false, true, true]);
    expect(numeroLongarina(todas, 1)).toBeNull();
    expect(apoioProduto3D(config as never, { ...endereco, nivel: 1 } as never, []).base).toBeCloseTo(0.12);
    expect(apoioProduto3D(config as never, { ...endereco, nivel: 2 } as never, []).base).toBeCloseTo(1.47);
  });
  it("renumera de baixo para cima após cada adição sem mudar as chaves dos endereços", () => {
    const quarta = adicionarLongarina(config, local, [], 190);
    const aposQuarta = longarinasDoModulo(config, local, quarta ? [quarta] : []);
    expect(aposQuarta.map(a => numeroLongarina(aposQuarta, a.nivel))).toEqual([null, 1, 3, 2]);
    const quinta = adicionarLongarina(config, local, quarta ? [quarta] : [], 210);
    const todas = longarinasDoModulo(config, local, [...(quarta ? [quarta] : []), ...(quinta ? [quinta] : [])]);
    expect(todas.map(a => numeroLongarina(todas, a.nivel))).toEqual([null, 1, 4, 2, 3]);
    expect(todas.map(a => a.nivel)).toEqual([1, 2, 3, 4, 5]);
  });
  it("recalcula a sequência pela altura ao mover uma longarina acima das demais", () => {
    const todas = longarinasDoModulo(config, local, [{ ...local, altura_cm: 300, removida: false }]);
    expect(todas.map(a => numeroLongarina(todas, a.nivel))).toEqual([null, 2, 1]);
    expect(todas.map(a => a.nivel)).toEqual([1, 2, 3]);
  });
  it("mantém a sequência visível sem lacunas após excluir uma longarina", () => {
    const todas = longarinasDoModulo(config, local, [{ ...local, altura_cm: 125, removida: true }]);
    expect(todas.filter(a => !a.removida).map(a => numeroLongarina(todas, a.nivel))).toEqual([null, 1]);
    expect(numeroLongarina(todas, 3)).toBe(1);
    expect(numeroLongarina(todas, 2)).toBeNull();
  });
  it("cria uma longarina adicional sem alterar os três níveis de endereços", () => {
    const nova = adicionarLongarina(config, local, [], 190);
    expect(nova).toMatchObject({ nivel: 4, altura_cm: 190, removida: false, rua: 2, modulo: 3 });
    expect(config.niveis).toBe(3);
    expect(longarinasDoModulo(config, local, nova ? [nova] : [])).toHaveLength(4);
  });
  it("reutiliza uma longarina excluída na altura escolhida", () => {
    const removida = { ...local, altura_cm: 125, removida: true };
    expect(adicionarLongarina(config, local, [removida], 180)).toMatchObject({ nivel: 2, altura_cm: 180, removida: false });
  });
  it("não cria duas longarinas na mesma altura", () => {
    expect(adicionarLongarina(config, local, [], 125)).toBeNull();
  });
  it("considera a longarina adicional como teto para os produtos", () => {
    const extra = { ...local, nivel: 4, altura_cm: 190, removida: false };
    const apoio = apoioProduto3D(config, endereco, [extra]);
    expect(apoio.base + apoio.alturaDisponivel).toBeCloseTo(1.87);
    expect(apoioProduto3D(config, endereco, [{ ...extra, removida: true }]).alturaDisponivel).toBeCloseTo(1);
  });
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
    expect(apoioProduto3D(config, endereco, [ajuste]).base).toBeCloseTo(0.12);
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

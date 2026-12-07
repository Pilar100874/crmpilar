import { describe, expect, it } from "vitest";
import { geometriaModulo, moverModuloPlanta, moverVagaPlanta, vagasChaoPlanta, type ConfigSetor } from "./localizacoes";
import { alinharGrupo, alternarSelecao, caixaObjeto, deslocarGrupo, distribuirGrupo, excluirGrupo, geometriaObjeto, objetosNoRetangulo, type ObjetoPlanta } from "./selecaoMultipla";

const base: ConfigSetor = { nome: "S", layout: "tradicional", ruas: 1, modulos: 3, niveis: 2, posicoes: 2 };
const m = (modulo: number): ObjetoPlanta => ({ tipo: "modulo", rua: 1, modulo });
const v = (posicao: number): ObjetoPlanta => ({ tipo: "vaga", posicao });
let c = moverModuloPlanta(base, 1, 1, 0, 0, 0);
c = moverModuloPlanta(c, 1, 2, 4, 1, 0);
c = moverModuloPlanta(c, 1, 3, 10, 5, 0);
c = moverVagaPlanta(c, 1001, 2, 8, 0);
c = moverVagaPlanta(c, 2001, 6, 8, 0);

describe("seleção de vários objetos na planta", () => {
  it("acrescenta e retira objetos da seleção", () => {
    const um = alternarSelecao([], m(1));
    expect(alternarSelecao(um, v(1001))).toHaveLength(2);
    expect(alternarSelecao(um, m(1))).toEqual([]);
  });
  it("seleciona pela área arrastada apenas o que está dentro dela", () => {
    expect(objetosNoRetangulo(c, [m(1), m(2), m(3), v(1001)], { x: 5, z: 2 }, { x: -1, z: -1 })).toEqual([m(1), m(2)]);
  });
  it("move o grupo inteiro pelo mesmo deslocamento e mantém quem tem produto", () => {
    const movido = deslocarGrupo(c, [m(1), m(2), v(1001)], 1.5, -2, new Set(["1:2"]));
    expect(geometriaObjeto(movido, m(1))).toMatchObject({ x: 1.5, z: -2 });
    expect(geometriaObjeto(movido, v(1001))).toMatchObject({ x: 3.5, z: 6 });
    expect(geometriaModulo(movido, 1, 2)).toEqual(geometriaModulo(c, 1, 2));
    expect(geometriaModulo(movido, 1, 3)).toEqual(geometriaModulo(c, 1, 3));
  });
  it("alinha pela borda esquerda mesmo com tamanhos diferentes", () => {
    const alinhado = alinharGrupo(c, [m(2), v(1001), m(3)], "esquerda");
    const esquerda = Math.min(...[m(2), v(1001), m(3)].map(o => caixaObjeto(c, o).minX));
    for (const o of [m(2), v(1001), m(3)]) expect(caixaObjeto(alinhado, o).minX).toBeCloseTo(esquerda, 2);
    expect(geometriaObjeto(alinhado, m(3)).z).toBe(5);
  });
  it("alinha pelo centro vertical sem mexer na horizontal", () => {
    const alinhado = alinharGrupo(c, [m(1), m(3)], "centro-v");
    expect(geometriaObjeto(alinhado, m(1)).z).toBeCloseTo(geometriaObjeto(alinhado, m(3)).z, 2);
    expect(geometriaObjeto(alinhado, m(1)).x).toBe(0);
  });
  it("não move no alinhamento o objeto com produto alocado", () => {
    const alinhado = alinharGrupo(c, [m(1), m(3)], "direita", new Set(["1:1"]));
    expect(geometriaModulo(alinhado, 1, 1)).toEqual(geometriaModulo(c, 1, 1));
  });
  it("distribui com vãos iguais mantendo as pontas", () => {
    const d = distribuirGrupo(c, [m(3), m(1), m(2)], "horizontal");
    expect(geometriaObjeto(d, m(1)).x).toBe(0); expect(geometriaObjeto(d, m(3)).x).toBe(10);
    expect(geometriaObjeto(d, m(2)).x).toBe(5);
    expect(distribuirGrupo(c, [m(1), m(2)], "horizontal")).toBe(c);
  });
  it("exclui somente vagas novas; porta-paletes e vagas salvas permanecem", () => {
    const r = excluirGrupo(c, [m(1), v(1001), v(2001)], [2001]);
    expect(r).toMatchObject({ removidos: 1, mantidos: 2 });
    expect(vagasChaoPlanta(r.config)).toEqual([2001]);
    expect(geometriaModulo(r.config, 1, 1)).toEqual(geometriaModulo(c, 1, 1));
  });
});

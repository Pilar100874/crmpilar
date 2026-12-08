import { describe, expect, it } from "vitest";
import { geometriaModulo, gerarEnderecos, modulosAtivos, modulosRemovidos, vagasRemovidas, medidasVagaChao, moverModuloPlanta, moverVagaPlanta, vagasChaoPlanta, type ConfigSetor } from "./localizacoes";
import { alinharGrupo, alternarSelecao, caixaObjeto, deslocarGrupo, distribuirGrupo, excluirGrupo, colarGrupo, copiarGrupo, geometriaObjeto, objetosNoRetangulo, type ObjetoPlanta } from "./selecaoMultipla";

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
  it("exclui vagas novas, vagas salvas e porta-paletes vazios, sem renumerar os demais", () => {
    const r = excluirGrupo(c, [m(1), v(1001), v(2001)], [2001]);
    expect(r).toMatchObject({ removidos: 3, mantidos: 0 });
    expect(vagasChaoPlanta(r.config)).toEqual([]);
    expect(vagasRemovidas(r.config)).toEqual([2001]);
    expect(modulosRemovidos(r.config)).toEqual(["1:1"]);
    expect(modulosAtivos(r.config)).not.toContainEqual({ rua: 1, modulo: 1 });
    expect(geometriaModulo(r.config, 1, 2)).toEqual(geometriaModulo(c, 1, 2));
    expect(gerarEnderecos(r.config).some(l => l.rua === 1 && l.modulo === 1)).toBe(false);
  });
  it("mantém ao menos um porta-paletes no setor", () => {
    const todos = modulosAtivos(c).map(o => ({ tipo: "modulo" as const, ...o }));
    const r = excluirGrupo(c, todos, []);
    expect(r.removidos).toBe(todos.length - 1);
    expect(modulosAtivos(r.config)).toHaveLength(1);
  });
});

describe("copiar e colar objetos da planta", () => {
  const opcoes = { vagasSalvas: [1001], congelar: true, dx: 0.5, dz: 0.5 };
  it("cola vagas com as mesmas medidas e giro, em novos números do mesmo tipo", () => {
    const origem = moverVagaPlanta(c, 1001, 2, 8, 1, { largura_cm: 180, profundidade_cm: 300 });
    const r = colarGrupo(origem, copiarGrupo(origem, [v(1001), v(2001)]), opcoes);
    expect(r.novos).toEqual([v(1002), v(2002)]);
    expect(geometriaObjeto(r.config, v(1002))).toMatchObject({ x: 2.5, z: 8.5, angulo: 1 });
    expect(medidasVagaChao(r.config, 1002)).toEqual({ largura: 1.8, profundidade: 3 });
    expect(geometriaObjeto(r.config, v(1001))).toMatchObject({ x: 2, z: 8 });
  });
  it("cola porta-paletes como novos módulos sem tirar os existentes do lugar", () => {
    const r = colarGrupo(c, copiarGrupo(c, [m(1), m(2)]), opcoes);
    expect(r.config.modulos).toBe(5);
    expect(r.novos).toEqual([m(4), m(5)]);
    expect(geometriaModulo(r.config, 1, 4)).toMatchObject({ x: 0.5, z: 0.5 });
    expect(geometriaModulo(r.config, 1, 5)).toMatchObject({ x: 4.5, z: 1.5 });
    expect(geometriaModulo(r.config, 1, 3)).toMatchObject({ x: 10, z: 5 });
    expect(r.semEspaco).toBe(0);
  });
  it("não cola além do limite de módulos e avisa quantos ficaram de fora", () => {
    const r = colarGrupo(c, copiarGrupo(c, [m(1), m(2)]), { ...opcoes, limiteModulos: 4 });
    expect(r.config.modulos).toBe(4);
    expect(r.novos).toEqual([m(4)]);
    expect(r.semEspaco).toBe(1);
  });
});

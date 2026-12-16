import { describe, expect, it } from "vitest";
import { codigoLocalizacao, gerarEnderecos, vagasChaoPlanta, type ConfigSetor } from "./localizacoes";
import { adicionarLinhaChao, adicionarTextoChao, alterarLinhaChao, alterarTextoChao, linhaEntrePontos, linhasChao, pontasLinha, textosChao, trechosLinha, LIMITE_TEXTOS_CHAO } from "./marcacoesChao";
import { colarGrupo, copiarGrupo, deslocarGrupo, excluirGrupo, girarGrupo } from "./selecaoMultipla";

const base: ConfigSetor = { nome: "Teste", layout: "tradicional", ruas: 1, modulos: 2, niveis: 3, posicoes: 1 };

describe("textos e linhas no chão", () => {
  it("escreve um texto, muda o conteúdo e a altura sem alterar endereços", () => {
    const r = adicionarTextoChao(base, 2.1, 3.9)!;
    expect(textosChao(r.config)).toEqual([{ id: 1, x: 2, z: 4, angulo: 0, texto: "TEXTO", altura_cm: 40, cor: "amarela" }]);
    const c = alterarTextoChao(r.config, 1, { texto: "EXPEDIÇÃO", altura_cm: 80, cor: "branca" });
    expect(textosChao(c)[0]).toMatchObject({ texto: "EXPEDIÇÃO", altura_cm: 80, cor: "branca" });
    expect(gerarEnderecos(c)).toEqual(gerarEnderecos(base));
    expect(vagasChaoPlanta(c)).toEqual([]);
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 1 }, c)).toBe(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 1 }, base));
  });
  it("limita o tamanho do texto e a quantidade de textos", () => {
    let c = base;
    for (let i = 0; i < LIMITE_TEXTOS_CHAO; i++) c = adicionarTextoChao(c, i, 0)!.config;
    expect(adicionarTextoChao(c, 0, 0)).toBeNull();
    expect(textosChao(alterarTextoChao(c, 1, { texto: "X".repeat(90) }))[0].texto).toHaveLength(40);
  });
  it("a linha desenhada liga exatamente os dois pontos escolhidos", () => {
    const a = { x: 1, z: 2 }, b = { x: 4, z: 6 };
    const l = linhaEntrePontos(a, b)!;
    expect(l.comprimento_cm).toBe(500);
    const c = adicionarLinhaChao(base, l.x, l.z, l)!.config;
    const [p, q] = pontasLinha(linhasChao(c)[0]);
    expect(p.x).toBeCloseTo(1); expect(p.z).toBeCloseTo(2);
    expect(q.x).toBeCloseTo(4); expect(q.z).toBeCloseTo(6);
  });
  it("um toque sem arrastar não vira linha", () => {
    expect(linhaEntrePontos({ x: 1, z: 1 }, { x: 1, z: 1 })).toBeNull();
  });
  it("muda comprimento, espessura e tracejado da linha dentro dos limites", () => {
    const c = adicionarLinhaChao(base, 0, 0)!.config;
    const n = alterarLinhaChao(c, 1, { comprimento_cm: 1000, espessura_cm: 500, tracejada: true });
    expect(linhasChao(n)[0]).toMatchObject({ comprimento_cm: 1000, espessura_cm: 100, tracejada: true });
    const trechos = trechosLinha(linhasChao(n)[0]);
    expect(trechos).toHaveLength(10);
    expect(trechos[0].inicio).toBeCloseTo(-5);
    expect(trechosLinha({ comprimento_cm: 1000, tracejada: false })).toEqual([{ inicio: -5, tamanho: 10 }]);
  });
  it("move, gira, copia, cola e exclui como os outros objetos da planta", () => {
    let c = adicionarTextoChao(base, 1, 1, { texto: "DOCA 1" })!.config;
    c = adicionarLinhaChao(c, 5, 5, { comprimento_cm: 400, tracejada: true })!.config;
    const objetos = [{ tipo: "texto" as const, id: 1 }, { tipo: "linha" as const, id: 1 }];
    c = girarGrupo(deslocarGrupo(c, objetos, 2, 0), objetos, Math.PI / 2);
    expect(textosChao(c)[0]).toMatchObject({ x: 3, z: 1, angulo: Math.PI / 2, texto: "DOCA 1" });
    expect(linhasChao(c)[0]).toMatchObject({ x: 7, z: 5, comprimento_cm: 400, tracejada: true });
    const colado = colarGrupo(c, copiarGrupo(c, objetos), { vagasSalvas: [], congelar: false, dx: 1, dz: 1 });
    expect(colado.novos).toEqual([{ tipo: "texto", id: 2 }, { tipo: "linha", id: 2 }]);
    expect(textosChao(colado.config)[1]).toMatchObject({ x: 4, z: 2, texto: "DOCA 1" });
    expect(linhasChao(colado.config)[1]).toMatchObject({ x: 8, z: 6, comprimento_cm: 400, tracejada: true });
    const r = excluirGrupo(colado.config, objetos, []);
    expect(r.removidos).toBe(2);
    expect(textosChao(r.config).map(t => t.id)).toEqual([2]);
    expect(linhasChao(r.config).map(l => l.id)).toEqual([2]);
  });
});

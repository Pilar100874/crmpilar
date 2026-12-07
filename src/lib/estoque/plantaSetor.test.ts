import { describe, expect, it } from "vitest";
import { gerarEnderecos, geometriaModulo, geometriaPosicao, moverModuloPlanta, type ConfigSetor } from "./localizacoes";
const config: ConfigSetor = { nome: "Estoque", layout: "tradicional", ruas: 2, modulos: 3, niveis: 2, posicoes: 2 };
describe("planta arrastável", () => {
  it("encaixa o módulo na grade sem modificar outros módulos", () => {
    const movido = moverModuloPlanta(config, 1, 2, 3.12, 8.38);
    expect(geometriaModulo(movido, 1, 2)).toEqual({ x: 3, z: 8.5, angulo: 0 });
    expect(geometriaModulo(movido, 2, 1)).toEqual(geometriaModulo(config, 2, 1));
  });
  it("move todos os níveis e produtos junto com o porta-paletes sem trocar endereços", () => {
    const movido = moverModuloPlanta(config, 1, 1, 5, 10, Math.PI / 2);
    expect(gerarEnderecos(movido)).toEqual(gerarEnderecos(config));
    const a = geometriaPosicao(movido, { rua: 1, modulo: 1, nivel: 1, posicao: 1 });
    const b = geometriaPosicao(movido, { rua: 1, modulo: 1, nivel: 2, posicao: 1 });
    expect(a.x).toBeCloseTo(4.4); expect(a.z).toBe(10); expect(b.x).toBe(a.x); expect(b.z).toBe(a.z);
  });
  it("aplica desenho persistido também às áreas no chão", () => {
    const chao = moverModuloPlanta({ ...config, niveis: 1, tipo_armazenagem: "chao" }, 2, 3, -2, 4);
    const salvo: ConfigSetor = JSON.parse(JSON.stringify(chao));
    expect(geometriaModulo(salvo, 2, 3)).toEqual({ x: -2, z: 4, angulo: 0 });
    expect(geometriaPosicao(salvo, { rua: 2, modulo: 3, nivel: 1, posicao: 1 }).y).toBe(.02);
  });
  it("ignora coordenadas inválidas", () => {
    expect(moverModuloPlanta(config, 1, 1, NaN, 4)).toBe(config);
  });
});
import { codigoLocalizacao as codigoVaga, geometriaPosicao as geoVaga, moverVagaPlanta, proximaVagaChao, vagasChaoPlanta } from "./localizacoes";
describe("vagas no chão desenhadas", () => {
  const base = { nome: "S", layout: "tradicional" as const, ruas: 1, modulos: 2, niveis: 3, posicoes: 2 };
  it("cria fixas e temporárias em faixas separadas com códigos próprios", () => {
    expect(proximaVagaChao(base, [], false)).toBe(2001);
    expect(proximaVagaChao(base, [1001], true)).toBe(1002);
    expect(codigoVaga({ rua: 1, modulo: 1, nivel: 1, posicao: 2001, temporaria: false })).toBe("CHÃO · F01");
    expect(codigoVaga({ rua: 1, modulo: 1, nivel: 1, posicao: 1002, temporaria: true })).toBe("CHÃO · T02");
  });
  it("posiciona a vaga onde foi desenhada, no chão", () => {
    const c = moverVagaPlanta(base, 2001, 3.1, -2);
    expect(vagasChaoPlanta(c)).toEqual([2001]);
    expect(geoVaga(c, { rua: 1, modulo: 1, nivel: 1, posicao: 2001, temporaria: false })).toMatchObject({ x: 3, z: -2, y: .13 });
  });
});

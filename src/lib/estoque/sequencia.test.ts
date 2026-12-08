import { describe, expect, it } from "vitest";
import { codigoLocalizacao, congelarPlanta, geometriaModulo, numeroLinha, numeroRua, numeroVaga, proximaVagaChao, type ConfigSetor } from "./localizacoes";
import { corredoresSetor, definirNumeroSequencia, linhasDoCorredor, linhasSetor, restaurarSequencia, temSequencia } from "./sequencia";

const setor: ConfigSetor = { nome: "A", layout: "tradicional", ruas: 4, modulos: 2, niveis: 2, posicoes: 2 };

describe("sequência definida pelo usuário", () => {
  it("sem definição mostra a numeração de criação", () => {
    expect(numeroLinha(setor, 3)).toBe(3);
    expect(numeroVaga(setor, 2003)).toBe(3);
    expect(codigoLocalizacao({ rua: 3, modulo: 1, nivel: 1, posicao: 1 }, setor)).toBe("R03 · M01 · N01 · P01");
  });
  it("trocar o número de uma linha passa o número antigo para quem o usava", () => {
    const c = definirNumeroSequencia(setor, "linhas", 3, 1, linhasSetor(setor));
    expect(linhasSetor(c).map(l => numeroLinha(c, l))).toEqual([3, 2, 1, 4]);
    expect(codigoLocalizacao({ rua: 3, modulo: 1, nivel: 1, posicao: 1 }, c)).toBe("R01 · M01 · N01 · P01");
    // O endereço guardado não muda: sem o setor o código continua o de criação.
    expect(codigoLocalizacao({ rua: 3, modulo: 1, nivel: 1, posicao: 1 })).toBe("R03 · M01 · N01 · P01");
  });
  it("recusa número fora da quantidade de linhas", () => {
    expect(definirNumeroSequencia(setor, "linhas", 1, 5, linhasSetor(setor))).toBe(setor);
    expect(definirNumeroSequencia(setor, "linhas", 1, 0, linhasSetor(setor))).toBe(setor);
  });
  it("uma rua vale para duas linhas e tem numeração própria", () => {
    expect(corredoresSetor(setor)).toEqual([1, 2]);
    expect(linhasDoCorredor(setor, 2)).toEqual([3, 4]);
    const c = definirNumeroSequencia(setor, "ruas", 1, 2, corredoresSetor(setor));
    expect([numeroRua(c, 1), numeroRua(c, 2)]).toEqual([2, 1]);
    expect(numeroLinha(c, 1)).toBe(1);
  });
  it("vagas fixas e temporárias trocam números só dentro do próprio tipo", () => {
    const fixas = [2001, 2002, 2003];
    const c = definirNumeroSequencia(setor, "vagas", 2003, 1, fixas);
    expect(fixas.map(p => numeroVaga(c, p))).toEqual([3, 2, 1]);
    expect(numeroVaga(c, 1001)).toBe(1);
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 2003 }, c)).toBe("CHÃO · F01");
  });
  it("vaga nova não repete um número já escolhido para outra", () => {
    const c = definirNumeroSequencia(setor, "vagas", 2001, 2, [2001]);
    expect(proximaVagaChao(c, [2001], false)).toBe(2003);
  });
  it("voltar ao número de criação limpa a definição e restaurar remove tudo", () => {
    const c = definirNumeroSequencia(setor, "linhas", 3, 1, linhasSetor(setor));
    expect(temSequencia(definirNumeroSequencia(c, "linhas", 3, 3, linhasSetor(c)))).toBe(false);
    expect(restaurarSequencia(c).planta_modulos).toEqual({});
  });
  it("a sequência não move nenhum porta-paletes", () => {
    const antes = congelarPlanta(setor), depois = definirNumeroSequencia(antes, "linhas", 4, 1, linhasSetor(antes));
    expect(geometriaModulo(depois, 4, 2)).toEqual(geometriaModulo(antes, 4, 2));
  });
});

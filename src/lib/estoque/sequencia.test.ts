import { describe, expect, it } from "vitest";
import { codigoLocalizacao, congelarPlanta, geometriaModulo, moverModuloPlanta, numeroRua, numeroVaga, proximaVagaChao, type ConfigSetor } from "./localizacoes";
import { definirNumeroVaga, definirRuaDaLinha, formarLinha, inverterLinha, linhasExibidas, renumerarLinha, restaurarSequencia, semCodigosRepetidos, temSequencia, trocarNumeroLinha } from "./sequencia";
import { enderecosDoAlvo, etiquetasDoSetor, ampliarAlvo, codificarLeitura, decodificarLeitura } from "./leituraEndereco";

const setor: ConfigSetor = { nome: "A", layout: "tradicional", ruas: 4, modulos: 3, niveis: 1, posicoes: 1 };
const codigo = (c: ConfigSetor, rua: number, modulo: number) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, c);
const codigos = (c: ConfigSetor) => Array.from({ length: c.ruas * c.modulos }, (_, i) => codigo(c, Math.floor(i / c.modulos) + 1, i % c.modulos + 1));

describe("linhas definidas pelo usuário", () => {
  it("sem definição mostra a numeração de criação e uma rua para duas linhas", () => {
    expect(codigo(setor, 3, 2)).toBe("R03 · M02 · N01 · P02");
    expect(linhasExibidas(setor).map(l => [l.linha, l.rua, l.racks.length])).toEqual([[1, 1, 3], [2, 1, 3], [3, 2, 3], [4, 2, 3]]);
  });
  it("formar uma linha numera as posições sozinha, na ordem física", () => {
    // Os porta-paletes das linhas 1 e 2 de criação viram uma linha só, lado a lado na planta.
    let c = congelarPlanta(setor);
    [1, 2, 3].forEach(m => { c = moverModuloPlanta(c, 2, m, 100 + m * 3, 50); });
    [1, 2, 3].forEach(m => { c = moverModuloPlanta(c, 1, m, 120 - m * 3, 50); });
    c = formarLinha(c, [1, 2, 3].flatMap(modulo => [{ rua: 1, modulo }, { rua: 2, modulo }]), 7);
    // Da esquerda para a direita: 2:1, 2:2, 2:3, 1:3, 1:2, 1:1.
    expect([codigo(c, 2, 1), codigo(c, 2, 3), codigo(c, 1, 3), codigo(c, 1, 1)].map(t => t.slice(0, 9))).toEqual(["R07 · M01", "R07 · M03", "R07 · M04", "R07 · M06"]);
    expect(new Set(codigos(c)).size).toBe(12);
    // O endereço guardado não muda: sem o setor o código é o de criação.
    expect(codigoLocalizacao({ rua: 2, modulo: 1, nivel: 1, posicao: 1 })).toBe("R02 · M01 · N01 · P01");
  });
  it("tirar porta-paletes de uma linha renumera a linha que eles deixaram", () => {
    const c = formarLinha(setor, [{ rua: 1, modulo: 1 }], 2);
    // A numeração começa pelo porta-paletes da frente (o último criado).
    expect(codigo(c, 1, 3).slice(0, 9)).toBe("R01 · M01");
    expect(codigo(c, 1, 2).slice(0, 9)).toBe("R01 · M02");
    expect(linhasExibidas(c).find(l => l.linha === 2)?.racks).toHaveLength(4);
    expect(new Set(codigos(c)).size).toBe(12);
  });
  it("inverter e renumerar mudam só a ordem das posições da linha", () => {
    const c = inverterLinha(setor, 1);
    expect([1, 2, 3].map(m => codigo(c, 1, m).slice(6, 9))).toEqual(["M01", "M02", "M03"]);
    expect([1, 2, 3].map(m => codigo(renumerarLinha(c, 1), 1, m).slice(6, 9))).toEqual(["M03", "M02", "M01"]);
    expect(geometriaModulo(c, 1, 3)).toEqual(geometriaModulo(setor, 1, 3));
  });
  it("trocar o número de duas linhas mantém as posições e a rua de cada uma", () => {
    const c = trocarNumeroLinha(definirRuaDaLinha(setor, 1, 9), 1, 3);
    expect(codigo(c, 1, 2).slice(0, 9)).toBe("R03 · M02");
    expect(codigo(c, 3, 2).slice(0, 9)).toBe("R01 · M02");
    expect([numeroRua(c, 3), numeroRua(c, 1)]).toEqual([9, 2]);
    expect(new Set(codigos(c)).size).toBe(12);
  });
  it("o usuário escolhe quais linhas formam uma rua", () => {
    const c = definirRuaDaLinha(setor, 3, 1);
    expect(linhasExibidas(c).map(l => l.rua)).toEqual([1, 1, 1, 2]);
    expect(definirRuaDaLinha(setor, 3, 0)).toBe(setor);
  });
  it("porta-paletes criados depois não repetem o código de uma linha formada", () => {
    // A linha 5 foi formada com a linha 1 de criação; o setor cresce e ganha a linha 5 de criação.
    const formado = formarLinha(setor, [1, 2, 3].map(modulo => ({ rua: 1, modulo })), 5);
    const crescido = semCodigosRepetidos({ ...formado, ruas: 5 });
    expect(new Set(codigos(crescido)).size).toBe(15);
    expect(codigo(crescido, 5, 1).slice(0, 9)).toBe("R06 · M01");
    expect(semCodigosRepetidos(setor)).toBe(setor);
  });
  it("etiqueta e leitura de rua inteira seguem a linha formada", () => {
    const c = formarLinha(setor, [{ rua: 1, modulo: 1 }], 2), id = "11111111-1111-4111-8111-111111111111";
    const locais = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, setor_id: id, rua: Math.floor(i / 3) + 1, modulo: i % 3 + 1, nivel: 1, posicao: 1 }));
    const etiquetas = etiquetasDoSetor(id, "A", locais, "rua", {}, c);
    expect(etiquetas.map(e => e.titulo)).toEqual(["Rua 01", "Rua 02", "Rua 03", "Rua 04"]);
    const lido = decodificarLeitura(codificarLeitura(etiquetas[1].alvo))!;
    expect(enderecosDoAlvo(lido, locais, c).map(l => `${l.rua}:${l.modulo}`)).toEqual(["1:1", "2:1", "2:2", "2:3"]);
    expect(ampliarAlvo({ setorId: id, rua: 1, modulo: 1, nivel: 1, posicao: 1 }, "rua", c)).toEqual({ setorId: id, linha: 2 });
  });
});
describe("vagas no chão", () => {
  it("fixas e temporárias trocam números só dentro do próprio tipo", () => {
    const fixas = [2001, 2002, 2003];
    const c = definirNumeroVaga(setor, 2003, 1, fixas);
    expect(fixas.map(p => numeroVaga(c, p))).toEqual([3, 2, 1]);
    expect(numeroVaga(c, 1001)).toBe(1);
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 2003 }, c)).toBe("CHÃO · F01");
  });
  it("vaga nova não repete um número já escolhido para outra", () => {
    expect(proximaVagaChao(definirNumeroVaga(setor, 2001, 2, [2001]), [2001], false)).toBe(2003);
  });
  it("voltar ao número de criação limpa a definição e restaurar remove tudo", () => {
    const c = definirNumeroVaga(setor, 2001, 2, [2001, 2002]);
    expect(temSequencia(definirNumeroVaga(c, 2001, 1, [2001, 2002]))).toBe(false);
    expect(restaurarSequencia(c).planta_modulos).toEqual({});
  });
});

describe("posições numeradas ao longo da linha", () => {
  it("não repete o número da posição entre os porta-paletes da mesma linha", () => {
    const c = { planta_modulos: {}, posicoes: 2 };
    const codigos = [1, 2, 3].flatMap(modulo => [1, 2].map(posicao => codigoLocalizacao({ rua: 1, modulo, nivel: 1, posicao }, c)));
    expect(codigos).toEqual(["R01 · M01 · N01 · P01", "R01 · M01 · N01 · P02", "R01 · M02 · N01 · P03", "R01 · M02 · N01 · P04", "R01 · M03 · N01 · P05", "R01 · M03 · N01 · P06"]);
  });
  it("segue a ordem da linha formada pelo usuário", () => {
    // O porta-paletes 5:7 foi colocado como 5º da linha 1: suas duas posições são a 9 e a 10.
    const c = { planta_modulos: { sequencia: { modulos: { "5:7": 1005 } } }, posicoes: 2 } as never;
    expect(codigoLocalizacao({ rua: 5, modulo: 7, nivel: 2, posicao: 2 }, c)).toBe("R01 · M05 · N02 · P10");
  });
});

describe("numeração da frente para trás", () => {
  const dois: ConfigSetor = { ...setor, posicoes: 2 };
  const p = (c: ConfigSetor, modulo: number, posicao: number) => codigoLocalizacao({ rua: 1, modulo, nivel: 1, posicao }, c).slice(6);
  it("sem linha formada, o porta-paletes da frente é o M01 e as posições seguem para o fundo sem voltar", () => {
    // Na frente fica o módulo 3 de criação; dentro dele a posição 2 é a mais à frente.
    expect([[3, 2], [3, 1], [2, 2], [2, 1], [1, 2], [1, 1]].map(([m, pos]) => p(dois, m, pos))).toEqual(["M01 · N01 · P01", "M01 · N01 · P02", "M02 · N01 · P03", "M02 · N01 · P04", "M03 · N01 · P05", "M03 · N01 · P06"]);
  });
  it("linha formada começa na frente e 'começar pela outra ponta' inverte porta-paletes e posições juntos", () => {
    const formada = renumerarLinha(dois, 1);
    expect([p(formada, 3, 2), p(formada, 3, 1), p(formada, 1, 1)]).toEqual(["M01 · N01 · P01", "M01 · N01 · P02", "M03 · N01 · P06"]);
    const invertida = inverterLinha(formada, 1);
    expect([p(invertida, 1, 1), p(invertida, 1, 2), p(invertida, 3, 2)]).toEqual(["M01 · N01 · P01", "M01 · N01 · P02", "M03 · N01 · P06"]);
  });
});

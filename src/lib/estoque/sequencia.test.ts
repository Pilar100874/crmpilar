import { describe, expect, it } from "vitest";
import { codigoLocalizacao, congelarPlanta, geometriaModulo, moverModuloPlanta, numeroRua, numeroVaga, proximaVagaChao, type ConfigSetor } from "./localizacoes";
import { definirNumeroVaga, definirRuaDaLinha, formarLinha, inverterLinha, linhasExibidas, renumerarLinha, restaurarSequencia, numerarAutomatico, semCodigosRepetidos, temSequencia, trocarNumeroLinha } from "./sequencia";
import { enderecosDoAlvo, etiquetasDoSetor, ampliarAlvo, codificarLeitura, decodificarLeitura } from "./leituraEndereco";

const setor: ConfigSetor = { nome: "A", layout: "tradicional", ruas: 4, modulos: 3, niveis: 1, posicoes: 1 };
const codigo = (c: ConfigSetor, rua: number, modulo: number) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, c);
const codigos = (c: ConfigSetor) => Array.from({ length: c.ruas * c.modulos }, (_, i) => codigo(c, Math.floor(i / c.modulos) + 1, i % c.modulos + 1));

describe("linhas definidas pelo usuário", () => {
  it("sem definição mostra a numeração de criação e uma rua para duas linhas", () => {
    expect(codigo(setor, 3, 2)).toBe("R02-L03-M02-N01-P01");
    expect(linhasExibidas(setor).map(l => [l.linha, l.rua, l.racks.length])).toEqual([[1, 1, 3], [2, 1, 3], [3, 2, 3], [4, 2, 3]]);
  });
  it("formar uma linha numera as posições sozinha, na ordem física", () => {
    // Os porta-paletes das linhas 1 e 2 de criação viram uma linha só, lado a lado na planta.
    let c = congelarPlanta(setor);
    [1, 2, 3].forEach(m => { c = moverModuloPlanta(c, 2, m, 100 + m * 3, 50); });
    [1, 2, 3].forEach(m => { c = moverModuloPlanta(c, 1, m, 120 - m * 3, 50); });
    c = formarLinha(c, [1, 2, 3].flatMap(modulo => [{ rua: 1, modulo }, { rua: 2, modulo }]), 7);
    // Da esquerda para a direita: 2:1, 2:2, 2:3, 1:3, 1:2, 1:1.
    expect([codigo(c, 2, 1), codigo(c, 2, 3), codigo(c, 1, 3), codigo(c, 1, 1)].map(t => t.slice(4, 11))).toEqual(["L07-M01", "L07-M03", "L07-M04", "L07-M06"]);
    expect(new Set(codigos(c)).size).toBe(12);
    // O endereço guardado não muda: sem o setor o código é o de criação.
    expect(codigoLocalizacao({ rua: 2, modulo: 1, nivel: 1, posicao: 1 })).toBe("R01-L02-M01-N01-P01");
  });
  it("tirar porta-paletes de uma linha renumera a linha que eles deixaram", () => {
    const c = formarLinha(setor, [{ rua: 1, modulo: 1 }], 2);
    // A numeração começa pelo porta-paletes da frente (o último criado).
    expect(codigo(c, 1, 3).slice(4, 11)).toBe("L01-M01");
    expect(codigo(c, 1, 2).slice(4, 11)).toBe("L01-M02");
    expect(linhasExibidas(c).find(l => l.linha === 2)?.racks).toHaveLength(4);
    expect(new Set(codigos(c)).size).toBe(12);
  });
  it("inverter e renumerar mudam só a ordem das posições da linha", () => {
    const c = inverterLinha(setor, 1);
    expect([1, 2, 3].map(m => codigo(c, 1, m).slice(8, 11))).toEqual(["M01", "M02", "M03"]);
    expect([1, 2, 3].map(m => codigo(renumerarLinha(c, 1), 1, m).slice(8, 11))).toEqual(["M03", "M02", "M01"]);
    expect(geometriaModulo(c, 1, 3)).toEqual(geometriaModulo(setor, 1, 3));
  });
  it("trocar o número de duas linhas mantém as posições e a rua de cada uma", () => {
    const c = trocarNumeroLinha(definirRuaDaLinha(setor, 1, 9), 1, 3);
    expect(codigo(c, 1, 2).slice(0, 11)).toBe("R09-L03-M02");
    expect(codigo(c, 3, 2).slice(0, 11)).toBe("R02-L01-M02");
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
    expect(codigo(crescido, 5, 1).slice(4, 11)).toBe("L06-M01");
    expect(semCodigosRepetidos(setor)).toBe(setor);
  });
  it("etiqueta e leitura de rua inteira seguem a linha formada", () => {
    const c = formarLinha(setor, [{ rua: 1, modulo: 1 }], 2), id = "11111111-1111-4111-8111-111111111111";
    const locais = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, setor_id: id, rua: Math.floor(i / 3) + 1, modulo: i % 3 + 1, nivel: 1, posicao: 1 }));
    const etiquetas = etiquetasDoSetor(id, "A", locais, "rua", {}, c);
    expect(etiquetas.map(e => e.titulo)).toEqual(["Linha 01", "Linha 02", "Linha 03", "Linha 04"]);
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

describe("endereçamento R-L-M-N-P", () => {
  const dois: ConfigSetor = { ...setor, posicoes: 2 };
  const cod = (c: ConfigSetor, rua: number, modulo: number, posicao: number) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao }, c);
  it("rua 01 tem as linhas 01 e 02, rua 02 as linhas 03 e 04, e o módulo 01 fica na entrada", () => {
    // Na entrada (frente) fica o módulo 3 de criação.
    expect([1, 2, 3, 4].map(rua => cod(dois, rua, 3, 1).slice(0, 11))).toEqual(["R01-L01-M01", "R01-L02-M01", "R02-L03-M01", "R02-L04-M01"]);
    expect(cod(dois, 1, 1, 1).slice(8, 11)).toBe("M03");
  });
  it("as posições contam dentro do módulo, da esquerda para a direita de quem olha a estrutura pelo corredor", () => {
    // Linha ímpar (à esquerda da rua): quem a olha do corredor tem a entrada à esquerda, onde fica a posição guardada 2.
    expect([cod(dois, 1, 3, 2), cod(dois, 1, 3, 1)].map(t => t.slice(-3))).toEqual(["P01", "P02"]);
    // Linha par (à direita): a entrada fica à direita de quem a olha.
    expect([cod(dois, 2, 3, 1), cod(dois, 2, 3, 2)].map(t => t.slice(-3))).toEqual(["P01", "P02"]);
    // Numeradas pelo editor, as linhas guardam o mesmo sentido.
    const formado = renumerarLinha(renumerarLinha(dois, 1), 2);
    expect([cod(formado, 1, 3, 2), cod(formado, 2, 3, 1)].map(t => t.slice(-3))).toEqual(["P01", "P01"]);
  });
  it("nenhum endereço se repete", () => {
    const todos = [1, 2, 3, 4].flatMap(rua => [1, 2, 3].flatMap(modulo => [1, 2].map(posicao => cod(dois, rua, modulo, posicao))));
    expect(new Set(todos).size).toBe(24);
  });
  it("numerar automaticamente: corredor vira rua, ímpar à esquerda e par à direita, e estruturas costas com costas ficam independentes", () => {
    // Seis fileiras: a|b costas com costas, corredor, c|d costas com costas, corredor, e|f costas com costas.
    let c = congelarPlanta({ ...dois, ruas: 6 });
    [-5.25, -3.5, 0, 1.75, 5.25, 7].forEach((x, i) => [1, 2, 3].forEach(m => { c = moverModuloPlanta(c, i + 1, m, x, m * 2.6); }));
    c = numerarAutomatico(c);
    const prefixo = (rua: number) => cod(c, rua, 3, 1).slice(0, 11);
    // b e c formam a rua 01; d e e a rua 02; a e f, sem corredor próprio, ficam com números independentes.
    expect([2, 3, 4, 5].map(prefixo)).toEqual(["R01-L01-M01", "R01-L02-M01", "R02-L03-M01", "R02-L04-M01"]);
    expect([1, 6].map(prefixo)).toEqual(["R03-L05-M01", "R04-L06-M01"]);
    // b olha para o corredor à direita dela; a, de costas para b, olha para o outro lado.
    expect([cod(c, 2, 3, 2), cod(c, 1, 3, 1), cod(c, 3, 3, 1)].map(t => t.slice(-3))).toEqual(["P01", "P01", "P01"]);
    const todos = [1, 2, 3, 4, 5, 6].flatMap(rua => [1, 2, 3].flatMap(modulo => [1, 2].map(posicao => cod(c, rua, modulo, posicao))));
    expect(new Set(todos).size).toBe(36);
  });
});

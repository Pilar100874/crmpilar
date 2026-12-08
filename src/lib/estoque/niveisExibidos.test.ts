import { describe, expect, it } from "vitest";
import { comNiveisExibidos, niveisExibidosDoModulo, numerosNiveisDoModulo, type AjusteLongarina } from "./longarinas";
import { codigoLocalizacao, type ConfigSetor } from "./localizacoes";

const setor = { nome: "T", layout: "tradicional", ruas: 2, modulos: 2, niveis: 4, posicoes: 2, tipo_armazenagem: "porta_paletes", planta_modulos: {} } as unknown as ConfigSetor;
const ajuste = (nivel: number, altura_cm: number, removida = false, modulo = 1): AjusteLongarina => ({ setor_id: "s", rua: 1, modulo, nivel, altura_cm, removida });
const local = { setor_id: "s", rua: 1, modulo: 1 };

describe("numeração dos níveis após mexer nas longarinas", () => {
  it("renumera sem lacuna quando uma longarina é removida", () => {
    expect(niveisExibidosDoModulo(setor, local, [ajuste(2, 125, true)])).toEqual([1, 4, 2, 3]);
    const c = comNiveisExibidos(setor, [ajuste(2, 125, true)]);
    const codigo = (nivel: number) => codigoLocalizacao({ rua: 1, modulo: 1, nivel, posicao: 1, temporaria: false }, c).split("-")[3];
    expect([1, 3, 4].map(codigo)).toEqual(["N01", "N02", "N03"]);
    expect(new Set([1, 2, 3, 4].map(codigo)).size).toBe(4);
  });
  it("volta à sequência normal quando a longarina é recolocada", () => {
    const c = comNiveisExibidos(setor, [ajuste(2, 125, true)]);
    const d = comNiveisExibidos(c, [ajuste(2, 125)]);
    expect(d.planta_modulos?.sequencia).toBeUndefined();
    expect(comNiveisExibidos(d, [ajuste(2, 125)])).toBe(d);
  });
  it("reclassifica pela altura quando uma longarina é recolocada em outra altura", () => {
    expect(niveisExibidosDoModulo(setor, local, [ajuste(2, 300)])).toEqual([1, 3, 2, 4]);
  });
  it("não mexe nos outros módulos nem no restante da sequência", () => {
    const base = { ...setor, planta_modulos: { sequencia: { x: 0, z: 0, angulo: 0, ruaLinha: { 1: 3 } } } } as unknown as ConfigSetor;
    const c = comNiveisExibidos(base, [ajuste(1, 0, true, 2)]);
    expect(c.planta_modulos?.sequencia?.ruaLinha).toEqual({ 1: 3 });
    expect(c.planta_modulos?.sequencia?.niveis).toEqual({ "1:2": [4, 1, 2, 3] });
  });
  it("numera a longarina adicionada pela altura e sobe os níveis acima dela", () => {
    const extra = ajuste(5, 190);
    expect([...numerosNiveisDoModulo(setor, local, [extra])]).toEqual([[1, 1], [2, 2], [3, 4], [4, 5], [5, 3]]);
    expect(niveisExibidosDoModulo(setor, local, [extra])).toEqual([1, 2, 4, 5]);
    expect(niveisExibidosDoModulo(setor, local, [ajuste(5, 190, true)])).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { minutosParada, ordensDaMaquina } from "./chaoDeFabrica";
import type { FichaProducao } from "./fichaProducao";

const dia = new Date("2026-12-21T00:00:00").getTime(), em = (h: number, m = 0) => new Date(dia + (h * 60 + m) * 60000).toISOString();

describe("rotina do setor", () => {
  it("soma o tempo de parada do dia: encerrada, em aberto até agora e a que veio de ontem só a partir de hoje", () => {
    const agora = dia + 15 * 3600000;
    expect(minutosParada({ inicio: em(8), fim: em(9, 30) }, dia, agora)).toBe(90);
    expect(minutosParada({ inicio: em(14), fim: null }, dia, agora)).toBe(60);
    expect(minutosParada({ inicio: em(-3), fim: em(1) }, dia, agora)).toBe(60);
    expect(minutosParada({ inicio: em(-5), fim: em(-2) }, dia, agora)).toBe(0);
  });
  it("lista só as ordens que rodam na máquina: fixada nela ou com ela na ficha do produto", () => {
    const ficha = (maquina: string) => ({ etapas: [{ opcoes: [{ maquina_id: maquina }] }] }) as unknown as FichaProducao;
    const ordens = [{ id: "a", produto_id: "p1", maquina_id: null }, { id: "b", produto_id: "p2", maquina_id: null }, { id: "c", produto_id: "p1", maquina_id: "m2" }, { id: "d", produto_id: "p2", maquina_id: "m1" }];
    expect(ordensDaMaquina(ordens, { p1: ficha("m1"), p2: ficha("m2") }, "m1").map(o => o.id)).toEqual(["a", "d"]);
  });
});

import { describe, expect, it } from "vitest";
import { carregarTodosPaginado } from "./contexto";

describe("carregarTodosPaginado", () => {
  it("carrega produtos além dos primeiros 1.000 registros", async () => {
    const registros = Array.from({ length: 1001 }, (_, indice) => ({ id: indice + 1 }));
    const intervalos: number[][] = [];

    const resultado = await carregarTodosPaginado(async (inicio, fim) => {
      intervalos.push([inicio, fim]);
      return { data: registros.slice(inicio, fim + 1), error: null };
    });

    expect(resultado).toHaveLength(1001);
    expect(resultado[1000]?.id).toBe(1001);
    expect(intervalos).toEqual([[0, 999], [1000, 1999]]);
  });

  it("interrompe a importação em vez de usar um resultado incompleto", async () => {
    const registros = Array.from({ length: 1000 }, (_, indice) => ({ id: indice + 1 }));

    await expect(carregarTodosPaginado(async (inicio) => {
      if (inicio > 0) return { data: null, error: new Error("falha de leitura") };
      return { data: registros, error: null };
    })).rejects.toThrow("falha de leitura");
  });
});

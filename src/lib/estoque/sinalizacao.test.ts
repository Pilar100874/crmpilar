import { describe, expect, it } from "vitest";
import { corredoresDasRuas, type LinhaCena } from "./sinalizacao";

const medidas = { largura: 2.5, profundidade: 1.2 };
const linha = (numero: number, rua: number, x: number, zs = [1.3, 3.9, 6.5]): LinhaCena => {
  const racks = zs.map(z => ({ x, z, angulo: 0 }));
  return { linha: numero, rua, racks, entrada: racks[racks.length - 1] };
};
describe("placa da rua centralizada no corredor", () => {
  it("fica no meio das duas linhas que formam o corredor", () => {
    const r = corredoresDasRuas([linha(1, 1, -2), linha(2, 1, 2)], medidas);
    expect(r.get(1)).toEqual({ linha: 1, meio: 2 });
  });
  it("ignora linhas encostadas de costas e linha atravessada da mesma rua", () => {
    // Rua 1: linha 1 atravessada no fundo, linhas 2 e 3 de frente; rua 2: linhas 4 e 5 de frente, 6 de costas para a 5.
    const atravessada: LinhaCena = { linha: 1, rua: 1, racks: [-3.5, 0, 1.75].map(x => ({ x, z: 16.9, angulo: 0 })), entrada: { x: 7, z: 19.5, angulo: 0 } };
    const r = corredoresDasRuas([atravessada, linha(2, 1, -3.5), linha(3, 1, 0), linha(4, 2, 1.75), linha(5, 2, 5.25), linha(6, 2, 7)], medidas);
    // Entre x = -3,5 e x = 0 o meio é -1,75; entre 1,75 e 5,25 o meio é 3,5.
    expect(r.get(1)).toEqual({ linha: 2, meio: 1.75 });
    expect(r.get(2)).toEqual({ linha: 4, meio: 1.75 });
  });
  it("rua de uma linha só não tem corredor definido", () => {
    expect(corredoresDasRuas([linha(1, 1, 0), linha(2, 2, 4)], medidas).size).toBe(0);
  });
});

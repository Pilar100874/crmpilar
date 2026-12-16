import { describe, expect, it } from "vitest";
import { criarNavegador, dentroDoObstaculo, obstaculosDoSetor, FOLGA_ROTA, type Obstaculo, type PontoPlanta } from "./rotaPicking";
import { planejarPicking } from "./picking";
import type { ConfigSetor } from "./localizacoes";

/** True when some point of the drawn walk lies on an obstacle. */
const pisa = (caminho: PontoPlanta[], obstaculos: Obstaculo[]) => caminho.slice(1).some((b, i) => {
  const a = caminho[i];
  for (let t = 0; t <= 200; t++) { const p = { x: a.x + ((b.x - a.x) * t) / 200, z: a.z + ((b.z - a.z) * t) / 200 }; if (obstaculos.some(o => dentroDoObstaculo(o, p))) return true; }
  return false;
});
// A rack line 1.2 m deep and 10 m long standing between x = -0.6 and x = 0.6.
const linha: Obstaculo = { x: 0, z: 0, angulo: 0, meiaLargura: 0.6, meiaProfundidade: 5, soLaterais: true };

describe("rota do picking", () => {
  it("contorna o porta-paletes em vez de atravessá-lo", () => {
    const nav = criarNavegador([linha]);
    const a = { x: -3, z: 0 }, b = { x: 3, z: 0 };
    const caminho = nav.caminho(a, b);
    expect(pisa(caminho, [linha])).toBe(false);
    expect(caminho[0]).toEqual(a);
    expect(caminho[caminho.length - 1]).toEqual(b);
    // Going around the 10 m line is much longer than the 6 m straight through it.
    expect(nav.distancia(a, b)).toBeGreaterThan(12);
    expect(nav.distancia(a, b)).toBeCloseTo(nav.distancia(b, a), 5);
  });
  it("para em frente ao endereço, no corredor, e nunca pela ponta do porta-paletes", () => {
    const nav = criarNavegador([linha]);
    const acesso = nav.acesso({ x: 0, z: 4.8 });
    expect(Math.abs(acesso.x)).toBeGreaterThan(0.6 + FOLGA_ROTA);
    expect(acesso.z).toBeCloseTo(4.8, 5);
  });
  it("usa o lado livre quando o outro lado está encostado em outro porta-paletes", () => {
    const costas: Obstaculo = { ...linha, x: 1.3 };
    const nav = criarNavegador([linha, costas]);
    expect(nav.acesso({ x: 0, z: 0 }).x).toBeLessThan(-0.6);
    expect(nav.acesso({ x: 1.3, z: 0 }).x).toBeGreaterThan(1.9);
  });
  it("chega à vaga no chão por qualquer lado livre, sem pisar nela", () => {
    const vaga: Obstaculo = { x: 5, z: 0, angulo: Math.PI / 4, meiaLargura: 0.6, meiaProfundidade: 1.2 };
    const nav = criarNavegador([linha, vaga]);
    const acesso = nav.acesso(vaga);
    expect(dentroDoObstaculo(vaga, acesso, FOLGA_ROTA)).toBe(false);
    expect(pisa(nav.caminho({ x: -3, z: 0 }, acesso), [linha, vaga])).toBe(false);
  });
  it("transforma porta-paletes e vagas do setor em obstáculos, sem os removidos", () => {
    const c = { id: "s", nome: "s", layout: "tradicional", ruas: 2, modulos: 2, niveis: 1, posicoes: 2,
      planta_modulos: { "1:2": { x: 0, z: 0, angulo: 0, removido: true }, "chao:1001": { x: 9, z: 9, angulo: 0 }, "chao:2001": { x: 0, z: 0, angulo: 0, removido: true } } } as unknown as ConfigSetor;
    const lista = obstaculosDoSetor(c, [2001, 2002]);
    expect(lista.filter(o => o.soLaterais)).toHaveLength(3);
    // Drawn slot 1001 and saved-but-undrawn slot 2002; removed slot 2001 is left out.
    expect(lista.filter(o => !o.soLaterais)).toHaveLength(2);
  });
  it("o trajeto do plano não passa sobre porta-paletes nem vagas", () => {
    const vaga: Obstaculo = { x: 6, z: 8, angulo: 0, meiaLargura: 0.6, meiaProfundidade: 1.2 };
    const outra: Obstaculo = { ...linha, x: 4 };
    const obstaculos = [linha, outra, vaga];
    const end = (id: string, produtoId: string, x: number, z: number) => ({ localizacaoId: id, setorId: "s1", setor: "s1", codigo: id, produtoId, quantidade: 10, x, z });
    const plano = planejarPicking({
      pedidos: [{ id: "a", rotulo: "a", itens: [{ produtoId: "p", nome: "p", codigo: null, unidade: "un", quantidade: 1 }, { produtoId: "q", nome: "q", codigo: null, unidade: "un", quantidade: 1 }] }],
      coletas: [], estoque: [end("e1", "p", 0, -4), end("e2", "q", 4, 3)], vagas: [{ id: "v", setorId: "s1", setor: "s1", codigo: "F01", x: 6, z: 8, livre: true }],
      reservas: {}, setorAberto: "s1", entradas: { s1: { x: 2, z: 8 } }, obstaculos: { s1: obstaculos },
    });
    expect(plano.paradas).toHaveLength(2);
    expect(plano.caminhos.s1.length).toBeGreaterThan(3);
    expect(pisa(plano.caminhos.s1, obstaculos)).toBe(false);
    // The walked metres follow the drawn walk, which is longer than the straight lines through the racks.
    expect(plano.distancia).toBeGreaterThan(15);
  });
});

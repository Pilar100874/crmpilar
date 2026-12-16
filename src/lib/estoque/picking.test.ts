import { describe, expect, it } from "vitest";
import { alocarColetas, letraPedido, necessidades, ordenarPontos, chaveVaga, planejarPicking, sugerirVagas, type EstoqueEndereco, type PedidoPicking, type VagaSeparacao } from "./picking";
import { definirVagaSeparacao, vagaDeSeparacao, type ConfigSetor } from "./localizacoes";

const item = (produtoId: string, quantidade: number) => ({ produtoId, nome: produtoId, codigo: null, unidade: "un", quantidade });
const pedido = (id: string, ...itens: ReturnType<typeof item>[]): PedidoPicking => ({ id, rotulo: id, itens });
const end = (localizacaoId: string, produtoId: string, quantidade: number, x: number, z: number, setorId = "s1"): EstoqueEndereco => ({ localizacaoId, setorId, setor: setorId, codigo: localizacaoId, produtoId, quantidade, x, z });
const vaga = (id: string, livre = true, setorId = "s1", x = 0, z = 20): VagaSeparacao => ({ id, setorId, setor: setorId, codigo: id, x, z, livre });

const par = (pedidoId: string, setorId = "s1") => ({ pedidoId, setorId });

describe("picking", () => {
  it("pede só o que falta coletar de cada pedido", () => {
    expect(necessidades([pedido("a", item("p", 10), item("p", 5))], [{ pedidoId: "a", produtoId: "p", quantidade: 12 }])).toEqual([{ pedidoId: "a", produtoId: "p", quantidade: 3 }]);
    expect(necessidades([pedido("a", item("p", 10))], [{ pedidoId: "a", produtoId: "p", quantidade: 10 }])).toEqual([]);
  });
  it("junta itens de pedidos diferentes na mesma parada e identifica o pedido de cada um", () => {
    const { paradas, faltas } = alocarColetas([pedido("a", item("p", 4)), pedido("b", item("p", 6))], [], [end("e1", "p", 10, 0, 0), end("e2", "p", 3, 9, 9)]);
    expect(faltas).toEqual([]);
    expect(paradas).toHaveLength(1);
    expect(paradas[0].linhas).toEqual([{ pedidoId: "a", produtoId: "p", quantidade: 4 }, { pedidoId: "b", produtoId: "p", quantidade: 6 }]);
  });
  it("nunca coleta mais que o endereço tem e avisa o que falta", () => {
    const { paradas, faltas } = alocarColetas([pedido("a", item("p", 10))], [], [end("e1", "p", 4, 0, 0), end("e2", "p", 3, 1, 0)]);
    expect(paradas.flatMap(p => p.linhas).reduce((s, l) => s + l.quantidade, 0)).toBe(7);
    expect(faltas).toEqual([{ pedidoId: "a", produtoId: "p", quantidade: 3 }]);
  });
  it("entre endereços que atendem sozinhos, escolhe o mais perto das outras paradas", () => {
    const { paradas } = alocarColetas([pedido("a", item("unico", 1), item("p", 2))], [], [end("u", "unico", 1, 0, 0), end("longe", "p", 5, 50, 50), end("perto", "p", 5, 1, 0)]);
    expect(paradas.map(p => p.localizacaoId).sort()).toEqual(["perto", "u"]);
  });
  it("ordena as paradas pelo caminho mais curto a partir da entrada", () => {
    const pontos = [{ x: 10, z: 0, id: "c" }, { x: 1, z: 0, id: "a" }, { x: 5, z: 0, id: "b" }];
    const r = ordenarPontos(pontos, { x: 0, z: 0 });
    expect(r.ordem.map(p => p.id)).toEqual(["a", "b", "c"]);
    expect(r.distancia).toBe(10);
  });
  it("dá a cada pedido uma vaga de separação livre e mantém a já reservada", () => {
    const vagas = [vaga("v1", false), vaga("v2"), vaga("v3")];
    expect(sugerirVagas(["a", "b", "c", "d"].map(id => par(id)), { "a|s1": "v1" }, vagas)).toEqual({ "a|s1": "v1", "b|s1": "v2", "c|s1": "v3", "d|s1": null });
  });
  it("sugere a vaga livre mais próxima de onde o pedido é coletado e respeita a escolhida pelo usuário", () => {
    const vagas = [vaga("longe", true, "s1", 50, 0), vaga("perto", true, "s1", 2, 0), vaga("ocupada", false, "s1", 0, 0)];
    const coletas = { "a|s1": [{ x: 0, z: 0, setorId: "s1" }], "b|s1": [{ x: 1, z: 0, setorId: "s1" }] };
    expect(sugerirVagas([par("a")], {}, vagas, "s1", { coletas })).toEqual({ "a|s1": "perto" });
    expect(sugerirVagas([par("a")], {}, vagas, "s1", { coletas, escolhidas: { "a|s1": "longe" } })).toEqual({ "a|s1": "longe" });
    // An occupied slot can never be chosen, and a slot chosen for one order is not suggested to another.
    expect(sugerirVagas([par("a")], {}, vagas, "s1", { coletas, escolhidas: { "a|s1": "ocupada" } })).toEqual({ "a|s1": "perto" });
    expect(sugerirVagas([par("a"), par("b")], {}, vagas, "s1", { coletas, escolhidas: { "b|s1": "perto" } })).toEqual({ "a|s1": "longe", "b|s1": "perto" });
  });
  it("separar pedidos juntos nunca anda mais que um por vez", () => {
    const plano = planejarPicking({
      pedidos: [pedido("a", item("p", 1), item("q", 1)), pedido("b", item("p", 1), item("q", 1))], coletas: [],
      estoque: [end("e1", "p", 10, -5, 0), end("e2", "q", 10, 5, 0)], vagas: [vaga("v1"), vaga("v2")], reservas: {}, setorAberto: "s1", entradas: { s1: { x: 0, z: 10 } },
    });
    expect(plano.paradas).toHaveLength(2);
    expect(plano.vagas).toEqual({ "a|s1": "v1", "b|s1": "v2" });
    expect(plano.distancia).toBeLessThan(plano.distanciaSeparada);
    expect(plano.caminhos.s1).toHaveLength(4);
  });
  it("pedido com itens em dois setores ganha uma vaga em cada setor e o material não muda de setor", () => {
    const plano = planejarPicking({
      pedidos: [pedido("a", item("p", 1), item("q", 1))], coletas: [],
      estoque: [end("e1", "p", 10, 0, 0, "s1"), end("e2", "q", 10, 0, 0, "s2")], vagas: [vaga("v1", true, "s1"), vaga("v2", true, "s2")], reservas: {}, entradas: {},
    });
    expect(plano.vagas).toEqual({ [chaveVaga("a", "s1")]: "v1", [chaveVaga("a", "s2")]: "v2" });
    // A sector without a free slot leaves its part of the order without slot instead of borrowing one from another sector.
    const semVaga = planejarPicking({
      pedidos: [pedido("a", item("p", 1), item("q", 1))], coletas: [],
      estoque: [end("e1", "p", 10, 0, 0, "s1"), end("e2", "q", 10, 0, 0, "s2")], vagas: [vaga("v1", true, "s1"), vaga("v3", true, "s1")], reservas: {}, entradas: {},
    });
    expect(semVaga.vagas).toEqual({ [chaveVaga("a", "s1")]: "v1", [chaveVaga("a", "s2")]: null });
  });
  it("identifica os pedidos por letra", () => {
    expect([0, 1, 25, 26, 27].map(letraPedido)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });
  it("só vagas fixas podem ser marcadas como separação", () => {
    const c = { nome: "s", layout: "tradicional", ruas: 1, modulos: 1, niveis: 1, posicoes: 1 } as ConfigSetor;
    const marcada = definirVagaSeparacao(c, 2001, true);
    expect(vagaDeSeparacao(marcada, 2001)).toBe(true);
    expect(vagaDeSeparacao(definirVagaSeparacao(marcada, 1001, true), 1001)).toBe(false);
    expect(definirVagaSeparacao(marcada, 2001, false).planta_modulos).toEqual({});
  });
});

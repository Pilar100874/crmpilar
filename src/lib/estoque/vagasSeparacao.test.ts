import { describe, expect, it } from "vitest";
import { avisoRetirarDaSeparacao, quemSeparou, resumirVagas } from "./vagasSeparacao";

const vagas = [{ id: "v2", codigo: "CHÃO · F02", setorId: "s", setor: "SL" }, { id: "v1", codigo: "CHÃO · F01", setorId: "s", setor: "SL" }, { id: "v3", codigo: "CHÃO · F03", setorId: "s", setor: "SL" }];
const material = (localizacaoId: string, produtoId: string, quantidade: number) => ({ localizacaoId, produtoId, nome: produtoId, quantidade });
const item = (pedidoId: string, produtoId: string, quantidade: number) => ({ pedidoId, produtoId, nome: produtoId, quantidade });

describe("o que há em cada vaga de separação", () => {
  it("mostra o pedido, o cliente e os itens com o pedido e o que já está na vaga", () => {
    const [f1] = resumirVagas(vagas, [material("v1", "papel", 3)],
      [{ vagaId: "v1", pedidoId: "p1", cliente: "PILAR PAPEIS", etapa: "pedido", status: "em_separacao", criada: "2026-12-16" }],
      [item("p1", "papel", 5), item("p1", "caixa", 2)]);
    expect(f1).toMatchObject({ codigo: "CHÃO · F01", situacao: "em_separacao", pedidoId: "p1", cliente: "PILAR PAPEIS" });
    expect(f1.itens).toEqual([expect.objectContaining({ produtoId: "papel", pedido: 5, naVaga: 3 }), expect.objectContaining({ produtoId: "caixa", pedido: 2, naVaga: 0 })]);
  });
  it("separação concluída aparece como separado", () => {
    const r = resumirVagas(vagas, [material("v2", "papel", 5)], [{ vagaId: "v2", pedidoId: "p1", cliente: "X", etapa: "a_faturar", status: "concluida", criada: "2026-12-16" }], [item("p1", "papel", 5)]);
    expect(r.find(v => v.id === "v2")?.situacao).toBe("separado");
  });
  it("vaga vazia fica livre, mesmo que um pedido já finalizado tenha passado por ela", () => {
    const r = resumirVagas(vagas, [], [{ vagaId: "v3", pedidoId: "p9", cliente: "X", etapa: "finalizado", status: "concluida", criada: "2026-12-01" }], []);
    expect(r.every(v => v.situacao === "livre" && !v.pedidoId)).toBe(true);
  });
  it("material sem pedido é listado e avisado", () => {
    const r = resumirVagas(vagas, [material("v3", "bobina", 1)], [], []);
    expect(r.find(v => v.id === "v3")).toMatchObject({ situacao: "sem_pedido", itens: [expect.objectContaining({ produtoId: "bobina", pedido: null, naVaga: 1 })] });
  });
  it("lista as vagas em ordem de posição", () => {
    expect(resumirVagas(vagas, [], [], []).map(v => v.codigo)).toEqual(["CHÃO · F01", "CHÃO · F02", "CHÃO · F03"]);
  });
});

describe("quem fez a separação", () => {
  const nomes = new Map([["u1", "Ana"], ["u2", "Bruno"]]);
  it("são as pessoas que confirmaram as coletas, sem repetir", () => {
    expect(quemSeparou("u2", ["u1", "u1", null], nomes)).toEqual(["Ana"]);
    expect(quemSeparou("u1", ["u1", "u2"], nomes)).toEqual(["Ana", "Bruno"]);
  });
  it("sem coleta registrada, vale quem iniciou a separação", () => {
    expect(quemSeparou("u2", [], nomes)).toEqual(["Bruno"]);
    expect(quemSeparou(null, [], nomes)).toEqual([]);
  });
  it("a vaga mostra quem separou o pedido", () => {
    const [f1] = resumirVagas(vagas, [material("v1", "papel", 5)], [{ vagaId: "v1", pedidoId: "p1", cliente: "X", etapa: "pedido", status: "concluida", criada: "2026-12-16", separadoPor: ["Ana"] }], [item("p1", "papel", 5)]);
    expect(f1.separadoPor).toEqual(["Ana"]);
  });
});

describe("aviso ao retirar material de uma vaga de separação", () => {
  const separacao = { vaga: "F01", pedidoId: "00006e56-aaaa", cliente: "PILAR PAPEIS", status: "concluida", separadoPor: ["Ana"] };
  it("não avisa quando a origem não guarda pedido", () => {
    expect(avisoRetirarDaSeparacao([])).toBeNull();
  });
  it("avisa o pedido, o cliente e quem separou, e que mover continua permitido", () => {
    const aviso = avisoRetirarDaSeparacao([separacao])!;
    expect(aviso).toContain("A vaga F01 guarda o pedido #00006e56 de PILAR PAPEIS, já separado por Ana.");
    expect(aviso).toContain("Você pode mover");
    expect(aviso).toContain("o pedido volta para o picking");
  });
  it("pedido ainda em separação é avisado como tal", () => {
    expect(avisoRetirarDaSeparacao([{ ...separacao, status: "em_separacao", separadoPor: [] }])).toContain("de PILAR PAPEIS, em separação. Você pode mover");
  });
  it("várias vagas de uma vez são listadas juntas", () => {
    expect(avisoRetirarDaSeparacao([separacao, { ...separacao, vaga: "F02", pedidoId: "11112222-bbbb" }])).toContain("2 destas posições guardam pedidos separados (#00006e56 em F01, #11112222 em F02).");
  });
});

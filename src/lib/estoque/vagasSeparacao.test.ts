import { describe, expect, it } from "vitest";
import { resumirVagas } from "./vagasSeparacao";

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

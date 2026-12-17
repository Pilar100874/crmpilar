import { describe, expect, it } from "vitest";
import { descreverQuemSeparou, descreverSeparacao, descreverSeparacaoDesfeita, sinalSeparacao } from "./separacaoPedido";

const vaga = { rua: 0, modulo: 0, nivel: 0, posicao: 2001, temporaria: false, setor: { nome: "SL", planta_modulos: {} } };

describe("sinal de separação no monitor de pedidos", () => {
  it("pedido com a separação concluída aparece como separado, com a posição", () => {
    const s = sinalSeparacao("pedido", { orcamento_id: "a", status: "concluida", concluida_em: "2026-12-16T10:00:00Z", vaga });
    expect(s?.situacao).toBe("separado");
    expect(descreverSeparacao(s!)).toBe("Separado · posição CHÃO · F01 (depósito SL)");
  });
  it("separação ainda aberta aparece como em separação", () => {
    const s = sinalSeparacao("a_faturar", { orcamento_id: "a", status: "em_separacao", vaga });
    expect(s?.situacao).toBe("em_separacao");
    expect(s?.concluidaEm).toBeNull();
  });
  it("pedido sem separação (ou que voltou por esvaziar a vaga) não mostra sinal", () => {
    expect(sinalSeparacao("pedido", null)).toBeNull();
  });
  it("orçamentos e finalizados não mostram o sinal", () => {
    const sep = { orcamento_id: "a", status: "concluida", vaga };
    expect(sinalSeparacao("orcamento", sep)).toBeNull();
    expect(sinalSeparacao("finalizado", sep)).toBeNull();
  });
});

describe("quem fez a separação, no monitor de pedidos", () => {
  it("mostra quem separou o pedido", () => {
    const s = sinalSeparacao("pedido", { orcamento_id: "a", status: "concluida", vaga, separadoPor: ["Ana", "Bruno"] });
    expect(descreverQuemSeparou(s!)).toBe("Separado por Ana, Bruno");
  });
  it("com a coleta ainda aberta mostra quem está separando; sem registro não mostra nada", () => {
    expect(descreverQuemSeparou(sinalSeparacao("pedido", { orcamento_id: "a", status: "em_separacao", vaga, separadoPor: ["Ana"] })!)).toBe("Separando: Ana");
    expect(descreverQuemSeparou(sinalSeparacao("pedido", { orcamento_id: "a", status: "concluida", vaga })!)).toBe("");
  });
  it("a separação desfeita continua registrada: quem desfez e quem tinha separado", () => {
    const d = { orcamento_id: "a", situacao: "concluida", desfeitaEm: "2026-12-16T19:00:00Z", desfeitaPor: "Carla", separadoPor: ["Ana"] };
    expect(descreverSeparacaoDesfeita("pedido", d, "16/12/2026")).toBe("Separação desfeita em 16/12/2026 por Carla · tinha sido separado por Ana");
    expect(descreverSeparacaoDesfeita("finalizado", d, "16/12/2026")).toBe("");
    expect(descreverSeparacaoDesfeita("pedido", null, "16/12/2026")).toBe("");
  });
});

describe("pedido separado em mais de um setor", () => {
  it("mostra a posição de cada setor", () => {
    const outra = { ...vaga, posicao: 2002, setor: { nome: "Bobinas", planta_modulos: {} } };
    const s = sinalSeparacao("pedido", { orcamento_id: "a", status: "concluida", vaga, vagas: [{ vaga }, { vaga: outra }] });
    expect(s?.posicoes).toHaveLength(2);
    expect(descreverSeparacao(s!)).toBe("Separado · posições CHÃO · F02 (depósito Bobinas) e CHÃO · F01 (depósito SL)");
  });
});

describe("cancelar a separação", () => {
  it("permite em Pedido e A faturar, e não depois de faturar parcialmente ou finalizar", async () => {
    const { motivoNaoCancelarSeparacao } = await import("./separacaoPedido");
    expect(motivoNaoCancelarSeparacao({ etapa: "pedido" })).toBeNull();
    expect(motivoNaoCancelarSeparacao({ etapa: "a_faturar" })).toBeNull();
    expect(motivoNaoCancelarSeparacao({ etapa: "a_faturar", faturadoParcial: true })).toContain("faturado parcialmente");
    expect(motivoNaoCancelarSeparacao({ etapa: "finalizado" })).toContain("Pedido ou A faturar");
  });
});

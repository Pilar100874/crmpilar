import { describe, expect, it } from "vitest";
import { descreverSeparacao, sinalSeparacao } from "./separacaoPedido";

const vaga = { rua: 0, modulo: 0, nivel: 0, posicao: 2001, temporaria: false, setor: { nome: "SL", planta_modulos: {} } };

describe("sinal de separação no monitor de pedidos", () => {
  it("pedido com a separação concluída aparece como separado, com a posição", () => {
    const s = sinalSeparacao("pedido", { orcamento_id: "a", status: "concluida", concluida_em: "2026-12-16T10:00:00Z", vaga });
    expect(s?.situacao).toBe("separado");
    expect(descreverSeparacao(s!)).toBe("Separado · posição CHÃO · F01 (setor SL)");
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

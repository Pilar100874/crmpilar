import { describe, it, expect } from "vitest";
import { resumirCredito, situacaoDaParcela, type ParcelaCliente } from "./parcelasCliente";

const hoje = "2026-12-11";
const p = (x: Partial<ParcelaCliente>): ParcelaCliente => ({ id: "1", tipo: "receber", parcela: "1/1", vencimento: "2026-12-20", valor: 100, situacao: "aprovado", recebido_em: null, ...x });

describe("parcelas do cliente", () => {
  it("classifica em aberto, vencida, paga e cancelada", () => {
    expect(situacaoDaParcela(p({}), hoje)).toBe("em_aberto");
    expect(situacaoDaParcela(p({ vencimento: hoje }), hoje)).toBe("em_aberto");
    expect(situacaoDaParcela(p({ vencimento: "2026-12-10" }), hoje)).toBe("vencida");
    expect(situacaoDaParcela(p({ vencimento: "2026-12-01", recebido_em: "2026-12-05" }), hoje)).toBe("paga");
    expect(situacaoDaParcela(p({ situacao: "cancelado", recebido_em: "2026-12-05" }), hoje)).toBe("cancelada");
  });
  it("crédito disponível é o limite menos o que está em aberto a receber", () => {
    const r = resumirCredito([
      p({ valor: 300 }),
      p({ valor: 200, vencimento: "2026-11-01" }),
      p({ valor: 400, recebido_em: "2026-12-01" }),
      p({ valor: 900, situacao: "cancelado" }),
      p({ valor: 700, tipo: "pagar" }),
    ], 1000, hoje);
    expect(r).toEqual({ limite: 1000, emAberto: 500, vencido: 200, pago: 400, disponivel: 500 });
  });
  it("sem limite informado não há disponível", () => {
    expect(resumirCredito([p({})], null, hoje).disponivel).toBeNull();
  });
});

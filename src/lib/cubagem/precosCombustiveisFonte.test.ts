import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { aplicarPrecosDaFonte, precosDaFonte } from "./precosCombustiveisFonte";
import type { Combustivel } from "./combustiveis";

const produto = (nome: string, sp: number, rj: number) => ({
  nome, unidade: "R$/litro", brasil: { semana: "2026-11-30", preco: 1 },
  por_uf: { SP: { semana: "2026-11-30", preco: sp }, RJ: { semana: "2026-11-30", preco: rj } },
});
const resposta = {
  meta: {},
  dados: {
    GASOLINA: produto("Gasolina comum", 6.394, 6.683),
    ETANOL_H: produto("Etanol hidratado", 4.237, 5),
    DIESEL_S10: produto("Diesel S10", 7.263, 7.4),
    DIESEL_S500: produto("Diesel S500", 7.002, 7.1),
    GNV: produto("GNV", 5.423, 5),
    GLP: produto("Gás de cozinha (GLP 13 kg)", 115.075, 110),
  },
};
const c = (id: string, codigo: string, nome: string): Combustivel => ({ id, codigo, nome, preco: 1 });

describe("preços de combustíveis da fonte", () => {
  it("usa os preços de São Paulo e ignora o gás de cozinha", () => {
    const precos = precosDaFonte(resposta);
    expect(precos.map(p => p.produto)).toEqual(["GASOLINA", "ETANOL_H", "DIESEL_S10", "DIESEL_S500", "GNV"]);
    expect(precos.find(p => p.produto === "GASOLINA")).toMatchObject({ preco: 6.394, semana: "2026-11-30" });
    expect(precosDaFonte(resposta, "RJ").find(p => p.produto === "GASOLINA")?.preco).toBe(6.683);
  });
  it("resposta fora do formato não traz preço nenhum", () => {
    expect(precosDaFonte(null)).toEqual([]);
    expect(precosDaFonte({ dados: { GASOLINA: { por_uf: { SP: { preco: "x" } } } } })).toEqual([]);
  });
  it("diesel recebe o S10, flex e híbrido a gasolina, e o que a fonte não cobre fica como está", () => {
    const lista = [
      c("1", "diesel", "Diesel"), c("2", "flex", "Flex"), c("3", "hibrido", "Híbrido"), c("4", "eletrico", "Elétrico"),
      c("5", "etanol", "Etanol"), c("6", "combustivel_x", "Diesel S500"), c("7", "arla", "Arla"), c("8", "gnv", "GNV"),
    ];
    const alteracoes = aplicarPrecosDaFonte(lista, precosDaFonte(resposta));
    expect(Object.fromEntries(alteracoes.map(a => [a.id, a.preco]))).toEqual({
      "1": 7.263, "2": 6.394, "3": 6.394, "5": 4.237, "6": 7.002, "8": 5.423,
    });
  });
});

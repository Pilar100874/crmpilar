import { describe, expect, it } from "vitest";
import { chaveConsultaPedagio, criarCachePedagio } from "./cachePedagio";

const base = {
  estabelecimentoId: "e1", provider: "google_routes", configuracoes: { a: 1 },
  origemCep: "06800-000", destinoCep: "74000000", origemEndereco: "Rua A, Embu", destinoEndereco: "Rua B, Goiânia",
  eixos: 3, combustivel: "diesel",
};

describe("Reaproveitamento da consulta de pedágio", () => {
  it("não consulta de novo quando rota, eixos e combustível são os mesmos", () => {
    const cache = criarCachePedagio<number>();
    cache.guardar(chaveConsultaPedagio(base), 120);
    expect(cache.ler(chaveConsultaPedagio({ ...base, origemCep: "06800000", combustivel: "Diesel " }))).toBe(120);
  });
  it("consulta de novo quando muda destino, eixos, combustível ou serviço", () => {
    const cache = criarCachePedagio<number>();
    cache.guardar(chaveConsultaPedagio(base), 120);
    for (const mudanca of [{ destinoCep: "01000000" }, { destinoEndereco: "Rua C, Goiânia" }, { eixos: 2 }, { eixos: null }, { combustivel: "gasolina" }, { provider: "tollguru" }, { tag: true }]) {
      expect(cache.ler(chaveConsultaPedagio({ ...base, ...mudanca }))).toBeUndefined();
    }
  });
});

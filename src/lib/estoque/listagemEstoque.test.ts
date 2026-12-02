import { describe, expect, it } from "vitest";
import { filtrarEOrdenarSaldos, paginarLista } from "./listagemEstoque";

describe("listagemEstoque para mais de 1.000 SKUs", () => {
  const catalogo = Array.from({ length: 1250 }, (_, i) => ({
    id: `p-${i + 1}`,
    nome: `Produto ${String(i + 1).padStart(4, "0")}`,
    codigo: `SKU-${i + 1}`,
    sku_secundario: i === 1200 ? "ALT-1201" : null,
    saldo: i % 10 === 0 ? 0 : i % 5 === 0 ? 3 : 20,
    minimo: 5,
  }));

  it("pagina corretamente listas acima de 1.000 SKUs", () => {
    const p1 = paginarLista(catalogo, 1, 50);
    expect(p1.total).toBe(1250);
    expect(p1.totalPaginas).toBe(25);
    expect(p1.itensPagina).toHaveLength(50);
    expect(p1.inicioExibido).toBe(1);
    expect(p1.fimExibido).toBe(50);

    const p25 = paginarLista(catalogo, 25, 50);
    expect(p25.inicioExibido).toBe(1201);
    expect(p25.fimExibido).toBe(1250);
    expect(p25.itensPagina[0]?.codigo).toBe("SKU-1201");
  });

  it("filtra por SKU secundário e por situação de saldo", () => {
    const porSkuSec = filtrarEOrdenarSaldos(catalogo, {
      busca: "ALT-1201",
      situacao: "todos",
      ordenacao: "nome_asc",
      saldoDe: (p) => p.saldo,
      minimoDe: (p) => p.minimo,
    });
    expect(porSkuSec.map((p) => p.codigo)).toEqual(["SKU-1201"]);

    const zerados = filtrarEOrdenarSaldos(catalogo, {
      busca: "",
      situacao: "zerado",
      ordenacao: "saldo_asc",
      saldoDe: (p) => p.saldo,
      minimoDe: (p) => p.minimo,
    });
    expect(zerados).toHaveLength(125);
    expect(zerados.every((p) => p.saldo === 0)).toBe(true);
  });
});
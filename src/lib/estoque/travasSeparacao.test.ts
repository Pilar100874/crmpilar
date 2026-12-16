import { describe, expect, it } from "vitest";
import { chaveItem, descreverEtapa, filtrarPedidos, partesEndereco, travaAtiva, travadosPorOutros } from "./travasSeparacao";

const agora = new Date("2026-12-16T12:00:00Z");
describe("trava de itens entre operadores", () => {
  it("vale por 15 minutos sem renovação", () => {
    expect(travaAtiva({ travado_em: "2026-12-16T11:46:00Z" }, agora)).toBe(true);
    expect(travaAtiva({ travado_em: "2026-12-16T11:44:59Z" }, agora)).toBe(false);
  });
  it("só o item travado por outro operador fica bloqueado, nunca o do próprio", () => {
    const travas = [
      { orcamento_id: "p1", produto_id: "a", usuario_id: "eu", travado_em: "2026-12-16T11:59:00Z" },
      { orcamento_id: "p1", produto_id: "b", usuario_id: "ana", nome: "Ana", travado_em: "2026-12-16T11:59:00Z" },
      { orcamento_id: "p2", produto_id: "a", usuario_id: "ana", nome: "Ana", travado_em: "2026-12-16T11:00:00Z" },
    ];
    const mapa = travadosPorOutros(travas, "eu", agora);
    expect([...mapa.entries()]).toEqual([[chaveItem("p1", "b"), "Ana"]]);
  });
});

describe("filtro dos pedidos por cliente e data", () => {
  const pedidos = [
    { id: "aaaaaaaa-1", cliente: "Papéis São João", created_at: new Date(2026, 11, 10, 9).toISOString() },
    { id: "bbbbbbbb-2", cliente: "Gráfica Sol", created_at: new Date(2026, 11, 15, 23, 30).toISOString() },
  ];
  it("procura por cliente sem acento e pelo número", () => {
    expect(filtrarPedidos(pedidos, { texto: "sao joao" }).map(p => p.id)).toEqual(["aaaaaaaa-1"]);
    expect(filtrarPedidos(pedidos, { texto: "#bbbb" }).map(p => p.id)).toEqual(["bbbbbbbb-2"]);
  });
  it("inclui o primeiro e o último dia da faixa", () => {
    expect(filtrarPedidos(pedidos, { de: "2026-12-10", ate: "2026-12-15" })).toHaveLength(2);
    expect(filtrarPedidos(pedidos, { de: "2026-12-11" }).map(p => p.id)).toEqual(["bbbbbbbb-2"]);
    expect(filtrarPedidos(pedidos, { ate: "2026-12-14" }).map(p => p.id)).toEqual(["aaaaaaaa-1"]);
  });
});

describe("textos para o operador", () => {
  it("abre o endereço em rua, linha, módulo, nível e posição", () => {
    expect(partesEndereco("R01-L02-M03-N02-P01")?.map(p => `${p.rotulo} ${p.valor}`)).toEqual(["Rua 01", "Linha 02", "Módulo 03", "Nível 02", "Posição 01"]);
    expect(partesEndereco("CHÃO · F01")).toBeNull();
  });
  it("diz quem fez cada etapa", () => {
    const nomes = new Map([["u1", "João"]]);
    expect(descreverEtapa({ etapa: "vaga_definida", usuario_id: "u1", created_at: "", detalhes: { codigo: "F02", sugerida: false } }, nomes)).toBe("João definiu a vaga F02 (trocou a sugerida)");
    expect(descreverEtapa({ etapa: "coleta", usuario_id: "u1", created_at: "", detalhes: { produto_id: "x", quantidade: 2.5 } }, nomes, new Map([["x", "Bobina"]]))).toBe("João coletou 2,5 de Bobina");
    expect(descreverEtapa({ etapa: "conclusao", usuario_id: "zz", created_at: "" }, nomes)).toBe("usuário não identificado concluiu a separação");
  });
});

describe("registro do ajuste de quantidade", () => {
  it("diz quem ajustou o item e de quanto para quanto", () => {
    expect(descreverEtapa({ etapa: "ajuste", usuario_id: "u1", created_at: "2026-12-16T10:00:00Z", detalhes: { produto_id: "p1", de: 200, para: 180 } }, new Map([["u1", "Ana"]]), new Map([["p1", "Bobina"]])))
      .toBe("Ana ajustou Bobina no pedido: de 200 para 180");
  });
});

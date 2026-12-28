import { describe, expect, it } from "vitest";
import { acoesDoEstagio, estagioDaEtapa, etapaEhVenda, podeEditarDocumento, tipoDoDocumento } from "./estagiosPedido";
import { descontoPercentual, foraDaAlcada, lerPercentualDesconto, lerPrecoDigitado, precoMinimoDaAlcada } from "./alcadaDesconto";
import { lerPendencias, pendenciaFrete, pendenciasPrevistas } from "./pendenciasAprovacao";
import { analisarAtendimento } from "./atendimentoPedido";

describe("estágios do pedido", () => {
  it("só existem dois tipos para o vendedor: orçamento e pedido", () => {
    expect(tipoDoDocumento("orcamento")).toBe("orcamento");
    expect(tipoDoDocumento("negociacao")).toBe("orcamento");
    for (const e of ["aguardando_aprovacao", "pedido", "a_faturar", "finalizado"]) expect(tipoDoDocumento(e)).toBe("pedido");
  });
  it("pedido, a faturar e finalizado contam como venda; aguardando aprovação não", () => {
    expect(["pedido", "a_faturar", "finalizado"].every(etapaEhVenda)).toBe(true);
    expect(etapaEhVenda("aguardando_aprovacao")).toBe(false);
    expect(etapaEhVenda("orcamento")).toBe(false);
  });
  it("segue a ordem orçamento → pedido → a faturar → finalizado e aprovar exige aprovador", () => {
    expect(acoesDoEstagio("orcamento")[0].para).toBe("pedido");
    expect(acoesDoEstagio("pedido")[0].para).toBe("a_faturar");
    expect(acoesDoEstagio("a_faturar")[0].para).toBe("finalizado");
    expect(acoesDoEstagio("aguardando_aprovacao")[0]).toMatchObject({ para: "pedido", exigeAprovador: true });
    expect(estagioDaEtapa("perdido")).toBeNull();
    expect(podeEditarDocumento("pedido")).toBe(true);
    expect(podeEditarDocumento("a_faturar")).toBe(false);
  });
});

describe("alçada de desconto", () => {
  it("mede o desconto sobre o preço de tabela", () => {
    expect(descontoPercentual(100, 92)).toBe(8);
    expect(descontoPercentual(100, 120)).toBe(0);
    expect(descontoPercentual(0, 50)).toBe(0);
  });
  it("dentro do percentual máximo do usuário segue normal; abaixo disso fica fora da alçada", () => {
    expect(precoMinimoDaAlcada(100, 10)).toBe(90);
    expect(foraDaAlcada(100, 90, 10)).toBe(false);
    expect(foraDaAlcada(100, 89.99, 10)).toBe(true);
    expect(foraDaAlcada(100, 99, 0)).toBe(true);
    expect(foraDaAlcada(0, 1, 0)).toBe(false);
  });
  it("lê percentual e preço digitados", () => {
    expect(lerPercentualDesconto("7,5")).toBe(7.5);
    expect(lerPercentualDesconto("101")).toBeNull();
    expect(lerPercentualDesconto("")).toBeNull();
    expect(lerPrecoDigitado("1.234,56")).toBe(1234.56);
    expect(lerPrecoDigitado("12.5")).toBe(12.5);
    expect(lerPrecoDigitado("-1")).toBeNull();
  });
});

describe("pendências de aprovação", () => {
  const ok = { vencido: 0, emAberto: 0, limite: 1000, situacao: "liberado" };
  it("sem pendência vira pedido direto", () => {
    expect(pendenciasPrevistas({ itens: [{ precoTabela: 100, preco: 95 }], descontoMaximo: 5, valorTotal: 500, financeiro: ok })).toEqual([]);
  });
  it("preço fora da alçada, frete não coberto, valores em aberto e limite de crédito geram sinalizadores", () => {
    const tipos = (p: ReturnType<typeof pendenciasPrevistas>) => p.map((x) => x.tipo);
    expect(tipos(pendenciasPrevistas({ itens: [{ precoTabela: 100, preco: 80 }], descontoMaximo: 5, valorTotal: 80, financeiro: ok }))).toEqual(["preco_abaixo_alcada"]);
    expect(tipos(pendenciasPrevistas({ itens: [], descontoMaximo: 0, valorTotal: 100, financeiro: { ...ok, vencido: 50, emAberto: 50 } }))).toEqual(["titulos_vencidos"]);
    expect(tipos(pendenciasPrevistas({ itens: [], descontoMaximo: 0, valorTotal: 600, financeiro: { ...ok, emAberto: 500 } }))).toEqual(["limite_excedido"]);
    expect(tipos(pendenciasPrevistas({ itens: [], descontoMaximo: 0, valorTotal: 1, financeiro: { ...ok, limite: null } }))).toEqual(["sem_limite"]);
    expect(tipos(pendenciasPrevistas({ itens: [], descontoMaximo: 0, valorTotal: 1, financeiro: { ...ok, situacao: "bloqueado" } }))).toEqual(["credito_bloqueado"]);
    expect(tipos(pendenciasPrevistas({ itens: [], descontoMaximo: 0, valorTotal: 1, financeiro: ok, frete: pendenciaFrete("cif", true, -97) }))).toEqual(["frete_nao_coberto"]);
  });
  it("frete só pesa no CIF calculado e com saldo negativo", () => {
    expect(pendenciaFrete("fob", true, -10)).toBeNull();
    expect(pendenciaFrete("cif", false, -10)).toBeNull();
    expect(pendenciaFrete("cif", true, 0)).toBeNull();
  });
  it("ignora pendências gravadas fora do formato", () => {
    expect(lerPendencias([{ tipo: "sem_limite" }, { tipo: "inventado" }, null, "x"])).toEqual([{ tipo: "sem_limite", detalhe: undefined, valor: undefined, limite: undefined }]);
    expect(lerPendencias("nada")).toEqual([]);
  });
});

describe("análise de atendimento do pedido", () => {
  const pedido = (id: string, criado: string, itens: any[], extra: any = {}) => ({ id, criado, itens, ...extra });
  it("pedido com tudo em estoque está pronto para faturar", () => {
    const r = analisarAtendimento([pedido("a", "2026-01-01", [{ produtoId: "p", quantidade: 5 }])], [{ produtoId: "p", saldo: 5 }], [], []);
    expect(r.get("a")).toMatchObject({ situacao: "pronto", previsao: null });
  });
  it("o pedido mais antigo tem prioridade no saldo", () => {
    const r = analisarAtendimento(
      [pedido("novo", "2026-02-01", [{ produtoId: "p", quantidade: 5 }]), pedido("antigo", "2026-01-01", [{ produtoId: "p", quantidade: 5 }])],
      [{ produtoId: "p", saldo: 5 }], [], []);
    expect(r.get("antigo")!.situacao).toBe("pronto");
    expect(r.get("novo")!.situacao).toBe("sem_cobertura");
  });
  it("item comprado mostra a data provável de recebimento", () => {
    const r = analisarAtendimento([pedido("a", "2026-01-01", [{ produtoId: "p", quantidade: 10 }])], [{ produtoId: "p", saldo: 4 }], [],
      [{ id: "c1", produtoId: "p", quantidade: 3, dataPrevista: "2026-03-10" }, { id: "c2", produtoId: "p", quantidade: 10, dataPrevista: "2026-03-20" }]);
    const item = r.get("a")!.itens[0];
    expect(item).toMatchObject({ situacao: "comprado", doEstoque: 4, falta: 0, previsao: "2026-03-20" });
    expect(r.get("a")).toMatchObject({ situacao: "aguardando", previsao: "2026-03-20" });
  });
  it("item produzido usa a ordem de produção, primeiro a ligada ao pedido", () => {
    const r = analisarAtendimento([pedido("a", "2026-01-01", [{ produtoId: "p", quantidade: 2, produzido: true }])], [],
      [{ id: "o1", produtoId: "p", quantidade: 2, dataPrevista: "2026-02-01" }, { id: "o2", produtoId: "p", quantidade: 2, dataPrevista: "2026-04-01", orcamentoId: "a" },
       { id: "o3", produtoId: "p", quantidade: 9, dataPrevista: "2026-01-15", orcamentoId: "outro" }], []);
    expect(r.get("a")!.itens[0]).toMatchObject({ situacao: "em_producao", previsao: "2026-04-01" });
  });
  it("sem estoque, compra ou produção fica sem cobertura, e avisa quando passa da data do cliente", () => {
    const r = analisarAtendimento([
      pedido("a", "2026-01-01", [{ produtoId: "p", quantidade: 1 }]),
      pedido("b", "2026-01-02", [{ produtoId: "q", quantidade: 1 }], { dataEntregaCliente: "2026-03-01" }),
    ], [], [], [{ id: "c", produtoId: "q", quantidade: 1, dataPrevista: "2026-03-05" }]);
    expect(r.get("a")).toMatchObject({ situacao: "sem_cobertura", atrasaEntrega: false });
    expect(r.get("b")).toMatchObject({ situacao: "aguardando", atrasaEntrega: true });
  });
  it("usa o saldo da unidade do pedido quando existe", () => {
    const r = analisarAtendimento([pedido("a", "2026-01-01", [{ produtoId: "p", quantidade: 3 }], { unidadeId: "u1" })],
      [{ produtoId: "p", saldo: 10 }, { produtoId: "p", unidadeId: "u1", saldo: 1 }], [], []);
    expect(r.get("a")!.itens[0]).toMatchObject({ doEstoque: 1, situacao: "sem_cobertura" });
  });
  it("pedido sem unidade não promete o saldo geral quando todas as filiais estão zeradas", () => {
    const r = analisarAtendimento([pedido("a", "2026-01-01", [{ produtoId: "interfolha", quantidade: 3 }])],
      [{ produtoId: "interfolha", saldo: 100 }, { produtoId: "interfolha", unidadeId: "sp", saldo: 0 }, { produtoId: "interfolha", unidadeId: "es", saldo: 0 }], [], []);
    expect(r.get("a")!.itens[0]).toMatchObject({ doEstoque: 0, falta: 3, situacao: "sem_cobertura" });
  });
  it("pedido sem unidade usa o consolidado das filiais e mantém a reserva entre pedidos", () => {
    const r = analisarAtendimento([
      pedido("filial", "2026-01-01", [{ produtoId: "p", quantidade: 2 }], { unidadeId: "sp" }),
      pedido("geral", "2026-01-02", [{ produtoId: "p", quantidade: 4 }]),
    ], [{ produtoId: "p", saldo: 100 }, { produtoId: "p", unidadeId: "sp", saldo: 3 }, { produtoId: "p", unidadeId: "es", saldo: 2 }], [], []);
    expect(r.get("geral")!.itens[0]).toMatchObject({ doEstoque: 3, falta: 1 });
  });
  it("unidade sem saldo cadastrado não usa o saldo geral do produto", () => {
    const r = analisarAtendimento([pedido("a", "2026-01-01", [{ produtoId: "p", quantidade: 3 }], { unidadeId: "sp" })],
      [{ produtoId: "p", saldo: 100 }], [], []);
    expect(r.get("a")!.itens[0]).toMatchObject({ doEstoque: 0, falta: 3 });
  });
  it("a reserva do pedido sem unidade também reduz o saldo disponível para pedidos da filial", () => {
    const r = analisarAtendimento([
      pedido("geral", "2026-01-01", [{ produtoId: "p", quantidade: 3 }]),
      pedido("filial", "2026-01-02", [{ produtoId: "p", quantidade: 3 }], { unidadeId: "sp" }),
    ], [{ produtoId: "p", saldo: 100 }, { produtoId: "p", unidadeId: "sp", saldo: 5 }], [], []);
    expect(r.get("filial")!.itens[0]).toMatchObject({ doEstoque: 2, falta: 1 });
  });
});

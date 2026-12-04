import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProdutoListaRow } from "./ProdutoListaRow";
import { Produto } from "@/types/orcamento";

function produtoTeste(extra: Partial<Produto> = {}): Produto {
  return {
    id: "p1",
    estabelecimento_id: "e1",
    nome: "Interfolha Celulose",
    codigo: "INT-01",
    marca: "Pilar",
    estoque: 100,
    estoque_minimo: 20,
    ativo: true,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    ...extra,
  } as Produto;
}

function renderLinha(produto: Produto, onAdicionar = vi.fn()) {
  render(
    <ProdutoListaRow
      produto={produto}
      quantity={1}
      inCart={false}
      precoUnitario={10}
      onAdicionar={onAdicionar}
      onAlterarQuantidade={vi.fn()}
      onAbrirDetalhes={vi.fn()}
    />
  );
  return onAdicionar;
}

afterEach(cleanup);

describe("Linha de produto no modo lista", () => {
  it("mostra marca, código e estoque como na grade", () => {
    renderLinha(produtoTeste());
    expect(screen.getByText("Pilar").textContent).toBe("Pilar");
    expect(screen.getByText("INT-01").textContent).toBe("INT-01");
    expect(screen.getByText("Estoque: 100").textContent).toBe("Estoque: 100");
  });

  it("marca sem estoque quando o saldo é zero", () => {
    renderLinha(produtoTeste({ estoque: 0 }));
    expect(screen.getByText("Sem estoque").textContent).toBe("Sem estoque");
  });

  it("marca estoque baixo quando o saldo não passa do mínimo", () => {
    renderLinha(produtoTeste({ estoque: 5 }));
    expect(screen.getByText("Baixo: 5").textContent).toBe("Baixo: 5");
  });

  it("usa o SKU secundário quando não há código próprio", () => {
    renderLinha(produtoTeste({ codigo: undefined, sku_secundario: "SKU-9" }));
    expect(screen.getByText("SKU-9").textContent).toBe("SKU-9");
  });

  it("não mostra o selo quando o saldo não foi carregado", () => {
    renderLinha(produtoTeste({ estoque: null }));
    expect(screen.queryByText(/Estoque:/)).toBeNull();
    expect(screen.queryByText("Sem estoque")).toBeNull();
  });

  it("adiciona ao orçamento ao clicar no botão de adicionar", () => {
    const onAdicionar = renderLinha(produtoTeste());
    fireEvent.click(screen.getByRole("button", { name: "Adicionar ao orçamento" }));
    expect(onAdicionar).toHaveBeenCalledTimes(1);
  });
});

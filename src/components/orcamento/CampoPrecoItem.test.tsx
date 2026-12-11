import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CampoPrecoItem } from "./CampoPrecoItem";
import { DadosPedidoOrcamento } from "./DadosPedidoOrcamento";

describe("preço editável do item", () => {
  it("dentro da alçada do usuário não pede aprovação", () => {
    render(<CampoPrecoItem nomeProduto="Bobina" precoTabela={100} preco={95} descontoMaximo={10} aoMudar={() => {}} />);
    expect(screen.getByTestId("preco-item").getAttribute("data-fora-alcada")).toBe("nao");
    expect(screen.getByText(/desconto 5%/)).toBeTruthy();
    expect(screen.getByText(/máx\. 10%/)).toBeTruthy();
  });
  it("abaixo da alçada é permitido, mas fica marcado para aprovação", () => {
    const aoMudar = vi.fn();
    const { rerender } = render(<CampoPrecoItem nomeProduto="Bobina" precoTabela={100} preco={100} descontoMaximo={10} aoMudar={aoMudar} />);
    const campo = screen.getByLabelText("Preço unitário de Bobina");
    fireEvent.change(campo, { target: { value: "80,00" } });
    fireEvent.blur(campo);
    expect(aoMudar).toHaveBeenCalledWith(80);
    rerender(<CampoPrecoItem nomeProduto="Bobina" precoTabela={100} preco={80} descontoMaximo={10} aoMudar={aoMudar} />);
    expect(screen.getByTestId("preco-item").getAttribute("data-fora-alcada")).toBe("sim");
    expect(screen.getByText(/precisa de aprovação/)).toBeTruthy();
  });
  it("valor inválido não altera o preço", () => {
    const aoMudar = vi.fn();
    render(<CampoPrecoItem nomeProduto="Bobina" precoTabela={100} preco={100} descontoMaximo={10} aoMudar={aoMudar} />);
    const campo = screen.getByLabelText("Preço unitário de Bobina") as HTMLInputElement;
    fireEvent.change(campo, { target: { value: "abc" } });
    fireEvent.blur(campo);
    expect(aoMudar).not.toHaveBeenCalled();
    expect(campo.value).toBe("100,00");
  });
});

describe("dados do pedido no orçamento", () => {
  const base = { id: "t", etapaSalva: null, ordemCompra: "", dataEntrega: "", pendencias: [] };
  it("oferece só os dois tipos e grava ordem de compra e entrega pedida", () => {
    const aoMudarTipo = vi.fn(), aoSalvarOrdemCompra = vi.fn(), aoSalvarDataEntrega = vi.fn();
    render(<DadosPedidoOrcamento {...base} tipo="orcamento" aoMudarTipo={aoMudarTipo} aoSalvarOrdemCompra={aoSalvarOrdemCompra} aoSalvarDataEntrega={aoSalvarDataEntrega} />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Orçamento", "Pedido"]);
    fireEvent.click(screen.getByRole("radio", { name: "Pedido" }));
    expect(aoMudarTipo).toHaveBeenCalledWith("pedido");
    const oc = screen.getByLabelText("Ordem de compra do cliente");
    fireEvent.change(oc, { target: { value: " OC-123 " } });
    fireEvent.blur(oc);
    expect(aoSalvarOrdemCompra).toHaveBeenCalledWith("OC-123");
    fireEvent.change(screen.getByLabelText("Entrega pedida pelo cliente"), { target: { value: "2027-01-15" } });
    expect(aoSalvarDataEntrega).toHaveBeenCalledWith("2027-01-15");
  });
  it("como pedido mostra os motivos que mandam para aprovação", () => {
    render(<DadosPedidoOrcamento {...base} tipo="pedido" aoMudarTipo={() => {}} aoSalvarOrdemCompra={() => {}} aoSalvarDataEntrega={() => {}}
      pendencias={[{ tipo: "preco_abaixo_alcada" }, { tipo: "limite_excedido", valor: 1500, limite: 1000 }]} />);
    expect(screen.getByText("Valor abaixo do autorizado")).toBeTruthy();
    expect(screen.getByText("Limite de crédito")).toBeTruthy();
    expect(screen.getByText("Este pedido irá para aprovação por:")).toBeTruthy();
  });
});

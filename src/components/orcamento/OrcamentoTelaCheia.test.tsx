import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { OrcamentoTelaCheia, BotaoTelaCheiaOrcamento } from "./OrcamentoTelaCheia";

afterEach(cleanup);

function PedidoTeste() {
  const [quantidade, setQuantidade] = useState(5);
  return (
    <>
      <BotaoTelaCheiaOrcamento />
      <input aria-label="Quantidade" type="number" value={quantidade} onChange={e => setQuantidade(Number(e.target.value))} />
    </>
  );
}

describe("Orçamento em tela cheia", () => {
  it("maximiza pelo botão da busca sem exibir a barra própria do orçamento", () => {
    render(<OrcamentoTelaCheia><PedidoTeste /></OrcamentoTelaCheia>);
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Maximizar orçamento" }));
    expect(screen.queryByText("Orçamento")).toBeNull();
    expect((screen.getByLabelText("Quantidade") as HTMLInputElement).valueAsNumber).toBe(12);
    fireEvent.click(screen.getByRole("button", { name: "Restaurar orçamento" }));
    expect((screen.getByLabelText("Quantidade") as HTMLInputElement).valueAsNumber).toBe(12);
  });

  it("restaura a rolagem e mantém a quantidade ao sair por Esc", () => {
    document.body.style.overflow = "auto";
    render(<OrcamentoTelaCheia><PedidoTeste /></OrcamentoTelaCheia>);
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "18" } });
    fireEvent.click(screen.getByRole("button", { name: "Maximizar orçamento" }));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.body.style.overflow).toBe("auto");
    expect((screen.getByLabelText("Quantidade") as HTMLInputElement).valueAsNumber).toBe(18);
  });

  it("não mostra o botão quando o orçamento não tem modo tela cheia", () => {
    render(<BotaoTelaCheiaOrcamento />);
    expect(screen.queryByRole("button", { name: "Maximizar orçamento" })).toBeNull();
  });
});

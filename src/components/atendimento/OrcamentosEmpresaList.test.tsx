import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { OrcamentosEmpresaList } from "./OrcamentosEmpresaList";

vi.mock("@/hooks/usePendenciasAtendimento", () => ({
  usePendenciasAtendimento: () => new Map(),
  ordenarPendentesPrimeiro: (itens: any[]) => itens,
}));

describe("duplicação em Orçamentos do cliente", () => {
  it("encaminha o orçamento escolhido sem abrir seus detalhes", async () => {
    const onDuplicate = vi.fn();
    const onSelect = vi.fn();
    render(<OrcamentosEmpresaList
      modo="direto"
      orcamentos={[{ id: "orcamento-original", etapa: "orcamento", valor_total: 150, created_at: "2027-01-02T12:00:00Z" }]}
      selectedOrcamentoId={null}
      onSelectOrcamento={onSelect}
      onDuplicate={onDuplicate}
    />);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Ações do orçamento" }), { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Duplicar" }));
    expect(onDuplicate).toHaveBeenCalledExactlyOnceWith("orcamento-original");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("liga as listas do computador e celular à confirmação existente", () => {
    const pagina = readFileSync("src/pages/Atendimento.tsx", "utf8");
    const listasDoCliente = [...pagina.matchAll(/<OrcamentosEmpresaList\s+modo="direto"[\s\S]*?\/>/g)];
    expect(listasDoCliente).toHaveLength(2);
    for (const [lista] of listasDoCliente) {
      expect(lista).toContain("onDuplicate={setConfirmDuplicateOrcamento}");
    }
    expect(pagina.indexOf("<AlertDialog open={!!confirmDuplicateOrcamento}")).toBeLessThan(
      pagina.indexOf("{isMobile ? ("),
    );
  });
});
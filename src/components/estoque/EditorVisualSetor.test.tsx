import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EditorVisualSetor } from "./EditorVisualSetor";
import { comAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { gerarEnderecos, vagasChaoPlanta, type ConfigSetor } from "@/lib/estoque/localizacoes";

vi.mock("./LocalizacoesCanvas3D", () => ({ default: () => null }));
afterEach(cleanup);
const base: ConfigSetor = { nome: "Teste", layout: "tradicional", ruas: 1, modulos: 2, niveis: 3, posicoes: 1 };
const locais = gerarEnderecos(base).map((l, i) => ({ ...l, id: `l${i}`, setor_id: "s" }));
function montar() {
  let salvo: ConfigSetor = base;
  let vigas: AjusteLongarina[] = [];
  const persistir = vi.fn();
  function Tela() {
    const [form, mudar] = useState(base);
    const [longarinas, mudarVigas] = useState<AjusteLongarina[]>([]);
    return <EditorVisualSetor form={form} editando locaisSalvos={locais} longarinas={[]} longarinasCena={longarinas}
      onChange={novo => { salvo = novo; mudar(novo); }}
      onPreviaLongarina={a => mudarVigas(atuais => { vigas = comAjusteLongarina(atuais, a); return vigas; })}
      onRestaurarLongarinas={a => { vigas = a; mudarVigas(a); }} onCancelar={() => {}} onSalvar={persistir} largo />;
  }
  render(<Tela />);
  return { form: () => salvo, vigas: () => vigas, persistir };
}
describe("controle Desfazer do editor", () => {
  it("adiciona duas vagas e desfaz cada criação sem persistir", () => {
    const tela = montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Vaga fixa" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Vaga temporária" }));
    expect(vagasChaoPlanta(tela.form())).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(vagasChaoPlanta(tela.form())).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(vagasChaoPlanta(tela.form())).toHaveLength(0);
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("Ctrl+Z restaura um módulo adicionado e mantém os módulos salvos", () => {
    const tela = montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Porta-paletes" }));
    expect(tela.form().modulos).toBe(3);
    fireEvent.keyDown(screen.getByRole("img", { name: "Planta do armazenamento" }), { key: "z", ctrlKey: true });
    expect(tela.form().modulos).toBe(2);
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("restaura o rascunho de longarinas após desfazer e permite adicionar novamente", () => {
    const tela = montar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Porta-paletes R1 M1" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar longarina" }));
    expect(tela.vigas()).toHaveLength(1);
    expect(tela.vigas()[0].altura_cm).toBe(60);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(tela.vigas()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar longarina" }));
    expect(tela.vigas()).toHaveLength(1);
    expect(tela.vigas()[0].altura_cm).toBe(60);
    expect(tela.persistir).not.toHaveBeenCalled();
  });
});
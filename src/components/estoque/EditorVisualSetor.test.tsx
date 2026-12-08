import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EditorVisualSetor } from "./EditorVisualSetor";
import { comAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { codigoLocalizacao, gerarEnderecos, numeroRua, vagasChaoPlanta, type ConfigSetor } from "@/lib/estoque/localizacoes";

vi.mock("./LocalizacoesCanvas3D", () => ({ default: () => null }));
afterEach(cleanup);
const base: ConfigSetor = { nome: "Teste", layout: "tradicional", ruas: 1, modulos: 2, niveis: 3, posicoes: 1 };
const locais = gerarEnderecos(base).map((l, i) => ({ ...l, id: `l${i}`, setor_id: "s" }));
function montar(inicial: ConfigSetor = base) {
  let salvo: ConfigSetor = inicial;
  let vigas: AjusteLongarina[] = [];
  const persistir = vi.fn();
  function Tela() {
    const [form, mudar] = useState(inicial);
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
});describe("sequência definida no editor", () => {
  it("troca o número de duas linhas, escolhe a rua, mostra na planta, muda o código e desfaz", () => {
    const tela = montar({ ...base, ruas: 4 });
    fireEvent.click(screen.getByRole("button", { name: /Sequência/ }));
    fireEvent.change(screen.getByLabelText("Número da linha 01"), { target: { value: "3" } });
    // A linha guardada como 1 passa a ser a 3 na planta e no código; o endereço guardado não muda.
    expect(screen.getByRole("button", { name: "Porta-paletes R3 M1" }).textContent).toBe("R3·M1");
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 1 }, tela.form())).toBe("R03 · M01 · N01 · P01");
    expect(codigoLocalizacao({ rua: 3, modulo: 1, nivel: 1, posicao: 1 }, tela.form())).toBe("R01 · M01 · N01 · P01");
    fireEvent.change(screen.getByLabelText("Rua da linha 04"), { target: { value: "1" } });
    expect(numeroRua(tela.form(), 4)).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 1 }, tela.form())).toBe("R01 · M01 · N01 · P01");
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("forma uma linha com o porta-paletes selecionado e numera as posições sozinho", () => {
    const tela = montar({ ...base, ruas: 2 });
    fireEvent.keyDown(screen.getByRole("button", { name: "Porta-paletes R1 M1" }), { key: "Enter" });
    fireEvent.change(screen.getByLabelText("Número da linha"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Formar linha" }));
    // A linha 2 ganhou uma posição e a linha 1, que perdeu a dela, foi numerada de novo.
    const codigos = [[1, 1], [1, 2], [2, 1], [2, 2]].map(([rua, modulo]) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, tela.form()).slice(0, 9));
    expect(codigos[1]).toBe("R01 · M01");
    expect(codigos[0].slice(0, 3)).toBe("R02");
    expect(new Set(codigos).size).toBe(4);
    expect(codigos.filter(c => c.startsWith("R02")).map(c => c.slice(6)).sort()).toEqual(["M01", "M02", "M03"]);
    fireEvent.click(screen.getByRole("button", { name: "Começar pela outra ponta" }));
    expect(new Set([[1, 1], [2, 1], [2, 2]].map(([rua, modulo]) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, tela.form()))).size).toBe(3);
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("renumera vagas no chão trocando com a vaga que usava o número", () => {
    const tela = montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Vaga fixa" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Vaga fixa" }));
    fireEvent.click(screen.getByRole("button", { name: /Sequência/ }));
    fireEvent.change(screen.getByLabelText("Número da vaga F01"), { target: { value: "2" } });
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 2001 }, tela.form())).toBe("CHÃO · F02");
    expect(codigoLocalizacao({ rua: 1, modulo: 1, nivel: 1, posicao: 2002 }, tela.form())).toBe("CHÃO · F01");
    expect(screen.getByRole("button", { name: "Vaga fixa CHÃO · F02" })).toBeTruthy();
  });
});

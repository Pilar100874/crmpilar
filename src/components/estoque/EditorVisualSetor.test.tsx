import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EditorVisualSetor } from "./EditorVisualSetor";
import { comAjusteLongarina, type AjusteLongarina } from "@/lib/estoque/longarinas";
import { linhasChao, textosChao } from "@/lib/estoque/marcacoesChao";
import { placasRua, codigoLocalizacao, gerarEnderecos, numeroRua, vagasChaoPlanta, type ConfigSetor } from "@/lib/estoque/localizacoes";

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
    fireEvent.keyDown(screen.getByRole("button", { name: "Porta-paletes L1 M1" }), { key: "Enter" });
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
    expect(screen.getByRole("button", { name: "Porta-paletes L3 M1" }).textContent).toBe("L3·M1");
    expect(codigoLocalizacao({ rua: 1, modulo: 2, nivel: 1, posicao: 1 }, tela.form())).toBe("R01-L03-M01-N01-P01");
    expect(codigoLocalizacao({ rua: 3, modulo: 2, nivel: 1, posicao: 1 }, tela.form())).toBe("R02-L01-M01-N01-P01");
    fireEvent.change(screen.getByLabelText("Rua da linha 04"), { target: { value: "1" } });
    expect(numeroRua(tela.form(), 4)).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(codigoLocalizacao({ rua: 1, modulo: 2, nivel: 1, posicao: 1 }, tela.form())).toBe("R01-L01-M01-N01-P01");
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("forma uma linha com o porta-paletes selecionado e numera as posições sozinho", () => {
    const tela = montar({ ...base, ruas: 2 });
    fireEvent.keyDown(screen.getByRole("button", { name: "Porta-paletes L1 M1" }), { key: "Enter" });
    fireEvent.change(screen.getByLabelText("Número da linha"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Formar linha" }));
    // A linha 2 ganhou uma posição e a linha 1, que perdeu a dela, foi numerada de novo.
    const codigos = [[1, 1], [1, 2], [2, 1], [2, 2]].map(([rua, modulo]) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, tela.form()).slice(0, 11));
    // O porta-paletes da frente (o M1 da planta) é o 1:2 de criação.
    expect(codigos[0]).toBe("R01-L01-M01");
    expect(codigos[1].slice(4, 7)).toBe("L02");
    expect(new Set(codigos).size).toBe(4);
    expect(codigos.filter(c => c.slice(4, 7) === "L02").map(c => c.slice(8)).sort()).toEqual(["M01", "M02", "M03"]);
    fireEvent.click(screen.getByRole("button", { name: "Começar pela outra ponta" }));
    expect(new Set([[1, 2], [2, 1], [2, 2]].map(([rua, modulo]) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, tela.form()))).size).toBe(3);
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
describe("elemento Rua", () => {
  it("coloca placas de rua, define o número de cada uma, move e exclui com confirmação", () => {
    const tela = montar();
    fireEvent.click(screen.getByRole("button", { name: /Sinalização/ }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Rua" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Rua" }));
    expect(placasRua(tela.form()).map(p => p.numero)).toEqual([1, 2]);
    // A segunda placa fica selecionada: o número dela é o que o usuário digitar.
    fireEvent.change(screen.getByLabelText("Número mostrado na placa"), { target: { value: "7" } });
    expect(placasRua(tela.form()).map(p => p.numero)).toEqual([1, 7]);
    expect(screen.getByRole("button", { name: "Placa RUA 07" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Horizontal"), { target: { value: "12" } });
    expect(placasRua(tela.form())[1].x).toBe(12);
    // Os porta-paletes e os endereços não mudam com as placas.
    expect(codigoLocalizacao({ rua: 1, modulo: 2, nivel: 1, posicao: 1 }, tela.form())).toBe("R01-L01-M01-N01-P01");
    fireEvent.click(screen.getByRole("button", { name: "Excluir placa da rua" }));
    expect(placasRua(tela.form())).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(placasRua(tela.form()).map(p => p.numero)).toEqual([1]);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(placasRua(tela.form())).toHaveLength(2);
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("escreve um texto e coloca uma linha no chão, edita os dois e desfaz", () => {
    const tela = montar();
    fireEvent.click(screen.getByRole("button", { name: /Sinalização/ }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Texto no chão" }));
    fireEvent.change(screen.getByLabelText("Texto escrito no chão"), { target: { value: "EXPEDIÇÃO" } });
    fireEvent.change(screen.getByLabelText("Altura das letras"), { target: { value: "80" } });
    expect(textosChao(tela.form())[0]).toMatchObject({ texto: "EXPEDIÇÃO", altura_cm: 80 });
    expect(screen.getByRole("button", { name: "Texto no chão EXPEDIÇÃO" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Linha no chão" }));
    fireEvent.change(screen.getByLabelText("Comprimento"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("switch", { name: "Linha tracejada" }));
    fireEvent.click(screen.getByRole("radio", { name: "Branca" }));
    expect(linhasChao(tela.form())[0]).toMatchObject({ comprimento_cm: 600, tracejada: true, cor: "branca" });
    // Os endereços não mudam com a pintura do chão.
    expect(codigoLocalizacao({ rua: 1, modulo: 2, nivel: 1, posicao: 1 }, tela.form())).toBe("R01-L01-M01-N01-P01");
    fireEvent.click(screen.getByRole("button", { name: "Excluir linha" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(linhasChao(tela.form())).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alteração" }));
    expect(linhasChao(tela.form())).toHaveLength(1);
    expect(tela.persistir).not.toHaveBeenCalled();
  });
  it("com vários porta-paletes selecionados define a linha do grupo", () => {
    const tela = montar({ ...base, ruas: 2 });
    fireEvent.keyDown(screen.getByRole("button", { name: "Porta-paletes L1 M1" }), { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Porta-paletes L2 M2" }), { key: "Enter", shiftKey: true });
    fireEvent.change(screen.getByLabelText("Número da linha"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Formar linha" }));
    const codigo = (rua: number, modulo: number) => codigoLocalizacao({ rua, modulo, nivel: 1, posicao: 1 }, tela.form()).slice(0, 11);
    expect([codigo(1, 2), codigo(2, 1)].sort()).toEqual(["R03-L05-M01", "R03-L05-M02"]);
    expect([codigo(1, 1), codigo(2, 2)]).toEqual(["R01-L01-M01", "R01-L02-M01"]);
  });
});

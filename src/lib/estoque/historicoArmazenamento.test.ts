import { describe, expect, it } from "vitest";
import { criarHistoricoArmazenamento, registrarArmazenamento, desfazerArmazenamento, restauracaoAtingeOcupados, type EstadoArmazenamento } from "./historicoArmazenamento";
import { definirGalpao, moverVagaPlanta, moverModuloPlanta } from "./localizacoes";
import { adicionarLongarina, comAjusteLongarina } from "./longarinas";
import { alinharGrupo, copiarGrupo, colarGrupo, excluirGrupo, girarGrupo, distribuirGrupo, deslocarGrupo, type ObjetoPlanta } from "./selecaoMultipla";

const base: EstadoArmazenamento = {
  form: { nome: "Teste", layout: "tradicional", ruas: 1, modulos: 3, niveis: 3, posicoes: 2 },
  longarinas: [],
  medidasNovas: { fixa: { largura_cm: 120, profundidade_cm: 240 }, temporaria: { largura_cm: 120, profundidade_cm: 240 } },
};
const grupo: ObjetoPlanta[] = [1, 2, 3].map(modulo => ({ tipo: "modulo", rua: 1, modulo }));
describe("Desfazer no armazenamento", () => {
  const configuracao = moverVagaPlanta(moverVagaPlanta(base.form, 1001, 2, 3), 2001, 4, 5);
  it.each([
    ["nome", { ...configuracao, nome: "Outro" }],
    ["expansão", { ...configuracao, modulos: 4 }],
    ["dimensões", { ...configuracao, largura_modulo_cm: 350 }],
    ["layout", { ...configuracao, layout: "hibrido" as const }],
    ["galpão", definirGalpao(configuracao, 50, 80)],
    ["vaga fixa", moverVagaPlanta(configuracao, 2002, 10, 20)],
    ["vaga temporária", moverVagaPlanta(configuracao, 1002, 20, 10)],
    ["medidas da vaga", moverVagaPlanta(configuracao, 1001, 2, 3, 0, { largura_cm: 500, profundidade_cm: 600 })],
    ["exclusão", excluirGrupo(configuracao, [{ tipo: "vaga", posicao: 1001 }], []).config],
    ["mover grupo", deslocarGrupo(configuracao, grupo, 5, 10)],
    ["alinhar", alinharGrupo(configuracao, grupo, "esquerda")],
    ["distribuir", distribuirGrupo(configuracao, grupo, "horizontal")],
    ["girar", girarGrupo(configuracao, grupo, Math.PI / 4)],
    ["colar", colarGrupo(configuracao, copiarGrupo(configuracao, grupo), { vagasSalvas: [], congelar: false, dx: .5, dz: .5 }).config],
  ])("desfaz %s integralmente", (_nome, form) => {
    const h = criarHistoricoArmazenamento({ ...base, form: configuracao });
    expect(form).not.toEqual(configuracao);
    const alterado = registrarArmazenamento(h, { ...h.atual, form });
    expect(alterado.anteriores).toHaveLength(1);
    expect(desfazerArmazenamento(alterado)).toEqual(h);
  });
  it("um arraste com várias prévias é desfeito de uma vez", () => {
    let h = criarHistoricoArmazenamento(base);
    h = registrarArmazenamento(h, { ...base, form: moverModuloPlanta(base.form, 1, 1, 1, 2) });
    for (let x = 2; x <= 20; x++) h = registrarArmazenamento(h, { ...base, form: moverModuloPlanta(base.form, 1, 1, x, 2) }, true);
    expect(h.anteriores).toHaveLength(1);
    expect(desfazerArmazenamento(h).atual).toEqual(base);
  });
  it("desfaz adicionar, mover e excluir longarina sem alterar endereços", () => {
    const h = criarHistoricoArmazenamento(base);
    const local = { setor_id: "s", rua: 1, modulo: 1, nivel: 1 };
    const nova = adicionarLongarina(base.form, local, [], 60);
    if (!nova) throw new Error("Longarina de teste não criada");
    const criado = registrarArmazenamento(h, { ...base, longarinas: [nova] });
    const movido = registrarArmazenamento(criado, { ...base, longarinas: comAjusteLongarina(criado.atual.longarinas, { ...nova, altura_cm: 80 }) });
    const excluido = registrarArmazenamento(movido, { ...base, longarinas: [{ ...nova, altura_cm: 80, removida: true }] });
    expect(desfazerArmazenamento(excluido).atual.longarinas[0]).toMatchObject({ altura_cm: 80, removida: false });
    expect(desfazerArmazenamento(movido).atual.longarinas[0].altura_cm).toBe(60);
    expect(desfazerArmazenamento(criado).atual.longarinas).toEqual([]);
    expect(excluido.atual.form).toEqual(base.form);
  });
  it("desfaz medidas de criação da biblioteca", () => {
    const h = criarHistoricoArmazenamento(base);
    const alterado = registrarArmazenamento(h, { ...base, medidasNovas: { ...base.medidasNovas, fixa: { largura_cm: 400, profundidade_cm: 800 } } });
    expect(desfazerArmazenamento(alterado).atual.medidasNovas.fixa).toEqual({ largura_cm: 120, profundidade_cm: 240 });
  });
  it("permite desfazer movimento com material, mas mantém longarinas protegidas", () => {
    const antes = { ...base, form: moverModuloPlanta(base.form, 1, 1, 20, 30) };
    expect(restauracaoAtingeOcupados(antes, base, new Set(["1:1"]))).toBe(false);
    expect(restauracaoAtingeOcupados(antes, base, new Set())).toBe(false);
    const ajuste = { setor_id: "s", rua: 1, modulo: 1, nivel: 1, altura_cm: 50, removida: false };
    expect(restauracaoAtingeOcupados({ ...base, longarinas: [ajuste] }, base, new Set(["1:1"]))).toBe(true);
  });
  it("não registra operações sem alteração e não compartilha snapshots mutáveis", () => {
    const h = criarHistoricoArmazenamento(base);
    expect(registrarArmazenamento(h, structuredClone(base))).toBe(h);
    const novo = structuredClone(base); novo.form.nome = "Novo";
    const alterado = registrarArmazenamento(h, novo); novo.form.nome = "Mutado";
    expect(alterado.atual.form.nome).toBe("Novo");
    expect(desfazerArmazenamento(h)).toBe(h);
  });
});
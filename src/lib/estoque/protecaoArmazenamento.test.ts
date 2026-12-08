import { describe, expect, it } from "vitest";
import { elementosOcupados, alteracaoAtingeOcupados, elementosImoveis } from "./protecaoArmazenamento";
import { congelarPlanta, moverModuloPlanta, type ConfigSetor } from "./localizacoes";

const config: ConfigSetor = { nome: "Estoque", layout: "tradicional", ruas: 1, modulos: 2, niveis: 3, posicoes: 1, largura_modulo_cm: 250, profundidade_modulo_cm: 120 };
const local = { id: "ocupada", setor_id: "s", rua: 1, modulo: 1, nivel: 2, posicao: 1 };
describe("proteção de elementos ocupados", () => {
  it("libera deslocar e girar um porta-paletes carregado sem alterar sua estrutura", () => {
    const movido = moverModuloPlanta(config, 1, 1, 8, 9, Math.PI / 4);
    expect(alteracaoAtingeOcupados(config, movido, new Set(["1:1"]))).toBe(false);
    expect(movido.planta_modulos?.["1:1"]).toEqual({ x: 8, z: 9, angulo: Math.PI / 4 });
  });
  it("mantém vagas ocupadas imóveis mas libera porta-paletes na seleção múltipla", () => {
    expect([...elementosImoveis(config, new Set(["1:1", "chao:1001"]))]).toEqual(["chao:1001"]);
    expect([...elementosImoveis({ ...config, tipo_armazenagem: "chao" }, new Set(["1:1"]))]).toEqual(["1:1"]);
  });
  it("permite mover o porta-paletes com material em outro nível", () => {
    expect([...elementosOcupados([local], new Set(["ocupada"]))]).toEqual(["1:1"]);
    expect(alteracaoAtingeOcupados(config, { ...config, planta_modulos: { "1:1": { x: 3, z: 0, angulo: 0 } } }, new Set(["1:1"]))).toBe(false);
  });
  it("não permite modificar medidas gerais dos porta-paletes com produtos", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, largura_modulo_cm: 300 }, new Set(["1:1"]))).toBe(true);
  });
  it("não permite mudar o layout de módulos ocupados", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, layout: "escama" }, new Set(["1:1"]))).toBe(true);
  });
  it("protege uma vaga fixa com produto", () => {
    const ocupados = elementosOcupados([{ ...local, posicao: 2001, temporaria: false }], new Set(["ocupada"]));
    expect(alteracaoAtingeOcupados(config, { ...config, planta_modulos: { "chao:2001": { x: 2, z: 0, angulo: 0 } } }, ocupados)).toBe(true);
  });
  it("protege uma vaga temporária com produto", () => {
    const ocupados = elementosOcupados([{ ...local, posicao: 1001, temporaria: true }], new Set(["ocupada"]));
    expect(alteracaoAtingeOcupados(config, { ...config, planta_modulos: { "chao:1001": { x: 2, z: 0, angulo: 0 } } }, ocupados)).toBe(true);
  });
  it("bloqueia remover da planta uma vaga ocupada", () => {
    expect(alteracaoAtingeOcupados({ ...config, planta_modulos: { "chao:2001": { x: 2, z: 0, angulo: 0 } } }, config, new Set(["chao:2001"]))).toBe(true);
  });
  it("permite editar módulos vazios sem alterar o ocupado", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, planta_modulos: { "1:2": { x: 3, z: 1, angulo: 0 } } }, new Set(["1:1"]))).toBe(false);
  });
  it("libera alterações depois de retirar os produtos", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, largura_modulo_cm: 300 }, elementosOcupados([local], new Set()))).toBe(false);
  });
  it("libera aumentar ruas e módulos quando os porta-paletes existentes ficam no lugar", () => {
    expect(alteracaoAtingeOcupados(config, { ...congelarPlanta(config), ruas: 3, modulos: 4 }, new Set(["1:1"]))).toBe(false);
  });
  it("libera aumentar ruas com produto em vaga no chão ainda sem posição desenhada", () => {
    const ocupados = new Set(["1:1", "chao:1004"]);
    expect(alteracaoAtingeOcupados(config, { ...congelarPlanta(config), ruas: config.ruas + 1 }, ocupados)).toBe(true);
    expect(alteracaoAtingeOcupados(config, { ...congelarPlanta(config, [1004]), ruas: config.ruas + 1 }, ocupados)).toBe(false);
  });
  it("permite crescimento que reposicione apenas porta-paletes ocupados", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, ruas: 3 }, new Set(["1:1"]))).toBe(false);
  });
  it("bloqueia novos níveis ou divisórias com material alocado", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, niveis: 5 }, new Set(["1:1"]))).toBe(true);
  });
  it("bloqueia mudar o número de posições com produto alocado", () => {
    expect(alteracaoAtingeOcupados(config, { ...config, posicoes: 2 }, new Set(["1:1"]))).toBe(true);
  });
});
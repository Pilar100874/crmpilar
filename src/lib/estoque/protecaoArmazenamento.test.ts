import { describe, expect, it } from "vitest";
import { elementosOcupados, alteracaoAtingeOcupados } from "./protecaoArmazenamento";
import type { ConfigSetor } from "./localizacoes";

const config: ConfigSetor = { nome: "Estoque", layout: "tradicional", ruas: 1, modulos: 2, niveis: 3, posicoes: 1, largura_modulo_cm: 250, profundidade_modulo_cm: 120 };
const local = { id: "ocupada", setor_id: "s", rua: 1, modulo: 1, nivel: 2, posicao: 1 };
describe("proteção de elementos ocupados", () => {
  it("protege todo o porta-paletes mesmo quando o produto está em outro nível", () => {
    expect([...elementosOcupados([local], new Set(["ocupada"]))]).toEqual(["1:1"]);
    expect(alteracaoAtingeOcupados(config, { ...config, planta_modulos: { "1:1": { x: 3, z: 0, angulo: 0 } } }, new Set(["1:1"]))).toBe(true);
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
});
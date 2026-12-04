import { describe, expect, it } from "vitest";
import { lerSentidoCarga, volumeDoItemPedido } from "./sentidoCargaPedido";
import { orientacoesPermitidas, simularCarga } from "./planejamentoCarga";
import { analisarCargaOrcamento } from "./otimizacaoCargaOrcamento";

const rolo = { id: "rolo", nome: "Rolo", formato_geometrico: "cilindrico", diametro: 40, altura: 90, peso_unitario: 20, permite_girar_qualquer_angulo: true };
const veiculo = { id: "v", name: "Baú", plate: "AAA1234", comprimento_interno_cm: 180, largura_interna_cm: 100, altura_interna_cm: 60, capacidade_peso_kg: 1000 };

describe("sentido obrigatório no pedido", () => {
  it("preserva a orientação salva ao montar volumes e mantém rolos em pé", () => {
    const salvo = JSON.parse(JSON.stringify({ quantidade: 2, sentido_carga: "longitudinal" }));
    const volume = volumeDoItemPedido(rolo, salvo.quantidade, salvo.sentido_carga);
    expect(volume.sentidoObrigatorio).toBe("longitudinal");
    expect(orientacoesPermitidas(volume)).toEqual([{ w: 40, d: 40, h: 90, eixoCilindro: "y" }]);
  });
  it("mantém todas as unidades deitadas ao longo durante a montagem", () => {
    const volume = volumeDoItemPedido(rolo, 2, "deitado_longitudinal");
    const resultado = simularCarga(veiculo, [volume]);
    expect(resultado.posicoes).toHaveLength(2);
    expect(resultado.posicoes.map(p => p.eixoCilindro)).toEqual(["z", "z"]);
    expect(resultado.posicoes.every(p => p.sentidoObrigatorio === "deitado_longitudinal")).toBe(true);
  });
  it("não gira um item travado em pé para fazê-lo caber deitado", () => {
    const volume = volumeDoItemPedido(rolo, 2, "longitudinal");
    const resultado = simularCarga(veiculo, [volume]);
    expect(resultado.posicoes).toHaveLength(0);
    expect(resultado.pendentes[0]).toMatchObject({ quantidade: 2, motivo: "Não cabe no sentido obrigatório escolhido" });
    expect(analisarCargaOrcamento([veiculo], [volume]).melhorVeiculo?.cabeTudo).toBe(false);
  });
  it("não ignora a trava caso o cadastro proíba deitar", () => {
    const volume = volumeDoItemPedido({ ...rolo, permite_girar_qualquer_angulo: false }, 1, "deitado_transversal");
    expect(orientacoesPermitidas(volume)).toEqual([]);
    expect(simularCarga(veiculo, [volume]).posicoes).toHaveLength(0);
  });
  it("pedidos antigos sem escolha continuam automáticos", () => {
    expect(lerSentidoCarga(undefined)).toBe("livre");
    expect(volumeDoItemPedido(rolo, 2, undefined).sentidoObrigatorio).toBe("livre");
  });
});
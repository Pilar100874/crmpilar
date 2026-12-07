import { describe, it, expect } from "vitest";
import { gerarEnderecos, geometriaModulo, geometriaPosicao, codigoLocalizacao, validarSetor, medidasModulo, medidasPosicao, posicaoNoChao, crescerDimensao, expansaoSetor, congelarPlanta, medidasGalpao, definirGalpao, removerGalpao, foraDoGalpao, vagasChaoPlanta, type ConfigSetor } from "./localizacoes";
const config: ConfigSetor = {nome:"A",layout:"tradicional",ruas:2,modulos:3,niveis:2,posicoes:2};
describe("endereçamento do estoque", () => {
  it("gera Setor/Rua/Módulo/Nível/Posição sem duplicações",()=>{
    const lista=gerarEnderecos(config); expect(lista).toHaveLength(24);
    expect(lista[23]).toEqual({rua:2,modulo:3,nivel:2,posicao:2});
    expect(new Set(lista.map(l=>JSON.stringify(l))).size).toBe(24);
  });
  it("mantém módulos paralelos no tradicional",()=>expect(geometriaModulo(config,2,2).angulo).toBe(0));
  it("forma dois lados diagonais na escama de peixe",()=>{
    expect(geometriaModulo({...config,layout:"escama"},1,2).angulo).toBe(-Math.PI/4);
    expect(geometriaModulo({...config,layout:"escama"},2,2).angulo).toBe(Math.PI/4);
  });
  it("combina ruas paralelas e diagonais no híbrido",()=>{
    const c={...config,ruas:4,layout:"hibrido" as const};
    expect(geometriaModulo(c,1,1).angulo).toBe(0);
    expect(geometriaModulo(c,3,1).angulo).toBe(Math.PI/4);
  });
  it.each(["tradicional", "escama", "hibrido"] as const)("ordena fisicamente as ruas 1, 2, 3 e 4 no layout %s", (layout) => {
    const c = {...config, ruas:4, layout};
    const ruas = [3, 1, 2, 4].map(rua => ({rua, x:geometriaModulo(c, rua, 1).x}));
    expect(ruas.sort((a,b) => a.x-b.x).map(item => item.rua)).toEqual([1, 2, 3, 4]);
    for (let rua=1; rua<4; rua++) {
      const atual = Array.from({length:c.modulos}, (_,i) => geometriaModulo(c,rua,i+1).x);
      const seguinte = Array.from({length:c.modulos}, (_,i) => geometriaModulo(c,rua+1,i+1).x);
      expect(Math.max(...atual)+1.2).toBeLessThan(Math.min(...seguinte));
    }
  });
  it("distingue níveis e posições dentro do módulo",()=>{
    const a=geometriaPosicao(config,{rua:1,modulo:1,nivel:1,posicao:1});
    const b=geometriaPosicao(config,{rua:1,modulo:1,nivel:2,posicao:2});
    expect(b.y-a.y).toBe(1.25); expect(b.z-a.z).toBeCloseTo(1.2);
  });
  it("identifica vagas temporárias no chão sem misturá-las aos racks",()=>{
    const chao={rua:1,modulo:1,nivel:1,posicao:1001,temporaria:true};
    expect(codigoLocalizacao(chao)).toBe("CHÃO · T01");
    expect(codigoLocalizacao({rua:1,modulo:1,nivel:1,posicao:1})).toBe("R01 · M01 · N01 · P01");
    const rack=geometriaPosicao(config,{rua:1,modulo:1,nivel:1,posicao:1});
    const piso=geometriaPosicao(config,chao);
    expect(piso.y).toBe(.13);expect(piso.z).toBeGreaterThan(rack.z);
  });
  it("limita geração a 2000 endereços e rejeita fracionários",()=>{
    expect(validarSetor({...config,ruas:20,modulos:30,niveis:10,posicoes:10})).not.toBeNull();
    expect(validarSetor({...config,ruas:1.5})).not.toBeNull();
  });
  it("cria posições permanentes no chão sem confundi-las com vagas temporárias",()=>{
    const chao={...config,tipo_armazenagem:"chao" as const,niveis:1};
    const enderecos=gerarEnderecos(chao);
    expect(enderecos).toHaveLength(12);
    expect(enderecos.every(l=>l.nivel===1&&!l.temporaria)).toBe(true);
    expect(posicaoNoChao(chao,enderecos[0])).toBe(true);
    expect(geometriaPosicao(chao,enderecos[0]).y).toBe(0.02);
  });
  it("não permite níveis suspensos em uma área sem porta-paletes",()=>{
    expect(validarSetor({...config,tipo_armazenagem:"chao",niveis:2})).not.toBeNull();
  });
  it.each(["porta_paletes","chao"] as const)("aplica largura e profundidade cadastradas ao armazenamento %s",tipo_armazenagem=>{
    const c={...config,tipo_armazenagem,largura_modulo_cm:400,profundidade_modulo_cm:200};
    expect(medidasModulo(c).largura).toBe(4);
    expect(medidasPosicao(c,{posicao:1})).toEqual({largura:2,profundidade:2});
    expect(geometriaModulo(c,1,2).z-geometriaModulo(c,1,1).z).toBeCloseTo(4.1);
  });
  it.each([0,-1,NaN,Infinity])("bloqueia medidas inválidas: %s",largura_modulo_cm=>{
    expect(validarSetor({...config,largura_modulo_cm})).not.toBeNull();
  });
});
describe("crescer um setor salvo", () => {
  it("ignora valores menores que o atual e aceita maiores", () => {
    expect(crescerDimensao(config, "modulos", 1).modulos).toBe(3);
    expect(crescerDimensao(config, "modulos", 5).modulos).toBe(5);
  });
  it("respeita o limite de módulos por rua", () => {
    expect(crescerDimensao(config, "modulos", 999).modulos).toBe(30);
  });
  it("devolve as novas quantidades quando o setor cresce", () => {
    expect(expansaoSetor(config, { ...config, modulos: 4 })).toEqual({ ruas: 2, modulos: 4, niveis: 2, posicoes: 2 });
  });
  it("não devolve nada quando nada cresceu ou quando algo diminuiu", () => {
    expect(expansaoSetor(config, { ...config })).toBeNull();
    expect(expansaoSetor(config, { ...config, modulos: 2 })).toBeNull();
  });
  it("congelar a planta mantém a posição de cada módulo", () => {
    const congelada = congelarPlanta(config);
    const a = geometriaModulo(congelada, 2, 3), b = geometriaModulo(config, 2, 3);
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.01);
    expect(Math.abs(a.z - b.z)).toBeLessThan(0.01);
    expect(a.angulo).toBe(b.angulo);
  });
});
describe("medida do galpão", () => {
  const base = { nome: "S", layout: "tradicional" as const, ruas: 1, modulos: 2, niveis: 1, posicoes: 1 };
  it("fica indefinida até o usuário informar", () => { expect(medidasGalpao(base)).toBeNull(); });
  it("grava largura e comprimento em metros e mantém o centro ao redimensionar", () => {
    const c = definirGalpao(definirGalpao(base, 20, 40, { x: 2, z: 5 }), 30, 40);
    expect(medidasGalpao(c)).toEqual({ x: 2, z: 5, largura: 30, comprimento: 40 });
    expect(vagasChaoPlanta(c)).toEqual([]);
  });
  it("conta itens fora do contorno e some ao remover", () => {
    const c = definirGalpao(base, 10, 10, { x: 0, z: 0 });
    expect(foraDoGalpao(c, [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 0, z: -5.5 }])).toBe(2);
    expect(medidasGalpao(removerGalpao(c))).toBeNull();
  });
});

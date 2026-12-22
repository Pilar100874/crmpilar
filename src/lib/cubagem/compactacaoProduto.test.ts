import { describe, expect, it } from 'vitest';
import { simularCarga, volumeDoProduto } from './planejamentoCarga';
const bob = { id: 'bob', nome: 'Bob Interfolha 60', formato_geometrico: 'cilindrico', diametro: 80, altura: 60, peso_unitario: 300, permite_empilhamento_acima: true, permite_girar_qualquer_angulo: false };
describe('compactação da carga de um produto', () => {
  it.each([
    [300, 200, 200, 3800, 12, 160],
    [1300, 250, 300, 23000, 76, 480],
    [1200, 350, 300, 11700, 39, 160],
  ])('alinha bobinas sem espalhar as pilhas no baú %s × %s', (c, l, a, kg, qtd, extensao) => {
    const res = simularCarga({ comprimento_interno_cm: c, largura_interna_cm: l, altura_interna_cm: a, capacidade_peso_kg: kg }, [{ ...volumeDoProduto(bob), quantidade: qtd }]);
    expect(res.posicoes).toHaveLength(qtd);
    expect(Math.max(...res.posicoes.map(p => p.z + p.comprimento))).toBe(extensao);
    expect(res.peso).toBeLessThanOrEqual(kg);
    expect(res.posicoes.every(p => p.eixoCilindro === 'y')).toBe(true);
    for (const p of res.posicoes.filter(p => p.y > 0)) {
      expect(res.posicoes.some(base => base.x === p.x && base.z === p.z && base.y + base.altura === p.y)).toBe(true);
    }
  });
  it('não empilha quando o cadastro proíbe', () => {
    const res = simularCarga({ comprimento_interno_cm: 300, largura_interna_cm: 200, altura_interna_cm: 200, capacidade_peso_kg: 3800 }, [{ ...volumeDoProduto({ ...bob, permite_empilhamento_acima: false }), quantidade: 12 }]);
    expect(res.posicoes).toHaveLength(6);
    expect(res.posicoes.every(p => p.y === 0)).toBe(true);
  });
  it('não ultrapassa o peso acumulado permitido sobre cada bobina', () => {
    const res = simularCarga({ comprimento_interno_cm: 300, largura_interna_cm: 200, altura_interna_cm: 200, capacidade_peso_kg: 3800 }, [{ ...volumeDoProduto({ ...bob, peso_maximo_empilhamento_kg: 300 }), quantidade: 12 }]);
    expect(res.posicoes).toHaveLength(12);
    expect(Math.max(...res.posicoes.map(p => p.y))).toBe(60);
  });
});

import { describe, expect, it } from 'vitest';
import { simularCarga, volumeDoProduto, type PosicaoCarga } from './planejamentoCarga';
import { organizarCargaProduto } from './cargaProdutoRapida';

const bau = { comprimento_interno_cm: 1300, largura_interna_cm: 250, altura_interna_cm: 300, capacidade_peso_kg: 23000 };
const linha = (dados: Record<string, unknown>, quantidade: number) => ({
  ...volumeDoProduto({ id: 'p', nome: 'Produto', ...dados } as never),
  quantidade,
});
const caixa = { formato_geometrico: 'retangular', comprimento: 40, largura: 30, altura: 30, peso_unitario: 5, permite_empilhamento_acima: true, permite_girar_qualquer_angulo: false };
const rolo = { formato_geometrico: 'cilindrico', diametro: 20, altura: 100, peso_unitario: 2, permite_empilhamento_acima: true, permite_girar_qualquer_angulo: false };
const lugar = (p: PosicaoCarga) => [p.x, p.y, p.z, p.largura, p.comprimento, p.altura].map(n => Math.round(n * 10)).join('|');

describe('carga de um só produto para a visualização', () => {
  it('usa o motor completo, sem atalhos, até o limite direto', () => {
    const l = linha(caixa, 50);
    expect(organizarCargaProduto(bau, l)).toEqual({ posicoes: simularCarga(bau, [l]).posicoes, truncado: false });
  });

  it('repete a seção e chega à mesma organização do motor completo', () => {
    const l = linha(rolo, 120);
    const rapido = organizarCargaProduto(bau, l, 40, [40]);
    const motor = new Set(simularCarga(bau, [l]).posicoes.map(lugar));
    expect(rapido.truncado).toBe(false);
    expect(rapido.posicoes).toHaveLength(120);
    expect(rapido.posicoes.every(p => motor.has(lugar(p)))).toBe(true);
  });

  it('organiza 1.500 volumes em poucos segundos, dentro do baú, sem sobreposição e com apoio', () => {
    const inicio = Date.now();
    const { posicoes, truncado } = organizarCargaProduto(bau, linha(caixa, 1500));
    expect(Date.now() - inicio).toBeLessThan(5000);
    expect(truncado).toBe(false);
    expect(posicoes).toHaveLength(1500);
    expect(new Set(posicoes.map(p => p.id)).size).toBe(1500);
    expect(new Set(posicoes.map(lugar)).size).toBe(1500);
    for (const p of posicoes) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.largura).toBeLessThanOrEqual(250);
      expect(p.y + p.altura).toBeLessThanOrEqual(300);
      expect(p.z + p.comprimento).toBeLessThanOrEqual(1300);
    }
    const sobrepoe = (a: PosicaoCarga, b: PosicaoCarga) =>
      a.x < b.x + b.largura - 0.01 && b.x < a.x + a.largura - 0.01
      && a.y < b.y + b.altura - 0.01 && b.y < a.y + a.altura - 0.01
      && a.z < b.z + b.comprimento - 0.01 && b.z < a.z + a.comprimento - 0.01;
    let sobrepostos = 0;
    for (let i = 0; i < posicoes.length; i++) {
      for (let j = i + 1; j < posicoes.length; j++) if (sobrepoe(posicoes[i]!, posicoes[j]!)) sobrepostos++;
    }
    expect(sobrepostos).toBe(0);
    // Todo volume fora do piso tem outro logo abaixo, colocado antes dele.
    const semApoio = posicoes.filter((p, i) => p.y > 0 && !posicoes.slice(0, i).some(b => Math.abs(b.y + b.altura - p.y) < 0.01
      && b.x < p.x + p.largura && p.x < b.x + b.largura
      && b.z < p.z + p.comprimento && p.z < b.z + b.comprimento));
    expect(semApoio).toHaveLength(0);
  });

  it('respeita o limite de peso e baixa as pilhas para não passar de 55% da capacidade na metade da frente', () => {
    const { posicoes, truncado } = organizarCargaProduto({ ...bau, capacidade_peso_kg: 2500 }, linha(caixa, 1500));
    expect(truncado).toBe(false);
    expect(posicoes).toHaveLength(500);
    const pesoFrente = posicoes.reduce((s, p) => s + p.peso * Math.max(0, Math.min(p.z + p.comprimento, 650) - p.z) / p.comprimento, 0);
    expect(pesoFrente).toBeLessThanOrEqual(2500 * 0.55);
    expect(Math.max(...posicoes.map(p => p.z + p.comprimento))).toBeLessThanOrEqual(1300);
  });

  it('avisa que a cena está incompleta quando a amostra não fecha uma seção', () => {
    const { posicoes, truncado } = organizarCargaProduto(bau, linha(caixa, 1500), 10, [10]);
    expect(truncado).toBe(true);
    expect(posicoes).toHaveLength(10);
  });
});

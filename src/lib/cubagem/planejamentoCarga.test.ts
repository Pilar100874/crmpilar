import { describe, expect, it } from 'vitest';
import { simularCarga, volumeDoProduto, consolidarVolumes } from './planejamentoCarga';
const veiculo = { comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220, capacidade_peso_kg: 8000 };
const linha = { id:'1', nome:'Caixa', sku:'1', produtoIds:['p1'], quantidade:2, comprimento:120, largura:100, altura:80, peso:30, formato:'retangular' as const, tipo:'caixa' as const, destino:'' };
describe('montagem de carga', () => {
 it('usa medidas da caixa, ignorando produto individual', () => {
  const v=volumeDoProduto({id:'p',nome:'Item',comprimento:999,largura:999,altura:999,tipo_agrupamento:'caixa',quantidade_por_agrupamento:12,embalagem_comprimento:120,embalagem_largura:100,embalagem_altura:80,embalagem_peso:30});
  expect([v.comprimento,v.largura,v.altura,v.peso]).toEqual([120,100,80,30]);
 });
 it('consolida vários itens num único palete sem somar suas dimensões', () => {
  const v=consolidarVolumes([linha,{...linha,id:'2',produtoIds:['p2']}],{nome:'Palete',tipo:'palete',comprimento:120,largura:100,altura:150,peso:100});
  expect(v.produtoIds).toEqual(['p1','p2']);expect(v.quantidade).toBe(1);expect(v.altura).toBe(150);
 });
 it('aloca volumes sem sobreposição e sem flutuar', () => {
  const r=simularCarga(veiculo,[{...linha,quantidade:12}]);expect(r.posicoes.length).toBe(12);
  for (const p of r.posicoes) {expect(p.y).toBe(0);expect(p.x+p.largura).toBeLessThanOrEqual(240);expect(p.z+p.comprimento).toBeLessThanOrEqual(600);}
  for (const [i,a] of r.posicoes.entries()) for(const b of r.posicoes.slice(i+1)) expect(a.x+a.largura<=b.x||b.x+b.largura<=a.x||a.z+a.comprimento<=b.z||b.z+b.comprimento<=a.z).toBe(true);
 });
 it('rejeita volumes maiores que o veículo', () => {const r=simularCarga(veiculo,[{...linha,altura:221}]);expect(r.posicoes).toHaveLength(0);expect(r.pendentes[0].quantidade).toBe(2);});
 it('respeita capacidade útil e PBT menos tara', () => {const r=simularCarga({...veiculo,capacidade_peso_kg:100,tara_kg:1000,peso_bruto_maximo_kg:1040},[linha]);expect(r.peso).toBe(30);expect(r.capacidade).toBe(40);expect(r.pendentes[0].motivo).toBe('Limite de peso atingido');});
 it('informa falta de espaço sem empilhar sem resistência conhecida', () => {const r=simularCarga(veiculo,[{...linha,quantidade:13}]);expect(r.posicoes).toHaveLength(12);expect(r.pendentes[0].motivo).toBe('Sem espaço livre no piso');});
 it('exige peso e medidas para simular', () => {expect(()=>simularCarga(veiculo,[{...linha,peso:0}])).toThrow('Informe medidas e peso');});
 it('representa cilindros com envelope conservador', () => {const v=volumeDoProduto({id:'p',nome:'Tambor',formato_geometrico:'cilindrico',diametro:60,altura:100,peso_unitario:40});expect([v.comprimento,v.largura,v.altura]).toEqual([60,60,100]);});
});

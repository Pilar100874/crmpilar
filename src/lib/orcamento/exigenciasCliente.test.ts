import { describe, expect, it } from 'vitest';
import { descreverRegra, exigenciaDoCliente, faltasDoModelo, lerModeloEtiqueta, linhasDoModelo, type RegraEnvio } from './exigenciasCliente';

const regra = (p: Partial<RegraEnvio>): RegraEnvio => ({ empresa_id: 'e', produto_id: 'p', forma: 'palete', por_camada: null, camadas: null, quantidade_por_caixa: null, codigo_no_cliente: null, orientacao: null, ...p });

describe('exigências do cliente por produto', () => {
  it('descreve o padrão de empilhamento em paletes e em caixas', () => {
    expect(descreverRegra(regra({ por_camada: 5, camadas: 8 }))).toBe('Em paletes · 5 por camada × 8 camadas (40 unidades por palete)');
    expect(descreverRegra(regra({ forma: 'caixa', quantidade_por_caixa: 12, por_camada: 5, camadas: 4, orientacao: 'Não tombar' }))).toBe('Em caixas · 12 por caixa · 5 por camada × 4 camadas (20 caixas por palete) · Não tombar');
    expect(descreverRegra(regra({ forma: 'caixa' }))).toBe('Em caixas');
  });
  it('junta a exigência de palete do pedido com a regra do produto e fica vazia sem exigência', () => {
    expect(exigenciaDoCliente('pbr', regra({ forma: 'caixa', quantidade_por_caixa: 10 }))).toBe('Recebe somente em paletes PBR · Em caixas · 10 por caixa');
    expect(exigenciaDoCliente('sem_exigencia', null)).toBeNull();
    expect(exigenciaDoCliente(null, regra({}))).toBe('Em paletes');
  });
});

describe('modelo da etiqueta de despacho do cliente', () => {
  const cliente = { modelo: lerModeloEtiqueta({ campos: ['ordem_compra', 'cnpj', 'codigo_cliente', 'invalido'], texto: ' Entregar na doca 3 ' }), cnpj: '12.345.678/0001-90', endereco: 'Rua A, 10', codigos: { p1: 'CLI-1', p2: 'CLI-2' }, produtos: ['p1', 'p2', 'p3'] };
  it('ignora informações desconhecidas e imprime só o que o cliente marcou', () => {
    expect(cliente.modelo).toEqual({ campos: ['ordem_compra', 'cnpj', 'codigo_cliente'], texto: 'Entregar na doca 3' });
    expect(linhasDoModelo(cliente)).toEqual(['CNPJ 12.345.678/0001-90', 'CÓD. NO CLIENTE CLI-1, CLI-2', 'Entregar na doca 3']);
    expect(linhasDoModelo(cliente, ['p2'])).toEqual(['CNPJ 12.345.678/0001-90', 'CÓD. NO CLIENTE CLI-2', 'Entregar na doca 3']);
  });
  it('aponta o que o modelo exige e ainda falta', () => {
    expect(faltasDoModelo(cliente, { ordemCompra: ' ', nfe: '' })).toEqual(['Ordem de compra', 'Código do produto no cliente']);
    expect(faltasDoModelo({ ...cliente, produtos: ['p1'] }, { ordemCompra: 'OC 9' })).toEqual([]);
  });
});

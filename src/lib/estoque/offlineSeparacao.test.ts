import { describe, expect, it } from 'vitest';
import { bloqueioPorBaixa, itensParaOffline, pedidosAguardandoBaixa, problemasDaColeta, sincronizarPendentes, validarPendente, type ItemOffline, type PreparacaoOffline } from './offlineSeparacao';
import { chaveVaga } from './picking';
import { contextoSemWorker } from './offlineApp';
const item: ItemOffline = { pedidoId: 'pedido', produtoId: 'produto', nome: 'Bobina', unidade: 'KG', origem: 'origem', endereco: 'A01', vaga: 'vaga', destino: 'S01', quantidade: 10, saldo: 10, pedida: 20, coletada: 0, exigeLeitura: true, codigos: ['789'] };
const pendente = { ...item, id: 'id-fixo', codigo: '789', criadaEm: '2026-12-21' };
const preparacao: PreparacaoOffline = { authId: 'auth', usuarioId: 'user', estabelecimentoId: 'est', preparadaEm: '2026-12-21', pedidos: [], itens: [item], pendentes: [pendente] };
describe('coletas offline', () => {
  it('prepara a vaga e o saldo reais usando a mesma chave do planejamento', () => {
    const preparado = itensParaOffline({ pedidos: [{ id: 'pedido', rotulo: 'Pedido', itens: [{ produtoId: 'produto', nome: 'Bobina', codigo: '789', unidade: 'KG', quantidade: 20, exigeLeitura: true, codigos: ['789'] }] }], coletas: [{ pedidoId: 'pedido', produtoId: 'produto', quantidade: 2 }], estoque: [{ produtoId: 'produto', localizacaoId: 'origem', quantidade: 10, setorId: 'dep', setor: 'SL', codigo: 'A01', x: 0, z: 0 }], vagas: [{ id: 'vaga', setorId: 'dep', setor: 'SL', codigo: 'S01', livre: true, x: 0, z: 0 }], obstaculos: {} }, [{ localizacaoId: 'origem', setorId: 'dep', setor: 'SL', codigo: 'A01', x: 0, z: 0, linhas: [{ pedidoId: 'pedido', produtoId: 'produto', quantidade: 10 }] }], { [chaveVaga('pedido', 'dep')]: 'vaga' });
    expect(preparado).toHaveLength(1); expect(preparado[0]).toMatchObject({ vaga: 'vaga', origem: 'origem', pedida: 20, coletada: 2, saldo: 10, exigeLeitura: true });
  });
  it('exige o código correto e permite quantidade parcial sem confirmar o pedido', () => {
    expect(validarPendente(item, 4, '', [])).toBe('Leia o código correto deste produto.');
    expect(validarPendente(item, 4, 'errado', [])).toBe('Leia o código correto deste produto.');
    expect(validarPendente(item, 4, '789', [])).toBeNull();
  });
  it('não reutiliza o saldo preparado nem repete um item pendente', () => {
    expect(validarPendente(item, 11, '789', [])).toBe('A quantidade supera o saldo preparado. Reconecte para conferir.');
    expect(validarPendente(item, 1, '789', [pendente])).toBe('Este item já tem uma coleta pendente. Sincronize antes de pegar mais.');
    expect(validarPendente({ ...item, pedidoId: 'outro' }, 1, '789', [pendente])).toBe('A quantidade supera o saldo preparado. Reconecte para conferir.');
  });
  it('retém conflitos e para a fila, sem declarar confirmação', async () => {
    let envios = 0;
    const resultado = await sincronizarPendentes({ ...preparacao, pendentes: [pendente, { ...pendente, id: 'segundo' }] }, async () => { envios++; throw new Error('Item reservado'); }, async () => {});
    expect(envios).toBe(1); expect(resultado.pendentes).toHaveLength(2); expect(resultado.pendentes[0].erro).toBe('Item reservado');
  });
  it('repete o mesmo identificador após falha de rede e só remove após confirmar', async () => {
    const primeiro = await sincronizarPendentes(preparacao, async () => { throw new Error('Rede'); }, async () => {});
    let enviado = '';
    const resultado = await sincronizarPendentes(primeiro, async p => { enviado = p.id; }, async () => {});
    expect(enviado).toBe('id-fixo'); expect(resultado.pendentes).toEqual([]); expect(resultado.itens).toEqual([]);
  });
  it('pedido todo separado exige baixa e bloqueia os demais pedidos', () => {
    const outro = { ...item, pedidoId: 'outro', produtoId: 'p2' };
    const segundo = { ...item, produtoId: 'p3' };
    const parcial = { ...preparacao, itens: [item, segundo, outro] };
    expect(pedidosAguardandoBaixa(parcial)).toEqual([]);
    expect(bloqueioPorBaixa(outro, parcial)).toBeNull();
    const completa = { ...preparacao, itens: [item, outro] };
    expect(pedidosAguardandoBaixa(completa)).toEqual(['pedido']);
    expect(bloqueioPorBaixa(outro, completa)).toContain('Conecte-se à rede e dê baixa');
  });
  it('lista os riscos antes de guardar, incluindo quantidade menor e último item do pedido', () => {
    const vazio = { ...preparacao, pendentes: [] };
    const riscos = problemasDaColeta(item, 4, vazio, false);
    expect(riscos.some(t => t.includes('outro operador'))).toBe(true);
    expect(riscos.some(t => t.includes('4 de 10'))).toBe(true);
    expect(riscos.some(t => t.includes('último item'))).toBe(true);
    expect(problemasDaColeta(item, 10, { ...vazio, itens: [item, { ...item, produtoId: 'p3' }] }, false).some(t => t.includes('último item'))).toBe(false);
  });
  it('não registra cache na prévia e preserva o domínio publicado', () => {
    expect(contextoSemWorker(new URL('https://id-preview--abc.lovable.app'), true, false)).toBe(true);
    expect(contextoSemWorker(new URL('https://crm.pilar.com.br?sw=off'), true, false)).toBe(true);
    expect(contextoSemWorker(new URL('https://crm.pilar.com.br'), true, false)).toBe(false);
  });
});
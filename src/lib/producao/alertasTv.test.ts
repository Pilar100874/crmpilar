import { describe, expect, it } from 'vitest';
import { alertasTv } from './alertasTv';
import { CONFIG_PADRAO, type DadosProducao, type OrdemProducao } from './dadosProducao';
import type { OrdemPlanejada } from './planejamento';

const ordem = { id: 'o1', numero: 1, orcamento_id: 'p1' } as OrdemProducao;
const dados = { config: CONFIG_PADRAO, ordens: [ordem], pedidos: [{ id: 'p1', data_entrega_cliente: '2026-12-24', cliente: 'Cliente' }], materias: [{ id: 'papel', nome: 'Papel' }], requisicoes: [] } as unknown as DadosProducao;
const plano: OrdemPlanejada = { id: 'o1', numero: 1, produtoId: 'saco', dataNecessaria: '2026-12-24', inicio: null, fim: null, atrasoDias: 0, bloqueio: 'sem_materia', etapas: [], materiais: [{ grupoId: 'g', grupo: 'Papel', produtoId: 'papel', quantidade: 10, unidade: 'kg', disponivelEm: null }], remanejada: false };

describe('avisos práticos do Modo TV', () => {
  it('mantém entrega programada visível mesmo sem previsão e sem etapas', () => {
    expect(alertasTv(dados, [plano], '2026-12-21')[0]).toMatchObject({ entrega: '2026-12-24', previsao: null });
  });
  it('mostra falta de matéria-prima e ausência de solicitação', () => {
    expect(alertasTv(dados, [plano], '2026-12-21')[0].impedimentos).toEqual(['Papel: falta saldo para esta ordem; sem previsão de chegada.', 'Papel: solicitar e conferir no local antes de iniciar.']);
  });
  it('informa recebimento futuro sem tratá-lo como disponível hoje', () => {
    const p = { ...plano, materiais: [{ ...plano.materiais[0], disponivelEm: '2026-12-23' }] };
    expect(alertasTv(dados, [p], '2026-12-21')[0].impedimentos[0]).toContain('chegada prevista em 23/12/2026');
  });
  it('não confunde material entregue com conferido', () => {
    const d = { ...dados, requisicoes: [{ ordem_id: 'o1', produto_id: 'papel', status: 'entregue' }] as DadosProducao['requisicoes'] };
    expect(alertasTv(d, [{ ...plano, materiais: [{ ...plano.materiais[0], disponivelEm: '2026-12-21' }] }], '2026-12-21')[0].impedimentos).toEqual(['Papel: no local, falta conferir.']);
  });
  it('mantém pendências se uma das requisições ainda não foi conferida', () => {
    const d = { ...dados, requisicoes: [{ ordem_id: 'o1', produto_id: 'papel', status: 'conferida' }, { ordem_id: 'o1', produto_id: 'papel', status: 'solicitada' }] as DadosProducao['requisicoes'] };
    expect(alertasTv(d, [plano], '2026-12-21')[0].impedimentos.join(' ')).toContain('falta entregar e conferir');
  });
  it('apresenta falta de ficha ou máquina mesmo sem materiais nem etapas', () => {
    expect(alertasTv(dados, [{ ...plano, bloqueio: 'sem_ficha', materiais: [] }], '2026-12-21')[0].impedimentos[0]).toContain('Sem ficha');
    expect(alertasTv(dados, [{ ...plano, bloqueio: 'sem_maquina', materiais: [] }], '2026-12-21')[0].impedimentos[0]).toContain('Sem máquina');
  });
});
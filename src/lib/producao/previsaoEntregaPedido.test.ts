import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, type DadosProducao } from './dadosProducao';
import { avaliarEntregaOrcamento } from './previsaoEntregaPedido';

const HOJE = '2026-01-05'; // segunda-feira

function base(extra: Partial<DadosProducao> = {}): DadosProducao {
  return {
    config: { ...CONFIG_PADRAO, margem_entrega_dias: 2 },
    maquinas: [{ id: 'M1', nome: 'M1', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' }],
    habilitados: [], operadores: [], unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [], pedidos: [], pedidosAbertos: [], saldosAcabados: [],
    produzidos: [{
      id: 'A', nome: 'Produto A', codigo: null, unidade: 'un',
      ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e1', nome: 'Corte', opcoes: [{ id: 'o1', maquina_id: 'M1', capacidade_minuto: 1, setup_minutos: 0 }] }] },
    }],
    ordens: [],
    ...extra,
  };
}

describe('alerta de entrega do PCP no orçamento/pedido', () => {
  it('soma a margem configurada ao término provável da produção e alerta quando a data pedida fica antes', () => {
    // 540 min de turno (07:00-17:00 com 60 min intervalo): 1080 un = 2 dias (termina em 2026-01-06)
    const d = base({ config: { ...CONFIG_PADRAO, margem_entrega_dias: 2 } });
    const comRisco = avaliarEntregaOrcamento(d, HOJE, [{ produtoId: 'A', quantidade: 1080 }], '2026-01-07');
    expect(comRisco).toMatchObject({ precisaProduzir: true, risco: true, bloqueado: false, terminoProducao: '2026-01-06', dataSugerida: '2026-01-08', margemDias: 2, atrasoDias: 1 });

    const noPrazo = avaliarEntregaOrcamento(d, HOJE, [{ produtoId: 'A', quantidade: 1080 }], '2026-01-08');
    expect(noPrazo).toMatchObject({ precisaProduzir: true, risco: false, terminoProducao: '2026-01-06', dataSugerida: '2026-01-08', atrasoDias: 0 });
  });

  it('respeita margem de 1 dia e contagem por dias de trabalho da produção', () => {
    // 5 dias de produção (seg 05 a sex 09): termina sexta 2026-01-09; +1 dia de trabalho = segunda 2026-01-12
    const d = base({ config: { ...CONFIG_PADRAO, margem_entrega_dias: 1, prazo_dias_trabalho: true } });
    const r = avaliarEntregaOrcamento(d, HOJE, [{ produtoId: 'A', quantidade: 2700 }], '2026-01-10');
    expect(r).toMatchObject({ precisaProduzir: true, risco: true, terminoProducao: '2026-01-09', dataSugerida: '2026-01-12', margemDias: 1 });
  });

  it('não alerta quando o estoque disponível já cobre os itens produzidos do pedido', () => {
    const d = base({ saldosAcabados: [{ produtoId: 'A', saldo: 1500 }] });
    const r = avaliarEntregaOrcamento(d, HOJE, [{ produtoId: 'A', quantidade: 1000 }], '2026-01-05');
    expect(r).toMatchObject({ precisaProduzir: false, risco: false, dataSugerida: null });
  });

  it('alerta quando há bloqueio de produção por falta de ficha', () => {
    const d = base({ produzidos: [{ id: 'A', nome: 'Produto A', codigo: null, unidade: 'un', ficha_producao: null }] });
    const r = avaliarEntregaOrcamento(d, HOJE, [{ produtoId: 'A', quantidade: 100 }], '2026-01-20');
    expect(r).toMatchObject({ precisaProduzir: true, risco: true, bloqueado: true, dataSugerida: null });
    expect(r?.motivos).toContain('produto sem ficha de produção');
  });
});
import { describe, expect, it } from 'vitest';
import { CONFIG_PADRAO, montarEntrada, type DadosProducao } from './dadosProducao';
import { dadosDoInicio, mudancasDoInicio, substitutosLivres } from './inicioRotina';
import { planejar } from './planejamento';

const hoje = '2026-01-05';
const info = { faltas: ['ana'], substitutos: {}, paradas: [] };
export function dadosInicioTeste(): DadosProducao {
  return {
    config: { ...CONFIG_PADRAO, hora_inicio: '08:00', hora_fim: '17:00', piloto_automatico: true },
    maquinas: ['m1', 'm2'].map(id => ({ id, nome: id, setor_id: id === 'm1' ? 's1' : 's2', em_manutencao: false, unidade_id: null, limpeza_minutos: 0, limpeza_quando: 'fim_ordem' })),
    habilitados: [{ maquina_id: 'm1', usuario_id: 'ana' }, { maquina_id: 'm1', usuario_id: 'bia' }, { maquina_id: 'm2', usuario_id: 'caio' }],
    operadores: ['ana', 'bia', 'caio', 'duda'].map(id => ({ id, nome: id })),
    unidades: [], materias: [], compras: [], paradas: [], faltas: [], horasExtras: [], requisicoes: [], saldosUnidade: [], pedidos: [],
    produzidos: [{ id: 'p', nome: 'Papel', codigo: null, unidade: 'un', ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Rodar', opcoes: [{ id: 'op', maquina_id: 'm1', capacidade_minuto: 1, operadores_necessarios: 1 }] }] } }],
    ordens: [{ id: 'o1', numero: 1, produto_id: 'p', quantidade: 120, quantidade_produzida: 0, quantidade_perda: 0, data_prevista: hoje, data_necessaria: hoje, status: 'aberta', orcamento_id: null, motivo: 'uso_interno', motivo_detalhe: null, unidade_id: null, reposicao_unidade_id: null, sequencia: 1, maquina_id: null, observacoes: null }],
  };
}
describe('abertura da rotina do dia', () => {
  it('oferece a pessoa livre e habilitada, sem oferecer ausentes ou pessoas de outra máquina/setor', () => {
    expect(substitutosLivres(dadosInicioTeste(), hoje, hoje, 'm1', info).map(p => p.id)).toEqual(['bia']);
  });
  it('não retira pessoas já colocadas em outro serviço nem oferece duas vezes o mesmo substituto', () => {
    const d = dadosInicioTeste();
    d.escala = [{ id: 'escala', data: hoje, maquina_id: 'm2', funcionario_id: 'bia', papel: 'operador' }];
    expect(substitutosLivres(d, hoje, hoje, 'm1', info)).toEqual([]);
    expect(substitutosLivres(dadosInicioTeste(), hoje, hoje, 'm1', { ...info, substitutos: { m2: 'bia' } })).toEqual([]);
  });
  it('não oferece pessoa com falta futura no dia escolhido ou máquina sem setor', () => {
    const d = dadosInicioTeste(); d.faltas = [{ id: 'f', funcionario_id: 'bia', data: hoje, motivo: 'Férias' }];
    expect(substitutosLivres(d, hoje, hoje, 'm1', info)).toEqual([]);
    d.maquinas[0].setor_id = null;
    expect(substitutosLivres(d, hoje, hoje, 'm1', info)).toEqual([]);
  });
  it('simula sem alterar registros, sem repetir falta ou parada já informadas', () => {
    const d = dadosInicioTeste(), original = JSON.stringify(d);
    const s = dadosDoInicio(d, hoje, { ...info, substitutos: { m1: 'bia' }, paradas: ['m1'] });
    expect(JSON.stringify(d)).toBe(original);
    const repetido = dadosDoInicio(s, hoje, { ...info, substitutos: { m1: 'bia' }, paradas: ['m1'] });
    expect(repetido.faltas).toHaveLength(1); expect(repetido.paradas).toHaveLength(1); expect(repetido.escala).toHaveLength(1);
  });
  it('avisa quando uma nova parada deixa uma ordem sem previsão, mesmo sem número de dias calculável', () => {
    const d = dadosInicioTeste();
    const antes = planejar(montarEntrada(d, hoje)), depois = planejar(montarEntrada(dadosDoInicio(d, hoje, { faltas: [], substitutos: {}, paradas: ['m1'] }), hoje));
    expect(mudancasDoInicio(antes, depois, [], []).ordens).toEqual([expect.objectContaining({ numero: 1, antes: hoje, depois: null, bloqueio: true })]);
  });
  it('avisa alteração de equipe e horário mesmo sem mudança da data de conclusão', () => {
    const plano = planejar(montarEntrada(dadosInicioTeste(), hoje));
    expect(mudancasDoInicio(plano, plano, [{ equipe: ['ana'], inicio: '08:00' }], [{ equipe: ['bia'], inicio: '08:30' }])).toEqual({ ordens: [], equipeMudou: true });
  });
  it('ao voltar atrás, a simulação tira a falta do dia e a parada atual, sem mexer em outras datas', () => {
    const d = dadosInicioTeste();
    d.faltas = [{ id: 'f1', funcionario_id: 'ana', data: hoje, motivo: null }, { id: 'f2', funcionario_id: 'ana', data: '2026-01-06', motivo: null }];
    d.paradas = [{ id: 'p1', maquina_id: 'm1', inicio: `${hoje}T07:00:00`, previsao_retorno: null, motivo: 'manutencao', descricao: null }];
    const s = dadosDoInicio(d, hoje, { faltas: [], substitutos: {}, paradas: [], desfazerFaltas: ['ana'], desfazerParadas: ['m1'] });
    expect(s.faltas.map(f => f.id)).toEqual(['f2']); expect(s.paradas).toEqual([]);
    expect(d.faltas).toHaveLength(2); expect(d.paradas).toHaveLength(1);
  });
});
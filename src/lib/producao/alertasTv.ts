import { entregaProgramada, type DadosProducao } from './dadosProducao';
import type { OrdemPlanejada } from './planejamento';

/** Read-only operational notices; never authorize a start or change the saved queue. */
export function alertasTv(dados: DadosProducao, plano: OrdemPlanejada[], hoje: string) {
  return plano.map(p => {
    const ordem = dados.ordens.find(o => o.id === p.id)!;
    const entrega = entregaProgramada(dados, ordem);
    const impedimentos: string[] = [];
    if (p.bloqueio === 'sem_ficha') impedimentos.push('Sem ficha de produção válida: completar etapas e capacidades.');
    if (p.bloqueio === 'sem_maquina') impedimentos.push('Sem máquina disponível para executar as etapas: conferir máquinas e operadores.');
    for (const m of p.materiais) {
      const nome = dados.materias.find(x => x.id === m.produtoId)?.nome ?? 'Matéria-prima';
      const requisicoes = dados.requisicoes.filter(r => r.ordem_id === p.id && r.produto_id === m.produtoId && r.status !== 'cancelada');
      if (!m.disponivelEm || m.disponivelEm > hoje) {
        impedimentos.push(`${nome}: falta saldo para esta ordem${m.disponivelEm ? `; chegada prevista em ${m.disponivelEm.split('-').reverse().join('/')}` : '; sem previsão de chegada'}.`);
      }
      if (!requisicoes.length) impedimentos.push(`${nome}: solicitar e conferir no local antes de iniciar.`);
      else if (requisicoes.some(r => r.status !== 'conferida')) impedimentos.push(`${nome}: ${requisicoes.some(r => r.status === 'entregue') ? 'no local, falta conferir' : 'solicitada, falta entregar e conferir'}.`);
    }
    if (p.bloqueio === 'sem_materia' && !impedimentos.length) impedimentos.push('Falta matéria-prima: conferir saldo e previsão de recebimento.');
    return { ordem, entrega, previsao: p.fim, atrasoDias: p.atrasoDias, remanejada: p.remanejada, impedimentos };
  });
}
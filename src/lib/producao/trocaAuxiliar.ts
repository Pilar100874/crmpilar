import type { DadosProducao } from './dadosProducao';
import type { ItemAgenda } from './agendaProducao';
import type { OcupacaoPessoaDia } from './tempoLivreRotina';
import { pessoasParaApoio } from './rotinaDoDia';
import { limitesDoTurno, montarLinhaDoTempo, partesAtividade } from './agendaVisualTempoLivre';

/** Manual support is assigned to the machine for the whole selected day. */
export function candidatosTrocaAuxiliar(dados: DadosProducao, pessoas: OcupacaoPessoaDia[], item: ItemAgenda, dia: string, anterior: string) {
  const unidade = dados.maquinas.find(m => m.id === item.maquinaId)?.unidade_id;
  const ausentes = new Set(dados.faltas.filter(f => f.data === dia).map(f => f.funcionario_id));
  const itens = [...new Set(pessoas.flatMap(p => p.itensProducao.map(x => x.item)))].filter(i => i.maquinaId === item.maquinaId);
  if (!itens.includes(item)) itens.push(item);
  const limites = limitesDoTurno(dados.config);
  return pessoasParaApoio(dados).filter(p => {
    if (p.id === anterior || ausentes.has(p.id) || (unidade && p.unidade_id !== unidade)) return false;
    if ((dados.escala ?? []).some(e => e.data === dia && e.funcionario_id === p.id)) return false;
    const ocupacao = pessoas.find(x => x.id === p.id);
    if (!ocupacao) return true;
    const blocos = montarLinhaDoTempo(ocupacao, dados.config, id => id).blocos.filter(b => b.tipo !== 'intervalo');
    return !blocos.some(b => {
      if (b.tipo === 'producao' && b.maquinaId === item.maquinaId && b.papel === 'auxiliar') return false;
      const partes = b.atividade ? partesAtividade(b.inicio, b.atividade.minutos, limites) : [b];
      return partes.some(parte => itens.some(i => parte.inicio < (Number(i.fim.slice(0, 2)) * 60 + Number(i.fim.slice(3))) && (Number(i.inicio.slice(0, 2)) * 60 + Number(i.inicio.slice(3))) < parte.fim));
    });
  });
}
import type { DadosProducao } from './dadosProducao';
import type { ItemAgenda } from './agendaProducao';
import type { OcupacaoPessoaDia } from './tempoLivreRotina';
import { pessoasParaApoio } from './rotinaDoDia';
import { limitesDoTurno, montarLinhaDoTempo, partesAtividade } from './agendaVisualTempoLivre';
import { PESO_CONHECIMENTO } from './planejamento';

/** Only active machine-qualified operators may replace a colleague; protect their other machines too. */
export function candidatosTrocaOperador(dados: DadosProducao, pessoas: OcupacaoPessoaDia[], item: ItemAgenda, dia: string, anterior: string) {
  const unidade = dados.maquinas.find(m => m.id === item.maquinaId)?.unidade_id;
  const vinculos = dados.habilitados.filter(h => h.maquina_id === item.maquinaId);
  const base = dados.operadores.filter(p => vinculos.some(h => h.usuario_id === p.id) && !item.equipe?.includes(p.id))
    .map(p => ({ ...p, unidade_id: dados.funcionarios?.find(f => f.id === p.id)?.unidade_id ?? unidade ?? null, setor_produtivo: true, operador_maquina: true }));
  const candidatos = candidatosTrocaAuxiliar({ ...dados, funcionarios: base }, pessoas, item, dia, anterior);
  return candidatos.filter(p => !pessoas.find(x => x.id === p.id)?.itensProducao.some(x => x.item.maquinaId !== item.maquinaId))
    .sort((a, b) => (PESO_CONHECIMENTO[vinculos.find(h => h.usuario_id === b.id)?.grau_conhecimento ?? ''] ?? 0)
      - (PESO_CONHECIMENTO[vinculos.find(h => h.usuario_id === a.id)?.grau_conhecimento ?? ''] ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** One atomic upsert by row ID replaces a manual placement and pins the remaining team, without deleting rows. */
export function registrosTrocaOperador(dados: DadosProducao, item: ItemAgenda, dia: string, estabelecimentoId: string, anterior: string, novo: string, gerarId: () => string) {
  return [...new Set((item.equipe ?? []).map(id => id === anterior ? novo : id))].map(id => {
    const original = id === novo ? anterior : id;
    const escala = dados.escala?.find(e => e.data === dia && e.maquina_id === item.maquinaId && e.funcionario_id === original && e.papel === 'operador');
    return { id: escala?.id ?? gerarId(), estabelecimento_id: estabelecimentoId, data: dia, maquina_id: item.maquinaId, funcionario_id: id, papel: 'operador' as const };
  });
}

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
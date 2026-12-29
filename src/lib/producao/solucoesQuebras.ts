import type { AlertaPlano, OrdemPlanejada } from './planejamento';

export interface SolucaoQuebra { titulo: string; orientacao: string; destino?: 'horas' | 'rotina'; acao?: string }

/** Recommendations, not proven recovery or automatic changes to the saved plan. */
export function solucoesDaQuebra(alerta: AlertaPlano, ordem?: OrdemPlanejada, entregaTravada = false): SolucaoQuebra[] {
  switch (alerta.tipo) {
    case 'funcionario': return [
      { titulo: 'Reforçar a equipe', orientacao: 'Remaneje um operador habilitado que esteja disponível; se não houver, considere funcionário temporário habilitado. Confira unidade, faltas e conflitos de horário antes de colocá-lo na máquina.', destino: 'rotina', acao: 'Ajustar equipe' },
      { titulo: 'Avaliar horas extras', orientacao: 'Simule em um dia com equipe habilitada e máquina disponível. Mais horas não resolvem um turno sem operador.', destino: 'horas', acao: 'Simular horas extras' },
    ];
    case 'maquina_parada': return ordem && !ordem.bloqueio && ordem.remanejada ? [
      { titulo: 'Remanejamento já previsto', orientacao: 'O planejamento já usa outra máquina. Confira a equipe e os prazos dessa alternativa na rotina do dia.', destino: 'rotina', acao: 'Conferir rotina' },
    ] : [
      { titulo: 'Liberar capacidade', orientacao: 'Informe a previsão real de retorno da manutenção ou verifique uma máquina alternativa compatível com a ficha e com equipe habilitada.', destino: 'rotina', acao: 'Rever parada e equipe' },
      { titulo: 'Produzir o que está liberado', orientacao: 'Avalie uma sequência com itens que tenham máquina e material disponíveis, sem passar à frente de entregas travadas. Horas extras só ajudam após liberar a máquina.' },
    ];
    case 'atraso': return [
      { titulo: 'Simular recuperação do prazo', orientacao: 'Compare horas extras na máquina e nos dias disponíveis: veja se a previsão melhora e confira o custo antes de confirmar.', destino: 'horas', acao: 'Simular horas extras' },
      { titulo: 'Rever sequência e capacidade', orientacao: entregaTravada ? 'Este pedido tem entrega programada: não sugere ultrapassar sua posição travada. Priorize reforço de equipe e capacidade; qualquer liberação depende da permissão e da análise de impacto.' : 'Avalie agrupar produtos ou matérias-primas semelhantes para reduzir preparação, ou mudar a sequência onde for permitido. Compare o impacto nos demais prazos e preserve as entregas travadas.' },
      { titulo: 'Conferir equipe e alternativa', orientacao: 'Verifique operador disponível, apoio temporário habilitado e outra máquina prevista na ficha. Se a capacidade continuar insuficiente, negocie o prazo com o responsável pelo pedido.', destino: 'rotina', acao: 'Conferir capacidade' },
    ];
    case 'sem_ficha': return [
      { titulo: 'Completar a ficha de produção', orientacao: 'No cadastro do produto, revise etapas, matérias-primas, rendimento, máquinas compatíveis e equipe necessária. Sem uma ficha válida não há previsão confiável; horas extras e troca de sequência não resolvem esse bloqueio.' },
    ];
    case 'materia_prima': return [
      { titulo: alerta.ate ? 'Antecipar o recebimento' : 'Providenciar matéria-prima', orientacao: alerta.ate ? 'Negocie antecipar a compra ou avalie um substituto já permitido na ficha. Confirme a disponibilidade antes de contar com a recuperação do prazo.' : 'Providencie compra com prazo de entrega ou avalie substituto permitido na ficha. Mais funcionários ou horas extras não resolvem a falta de material.' },
    ];
  }
}
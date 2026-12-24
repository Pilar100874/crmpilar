import { Link } from 'react-router-dom';
import { Boxes, ClipboardList } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dataBr, qtd } from '@/lib/estoque/contexto';
import type { DadosProducao } from '@/lib/producao/dadosProducao';
import { linhasDaAgenda } from '@/lib/producao/linhasAgenda';
import type { Plano } from '@/lib/producao/planejamento';
import { cn } from '@/lib/utils';
import { Chip, duracao, nomesDe, Titulo, Vazio } from './comum';

export function PedidosAgendaProducao({ dados, plano }: { dados: DadosProducao; plano: Plano }) {
  const nomes = nomesDe(dados), linhas = linhasDaAgenda(dados, plano);
  const necessidades = linhas.filter(l => l.necessidade != null).length;
  return <section className="min-w-0 space-y-3" aria-label="Pedidos e reposições" data-testid="agenda-pedidos">
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <Titulo lado={<Chip>{linhas.length} item(ns) · {necessidades} aguardando aprovação</Chip>}><ClipboardList className="mr-1 inline h-4 w-4 text-primary" />Pedidos e reposições · fila completa</Titulo>
      <p className="text-xs text-muted-foreground">Uma linha por ordem, em todos os dias da fila. As reposições aparecem em verde. Necessidades abaixo do mínimo ainda sem ordem aparecem no fim, sem data prevista; precisam de aprovação para entrar na produção.</p>
      <div className="flex flex-wrap gap-2 text-xs"><Chip>Pedidos de clientes</Chip><Chip tom="bom">Reposição de estoque</Chip><Button variant="outline" size="sm" asChild><Link to="/producao/encarregado?aba=reposicao"><Boxes className="mr-1 h-4 w-4" />Conferir e aprovar reposições</Link></Button></div>
    </div>
    <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.5fr)] gap-3 px-3 text-xs font-medium text-muted-foreground lg:grid" aria-hidden="true"><span>Ordem / produto</span><span>Cliente / destino</span><span>A produzir</span><span>Previsto / solicitado</span><span>Máquinas / situação</span></div>
    {!linhas.length && <Vazio>Nenhuma ordem aberta nem necessidade de reposição de estoque mínimo encontrada.</Vazio>}
    <ol className="space-y-2">{linhas.map(l => {
      const p = l.plano, produto = dados.produzidos.find(x => x.id === l.produtoId), pendente = l.necessidade != null;
      return <li key={l.id} data-testid="agenda-linha-pedido" data-reposicao={l.reposicao} className={cn('min-w-0 rounded-xl border border-l-4 p-3 shadow-sm', l.reposicao ? 'border-success/30 border-l-success bg-success/5' : 'border-border border-l-primary bg-card')}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.5fr)]">
          <div className="min-w-0"><p className="text-xs text-muted-foreground">{pendente ? 'Necessidade de reposição' : `${l.posicao}º da fila · OP nº ${l.numero}`}</p><p className="break-words text-sm font-semibold">{nomes.produto(l.produtoId)}</p></div>
          <div className="min-w-0"><span className="text-xs text-muted-foreground lg:hidden">Cliente / destino</span><p className={cn('break-words text-sm font-medium', l.reposicao && 'text-success')} data-testid="agenda-linha-cliente">{l.cliente}</p>{l.reposicao && <Chip tom="bom">Reposição de estoque</Chip>}</div>
          <div className="min-w-0"><span className="block text-xs text-muted-foreground lg:hidden">A produzir</span><p className="break-words text-sm font-semibold tabular-nums">{qtd(l.quantidade)} {produto?.unidade || 'un'}</p></div>
          <div className="min-w-0 text-xs"><p><span className="text-muted-foreground">Previsto: </span>{p?.fim ? dataBr(p.fim) : 'Sem previsão'}</p><p><span className="text-muted-foreground">Solicitado: </span>{p ? dataBr(p.dataNecessaria) : 'A definir na aprovação'}</p>{!!p?.atrasoDias && <Chip tom="aviso">{p.atrasoDias} dia(s) de atraso</Chip>}</div>
          <div className="min-w-0 space-y-1"><p className="break-words text-xs">{p?.etapas.length ? [...new Set(p.etapas.map(e => nomes.maquina(e.maquinaId)))].join(', ') : 'Máquina a definir'}</p><Chip tom={pendente ? 'aviso' : p?.bloqueio ? 'ruim' : 'neutro'}>{pendente ? 'Aguardando aprovação' : p?.bloqueio === 'sem_materia' ? 'Falta matéria-prima' : p?.bloqueio === 'sem_ficha' ? 'Sem ficha de produção' : p?.bloqueio ? 'Sem máquina disponível' : 'Na fila de produção'}</Chip></div>
        </div>
        {pendente && <p className="mt-2 break-words text-xs text-muted-foreground">{l.necessidade}</p>}
        {p && <details className="mt-2 border-t pt-2 text-xs"><summary className="cursor-pointer font-medium">Ver ciclo e matérias-primas</summary><div className="mt-2 space-y-2">{p.etapas.map((e, n) => <p key={n} className="break-words"><b>{e.nome} · {nomes.maquina(e.maquinaId)}</b> · preparação {duracao(e.setup ?? 0)} · troca {duracao(e.trocaMaterial ?? 0)} · produção {duracao(e.producao ?? 0)} · reposições de bobina {duracao(e.minutosReposicao ?? 0)} · limpeza {duracao(Math.max(0, e.minutos - (e.setup ?? 0) - (e.trocaMaterial ?? 0) - (e.producao ?? 0) - (e.minutosReposicao ?? 0)))} · total {duracao(e.minutos)}</p>)}{p.materiais.map(m => <p key={m.produtoId} className="break-words">{nomes.produto(m.produtoId)} · necessário {qtd(m.quantidade)} {m.unidade} · saldo antes {qtd(m.saldoAntes ?? 0)} · saldo depois {qtd(m.saldoDepois ?? 0)}</p>)}</div></details>}
      </li>;
    })}</ol>
  </section>;
}

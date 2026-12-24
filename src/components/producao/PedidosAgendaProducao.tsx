import { useState, type ReactNode } from 'react';
import { FilaProducao, type ControlesFilaAgenda } from './FilaProducao';
import { ArrowDown, ArrowUp, ClipboardList, Lock, Maximize2, Minimize2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dataBr, qtd } from '@/lib/estoque/contexto';
import { hojeIso, montarEntrada, type DadosProducao } from '@/lib/producao/dadosProducao';
import { linhasDaAgenda, type LinhaAgenda } from '@/lib/producao/linhasAgenda';
import { agendaProducao } from '@/lib/producao/agendaProducao';
import type { Plano } from '@/lib/producao/planejamento';
import { cn } from '@/lib/utils';
import { Chip, duracao, nomesDe, Titulo, Vazio } from './comum';

type ExtrasLista = { filtrarLinha?: (linha: LinhaAgenda) => boolean; renderizarAcoes?: (id: string) => ReactNode; renderizarReposicao?: (linha: LinhaAgenda) => ReactNode };
export function PedidosAgendaProducao({ dados, recarregar, usuarioId, estabelecimentoId, ...extras }: { dados: DadosProducao; recarregar: () => void; usuarioId: string | null; estabelecimentoId: string } & ExtrasLista) {
  return <FilaProducao dados={dados} hoje={hojeIso()} recarregar={recarregar} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} renderizarLinhas={c => <LinhasPedidos dados={dados} plano={c.plano} controles={c} {...extras} />} />;
}

function LinhasPedidos({ dados, plano, controles, filtrarLinha, renderizarAcoes, renderizarReposicao }: { dados: DadosProducao; plano: Plano; controles: ControlesFilaAgenda } & ExtrasLista) {
  const [ampliados, setAmpliados] = useState<string[]>([]);
  const ampliar = (id: string) => setAmpliados(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]);
  const nomes = nomesDe(dados), linhas = linhasDaAgenda(dados, plano).filter(l => !filtrarLinha || filtrarLinha(l));
  const agenda = agendaProducao(plano, montarEntrada(dados, hojeIso())), itens = agenda.dias.flatMap(d => d.colaboradores.flatMap(c => c.itens));
  const necessidades = linhas.filter(l => l.necessidade != null).length;
  return <section className="min-w-0 space-y-3" aria-label="Pedidos e reposições" data-testid="agenda-pedidos">
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <Titulo lado={<Chip>{linhas.length} item(ns) · {necessidades} aguardando aprovação</Chip>}><ClipboardList className="mr-1 inline h-4 w-4 text-primary" />Pedidos, ordens e reposições</Titulo>
      <p className="text-xs text-muted-foreground">Amplie o item para ver o ciclo. As setas e a estrela simulam mudanças; aprove o impacto para gravar. Reposições em verde, com aprovação na própria linha.</p>
      <div className="flex flex-wrap gap-2 text-xs"><Chip>Pedidos de clientes</Chip><Chip tom="bom">Reposição de estoque</Chip></div>
    </div>
    <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.5fr)] gap-3 px-3 text-xs font-medium text-muted-foreground lg:grid" aria-hidden="true"><span>Ordem / produto</span><span>Cliente / destino</span><span>A produzir</span><span>Previsto / solicitado</span><span>Máquinas / situação</span></div>
    {!linhas.length && <Vazio>Nenhuma ordem aberta nem necessidade de reposição de estoque mínimo encontrada.</Vazio>}
    <ol className="space-y-2">{linhas.map(l => {
      const a = controles.acoes(l.id), aberto = ampliados.includes(l.id);
      const p = l.plano, produto = dados.produzidos.find(x => x.id === l.produtoId), pendente = l.necessidade != null;
      return <li key={l.id} data-testid="agenda-linha-pedido" data-reposicao={l.reposicao} className={cn('min-w-0 rounded-xl border border-l-4 p-3 shadow-sm', l.reposicao ? 'border-success/30 border-l-success bg-success/5' : 'border-border border-l-primary bg-card')}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.5fr)]">
          <div className="min-w-0"><p className="text-xs text-muted-foreground">{pendente ? 'Necessidade de reposição' : `${l.posicao}º da fila · OP nº ${l.numero}`}</p><p className="break-words text-sm font-semibold">{nomes.produto(l.produtoId)}</p></div>
          <div className="min-w-0"><span className="text-xs text-muted-foreground lg:hidden">Cliente / destino</span><p className={cn('break-words text-sm font-medium', l.reposicao && 'text-success')} data-testid="agenda-linha-cliente">{l.cliente}</p>{l.reposicao && <Chip tom="bom">Reposição de estoque</Chip>}</div>
          <div className="min-w-0"><span className="block text-xs text-muted-foreground lg:hidden">A produzir</span><p className="break-words text-sm font-semibold tabular-nums">{qtd(l.quantidade)} {produto?.unidade || 'un'}</p></div>
          <div className="min-w-0 text-xs"><p><span className="text-muted-foreground">Previsto: </span>{p?.fim ? dataBr(p.fim) : 'Sem previsão'}</p><p><span className="text-muted-foreground">Solicitado: </span>{p ? dataBr(p.dataNecessaria) : 'A definir na aprovação'}</p>{!!p?.atrasoDias && <Chip tom="aviso">{p.atrasoDias} dia(s) de atraso</Chip>}</div>
          <div className="min-w-0 space-y-1"><p className="break-words text-xs">{p?.etapas.length ? [...new Set(p.etapas.map(e => nomes.maquina(e.maquinaId)))].join(', ') : 'Máquina a definir'}</p><Chip tom={pendente ? 'aviso' : p?.bloqueio ? 'ruim' : 'neutro'}>{pendente ? 'Aguardando aprovação' : p?.bloqueio === 'sem_materia' ? 'Falta matéria-prima' : p?.bloqueio === 'sem_ficha' ? 'Sem ficha de produção' : p?.bloqueio ? 'Sem máquina disponível' : 'Na fila de produção'}</Chip></div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t pt-2">
          <Button size="sm" variant="outline" className="h-8" onClick={() => ampliar(l.id)} aria-expanded={aberto} aria-controls={`detalhes-${l.id}`} aria-label={`${aberto ? 'Recolher' : 'Ampliar'} item ${l.numero != null ? `OP nº ${l.numero}` : l.cliente}`}>{aberto ? <Minimize2 className="mr-1 h-3.5 w-3.5" /> : <Maximize2 className="mr-1 h-3.5 w-3.5" />}{aberto ? 'Recolher item' : 'Ampliar item'}</Button>
          {!pendente && <>
            <Button size="sm" variant="outline" className="h-8" aria-label={`Subir OP nº ${l.numero}`} disabled={!a.podeSubir} onClick={a.subir}><ArrowUp className="mr-1 h-3.5 w-3.5" />Subir</Button>
            <Button size="sm" variant="outline" className="h-8" aria-label={`Descer OP nº ${l.numero}`} disabled={!a.podeDescer} onClick={a.descer}><ArrowDown className="mr-1 h-3.5 w-3.5" />Descer</Button>
            <Button size="sm" variant={a.prioridade ? 'default' : 'outline'} className="h-8" aria-pressed={a.prioridade} aria-label={`${a.prioridade ? 'Tirar prioridade da' : 'Priorizar'} OP nº ${l.numero}`} disabled={a.travada || controles.gravando} onClick={a.priorizar}><Star className="mr-1 h-3.5 w-3.5" />{a.prioridade ? 'Prioridade marcada' : 'Priorizar'}</Button>
            {a.travada && <Chip><Lock className="mr-1 h-3 w-3" />Entrega programada · posição travada</Chip>}
            {a.podeLiberar && <Button size="sm" variant="outline" className="h-8" onClick={a.liberar}>Liberar posição</Button>}
          </>}
          {!pendente && renderizarAcoes?.(l.id)}
        </div>
        {pendente && renderizarReposicao?.(l)}
        {aberto && <div id={`detalhes-${l.id}`} data-testid="agenda-item-ampliado" className="mt-3 space-y-3 rounded-lg border bg-background p-3">
          <Titulo>{nomes.produto(l.produtoId)} · {l.cliente}</Titulo>
          {pendente ? <p className="text-sm text-muted-foreground">{l.necessidade} · A reposição precisa ser aprovada para receber posição, máquina e previsão.</p> : <>
            <div className="grid gap-2 sm:grid-cols-2"><p className="text-sm">Quantidade da ordem: <b>{qtd(dados.ordens.find(o => o.id === l.id)?.quantidade ?? 0)}</b> · produzido: <b>{qtd(dados.ordens.find(o => o.id === l.id)?.quantidade_produzida ?? 0)}</b></p><p className="text-sm">Início previsto: <b>{p?.inicio ? dataBr(p.inicio) : 'Sem previsão'}</b> · término: <b>{p?.fim ? dataBr(p.fim) : 'Sem previsão'}</b></p></div>
            <div className="space-y-2" data-testid="agenda-equipe-automatica">{itens.filter(i => i.ordemId === l.id).map((i, n) => <div key={n} className="rounded-lg bg-muted/40 p-2 text-sm">
              <p className="font-medium">{dataBr(i.dia)} · {i.inicio} – {i.fim} · {nomes.maquina(i.maquinaId)}</p>
              <p>Operadores: {i.equipe.length ? i.equipe.map((id, n) => `${nomes.pessoa(id)}${n ? '' : ' (responsável)'}`).join(', ') : 'Nenhum habilitado disponível'}</p>
              <p>Ajudantes: {i.apoios?.length ? i.apoios.map(a => `${nomes.pessoa(a.id)} — ${a.servico}`).join(', ') : 'Nenhum escalado'}</p>
              {!!i.faltamPessoas && <Chip tom="aviso">Equipe incompleta: faltam {i.faltamPessoas} pessoa(s){i.faltamAjudantes ? `, incluindo ${i.faltamAjudantes} ajudante(s)` : ''}</Chip>}
            </div>)}</div>
            <p className="text-xs text-muted-foreground">Os tempos e saldos abaixo acompanham {controles.simulando ? 'a sequência simulada; nada foi gravado ainda' : 'a fila atual'}.</p>
            {!!dados.ordens.find(o => o.id === l.id)?.observacoes && <p className="break-words text-sm">Observações: {dados.ordens.find(o => o.id === l.id)?.observacoes}</p>}
            {!p?.etapas.length && <p className="text-sm text-muted-foreground">Sem ciclo previsto. Confira a ficha, a disponibilidade de máquinas e materiais.</p>}
          </>}
        </div>}
        {pendente && <p className="mt-2 break-words text-xs text-muted-foreground">{l.necessidade}</p>}
        {p && <details open={aberto} onToggle={e => { if (e.currentTarget.open !== aberto) ampliar(l.id); }} className="mt-2 border-t pt-2 text-xs"><summary className="cursor-pointer font-medium">Ver ciclo e matérias-primas</summary><div className="mt-2 space-y-2">{p.etapas.map((e, n) => <p key={n} className="break-words"><b>{e.nome} · {nomes.maquina(e.maquinaId)}</b> · preparação {duracao(e.setup ?? 0)} · troca {duracao(e.trocaMaterial ?? 0)} · produção {duracao(e.producao ?? 0)} · reposições de bobina {duracao(e.minutosReposicao ?? 0)} · limpeza {duracao(Math.max(0, e.minutos - (e.setup ?? 0) - (e.trocaMaterial ?? 0) - (e.producao ?? 0) - (e.minutosReposicao ?? 0)))} · total {duracao(e.minutos)}</p>)}{p.materiais.map(m => <p key={m.produtoId} className="break-words">{nomes.produto(m.produtoId)} · necessário {qtd(m.quantidade)} {m.unidade} · saldo antes {qtd(m.saldoAntes ?? 0)} · saldo depois {qtd(m.saldoDepois ?? 0)}</p>)}</div></details>}
      </li>;
    })}</ol>
  </section>;
}

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { FilaProducao, type ControlesFilaAgenda } from './FilaProducao';
import { ArrowDown, ArrowUp, Boxes, ClipboardList, Lock, Maximize2, Minimize2, PackageCheck, PackageX, ShoppingBag, Star, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dataBr, qtd } from '@/lib/estoque/contexto';
import { hojeIso, montarEntrada, type DadosProducao } from '@/lib/producao/dadosProducao';
import { linhasDaAgenda, materiaDaLinha, planoComNecessidades, type LinhaAgenda } from '@/lib/producao/linhasAgenda';
import { agendaProducao } from '@/lib/producao/agendaProducao';
import type { Plano } from '@/lib/producao/planejamento';
import { cn } from '@/lib/utils';
import { Chip, duracao, nomesDe, Titulo, Vazio } from './comum';

type ExtrasLista = { /** Hide order creation tools: this list only shows and sequences. */ semGeracao?: boolean; filtrarLinha?: (linha: LinhaAgenda) => boolean; renderizarAcoes?: (id: string) => ReactNode; renderizarReposicao?: (linha: LinhaAgenda) => ReactNode };
export function PedidosAgendaProducao({ dados, recarregar, usuarioId, estabelecimentoId, semGeracao, ...extras }: { dados: DadosProducao; recarregar: () => void; usuarioId: string | null; estabelecimentoId: string } & ExtrasLista) {
  return <FilaProducao dados={dados} hoje={hojeIso()} recarregar={recarregar} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} semGeracao={semGeracao} renderizarLinhas={c => <LinhasPedidos dados={dados} plano={c.plano} controles={c} {...extras} />} />;
}

function LinhasPedidos({ dados, plano, controles, filtrarLinha, renderizarAcoes, renderizarReposicao }: { dados: DadosProducao; plano: Plano; controles: ControlesFilaAgenda } & ExtrasLista) {
  const [ampliados, setAmpliados] = useState<string[]>([]);
  const ampliar = (id: string) => setAmpliados(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]);
  // Minimum-stock needs without an order are placed after the whole queue, so the raw-material balance cascades down to them.
  const chaveFila = JSON.stringify(controles.fila);
  const comNecessidades = useMemo(() => planoComNecessidades(dados, hojeIso(), controles.fila).plano, [dados, chaveFila]); // eslint-disable-line react-hooks/exhaustive-deps
  const nomes = nomesDe(dados), linhas = linhasDaAgenda(dados, plano, comNecessidades).filter(l => !filtrarLinha || filtrarLinha(l));
  const semMateria = linhas.filter(l => materiaDaLinha(l).situacao === 'falta').length;
  const agenda = agendaProducao(plano, montarEntrada(dados, hojeIso())), itens = agenda.dias.flatMap(d => d.colaboradores.flatMap(c => c.itens));
  const contagem = { pedidoCom: linhas.filter(l => !l.reposicao && l.necessidade == null).length, pedidoSem: linhas.filter(l => !!l.pedidoId).length, reposicaoCom: linhas.filter(l => l.reposicao && l.necessidade == null).length, reposicaoSem: linhas.filter(l => l.reposicao && l.necessidade != null).length };
  const necessidades = linhas.filter(l => l.necessidade != null && !l.pedidoId).length, semOrdem = linhas.filter(l => l.pedidoId).length;
  return <section className="min-w-0 space-y-3" aria-label="Pedidos e reposições" data-testid="agenda-pedidos">
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <Titulo lado={<Chip>{linhas.length} item(ns){semOrdem ? ` · ${semOrdem} de pedido sem ordem` : ''} · {necessidades} aguardando aprovação</Chip>}><ClipboardList className="mr-1 inline h-4 w-4 text-primary" />O que produzir</Titulo>
      <p className="text-xs text-muted-foreground">Primeiro os itens dos pedidos de clientes (inclusive os que ainda não têm ordem de produção, puxados dos pedidos em aberto) e, sempre depois, o que precisa ser produzido para repor o estoque mínimo. A matéria-prima é descontada em cascata, de cima para baixo: cada item mostra se ainda encontra material depois dos anteriores. Use Subir, Descer e Priorizar para simular a sequência; só grava ao aprovar.</p>
      <div className="space-y-1.5 rounded-lg border bg-muted/30 p-2 text-xs" data-testid="agenda-legenda" role="group" aria-label="Legenda dos cartões">
        <p className="font-semibold">Legenda dos cartões</p>
        <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          <li className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className="h-5 w-7 shrink-0 rounded border border-l-4 border-border border-l-primary bg-card" /><span className="min-w-0 break-words"><b>Com ordem de produção</b> · pedido de cliente ({contagem.pedidoCom})</span></li>
          <li className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className="h-5 w-7 shrink-0 rounded border border-l-4 border-dashed border-warning border-l-primary bg-warning/10" /><span className="min-w-0 break-words"><b>Sem ordem de produção</b> · pedido de cliente ({contagem.pedidoSem})</span></li>
          <li className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className="h-5 w-7 shrink-0 rounded border border-l-4 border-success/30 border-l-success bg-success/5" /><span className="min-w-0 break-words"><b>Com ordem de produção</b> · reposição de estoque mínimo ({contagem.reposicaoCom})</span></li>
          <li className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className="h-5 w-7 shrink-0 rounded border border-l-4 border-dashed border-warning border-l-success bg-warning/10" /><span className="min-w-0 break-words"><b>Sem ordem de produção</b> · reposição aguardando aprovação ({contagem.reposicaoSem})</span></li>
        </ul>
        <p className="text-muted-foreground">O cartão só sai desta tela quando a ordem de produção é finalizada (concluída ou cancelada). Enquanto isso ele continua aqui, mesmo com toda a quantidade já apontada.</p>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">{!!semMateria && <Chip tom="ruim">{semMateria} item(ns) sem matéria-prima</Chip>}</div>
    </div>
    <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.5fr)] gap-3 px-3 text-xs font-medium text-muted-foreground lg:grid" aria-hidden="true"><span>Ordem / produto</span><span>Cliente / destino</span><span>A produzir</span><span>Previsto / solicitado</span><span>Máquinas / situação</span></div>
    {!linhas.length && <Vazio>Nenhuma ordem aberta, item de pedido a produzir ou necessidade de reposição de estoque mínimo encontrada.</Vazio>}
    <ol className="space-y-2">{linhas.map((l, n) => {
      const mat = materiaDaLinha(l), inicioGrupo = n === 0 || linhas[n - 1].reposicao !== l.reposicao;
      const a = controles.acoes(l.id), aberto = ampliados.includes(l.id);
      const p = l.plano, produto = dados.produzidos.find(x => x.id === l.produtoId), pendente = l.necessidade != null;
      return <Fragment key={l.id}>
      {inicioGrupo && <li aria-hidden="true" data-testid="agenda-grupo" className="flex items-center gap-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{l.reposicao ? <Boxes className="h-3.5 w-3.5 text-success" /> : <ShoppingBag className="h-3.5 w-3.5 text-primary" />}{l.reposicao ? 'Reposição de estoque mínimo' : 'Itens dos pedidos'}<span className="h-px flex-1 bg-border" /></li>}
      <li data-testid="agenda-linha-pedido" data-reposicao={l.reposicao} data-ordem={pendente ? 'sem' : 'com'} className={cn('min-w-0 rounded-xl border border-l-4 p-3 shadow-sm', pendente ? cn('border-dashed border-warning bg-warning/10', l.reposicao ? 'border-l-success' : 'border-l-primary') : l.reposicao ? 'border-success/30 border-l-success bg-success/5' : 'border-border border-l-primary bg-card')}>
        <div className="mb-2 flex flex-wrap gap-1.5" data-testid="agenda-linha-ordem"><Chip tom={pendente ? 'aviso' : 'bom'}>{pendente ? 'Sem ordem de produção' : `Com ordem de produção · OP nº ${l.numero}`}</Chip>{l.faltaFinalizar && <Chip tom="aviso">Produção apontada · falta finalizar a ordem</Chip>}</div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.5fr)]">
          <div className="min-w-0"><p className="text-xs text-muted-foreground">{l.pedidoId ? 'Item de pedido · sem ordem de produção' : pendente ? 'Necessidade de reposição' : l.faltaFinalizar ? `OP nº ${l.numero} · aguardando finalizar` : `${l.posicao}º da fila · OP nº ${l.numero}`}</p><p className="break-words text-sm font-semibold">{nomes.produto(l.produtoId)}</p></div>
          <div className="min-w-0"><span className="text-xs text-muted-foreground lg:hidden">Cliente / destino</span><p className={cn('break-words text-sm font-medium', l.reposicao && 'text-success')} data-testid="agenda-linha-cliente">{l.cliente}</p>{l.pedido && <p className="text-xs text-muted-foreground">Pedido {l.pedido}</p>}{l.reposicao && <Chip tom="bom">Reposição de estoque</Chip>}</div>
          <div className="min-w-0"><span className="block text-xs text-muted-foreground lg:hidden">A produzir</span><p className="break-words text-sm font-semibold tabular-nums">{l.faltaFinalizar ? 'Tudo apontado' : `${qtd(l.quantidade)} ${produto?.unidade || 'un'}`}</p></div>
          <div className="min-w-0 text-xs"><p><span className="text-muted-foreground">Previsto: </span>{p?.fim ? dataBr(p.fim) : 'Sem previsão'}</p><p><span className="text-muted-foreground">Solicitado: </span>{p ? dataBr(p.dataNecessaria) : l.prazo ? dataBr(l.prazo) : 'A definir na aprovação'}</p>{!!p?.atrasoDias && <Chip tom="aviso">{p.atrasoDias} dia(s) de atraso</Chip>}</div>
          <div className="min-w-0 space-y-1"><p className="break-words text-xs">{p?.etapas.length ? [...new Set(p.etapas.map(e => nomes.maquina(e.maquinaId)))].join(', ') : l.faltaFinalizar ? 'Produção encerrada na máquina' : 'Máquina a definir'}</p><Chip tom={pendente ? 'aviso' : p?.bloqueio ? 'ruim' : 'neutro'}>{l.faltaFinalizar ? 'Falta finalizar a ordem' : l.pedidoId ? 'Sem ordem de produção' : pendente ? 'Aguardando aprovação' : p?.bloqueio === 'sem_materia' ? 'Falta matéria-prima' : p?.bloqueio === 'sem_ficha' ? 'Sem ficha de produção' : p?.bloqueio ? 'Sem máquina disponível' : 'Na fila de produção'}</Chip></div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs" data-testid="agenda-linha-materia" data-situacao={mat.situacao}>
          {mat.situacao === 'cobre' && <Chip tom="bom"><PackageCheck className="mr-1 h-3 w-3" />Matéria-prima disponível</Chip>}
          {mat.situacao === 'sem_dados' && !l.faltaFinalizar && <Chip>{p?.bloqueio === 'sem_ficha' || !dados.produzidos.find(x => x.id === l.produtoId)?.ficha_producao ? 'Sem ficha de produção para conferir a matéria-prima' : 'Sem matéria-prima a conferir'}</Chip>}
          {mat.faltas.map(f => <Chip key={f.produtoId} tom={f.chegaEm ? 'aviso' : 'ruim'}>{f.chegaEm ? <Truck className="mr-1 h-3 w-3" /> : <PackageX className="mr-1 h-3 w-3" />}Falta {qtd(f.falta)} {f.unidade} de {nomes.produto(f.produtoId)}{f.chegaEm ? ` · compra chega em ${dataBr(f.chegaEm)}` : ' · sem compra'}</Chip>)}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t pt-2">
          <Button size="sm" variant="outline" className="h-8" onClick={() => ampliar(l.id)} aria-expanded={aberto} aria-controls={`detalhes-${l.id}`} aria-label={`${aberto ? 'Recolher' : 'Ampliar'} item ${l.numero != null ? `OP nº ${l.numero}` : l.cliente}`}>{aberto ? <Minimize2 className="mr-1 h-3.5 w-3.5" /> : <Maximize2 className="mr-1 h-3.5 w-3.5" />}{aberto ? 'Recolher item' : 'Ampliar item'}</Button>
          {!pendente && !l.faltaFinalizar && <>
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
          {pendente ? <><p className="text-sm text-muted-foreground">{l.necessidade} · {l.pedidoId ? 'Crie a ordem de produção para o item receber posição, máquina e previsão.' : 'A reposição precisa ser aprovada para receber posição, máquina e previsão.'}</p>
            {!!l.materiais.length && <div className="space-y-1 text-xs" data-testid="agenda-necessidade-materiais"><p className="font-medium">{l.pedidoId ? 'Matéria-prima, se for produzido logo depois dos pedidos que já têm ordem' : 'Matéria-prima, se for produzida depois de toda a fila'}</p>{l.materiais.map(m => <p key={m.produtoId} className="break-words">{nomes.produto(m.produtoId)} · necessário {qtd(m.quantidade)} {m.unidade} · saldo ao chegar {qtd(Math.max(0, m.saldoAntes ?? 0))} · <span className={(m.saldoDepois ?? 0) < -1e-9 ? 'font-semibold text-destructive' : 'text-success'}>{(m.saldoDepois ?? 0) < -1e-9 ? `falta ${qtd(-(m.saldoDepois ?? 0))}` : `sobra ${qtd(m.saldoDepois ?? 0)}`}</span></p>)}</div>}</> : <>
            <div className="grid gap-2 sm:grid-cols-2"><p className="text-sm">Quantidade da ordem: <b>{qtd(dados.ordens.find(o => o.id === l.id)?.quantidade ?? 0)}</b> · produzido: <b>{qtd(dados.ordens.find(o => o.id === l.id)?.quantidade_produzida ?? 0)}</b></p><p className="text-sm">Início previsto: <b>{p?.inicio ? dataBr(p.inicio) : 'Sem previsão'}</b> · término: <b>{p?.fim ? dataBr(p.fim) : 'Sem previsão'}</b></p></div>
            <div className="space-y-2" data-testid="agenda-equipe-automatica">{itens.filter(i => i.ordemId === l.id).map((i, n) => <div key={n} className="rounded-lg bg-muted/40 p-2 text-sm">
              <p className="font-medium">{dataBr(i.dia)} · {i.inicio} – {i.fim} · {nomes.maquina(i.maquinaId)}</p>
              <p>Operadores: {i.equipe.length ? i.equipe.map((id, n) => `${nomes.pessoa(id)}${n ? '' : ' (responsável)'}`).join(', ') : 'Nenhum habilitado disponível'}</p>
              <p>Ajudantes: {i.apoios?.length ? i.apoios.map(a => `${nomes.pessoa(a.id)} — ${a.servico}`).join(', ') : 'Nenhum escalado'}</p>
              {!!i.faltamPessoas && <Chip tom="aviso">Equipe incompleta: faltam {i.faltamPessoas} pessoa(s){i.faltamAjudantes ? `, incluindo ${i.faltamAjudantes} ajudante(s)` : ''}</Chip>}
            </div>)}</div>
            <p className="text-xs text-muted-foreground">Os tempos e saldos abaixo acompanham {controles.simulando ? 'a sequência simulada; nada foi gravado ainda' : 'a fila atual'}.</p>
            {!!dados.ordens.find(o => o.id === l.id)?.observacoes && <p className="break-words text-sm">Observações: {dados.ordens.find(o => o.id === l.id)?.observacoes}</p>}
            {l.faltaFinalizar && <p className="text-sm text-muted-foreground">Toda a quantidade já foi apontada. Finalize a ordem em Apontar e concluir para ela sair desta lista e o estoque receber o produto.</p>}
            {!p?.etapas.length && !l.faltaFinalizar && <p className="text-sm text-muted-foreground">Sem ciclo previsto. Confira a ficha, a disponibilidade de máquinas e materiais.</p>}
          </>}
        </div>}
        {pendente && <p className="mt-2 break-words text-xs text-muted-foreground">{l.necessidade}</p>}
        {p && <details open={aberto} onToggle={e => { if (e.currentTarget.open !== aberto) ampliar(l.id); }} className="mt-2 border-t pt-2 text-xs"><summary className="cursor-pointer font-medium">Ver ciclo e matérias-primas</summary><div className="mt-2 space-y-2">{p.etapas.map((e, n) => <p key={n} className="break-words"><b>{e.nome} · {nomes.maquina(e.maquinaId)}</b> · preparação {duracao(e.setup ?? 0)} · troca {duracao(e.trocaMaterial ?? 0)} · produção {duracao(e.producao ?? 0)} · reposições de bobina {duracao(e.minutosReposicao ?? 0)} · limpeza {duracao(Math.max(0, e.minutos - (e.setup ?? 0) - (e.trocaMaterial ?? 0) - (e.producao ?? 0) - (e.minutosReposicao ?? 0)))} · total {duracao(e.minutos)}</p>)}{p.materiais.map(m => <p key={m.produtoId} className="break-words">{nomes.produto(m.produtoId)} · necessário {qtd(m.quantidade)} {m.unidade} · saldo ao chegar {qtd(Math.max(0, m.saldoAntes ?? 0))} · <span className={(m.saldoDepois ?? 0) < -1e-9 ? 'font-semibold text-destructive' : 'text-success'}>{(m.saldoDepois ?? 0) < -1e-9 ? `falta ${qtd(-(m.saldoDepois ?? 0))}` : `sobra ${qtd(m.saldoDepois ?? 0)} para o próximo`}</span></p>)}</div></details>}
      </li></Fragment>;
    })}</ol>
  </section>;
}

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { FilaProducao, type ControlesFilaAgenda } from './FilaProducao';
import { ArrowDown, ArrowUp, Boxes, AlarmClock, CalendarClock, CalendarX, CheckCheck, Cog, Info, type LucideIcon, ClipboardList, Layers, Lock, Maximize2, Minimize2, PackageCheck, PackageX, ShoppingBag, Star, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { dataBr, qtd } from '@/lib/estoque/contexto';
import { hojeIso, montarEntrada, type DadosProducao } from '@/lib/producao/dadosProducao';
import { linhasDaAgenda, materiaDaLinha, planoComNecessidades, prazoDaLinha, type LinhaAgenda } from '@/lib/producao/linhasAgenda';
import { agendaProducao } from '@/lib/producao/agendaProducao';
import type { Plano } from '@/lib/producao/planejamento';
import { cn } from '@/lib/utils';
import { Chip, duracao, nomesDe, Titulo, Vazio } from './comum';

const TOM_SINAL = { bom: 'text-success', aviso: 'text-warning', ruim: 'font-semibold text-destructive' };
/** One short card signal: an icon explained in the legend plus a few words; the full sentence stays in the tooltip. */
function Sinal({ icone: Icone, tom, title, children }: { icone: LucideIcon; tom?: keyof typeof TOM_SINAL; title: string; children: ReactNode }) {
  return <span title={title} className={cn('inline-flex min-w-0 max-w-full items-center gap-1', tom ? TOM_SINAL[tom] : 'text-muted-foreground')}><Icone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="sr-only">{title}: </span><span className="min-w-0 break-words">{children}</span></span>;
}

/** On wide screens every card uses the same columns, so the same information sits at the same place down the list. */
const COLUNAS_TITULO = 'lg:grid lg:grid-cols-[8.5rem_15.5rem_minmax(0,1fr)_auto] lg:gap-x-3';
const COLUNAS_SINAIS = 'lg:grid lg:grid-cols-[8.5rem_7rem_7.75rem_minmax(0,1fr)_auto] lg:gap-x-3';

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
  const hoje = hojeIso(), planoPrazo = comNecessidades, contaPrazo = (s: string) => linhas.filter(l => prazoDaLinha(l, hoje, planoPrazo).situacao === s).length;
  const necessidades = linhas.filter(l => l.necessidade != null && !l.pedidoId).length, semOrdem = linhas.filter(l => l.pedidoId).length;
  return <section className="min-w-0 space-y-3" aria-label="Pedidos e reposições" data-testid="agenda-pedidos">
    <div className="space-y-1.5" data-testid="agenda-cabecalho">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold"><ClipboardList className="h-4 w-4 text-primary" />O que produzir <span className="font-normal text-muted-foreground">· {linhas.length} item(ns)</span></h2>
        {!!semMateria && <Chip tom="ruim">{semMateria} sem matéria-prima</Chip>}
        <span className="flex-1" />
        <Dialog>
          <DialogTrigger asChild><Button type="button" variant="ghost" className="h-7 gap-1 rounded-md border border-border/60 bg-card px-2 text-[11px] font-semibold text-muted-foreground hover:bg-muted/60 hover:text-foreground" data-testid="abrir-legenda"><Info className="h-3.5 w-3.5" />Legenda</Button></DialogTrigger>
          <DialogContent className="max-h-[90vh] w-[calc(100vw-1rem)] max-w-md overflow-y-auto">
            <DialogHeader className="text-left"><DialogTitle className="text-base">Legenda dos cartões</DialogTitle><DialogDescription>O que significa cada cor e cada sinal dos cartões de O que produzir.</DialogDescription></DialogHeader>
        <ul className="space-y-2 text-sm [&>li]:flex [&>li]:items-start [&>li]:gap-2 [&_svg]:mt-0.5 [&_svg]:shrink-0" data-testid="agenda-legenda" aria-label="Legenda dos cartões">
              <li><span aria-hidden="true" className="mt-0.5 h-4 w-5 shrink-0 rounded-sm border border-l-4 border-border border-l-primary bg-card" /><span>Pedido com ordem de produção ({contagem.pedidoCom})</span></li>
              <li><span aria-hidden="true" className="mt-0.5 h-4 w-5 shrink-0 rounded-sm border border-l-4 border-dashed border-warning border-l-primary bg-card" /><span>Pedido sem ordem de produção: borda tracejada ({contagem.pedidoSem})</span></li>
              <li><span aria-hidden="true" className="mt-0.5 h-4 w-5 shrink-0 rounded-sm border border-l-4 border-success/30 border-l-success bg-success/5" /><span>Reposição de estoque com ordem ({contagem.reposicaoCom})</span></li>
              <li><span aria-hidden="true" className="mt-0.5 h-4 w-5 shrink-0 rounded-sm border border-l-4 border-dashed border-warning border-l-success bg-card" /><span>Reposição de estoque sem ordem: borda tracejada ({contagem.reposicaoSem})</span></li>
              <li aria-hidden="true" className="!block h-px bg-border" />
              <li title="Data prevista para terminar → data solicitada"><CalendarClock className="h-3.5 w-3.5" /><span>Data prevista para terminar → data solicitada</span></li>
              <li  data-testid="legenda-atrasado" title="O prazo de entrega ou de produção já venceu"><CalendarX className="h-3.5 w-3.5 text-destructive" /><span className={contaPrazo('atrasado') ? 'font-semibold text-destructive' : ''}>Atrasado: o prazo já venceu ({contaPrazo('atrasado')})</span></li>
              <li  data-testid="legenda-risco" title="Ainda no prazo, mas a previsão termina depois dele: por ordens em andamento à frente, pelo tempo para produzir ou por falta de material ou máquina"><AlarmClock className="h-3.5 w-3.5 text-warning" /><span className={contaPrazo('risco') ? 'font-semibold text-warning' : ''}>Pode atrasar: ordens em andamento à frente (fila), tempo para produzir (tempo) ou falta de material, ficha ou máquina (bloqueio) ({contaPrazo('risco')})</span></li>
              <li><Cog className="h-3.5 w-3.5" /><span>Máquina que vai produzir</span></li>
              <li><PackageCheck className="h-3.5 w-3.5 text-success" /><span>Matéria-prima disponível</span></li>
              <li><PackageX className="h-3.5 w-3.5 text-destructive" /><span>Falta matéria-prima, sem compra a caminho (quantidade e material)</span></li>
              <li><Truck className="h-3.5 w-3.5 text-warning" /><span>Falta matéria-prima, com compra a caminho (data de chegada)</span></li>
              <li><Star className="h-3.5 w-3.5" /><span>Marcar ou tirar a prioridade da ordem</span></li>
              <li><Lock className="h-3.5 w-3.5" /><span>Entrega programada: posição travada na fila</span></li>
            </ul>
          </DialogContent>
        </Dialog>
        {controles.juntar && <Button type="button" variant="ghost" aria-pressed={controles.juntar.ativo} onClick={controles.juntar.alternar} className={cn('h-7 gap-1 rounded-md border px-2 text-[11px] font-semibold', controles.juntar.ativo ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/60 bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground')}><Layers className="h-3.5 w-3.5" />Juntar itens</Button>}
      </div>
    </div>
    {!linhas.length && <Vazio>Nenhuma ordem aberta, item de pedido a produzir ou necessidade de reposição de estoque mínimo encontrada.</Vazio>}
    <ol className="space-y-1.5">{linhas.map((l, n) => {
      const prazo = prazoDaLinha(l, hoje, planoPrazo), mat = materiaDaLinha(l), inicioGrupo = n === 0 || linhas[n - 1].reposicao !== l.reposicao;
      const a = controles.acoes(l.id), aberto = ampliados.includes(l.id);
      const p = l.plano, produto = dados.produzidos.find(x => x.id === l.produtoId), pendente = l.necessidade != null;
      const previsto = p?.fim ? dataBr(p.fim) : l.simulado?.fim ? dataBr(l.simulado.fim) : null, solicitado = p ? dataBr(p.dataNecessaria) : l.prazo ? dataBr(l.prazo) : null;
      return <Fragment key={l.id}>
      {inicioGrupo && <li aria-hidden="true" data-testid="agenda-grupo" className="flex items-center gap-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{l.reposicao ? <Boxes className="h-3.5 w-3.5 text-success" /> : <ShoppingBag className="h-3.5 w-3.5 text-primary" />}{l.reposicao ? 'Reposição de estoque mínimo' : 'Itens dos pedidos'}<span className="h-px flex-1 bg-border" /></li>}
      <li data-testid="agenda-linha-pedido" data-reposicao={l.reposicao} data-ordem={pendente ? 'sem' : 'com'} className={cn('min-w-0 rounded-lg border border-l-4 px-2.5 py-1.5 shadow-sm', pendente ? cn('border-dashed border-warning/80 bg-card', l.reposicao ? 'border-l-success' : 'border-l-primary') : l.reposicao ? 'border-success/30 border-l-success bg-success/5' : 'border-border border-l-primary bg-card', prazo.situacao === 'atrasado' && 'ring-1 ring-destructive/50', prazo.situacao === 'risco' && 'ring-1 ring-warning/60')} data-prazo={prazo.situacao}>
        <div className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5", COLUNAS_TITULO)}>
          <span className="shrink-0 text-[11px] text-muted-foreground" data-testid="agenda-linha-ordem">{pendente ? <span className="rounded border border-dashed border-warning px-1 font-semibold text-warning">Sem ordem</span> : l.faltaFinalizar ? `OP nº ${l.numero}` : `${l.posicao}º da fila · OP nº ${l.numero}`}</span>
          <p className="min-w-0 break-words text-sm font-semibold">{nomes.produto(l.produtoId)}</p>
          <p className={cn('min-w-0 flex-1 break-words text-xs text-muted-foreground', l.reposicao && 'text-success')} data-testid="agenda-linha-cliente">{l.cliente}{l.pedido ? ` · Pedido ${l.pedido}` : ''}</p>
          <p className="shrink-0 text-sm font-semibold tabular-nums lg:text-right" title="Quantidade a produzir">{l.faltaFinalizar ? 'Tudo apontado' : `${qtd(l.quantidade)} ${produto?.unidade || 'un'}`}</p>
        </div>
        <div className={cn("mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px]", COLUNAS_SINAIS)}>
          <Sinal icone={CalendarClock} title={`Previsto: ${previsto ?? 'sem previsão'}${!p && l.simulado?.fim ? ' (se a ordem for criada hoje)' : ''} · Solicitado: ${solicitado ?? 'a definir na aprovação'}`}>{previsto?.slice(0, 5) ?? '—'} → {solicitado?.slice(0, 5) ?? '—'}</Sinal>
          <span className={cn('min-w-0', prazo.situacao !== 'atrasado' && prazo.situacao !== 'risco' && 'max-lg:hidden')} data-testid="agenda-linha-prazo">
            {prazo.situacao === 'atrasado' && <Sinal icone={CalendarX} tom="ruim" title={`Atrasado há ${prazo.dias} dia(s)`}>Atrasado {prazo.dias} d</Sinal>}
            {prazo.situacao === 'risco' && <Sinal icone={AlarmClock} tom="aviso" title={`Pode atrasar${prazo.dias ? ` ${prazo.dias} dia(s)` : ''}: ${prazo.motivo === 'fila' ? 'ordens em andamento à frente' : prazo.motivo === 'tempo' ? 'tempo para produzir' : 'sem material, ficha ou máquina'}`}>{prazo.dias ? `+${prazo.dias} d` : 'Risco'} · {prazo.motivo === 'fila' ? 'fila' : prazo.motivo === 'tempo' ? 'tempo' : 'bloqueio'}</Sinal>}
            {prazo.situacao === 'no_prazo' && <span className="text-muted-foreground">No prazo</span>}
            {prazo.situacao === 'sem_prazo' && <span className="text-muted-foreground" title="Sem prazo definido">—</span>}
          </span>
          <Sinal icone={Cog} tom={p?.bloqueio && p.bloqueio !== 'sem_materia' ? 'ruim' : undefined} title="Máquina">{p?.etapas.length ? [...new Set(p.etapas.map(e => nomes.maquina(e.maquinaId)))].join(', ') : l.faltaFinalizar ? 'Encerrada' : p?.bloqueio === 'sem_ficha' ? 'Sem ficha' : p?.bloqueio && p.bloqueio !== 'sem_materia' ? 'Sem máquina' : 'A definir'}</Sinal>
          <div className="contents lg:flex lg:min-w-0 lg:flex-wrap lg:items-center lg:gap-x-3 lg:gap-y-1">
          <div className="contents" data-testid="agenda-linha-materia" data-situacao={mat.situacao}>
            {mat.situacao === 'cobre' && <Sinal icone={PackageCheck} tom="bom" title="Matéria-prima disponível">Disponível</Sinal>}
            {mat.situacao === 'sem_dados' && !l.faltaFinalizar && <Sinal icone={PackageCheck} title={p?.bloqueio === 'sem_ficha' || !produto?.ficha_producao ? 'Sem ficha de produção para conferir a matéria-prima' : 'Sem matéria-prima a conferir'}>{p?.bloqueio === 'sem_ficha' || !produto?.ficha_producao ? 'Sem ficha' : 'Nada a conferir'}</Sinal>}
            {mat.faltas.map(f => <Sinal key={f.produtoId} icone={f.chegaEm ? Truck : PackageX} tom={f.chegaEm ? 'aviso' : 'ruim'} title={`Falta ${qtd(f.falta)} ${f.unidade} de ${nomes.produto(f.produtoId)}${f.chegaEm ? ` · compra chega em ${dataBr(f.chegaEm)}` : ' · sem compra'}`}>−{qtd(f.falta)} {f.unidade} {nomes.produto(f.produtoId)}{f.chegaEm ? ` · ${dataBr(f.chegaEm).slice(0, 5)}` : ''}</Sinal>)}
          </div>
          {l.faltaFinalizar && <Sinal icone={CheckCheck} tom="aviso" title="Produção apontada · falta finalizar a ordem">Falta finalizar</Sinal>}
          {pendente && <span className="min-w-0 max-w-full truncate text-muted-foreground" title={l.necessidade ?? undefined}>{l.necessidade}</span>}
          </div>
          <span className="hidden flex-1 sm:block lg:hidden" />
          <div className="flex flex-wrap items-center justify-end gap-1">
            {pendente && renderizarReposicao?.(l)}
            {!pendente && !l.faltaFinalizar && <>
              {a.travada && <span title="Entrega programada · posição travada" className="inline-flex h-6 w-6 items-center justify-center text-muted-foreground"><Lock className="h-3.5 w-3.5" /><span className="sr-only">Entrega programada · posição travada</span></span>}
              {a.podeLiberar && <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={a.liberar}>Liberar posição</Button>}
              <Button size="icon" variant="outline" className="h-6 w-6" title="Subir na fila" aria-label={`Subir OP nº ${l.numero}`} disabled={!a.podeSubir} onClick={a.subir}><ArrowUp className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="outline" className="h-6 w-6" title="Descer na fila" aria-label={`Descer OP nº ${l.numero}`} disabled={!a.podeDescer} onClick={a.descer}><ArrowDown className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant={a.prioridade ? 'default' : 'outline'} className="h-6 w-6" title={a.prioridade ? 'Prioridade marcada' : 'Priorizar'} aria-pressed={a.prioridade} aria-label={`${a.prioridade ? 'Tirar prioridade da' : 'Priorizar'} OP nº ${l.numero}`} disabled={a.travada || controles.gravando} onClick={a.priorizar}><Star className="h-3.5 w-3.5" /></Button>
            </>}
            {!pendente && renderizarAcoes?.(l.id)}
            <Button size="icon" variant="ghost" className="h-6 w-6" title={aberto ? 'Recolher detalhes' : 'Ver detalhes, ciclo e matérias-primas'} onClick={() => ampliar(l.id)} aria-expanded={aberto} aria-controls={`detalhes-${l.id}`} aria-label={`${aberto ? 'Recolher' : 'Ampliar'} item ${l.numero != null ? `OP nº ${l.numero}` : l.cliente}`}>{aberto ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}</Button>
          </div>
        </div>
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
          {p && (p.etapas.length > 0 || p.materiais.length > 0) && <div className="space-y-1 border-t pt-2 text-xs" data-testid="agenda-ciclo"><p className="font-medium">Ciclo e matérias-primas</p>{p.etapas.map((e, n) => <p key={n} className="break-words"><b>{e.nome} · {nomes.maquina(e.maquinaId)}</b> · preparação {duracao(e.setup ?? 0)} · troca {duracao(e.trocaMaterial ?? 0)} · produção {duracao(e.producao ?? 0)} · reposições de bobina {duracao(e.minutosReposicao ?? 0)} · limpeza {duracao(Math.max(0, e.minutos - (e.setup ?? 0) - (e.trocaMaterial ?? 0) - (e.producao ?? 0) - (e.minutosReposicao ?? 0)))} · total {duracao(e.minutos)}</p>)}{p.materiais.map(m => <p key={m.produtoId} className="break-words">{nomes.produto(m.produtoId)} · necessário {qtd(m.quantidade)} {m.unidade} · saldo ao chegar {qtd(Math.max(0, m.saldoAntes ?? 0))} · <span className={(m.saldoDepois ?? 0) < -1e-9 ? 'font-semibold text-destructive' : 'text-success'}>{(m.saldoDepois ?? 0) < -1e-9 ? `falta ${qtd(-(m.saldoDepois ?? 0))}` : `sobra ${qtd(m.saldoDepois ?? 0)} para o próximo`}</span></p>)}</div>}
        </div>}
      </li></Fragment>;
    })}</ol>
  </section>;
}

import { Fragment, useMemo, useState, type HTMLAttributes, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FilaProducao, type ControlesFilaAgenda } from './FilaProducao';
import { ArrowDown, ArrowDownUp, ArrowUp, Boxes, AlarmClock, CalendarClock, CalendarX, CheckCheck, CheckCircle2, Cog, Info, type LucideIcon, ClipboardList, Layers, Lock, Maximize2, Minimize2, PackageCheck, PackageX, Plus, Search, ShoppingBag, Star, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AjustesItemProducao, DataTodosItens } from './AjustesItemProducao';
import { dataBr, qtd } from '@/lib/estoque/contexto';
import { hojeIso, montarEntrada, type DadosProducao } from '@/lib/producao/dadosProducao';
import { linhasDaAgenda, materiaDaLinha, planoComNecessidades, prazoDaLinha, type LinhaAgenda } from '@/lib/producao/linhasAgenda';
import { ORDENACOES_AGENDA, ordenarLinhasAgenda, type OrdenacaoAgenda } from '@/lib/producao/ordenacaoAgenda';
import { agendaProducao } from '@/lib/producao/agendaProducao';
import { maquinasSimultaneas, type Plano } from '@/lib/producao/planejamento';
import { cn } from '@/lib/utils';
import { Chip, duracao, nomesDe, Titulo, Vazio } from './comum';

const TOM_SELO = { bom: 'bg-success/10 text-success', aviso: 'bg-warning/15 text-warning', ruim: 'bg-destructive/10 text-destructive', neutro: 'bg-muted text-muted-foreground' };
/** Short status pill of a card; the full sentence stays in the tooltip and in the legend. */
function Selo({ icone: Icone, tom = 'neutro', title, children }: { icone: LucideIcon; tom?: keyof typeof TOM_SELO; title: string; children: ReactNode }) {
  return <span title={title} className={cn('inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4', TOM_SELO[tom])}><Icone className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="sr-only">{title}: </span><span className="min-w-0 break-words">{children}</span></span>;
}
/** One labelled value of a card: the small label says what the value is, so no icon has to be decoded. */
function Campo({ rotulo, className, children, ...resto }: { rotulo: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('min-w-0', className)} {...resto}><dt className="text-[10px] font-normal leading-3 text-muted-foreground">{rotulo}</dt><dd className="mt-0.5 min-w-0 break-words text-xs font-medium leading-4">{children}</dd></div>;
}
/** Square icon that opens a card: orange for customer orders, green for stock replenishment, dashed while there is no production order. */
const marcador = (reposicao: boolean, semOrdem: boolean) => cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', reposicao ? 'text-success' : 'text-primary', semOrdem ? 'border border-dashed border-current' : reposicao ? 'bg-success/10' : 'bg-primary/10');

/** On wide screens every card uses the same columns, so the same information sits at the same place down the list. */
const COLUNAS = 'lg:grid lg:grid-cols-[minmax(0,1fr)_7.5rem_23rem_7.75rem]';

type ExtrasLista = { /** Hide order creation tools: this list only shows and sequences. */ semGeracao?: boolean; filtrarLinha?: (linha: LinhaAgenda) => boolean; renderizarAcoes?: (id: string) => ReactNode; renderizarReposicao?: (linha: LinhaAgenda) => ReactNode; acaoNovaOrdem?: () => void; busca?: string; aoBuscar?: (valor: string) => void };
export function PedidosAgendaProducao({ dados, recarregar, usuarioId, estabelecimentoId, semGeracao, ...extras }: { dados: DadosProducao; recarregar: () => void; usuarioId: string | null; estabelecimentoId: string } & ExtrasLista) {
  return <FilaProducao dados={dados} hoje={hojeIso()} recarregar={recarregar} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} semGeracao={semGeracao} somenteAjustes={semGeracao} renderizarLinhas={c => <LinhasPedidos dados={dados} plano={c.plano} controles={c} somenteAjustes={semGeracao} recarregar={recarregar} {...extras} />} />;
}

function LinhasPedidos({ dados, plano, controles, filtrarLinha, renderizarAcoes, renderizarReposicao, somenteAjustes, recarregar, acaoNovaOrdem, busca, aoBuscar }: { somenteAjustes?: boolean; recarregar: () => void; dados: DadosProducao; plano: Plano; controles: ControlesFilaAgenda } & ExtrasLista) {
  const [ampliados, setAmpliados] = useState<string[]>([]);
  const ampliar = (id: string) => setAmpliados(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]);
  // Minimum-stock needs without an order are placed after the whole queue, so the raw-material balance cascades down to them.
  const chaveFila = JSON.stringify(controles.fila);
  const comNecessidades = useMemo(() => planoComNecessidades(dados, hojeIso(), controles.fila).plano, [dados, chaveFila]); // eslint-disable-line react-hooks/exhaustive-deps
  const nomes = nomesDe(dados), todas = linhasDaAgenda(dados, plano, comNecessidades), hoje = hojeIso(), planoPrazo = comNecessidades;
  const [parametros, setParametros] = useSearchParams();
  const parametroOrdenacao = parametros.get('ordenacao');
  const ordenacao: OrdenacaoAgenda = ORDENACOES_AGENDA.some(o => o.id === parametroOrdenacao) ? parametroOrdenacao as OrdenacaoAgenda : 'fila';
  const linhas = ordenarLinhasAgenda(todas.filter(l => !filtrarLinha || filtrarLinha(l)), ordenacao, hoje, planoPrazo);
  const semMateria = linhas.filter(l => materiaDaLinha(l).situacao === 'falta').length;
  const agenda = agendaProducao(plano, montarEntrada(dados, hojeIso())), itens = agenda.dias.flatMap(d => d.colaboradores.flatMap(c => c.itens));
  const contagem = { pedidoCom: linhas.filter(l => !l.reposicao && l.necessidade == null).length, pedidoSem: linhas.filter(l => !!l.pedidoId).length, reposicaoCom: linhas.filter(l => l.reposicao && l.necessidade == null).length, reposicaoSem: linhas.filter(l => l.reposicao && l.necessidade != null).length };
  const contaPrazo = (s: string) => linhas.filter(l => prazoDaLinha(l, hoje, planoPrazo).situacao === s).length;
  const necessidades = linhas.filter(l => l.necessidade != null && !l.pedidoId).length, semOrdem = linhas.filter(l => l.pedidoId).length;
  return <section className="min-w-0 space-y-3" aria-label="Pedidos e reposições" data-testid="agenda-pedidos">
    <div className="space-y-2" data-testid="agenda-cabecalho">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold"><ClipboardList className="h-4 w-4 text-primary" />O que produzir <span className="font-normal text-muted-foreground">· {linhas.length} item(ns)</span></h2>
        {!!semMateria && <Chip tom="ruim">{semMateria} sem matéria-prima</Chip>}
        <span className="flex-1" />
        {acaoNovaOrdem && <Button type="button" size="sm" className="h-8 gap-1.5 text-xs" onClick={acaoNovaOrdem} data-testid="agenda-nova-ordem"><Plus className="h-3.5 w-3.5" />Nova Ordem</Button>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border bg-muted/40 p-2" data-testid="agenda-controles" title="A ordenação muda somente a visualização; a sequência real da produção não muda.">
        {aoBuscar && <div className="relative min-w-0 flex-1 basis-52"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" /><Input className="h-8 w-full rounded-full bg-card pl-8 text-xs" aria-label="Buscar por número ou produto" placeholder="Buscar por nº ou produto" value={busca ?? ''} onChange={e => aoBuscar(e.target.value)} /></div>}
        <div className="flex min-w-0 items-center gap-1.5 max-sm:w-full">
          <ArrowDownUp className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Select value={ordenacao} onValueChange={valor => setParametros(atual => { const n = new URLSearchParams(atual); if (valor === 'fila') n.delete('ordenacao'); else n.set('ordenacao', valor); return n; }, { replace: true })}>
            <SelectTrigger aria-label="Ordenar itens" data-testid="agenda-ordenacao" className="h-8 w-full min-w-0 bg-card text-xs sm:w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{ORDENACOES_AGENDA.map(o => <SelectItem key={o.id} value={o.id}>{o.rotulo}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-sm:w-full">
          {somenteAjustes && <DataTodosItens linhas={todas} recarregar={recarregar} />}
          <Dialog>
            <DialogTrigger asChild><Button type="button" variant="outline" className="h-8 gap-1 px-2 text-[11px] font-semibold" data-testid="abrir-legenda"><Info className="h-3.5 w-3.5" />Legenda</Button></DialogTrigger>
            <DialogContent className="max-h-[90vh] w-[calc(100vw-1rem)] max-w-md overflow-y-auto">
              <DialogHeader className="text-left"><DialogTitle className="text-base">Legenda dos cartões</DialogTitle><DialogDescription>O que significa cada cor e cada sinal dos cartões de O que produzir.</DialogDescription></DialogHeader>
          <ul className="space-y-2 text-sm [&>li]:flex [&>li]:items-start [&>li]:gap-2 [&_svg]:mt-0.5 [&_svg]:shrink-0" data-testid="agenda-legenda" aria-label="Legenda dos cartões">
                <li><span aria-hidden="true" className={cn(marcador(false, false), '!h-5 !w-5')}><ShoppingBag className="!mt-0 h-3 w-3" /></span><span>Pedido com ordem de produção ({contagem.pedidoCom})</span></li>
                <li><span aria-hidden="true" className={cn(marcador(false, true), '!h-5 !w-5')}><ShoppingBag className="!mt-0 h-3 w-3" /></span><span>Pedido sem ordem de produção: ícone tracejado e selo Sem ordem ({contagem.pedidoSem})</span></li>
                <li><span aria-hidden="true" className={cn(marcador(true, false), '!h-5 !w-5')}><Boxes className="!mt-0 h-3 w-3" /></span><span>Reposição de estoque com ordem ({contagem.reposicaoCom})</span></li>
                <li><span aria-hidden="true" className={cn(marcador(true, true), '!h-5 !w-5')}><Boxes className="!mt-0 h-3 w-3" /></span><span>Reposição de estoque sem ordem: ícone tracejado e selo Sem ordem ({contagem.reposicaoSem})</span></li>
                <li aria-hidden="true" className="!block h-px bg-border" />
                <li><CalendarClock className="h-3.5 w-3.5" /><span>Término provável: data calculada para concluir a produção; sem ordem, é uma estimativa se ela for criada hoje. Solicitado: data de entrega usada como prazo pelo cliente ou pela reposição</span></li>
                <li><CheckCircle2 className="h-3.5 w-3.5 text-success" /><span>No prazo: a previsão termina dentro do prazo</span></li>
                <li  data-testid="legenda-atrasado" title="O prazo de entrega ou de produção já venceu"><CalendarX className="h-3.5 w-3.5 text-destructive" /><span className={contaPrazo('atrasado') ? 'font-semibold text-destructive' : ''}>Atrasado: o prazo já venceu ({contaPrazo('atrasado')})</span></li>
                <li  data-testid="legenda-risco" title="Ainda no prazo, mas a previsão termina depois dele: por ordens em andamento à frente, pelo tempo para produzir ou por falta de material ou máquina"><AlarmClock className="h-3.5 w-3.5 text-warning" /><span className={contaPrazo('risco') ? 'font-semibold text-warning' : ''}>Pode atrasar: ordens em andamento à frente (fila), tempo para produzir (tempo) ou falta de material, ficha ou máquina (bloqueio) ({contaPrazo('risco')})</span></li>
                <li><Cog className="h-3.5 w-3.5" /><span>Máquina que vai produzir</span></li>
                <li><PackageCheck className="h-3.5 w-3.5 text-success" /><span>Matéria-prima disponível</span></li>
                <li><PackageX className="h-3.5 w-3.5 text-destructive" /><span>Falta matéria-prima, sem compra a caminho (quantidade e material)</span></li>
                <li><Truck className="h-3.5 w-3.5 text-warning" /><span>Falta matéria-prima, com compra a caminho (data de chegada)</span></li>
                {!somenteAjustes && <li><Star className="h-3.5 w-3.5" /><span>Marcar ou tirar a prioridade da ordem</span></li>}
                <li><Lock className="h-3.5 w-3.5" /><span>Travada: entrega programada, posição fixa na fila</span></li>
                <li><CheckCheck className="h-3.5 w-3.5 text-warning" /><span>Falta finalizar: produção apontada, a ordem ainda precisa ser finalizada</span></li>
              </ul>
            </DialogContent>
          </Dialog>
          {controles.juntar && <Button type="button" variant="ghost" aria-pressed={controles.juntar.ativo} onClick={controles.juntar.alternar} className={cn('h-8 gap-1 rounded-md border px-2 text-[11px] font-semibold', controles.juntar.ativo ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border/60 bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground')}><Layers className="h-3.5 w-3.5" />Juntar itens</Button>}
        </div>
      </div>
    </div>
    {!linhas.length && <Vazio>Nenhuma ordem aberta, item de pedido a produzir ou necessidade de reposição de estoque mínimo encontrada.</Vazio>}
    <ol className="space-y-1.5">{linhas.map((l, n) => {
      const prazo = prazoDaLinha(l, hoje, planoPrazo), mat = materiaDaLinha(l), inicioGrupo = n === 0 || linhas[n - 1].reposicao !== l.reposicao;
      const a = controles.acoes(l.id), aberto = ampliados.includes(l.id);
      const extras = l.necessidade == null && renderizarAcoes?.(l.id), liberar = l.necessidade == null && !l.faltaFinalizar && a.podeLiberar, temRodape = somenteAjustes || l.necessidade != null || !!extras || !!liberar;
      const p = l.plano, produto = dados.produzidos.find(x => x.id === l.produtoId), pendente = l.necessidade != null;
      const previsto = p?.fim ? dataBr(p.fim) : l.simulado?.fim ? dataBr(l.simulado.fim) : null, solicitado = p ? dataBr(p.dataNecessaria) : l.prazo ? dataBr(l.prazo) : null;
      return <Fragment key={l.id}>
      {inicioGrupo && <li aria-hidden="true" data-testid="agenda-grupo" className="flex items-center gap-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{l.reposicao ? <Boxes className="h-3.5 w-3.5 text-success" /> : <ShoppingBag className="h-3.5 w-3.5 text-primary" />}{l.reposicao ? 'Reposição de estoque mínimo' : 'Itens dos pedidos'}<span className="h-px flex-1 bg-border" /></li>}
      <li data-testid="agenda-linha-pedido" data-reposicao={l.reposicao} data-ordem={pendente ? 'sem' : 'com'} data-prazo={prazo.situacao} className={cn('min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md', prazo.situacao === 'atrasado' ? 'border-destructive/50' : prazo.situacao === 'risco' ? 'border-warning/60' : 'border-border')}>
        <div className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 p-2.5', COLUNAS)}>
          <div className="flex min-w-0 items-center gap-2.5 max-lg:flex-1 max-lg:basis-44">
            <span aria-hidden="true" className={marcador(l.reposicao, pendente)}>{l.reposicao ? <Boxes className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}</span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline gap-2">
                <p className="min-w-0 break-words text-sm font-semibold leading-5">{nomes.produto(l.produtoId)}</p>
                <span className="shrink-0 rounded-full bg-muted px-2 text-xs font-semibold tabular-nums leading-5" title="Quantidade a produzir">{l.faltaFinalizar ? 'Tudo apontado' : `${qtd(l.quantidade)} ${produto?.unidade || 'un'}`}</span>
              </div>
              <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4 text-muted-foreground">
                {pendente
                  ? <span data-testid="agenda-linha-ordem" className="shrink-0 rounded-full border border-dashed border-warning px-1.5 font-semibold text-warning">Sem ordem</span>
                  : <span data-testid="agenda-linha-ordem" className="shrink-0 font-semibold text-foreground">{l.faltaFinalizar ? `OP nº ${l.numero}` : `${l.posicao}º da fila · OP nº ${l.numero}`}</span>}
                <span className={cn('min-w-0 break-words', l.reposicao && 'text-success')} data-testid="agenda-linha-cliente">{l.cliente}{l.pedido ? ` · Pedido ${l.pedido}` : ''}</span>
              </p>
            </div>
          </div>
          <div className={cn('flex min-w-0 flex-wrap items-center gap-1 max-lg:order-4 max-lg:w-full lg:flex-col lg:items-start', prazo.situacao === 'sem_prazo' && !l.faltaFinalizar && !(!pendente && a.travada) && 'max-lg:hidden')} data-testid="agenda-linha-prazo">
            {prazo.situacao === 'atrasado' && <Selo icone={CalendarX} tom="ruim" title={`Atrasado há ${prazo.dias} dia(s)`}>Atrasado {prazo.dias} d</Selo>}
            {prazo.situacao === 'risco' && <Selo icone={AlarmClock} tom="aviso" title={`Pode atrasar${prazo.dias ? ` ${prazo.dias} dia(s)` : ''}: ${prazo.motivo === 'fila' ? 'ordens em andamento à frente' : prazo.motivo === 'tempo' ? 'tempo para produzir' : 'sem material, ficha ou máquina'}`}>{prazo.dias ? `+${prazo.dias} d` : 'Risco'} · {prazo.motivo === 'fila' ? 'fila' : prazo.motivo === 'tempo' ? 'tempo' : 'bloqueio'}</Selo>}
            {prazo.situacao === 'no_prazo' && <Selo icone={CheckCircle2} tom="bom" title="A previsão termina dentro do prazo">No prazo</Selo>}
            {prazo.situacao === 'sem_prazo' && !l.faltaFinalizar && <span className="text-[11px] text-muted-foreground max-lg:hidden" title="Sem prazo definido">Sem prazo</span>}
            {l.faltaFinalizar && <Selo icone={CheckCheck} tom="aviso" title="Produção apontada · falta finalizar a ordem">Falta finalizar</Selo>}
            {!pendente && !l.faltaFinalizar && a.travada && <Selo icone={Lock} title="Entrega programada · posição travada">Travada</Selo>}
          </div>
          <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-[6.5rem_3.5rem_minmax(0,1fr)_minmax(0,1.2fr)] max-lg:order-3 max-lg:w-full max-lg:rounded-lg max-lg:bg-muted/40 max-lg:px-2 max-lg:py-1.5">
            <Campo rotulo="Término provável" data-testid="agenda-linha-termino" title={`Data provável de término da produção: ${previsto ?? 'sem previsão'}${!p && l.simulado?.fim ? ' (se a ordem for criada hoje)' : ''}`}><span className={previsto ? 'font-semibold text-foreground' : 'font-normal text-muted-foreground'}>{previsto ?? 'Sem previsão'}</span></Campo>
            <Campo rotulo="Solicitado" title={`Solicitado: ${solicitado ?? 'sem ajuste de data'}`}>{solicitado?.slice(0, 5) ?? '—'}</Campo>
            <Campo rotulo="Máquina" className={p?.bloqueio && p.bloqueio !== 'sem_materia' ? 'text-destructive' : undefined}>{p?.etapas.length ? <>{[...new Set(p.etapas.map(e => nomes.maquina(e.maquinaId)))].join(', ')}{maquinasSimultaneas(p).length > 1 && <span data-testid="agenda-linha-simultanea" className="block text-[11px] font-medium text-warning">Dividida: não cabe no turno</span>}</> : l.faltaFinalizar ? 'Encerrada' : p?.bloqueio === 'sem_ficha' ? 'Sem ficha' : p?.bloqueio && p.bloqueio !== 'sem_materia' ? 'Sem máquina' : 'A definir'}</Campo>
            {p?.motivoNaoDistribuida && <div className="col-span-full rounded-md border bg-muted/30 px-2 py-1 text-xs text-muted-foreground" data-testid="agenda-linha-qualidade">{p.motivoNaoDistribuida}</div>}
            <Campo rotulo="Matéria-prima" data-testid="agenda-linha-materia" data-situacao={mat.situacao}>
              {mat.situacao === 'cobre' && <span className="text-success" title="Matéria-prima disponível">Disponível</span>}
              {mat.situacao === 'sem_dados' && <span className="font-normal text-muted-foreground" title={l.faltaFinalizar ? undefined : p?.bloqueio === 'sem_ficha' || !produto?.ficha_producao ? 'Sem ficha de produção para conferir a matéria-prima' : 'Sem matéria-prima a conferir'}>{l.faltaFinalizar ? '—' : p?.bloqueio === 'sem_ficha' || !produto?.ficha_producao ? 'Sem ficha' : 'Nada a conferir'}</span>}
              {mat.faltas.map(f => { const Icone = f.chegaEm ? Truck : PackageX; return <span key={f.produtoId} className={cn('flex min-w-0 items-start gap-1', f.chegaEm ? 'text-warning' : 'text-destructive')} title={`Falta ${qtd(f.falta)} ${f.unidade} de ${nomes.produto(f.produtoId)}${f.chegaEm ? ` · compra chega em ${dataBr(f.chegaEm)}` : ' · sem compra'}`}><Icone className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">−{qtd(f.falta)} {f.unidade} {nomes.produto(f.produtoId)}{f.chegaEm ? ` · ${dataBr(f.chegaEm).slice(0, 5)}` : ''}</span></span>; })}
            </Campo>
          </dl>
          <div className="flex items-center justify-end gap-1 max-lg:order-2 max-lg:self-start">
            {!somenteAjustes && !pendente && !l.faltaFinalizar && <>
              <Button size="icon" variant="outline" className="h-7 w-7" title="Subir na fila" aria-label={`Subir OP nº ${l.numero}`} disabled={!a.podeSubir} onClick={a.subir}><ArrowUp className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="outline" className="h-7 w-7" title="Descer na fila" aria-label={`Descer OP nº ${l.numero}`} disabled={!a.podeDescer} onClick={a.descer}><ArrowDown className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant={a.prioridade ? 'default' : 'outline'} className="h-7 w-7" title={a.prioridade ? 'Prioridade marcada' : 'Priorizar'} aria-pressed={a.prioridade} aria-label={`${a.prioridade ? 'Tirar prioridade da' : 'Priorizar'} OP nº ${l.numero}`} disabled={a.travada || controles.gravando} onClick={a.priorizar}><Star className="h-3.5 w-3.5" /></Button>
            </>}
            <Button size="icon" variant="ghost" className="h-7 w-7" title={aberto ? 'Recolher detalhes' : 'Ver detalhes, ciclo e matérias-primas'} onClick={() => ampliar(l.id)} aria-expanded={aberto} aria-controls={`detalhes-${l.id}`} aria-label={`${aberto ? 'Recolher' : 'Ampliar'} item ${l.numero != null ? `OP nº ${l.numero}` : l.cliente}`}>{aberto ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}</Button>
          </div>
        </div>
        {temRodape && <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t bg-muted/30 px-2.5 py-1.5" data-testid="agenda-linha-rodape">
          {pendente && <p className="min-w-0 flex-1 basis-40 break-words text-[11px] text-muted-foreground">{l.necessidade}</p>}
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
            {somenteAjustes && <AjustesItemProducao linha={l} dados={dados} recarregar={recarregar} />}
            {!somenteAjustes && pendente && renderizarReposicao?.(l)}
            {!somenteAjustes && liberar && <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={a.liberar}>Liberar posição</Button>}
            {!somenteAjustes && extras}
          </div>
        </div>}
        {aberto && <div id={`detalhes-${l.id}`} data-testid="agenda-item-ampliado" className={cn('mx-2.5 mb-2.5 space-y-3 rounded-lg border bg-background p-3', temRodape && 'mt-2.5')}>
          <Titulo>{nomes.produto(l.produtoId)} · {l.cliente}</Titulo>
          {pendente ? <><p className="text-sm text-muted-foreground">{l.necessidade} · Aqui você ajusta a data de entrega usada como prazo no planejamento. Nenhuma ordem será criada ao salvar o ajuste.</p>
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

import { useMemo, useState } from "react";
import { CalendarCheck, CalendarX, Clock, ListOrdered, PackageX, TriangleAlert } from "lucide-react";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { montarEntrada, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { fichaDaSequencia, type LinhaSequencia, type QuebraProducao } from "@/lib/producao/fichaSequencia";
import { planejar } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, duracao, nomesDe, SeloMotivo } from "./comum";
import { EstadoVazio, Indicador, OpcaoCartao } from "./visual";

type Filtro = "todas" | "quebra" | "prazo";
/** One number with its label, used for the time breakdown of an order. */
const Tempo = ({ rotulo, valor, detalhe, forte }: { rotulo: string; valor: number; detalhe?: string; forte?: boolean }) =>
  <div className={cn("min-w-0 rounded-md px-2 py-1.5", forte ? "bg-primary/10" : "bg-muted/50")}><p className="truncate text-[11px] text-muted-foreground">{rotulo}</p><p className={cn("text-sm font-semibold leading-tight", forte && "text-primary")}>{valor > 0 ? duracao(valor) : "—"}</p>{detalhe && <p className="truncate text-[11px] text-muted-foreground">{detalhe}</p>}</div>;

/** Complete production sheet: every order in sequence with its time, the raw material carried from one to the next, breaks and deadlines. */
export function FichaSequenciaProducao({ dados, hoje }: { dados: DadosProducao; hoje: string }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const ficha = useMemo(() => fichaDaSequencia(planejar(montarEntrada(dados, hoje)), hoje), [dados, hoje]);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const ordem = (id: string) => dados.ordens.find(o => o.id === id)!;
  const descrever = (q: QuebraProducao) => q.tipo === "sem_ficha" ? "Produto sem ficha de produção válida" : q.tipo === "sem_maquina" ? "Nenhuma máquina disponível para produzir"
    : q.tipo === "sem_materia" ? `Falta ${qtd(q.falta ?? 0)} ${q.unidade} de ${nomes.produto(q.produtoId)}, sem compra que cubra`
    : q.tipo === "aguarda_materia" ? `Falta ${qtd(q.falta ?? 0)} ${q.unidade} de ${nomes.produto(q.produtoId)}: só começa quando a compra chegar, em ${dataBr(q.data)}`
    : `${nomes.maquina(q.maquinaId)} sem operador em ${(q.datas ?? []).slice(0, 3).map(dataBr).join(", ")}${(q.datas ?? []).length > 3 ? "…" : ""}`;
  const prazo = (l: LinhaSequencia) => l.prazo.dias == null ? "sem previsão de produzir" : l.prazo.dias > 0 ? `${l.prazo.dias} dia(s) depois do solicitado` : l.prazo.dias < 0 ? `${-l.prazo.dias} dia(s) de folga` : "no dia solicitado";
  const visiveis = ficha.linhas.filter(l => filtro === "todas" || (filtro === "quebra" ? l.quebras.length > 0 : l.prazo.emRisco));

  if (!ficha.linhas.length) return <EstadoVazio icone={ListOrdered} titulo="Nenhuma ordem na sequência de produção">A ficha completa aparece quando houver ordens abertas. Monte a fila na aba Prioridades e fila.</EstadoVazio>;
  return <div className="space-y-3" data-testid="ficha-sequencia">
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Indicador icone={ListOrdered} rotulo="Ordens na sequência" valor={ficha.linhas.length} tom="primario" aoClicar={() => setFiltro("todas")} />
      <Indicador icone={PackageX} rotulo="Vão dar quebra" valor={ficha.comQuebra} detalhe={ficha.comQuebra ? "falta matéria-prima, máquina ou operador" : "nada impede a produção"} tom={ficha.comQuebra ? "ruim" : "bom"} aoClicar={() => setFiltro("quebra")} testId="ficha-quebras" />
      <Indicador icone={CalendarX} rotulo="Prazo que pode não ser cumprido" valor={ficha.prazosEmRisco} detalhe={ficha.prazosEmRisco ? "previsão depois do solicitado" : "todas dentro do prazo"} tom={ficha.prazosEmRisco ? "ruim" : "bom"} aoClicar={() => setFiltro("prazo")} testId="ficha-prazos" />
      <Indicador icone={Clock} rotulo="Tempo total de máquina" valor={duracao(ficha.tempos.total)} detalhe={`${duracao(ficha.tempos.producao)} produzindo · ${duracao(ficha.tempos.total - ficha.tempos.producao)} em preparação, trocas e limpeza`} />
    </div>
    <div className="grid gap-2 sm:grid-cols-3" aria-label="O que mostrar">
      <OpcaoCartao titulo="Toda a sequência" texto={`${ficha.linhas.length} ordem(ns), na ordem em que serão produzidas`} marcado={filtro === "todas"} aoEscolher={() => setFiltro("todas")} />
      <OpcaoCartao titulo="Só as que vão dar quebra" texto={`${ficha.comQuebra} ordem(ns) com algo que impede a produção`} marcado={filtro === "quebra"} aoEscolher={() => setFiltro("quebra")} />
      <OpcaoCartao titulo="Só os prazos em risco" texto={`${ficha.prazosEmRisco} ordem(ns) previstas para depois do solicitado`} marcado={filtro === "prazo"} aoEscolher={() => setFiltro("prazo")} />
    </div>
    <p className="text-xs text-muted-foreground">O saldo de cada matéria-prima é calculado em sequência: o que sobra de uma ordem é o que a próxima encontra. Compras a caminho entram na data prevista de chegada. O tempo soma preparação da máquina, trocas de bobina, produção e limpeza.</p>
    {!visiveis.length && <EstadoVazio titulo={filtro === "quebra" ? "Nenhuma ordem vai dar quebra" : "Nenhum prazo em risco"}>A sequência atual pode ser produzida como planejado.</EstadoVazio>}

    <ol className="space-y-3">{visiveis.map(l => { const o = ordem(l.ordem.id), r = l.ordem;
      return <li key={r.id} data-testid="linha-sequencia" className={cn("space-y-3 rounded-xl border bg-card p-3 shadow-sm", l.quebras.length ? "border-destructive/50" : l.prazo.emRisco && "border-warning/60")}>
        <div className="flex flex-wrap items-start gap-2">
          <span title="Posição na sequência" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{l.posicao}</span>
          <div className="min-w-0 flex-1 basis-56 space-y-1">
            <p className="break-words text-sm font-semibold sm:text-base">OP nº {o.numero} · {nomes.produto(o.produto_id)}</p>
            <SeloMotivo ordem={o} dados={dados} />
            <p className="text-xs text-muted-foreground">Produzir {qtd(restante(o))} de {qtd(o.quantidade)}{r.etapas.length ? ` · ${[...new Set(r.etapas.map(e => nomes.maquina(e.maquinaId)))].join(", ")} · de ${dataBr(r.inicio)} a ${dataBr(r.fim)}` : ""}</p>
          </div>
          <div data-testid="prazo-sequencia" className={cn("grid w-full shrink-0 grid-cols-2 gap-x-3 rounded-lg px-3 py-2 text-xs sm:w-auto", l.prazo.emRisco ? "bg-destructive/10" : "bg-success/10")}>
            <span className="text-muted-foreground">Solicitada</span><span className="text-muted-foreground">Prevista</span>
            <strong className="text-sm">{dataBr(l.prazo.solicitada)}</strong><strong className={cn("text-sm", l.prazo.emRisco ? "text-destructive" : "text-success")}>{l.prazo.prevista ? dataBr(l.prazo.prevista) : "—"}</strong>
            <span className={cn("col-span-2 flex items-center gap-1 font-medium", l.prazo.emRisco ? "text-destructive" : "text-success")}>{l.prazo.emRisco ? <CalendarX className="h-3.5 w-3.5 shrink-0" /> : <CalendarCheck className="h-3.5 w-3.5 shrink-0" />}{prazo(l)}</span>
          </div>
        </div>

        {!!l.quebras.length && <ul className="space-y-1 rounded-lg border border-destructive/40 bg-destructive/5 p-2" data-testid="quebras-sequencia">
          <li className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-destructive"><TriangleAlert className="h-3.5 w-3.5 shrink-0" />Vai dar quebra de produção</li>
          {l.quebras.map((q, i) => <li key={i} className="break-words text-sm">{descrever(q)}</li>)}
        </ul>}

        {!!r.etapas.length && <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5" aria-label="Tempos de produção">
          <Tempo rotulo="Preparação da máquina" valor={l.tempos.setup} detalhe={r.etapas.some(e => e.setupEvitado > 0) ? "evitada: segue o item anterior" : undefined} />
          <Tempo rotulo="Trocas de bobina" valor={l.tempos.trocas} detalhe={l.tempos.reposicoes ? `${l.tempos.reposicoes} troca(s) durante a produção` : undefined} />
          <Tempo rotulo="Produção" valor={l.tempos.producao} />
          <Tempo rotulo="Parada para limpeza" valor={l.tempos.limpeza} />
          <Tempo rotulo="Tempo total" valor={l.tempos.total} forte />
        </div>}

        {!!r.materiais.length && <div className="space-y-1" aria-label="Matérias-primas">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Matérias-primas desta ordem</p>
          {r.materiais.map(m => { const falta = (m.saldoDepois ?? 0) < 0, espera = m.disponivelEm != null && m.disponivelEm > hoje;
            return <div key={m.grupoId} data-testid="materia-sequencia" className={cn("grid grid-cols-3 items-center gap-x-2 gap-y-1 rounded-lg border-l-4 px-2 py-1.5 text-xs sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]", m.disponivelEm == null ? "border-destructive bg-destructive/5" : espera ? "border-warning bg-warning/5" : "border-success bg-success/5")}>
              <p className="col-span-3 min-w-0 break-words text-sm font-medium sm:col-span-1">{nomes.produto(m.produtoId)}{m.substitutoDe && <span className="block text-xs font-normal text-warning">substituto de {nomes.produto(m.substitutoDe)}</span>}</p>
              <p><span className="block text-muted-foreground">Saldo ao chegar</span><strong>{qtd(m.saldoAntes ?? 0)} {m.unidade}</strong></p>
              <p><span className="block text-muted-foreground">Necessário</span><strong>{qtd(m.quantidade)} {m.unidade}</strong></p>
              <p><span className="block text-muted-foreground">{falta ? "Falta" : "Sobra para a próxima"}</span><strong className={cn(falta && "text-destructive")}>{qtd(Math.abs(m.saldoDepois ?? 0))} {m.unidade}</strong></p>
              <span className="col-span-3 sm:col-span-1 sm:justify-self-end">{m.disponivelEm == null ? <Chip tom="ruim">Sem saldo nem compra</Chip> : espera ? <Chip tom="aviso">Aguarda compra até {dataBr(m.disponivelEm)}</Chip> : <Chip tom="bom">Tem saldo</Chip>}</span>
            </div>; })}
        </div>}
      </li>; })}</ol>
  </div>;
}

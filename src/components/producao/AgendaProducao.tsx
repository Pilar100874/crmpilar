import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronDown, Clock, Cog, FileText, PackageSearch, ShoppingBag, Boxes, TriangleAlert, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { agendaProducao, type ItemAgenda } from "@/lib/producao/agendaProducao";
import { montarEntrada, type DadosProducao } from "@/lib/producao/dadosProducao";
import { planejar } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, duracao, nomesDe, SeloMotivo, Titulo } from "./comum";
import { EstadoVazio } from "./visual";

const SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const BLOQUEIO = { sem_ficha: "Produto sem ficha de produção", sem_materia: "Sem matéria-prima e sem compra que cubra", sem_maquina: "Nenhuma máquina disponível" } as const;
const DIAS_INICIAIS = 5;

/** Production agenda: each day, who runs what, at what time, how much to make that day and the raw material it takes. */
export function AgendaProducao({ dados, hoje, irAba }: { dados: DadosProducao; hoje: string; irAba: (aba: string) => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const agenda = useMemo(() => { const e = montarEntrada(dados, hoje); return agendaProducao(planejar(e), e); }, [dados, hoje]);
  const [pessoa, setPessoa] = useState("todos"), [mostrar, setMostrar] = useState(DIAS_INICIAIS), [abertos, setAbertos] = useState<Record<string, boolean>>({});
  const pessoas = useMemo(() => [...new Set(agenda.dias.flatMap(d => d.colaboradores.flatMap(c => c.itens.flatMap(i => [...i.equipe, ...(i.apoios ?? []).map(a => a.id)]))))].sort((a, b) => nomes.pessoa(a).localeCompare(nomes.pessoa(b), "pt-BR")), [agenda, nomes]);
  const dias = useMemo(() => agenda.dias.map(d => ({ ...d, colaboradores: d.colaboradores.map(c => ({ ...c, itens: c.itens.filter(i => pessoa === "todos" || (i.equipe.includes(pessoa) || i.apoios?.some(a => a.id === pessoa))) })).filter(c => c.itens.length) })).filter(d => d.colaboradores.length), [agenda, pessoa]);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id)!;
  const unidade = (id: string) => dados.produzidos.find(p => p.id === id)?.unidade ?? "un";

  if (!agenda.dias.length && !agenda.semAgenda.length) return <EstadoVazio icone={CalendarDays} titulo="Nenhuma agenda para mostrar">Quando houver ordens de produção abertas, o sistema monta a agenda sozinho: quem produz o quê, em que horário e com qual matéria-prima.</EstadoVazio>;
  return <div className="space-y-3" data-testid="agenda-producao">
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 text-sm"><p className="min-w-0 flex-1 basis-56">Quer ver o ciclo completo do dia, com a sequência de cada máquina, limpeza, pessoas e matéria-prima?</p><Button size="sm" asChild><Link to="/producao/agenda">Abrir a Agenda de Produção</Link></Button></div>
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 shadow-sm" data-testid="agenda-pedidos">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><ShoppingBag className="h-4 w-4" /></span>
        <p className="min-w-0 flex-1 text-sm"><span className="block text-xs text-muted-foreground">Pedidos de clientes · {agenda.ordensPedido} ordem(ns)</span><span className="block font-semibold">{agenda.terminaPedidos ? `Tudo pronto em ${dataBr(agenda.terminaPedidos)}` : agenda.ordensPedido ? "Sem previsão de término" : "Nenhum na fila"}</span></p>
      </div>
      <div className="flex min-w-0 items-center gap-3 rounded-xl border bg-card p-3 shadow-sm" data-testid="agenda-demais">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success"><Boxes className="h-4 w-4" /></span>
        <p className="min-w-0 flex-1 text-sm"><span className="block text-xs text-muted-foreground">Reposição de estoque e demais · {agenda.ordensDemais} ordem(ns)</span><span className="block font-semibold">{agenda.terminaTudo ? `Fila inteira pronta em ${dataBr(agenda.terminaTudo)}` : "Sem previsão de término"}</span></p>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2.5">
      <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 basis-40 text-sm">Ver a agenda de</p>
      <Select value={pessoa} onValueChange={setPessoa}>
        <SelectTrigger className="h-9 w-full sm:w-64" aria-label="Colaborador" data-testid="agenda-colaborador"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="todos">Todos os colaboradores</SelectItem>{pessoas.map(id => <SelectItem key={id} value={id}>{nomes.pessoa(id)}</SelectItem>)}</SelectContent>
      </Select>
    </div>

    {!dias.length && <EstadoVazio titulo="Este colaborador não tem nada agendado" />}
    {dias.slice(0, mostrar).map(d => { const aberto = abertos[d.dia] ?? d.dia === dias[0].dia, lista = d.colaboradores.flatMap(c => c.itens);
      const semMaterial = lista.filter(i => i.materiais.some(m => m.sobra < -1e-9)).length, faltaGente = lista.filter(i => i.faltamPessoas > 0).length;
      return <section key={d.dia} className="min-w-0 rounded-xl border bg-card shadow-sm" data-testid="agenda-dia">
        <button type="button" aria-expanded={aberto} onClick={() => setAbertos(a => ({ ...a, [d.dia]: !aberto }))} className="flex w-full flex-wrap items-center gap-2 p-3 text-left">
          <CalendarDays className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 basis-40"><span className="block text-sm font-semibold sm:text-base">{d.dia === hoje ? "Hoje · " : ""}{SEMANA[new Date(d.dia + "T00:00:00Z").getUTCDay()]}, {dataBr(d.dia)}</span><span className="block text-xs text-muted-foreground">{d.colaboradores.length} colaborador(es) · {lista.length} item(ns) · {duracao(lista.reduce((s, i) => s + i.minutos, 0))}</span></span>
          {!!semMaterial && <Chip tom="ruim">{semMaterial} sem material</Chip>}{!!faltaGente && <Chip tom="aviso">{faltaGente} com equipe incompleta</Chip>}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")} />
        </button>
        {aberto && <div className="space-y-3 border-t p-3">{d.colaboradores.map(c => <div key={c.id ?? "sem"} className="min-w-0 space-y-2" data-testid="agenda-colaborador-bloco">
          <div className="flex flex-wrap items-center gap-2">
            <UserRound className="h-4 w-4 shrink-0 text-primary" />
            <p className="min-w-0 flex-1 basis-32 break-words text-sm font-semibold">{c.id ? nomes.pessoa(c.id) : "Sem operador livre"}</p>
            <Chip>{c.itens.length} item(ns) · {duracao(c.itens.reduce((s, i) => s + i.minutos, 0))}</Chip>
          </div>
          {!c.id && <p className="text-xs text-muted-foreground">Estes itens ficaram sem responsável: ou nenhum usuário está habilitado para a máquina, ou os habilitados já estão em outra máquina no mesmo horário ou faltaram. Vincule mais operadores no cadastro da máquina ou ajuste a fila.</p>}
          <div className="grid gap-2 lg:grid-cols-2">{c.itens.map(i => <CartaoItem key={`${i.ordemId}-${i.etapa}-${i.parte}`} i={i} />)}</div>
        </div>)}</div>}
      </section>; })}
    {dias.length > mostrar && <Button variant="outline" className="w-full" onClick={() => setMostrar(m => m + DIAS_INICIAIS)}>Mostrar mais dias ({dias.length - mostrar} restante(s))</Button>}

    {!!agenda.semAgenda.length && <section className="space-y-1.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3" data-testid="agenda-sem-data">
      <Titulo lado={<Button size="sm" variant="outline" className="h-7" onClick={() => irAba("previsoes")}>Ver o que falta</Button>}><TriangleAlert className="mr-1 inline h-4 w-4 text-destructive" />{agenda.semAgenda.length} item(ns) sem agenda</Titulo>
      {agenda.semAgenda.map(o => <p key={o.id} className="break-words text-sm">OP nº {o.numero} · {nomes.produto(o.produtoId)} · prazo {dataBr(o.dataNecessaria)} — <span className="text-destructive">{BLOQUEIO[o.bloqueio!]}</span></p>)}
    </section>}
  </div>;

  function CartaoItem({ i }: { i: ItemAgenda }) {
    const o = ordem(i.ordemId), un = unidade(i.produtoId), semMaterial = i.materiais.some(m => m.sobra < -1e-9), emProducao = o.status === "em_producao";
    return <article data-testid="agenda-item" className={cn("min-w-0 space-y-2 rounded-xl border-2 p-3", semMaterial ? "border-destructive/50 bg-destructive/5" : emProducao ? "border-primary/50 bg-primary/5" : "bg-background")}>
      <div className="flex flex-wrap items-start gap-1.5">
        <p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold">{nomes.produto(i.produtoId)}</p>
        <Chip>OP nº {i.numero}</Chip><Chip tom={emProducao ? "bom" : "neutro"}>{emProducao ? "Em produção" : "Agendado"}</Chip>
      </div>
      <SeloMotivo ordem={o} dados={dados} />
      <div className="rounded-lg bg-success px-3 py-2 text-success-foreground">
        <p className="text-[11px] font-medium uppercase tracking-wide opacity-90">{i.dia === hoje ? "Produzir hoje" : `Produzir em ${dataBr(i.dia)}`}</p>
        <p className="text-xl font-bold leading-tight" data-testid="agenda-quantidade">{qtd(i.quantidade)} {un}</p>
        <p className="text-xs opacity-90">de {qtd(i.total)} {un} que faltam{i.partes > 1 ? ` · dia ${i.parte} de ${i.partes}` : ""}</p>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        <p className="min-w-0"><span className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3.5 w-3.5" />Horário</span><span className="block font-medium" data-testid="agenda-horario">{i.inicio} – {i.fim} ({duracao(i.minutos)})</span></p>
        <p className="min-w-0"><span className="flex items-center gap-1 text-muted-foreground"><Cog className="h-3.5 w-3.5" />Máquina · {i.etapa}</span><span className="block break-words font-medium">{nomes.maquina(i.maquinaId)}</span></p>
        <p className="min-w-0"><span className="flex items-center gap-1 text-muted-foreground"><Users className="h-3.5 w-3.5" />Equipe ({i.equipe.length + (i.apoios?.length ?? 0) + i.faltamPessoas})</span><span className="block break-words font-medium">{i.equipe.length ? i.equipe.map(nomes.pessoa).join(", ") : "A definir"}</span></p>
        <p className="min-w-0"><span className="flex items-center gap-1 text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Prazo</span><span className="block font-medium">{dataBr(i.dataNecessaria)}</span></p>
      </div>
      {!!i.apoios?.length && <p className="break-words text-xs"><b>Ajudantes: </b>{i.apoios.map(a => `${nomes.pessoa(a.id)} — ${a.servico}`).join(", ")}</p>}
      <div className="flex flex-wrap gap-1">
        {i.faltamPessoas > 0 && <Chip tom="aviso">Faltam {i.faltamPessoas} pessoa(s) na equipe</Chip>}
        {i.atrasoDias > 0 && <Chip tom="aviso">Termina {i.atrasoDias} dia(s) depois do prazo</Chip>}
        {semMaterial && <Chip tom="ruim">Matéria-prima não cobre este dia</Chip>}
      </div>
      {!!i.materiais.length && <details className="rounded-lg border bg-muted/30 text-xs" data-testid="agenda-materiais">
        <summary className="cursor-pointer px-2.5 py-2 font-medium">Matérias-primas para {qtd(i.quantidade)} {un} ({i.materiais.length})</summary>
        <div className="space-y-1.5 border-t px-2.5 py-2">{i.materiais.map(m => <div key={m.produtoId} className="min-w-0">
          <p className="break-words font-medium">{nomes.produto(m.produtoId)}</p>
          <p className="flex flex-wrap gap-x-3 text-muted-foreground"><span>Necessário {qtd(m.necessario)} {m.unidade}</span><span>Disponível {qtd(Math.max(0, m.disponivel))}</span><span className={m.sobra < -1e-9 ? "font-semibold text-destructive" : "text-success"}>{m.sobra < -1e-9 ? `Falta ${qtd(-m.sobra)}` : `Sobra ${qtd(m.sobra)}`}</span></p>
        </div>)}</div>
      </details>}
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" className="h-8 flex-1 basis-36" asChild><Link to={`/producao/setor?maquina=${i.maquinaId}`}><PackageSearch className="mr-1 h-3.5 w-3.5" />Iniciar ou apontar</Link></Button>
        <Button size="sm" variant="outline" className="h-8 flex-1 basis-36" onClick={() => irAba("ficha")}><FileText className="mr-1 h-3.5 w-3.5" />Ficha de produção</Button>
      </div>
    </article>;
  }
}

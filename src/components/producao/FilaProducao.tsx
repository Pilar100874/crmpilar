import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Bot, ChevronsUp, Layers, ListOrdered, Lock, LockOpen, Sparkles, Star, Undo2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { entregaProgramada, fichasDe, itensDoPlano, montarEntrada, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { compararPlanos, gruposPossiveis, idsTravados, maquinasSimultaneas, moverNaFila, nivelDaOrdem, planejar, sugerirAgrupamentos, ultrapassagens, type GrupoPossivel, type OrdemPlanejada, type Plano } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, duracao, mensagemErro, nomesDe, sb, SeloMotivo, Titulo, Vazio } from "./comum";
import { GerarProducaoAutomatica } from "./GerarProducaoAutomatica";
import { EstadoVazio, OpcaoCartao } from "./visual";

type Fila = { id: string; maquinaId: string | null; nivel: number | null; nivelAutomatico?: number | null }[];
export interface ControlesFilaAgenda {
  /** The grouping tool, shown by the list in its own title row. */
  juntar?: { ativo: boolean; alternar: () => void };
  podeLiberar?: boolean;
  plano: Plano; simulando: boolean; gravando: boolean;
  /** Queue being shown (saved or simulated), so the caller can cascade balances past it. */
  fila: Fila;
  acoes: (id: string) => {
    podeSubir: boolean; podeDescer: boolean; travada: boolean; prioridade: boolean; podeLiberar: boolean;
    subir: () => void; descer: () => void; priorizar: () => void; liberar: () => void;
  };
}
const NIVEIS: Record<number, string> = { 2: "Prioridade definida por você", 1: "Pedidos de clientes", 0: "Reposição de estoque e demais produções" };
const BLOQUEIO = { sem_ficha: "Sem ficha de produção válida", sem_materia: "Sem matéria-prima nem compra que cubra", sem_maquina: "Nenhuma máquina disponível" } as const;

/** Queue with priorities: every change is a simulation until the supervisor approves it. */
export function FilaProducao({ dados, hoje, recarregar, usuarioId, estabelecimentoId, renderizarLinhas, semGeracao, somenteAjustes }: { dados: DadosProducao; hoje: string; recarregar: () => void; usuarioId: string | null; estabelecimentoId: string; renderizarLinhas?: (controles: ControlesFilaAgenda) => ReactNode; /** Order creation lives elsewhere: keep only the sequencing tools. */ semGeracao?: boolean; somenteAjustes?: boolean }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]), fichas = useMemo(() => fichasDe(dados), [dados]);
  const salva: Fila = useMemo(() => montarEntrada(dados, hoje).ordens.map(o => ({ id: o.id, maquinaId: dados.ordens.find(x => x.id === o.id)?.status === 'em_producao' ? o.maquinaId ?? null : null, nivel: o.nivel ?? null, nivelAutomatico: o.nivelAutomatico ?? null })), [dados, hoje]);
  const [painel, setPainel] = useState<"" | "automatico" | "juntar">("");
  const [rascunho, setRascunho] = useState<Fila | null>(null), [gravando, setGravando] = useState(false), [liberadas, setLiberadas] = useState<string[]>([]);
  const { data: podeLiberar } = useQuery({ queryKey: ["producao", "pode-liberar-fila"], queryFn: async () => { const { data, error } = await sb.rpc("producao_pode_liberar_fila"); if (error) throw error; return data === true; } });
  const fila = rascunho ? montarEntrada(dados, hoje, rascunho).ordens.map(o => ({ id: o.id, maquinaId: dados.ordens.find(x => x.id === o.id)?.status === 'em_producao' ? o.maquinaId ?? null : null, nivel: o.nivel ?? null, nivelAutomatico: o.nivelAutomatico ?? null })) : salva, simulando = !!rascunho && JSON.stringify(rascunho) !== JSON.stringify(salva);
  const entradaAtual = useMemo(() => montarEntrada(dados, hoje, salva), [dados, hoje, salva]), atual = useMemo(() => planejar(entradaAtual), [entradaAtual]);
  const entrada = useMemo(() => (simulando ? montarEntrada(dados, hoje, fila) : entradaAtual), [simulando, dados, hoje, fila, entradaAtual]);
  const plano = useMemo(() => (simulando ? planejar(entrada) : atual), [simulando, entrada, atual]);
  const impacto = useMemo(() => compararPlanos(atual, plano), [atual, plano]);
  const agrupamentos = useMemo(() => sugerirAgrupamentos(entrada), [entrada]);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id)!, planejada = new Map(plano.ordens.map(o => [o.id, o]));
  const baseIds = entradaAtual.ordens.map(o => o.id), comEntrega = idsTravados(entradaAtual.ordens), travadas = new Set([...comEntrega].filter(id => !liberadas.includes(id)));
  const descartar = () => { setRascunho(null); setLiberadas([]); };
  /** A move is offered only when the order is not locked and no order would pass ahead of a scheduled delivery. */
  const nivel = new Map(entrada.ordens.map(o => [o.id, nivelDaOrdem(o)]));
  /** Moves happen inside a level (your priorities, customer orders, the rest); the star is what changes the level. */
  const podeMover = (id: string, posicao: number) => !travadas.has(id) && nivel.get(fila[posicao]?.id) === nivel.get(id) && !ultrapassagens(baseIds, moverNaFila(fila, id, posicao).map(x => x.id), travadas).length;
  const inicioDoNivel = (id: string) => fila.findIndex(x => nivel.get(x.id) === nivel.get(id));
  /** Applies a change only when no order would pass ahead of a scheduled delivery. */
  const simular = (nova: Fila, recusa: string) => {
    if (ultrapassagens(baseIds, montarEntrada(dados, hoje, nova).ordens.map(o => o.id), travadas).length) return toast.error(recusa);
    setRascunho(nova);
  };
  const definirNivel = (id: string, novo: number | null) => simular(fila.map(x => (x.id === id ? { ...x, nivel: novo } : x)), "Esta ordem não pode passar à frente de um pedido com entrega programada.");
  const grupos = useMemo(() => (painel === "juntar" ? gruposPossiveis(entrada, { entreNiveis: true }) : []), [painel, entrada]);
  const juntar = (lista: GrupoPossivel[]) => {
    let nova = fila;
    for (const g of lista) { const pos = new Map(g.sequencia.map((id, n) => [id, n])); nova = [...nova].sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0)).map(x => (g.elevadas.includes(x.id) ? { ...x, nivel: g.nivel } : x)); if (lista.length > 1) break; }
    simular(nova, "Este grupo passaria à frente de um pedido com entrega programada.");
  };
  const descreverGrupo = (g: GrupoPossivel) => (g.tipo === "produto" ? `Mesmo item: ${nomes.produto(g.chave)}` : `Mesma matéria-prima (${nomes.produto(g.chave.split("|")[0])}) na ${nomes.maquina(g.chave.split("|")[1])}`);
  const desatualizadas = simulando ? 0 : atual.ordens.filter((o, i) => (o.fim && o.fim !== ordem(o.id).data_prevista) || ordem(o.id).sequencia !== i + 1).length;

  const gravar = async (tipo: string, resumo: string) => {
    setGravando(true);
    const { error } = await sb.rpc("producao_aplicar_plano", { p_itens: itensDoPlano(entrada, plano), p_tipo: tipo, p_resumo: resumo, p_automatico: false });
    setGravando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível aplicar o plano"));
    descartar(); toast.success("Plano aplicado à produção"); recarregar();
  };
  const chips = (r: OrdemPlanejada) => <>
    {r.bloqueio && <Chip tom="ruim">{BLOQUEIO[r.bloqueio]}</Chip>}
    {r.atrasoDias > 0 && <Chip tom="ruim">Atrasa {r.atrasoDias} dia(s)</Chip>}
    {maquinasSimultaneas(r).length > 1 && <Chip tom="aviso">Em {maquinasSimultaneas(r).length} máquinas ao mesmo tempo para não atrasar: {maquinasSimultaneas(r).map(id => nomes.maquina(id)).join(" + ")}</Chip>}
    {r.remanejada && <Chip tom="aviso">Remanejada para {nomes.maquina(r.etapas[0]?.maquinaId)}</Chip>}
    {r.materiais.filter(m => m.substitutoDe).map(m => <Chip key={m.grupoId} tom="aviso">Substituto: {nomes.produto(m.produtoId)} no lugar de {nomes.produto(m.substitutoDe)}</Chip>)}
    {r.materiais.filter(m => m.disponivelEm && m.disponivelEm > hoje).map(m => <Chip key={m.grupoId} tom="aviso">Aguarda {nomes.produto(m.produtoId)} até {dataBr(m.disponivelEm)}</Chip>)}
    {r.etapas.filter(e => e.semOperador.length).map(e => <Chip key={e.etapaId} tom="aviso">{nomes.maquina(e.maquinaId)} sem operador em {e.semOperador.slice(0, 3).map(dataBr).join(", ")}</Chip>)}
    {r.etapas.some(e => e.setupEvitado > 0) && <Chip tom="bom">Setup evitado: {duracao(r.etapas.reduce((s, e) => s + e.setupEvitado, 0))}</Chip>}
  </>;

  if (!fila.length && painel === "automatico") return <GerarProducaoAutomatica dados={dados} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={recarregar} aoFechar={() => setPainel("")} />;
  if (!fila.length && !renderizarLinhas) return <EstadoVazio icone={ListOrdered} titulo="Nenhuma ordem de produção aberta" acao={<div className="flex flex-wrap justify-center gap-2"><Button size="sm" asChild><Link to="/producao/encarregado?aba=ordens&novo=1">Criar ordem de produção</Link></Button><Button size="sm" variant="outline" onClick={() => setPainel("automatico")}><Bot className="mr-1 h-4 w-4" />Gerar tudo automaticamente</Button></div>}>A fila se forma com as ordens abertas. Crie uma ordem ou aprove uma sugestão na aba Reposição de estoque.</EstadoVazio>;
  return <div className="space-y-3" data-testid="fila-producao">
    {renderizarLinhas && !semGeracao && <div className="flex flex-wrap gap-2" aria-label="Ferramentas da produção">{!semGeracao && <Button size="sm" variant="outline" onClick={() => { descartar(); setPainel(painel === "automatico" ? "" : "automatico"); }}><Bot className="mr-1 h-4 w-4" />Gerar tudo automaticamente</Button>}</div>}
    {!renderizarLinhas && <section className="grid gap-2 lg:grid-cols-3" aria-label="Como montar a produção" data-testid="metodo-producao">
      <OpcaoCartao testId="metodo-automatico" icone={Bot} titulo="Gerar tudo automaticamente" texto="O sistema monta a fila sozinho. Você só informa quem veio trabalhar e se há máquina em manutenção." marcado={painel === "automatico"} aoEscolher={() => { descartar(); setPainel(painel === "automatico" ? "" : "automatico"); }} />
      <OpcaoCartao testId="metodo-prioridade" icone={Star} titulo="Definir o que é prioridade" texto="Toque na estrela de um pedido ou de uma reposição de estoque para produzir antes de todo o resto." marcado={false} aoEscolher={() => { setPainel(""); document.querySelector('[data-testid="ordem-fila"]')?.scrollIntoView({ behavior: "smooth", block: "start" }); }} lado={<span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{fila.filter(x => x.nivel === 2).length} marcada(s)</span>} />
      <OpcaoCartao testId="metodo-juntar" icone={Layers} titulo="Juntar itens" texto="Produza em sequência itens iguais ou de mesma matéria-prima e máquina, se você quiser." marcado={painel === "juntar"} aoEscolher={() => setPainel(painel === "juntar" ? "" : "juntar")} />
    </section>}
    {painel === "automatico" && <GerarProducaoAutomatica dados={dados} hoje={hoje} usuarioId={usuarioId} estabelecimentoId={estabelecimentoId} recarregar={recarregar} aoFechar={() => setPainel("")} />}
    {!somenteAjustes && painel === "juntar" && <Card data-testid="juntar-itens"><CardContent className="space-y-2 p-3">
      <Titulo lado={grupos.some(g => !g.travado && !g.piora && !(g.riscoEntrega && g.elevadas.length) && g.economiaMinutos > 0) && <Button size="sm" variant="outline" onClick={() => juntar(grupos.filter(g => !g.travado && !g.piora && !(g.riscoEntrega && g.elevadas.length) && g.economiaMinutos > 0))}>Juntar o melhor sem atraso</Button>}><Layers className="mr-1 inline h-4 w-4 text-primary" />Itens que podem ser produzidos juntos</Titulo>
      <p className="text-xs text-muted-foreground">Cada ordem continua separada, com o seu pedido e motivo, mas roda uma atrás da outra, sem preparar a máquina de novo. Quando um pedido de cliente e uma reposição têm o mesmo item, a reposição sobe para rodar junto com o pedido. Escolha um grupo para simular; nada muda até você aprovar.</p>
      {!grupos.length ? <Vazio>Não há itens iguais nem de mesma matéria-prima e máquina separados na fila.</Vazio> : grupos.map(g => <div key={g.tipo + g.chave} data-testid="grupo-possivel" className={cn("flex flex-wrap items-center gap-2 rounded-lg border p-2", g.travado && "bg-muted/40")}>
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <p className="break-words text-sm font-medium">{descreverGrupo(g)}</p>
          <p className="break-words text-xs text-muted-foreground">{g.ordemIds.map(id => `OP nº ${ordem(id).numero} (${nomes.motivo(ordem(id))}, ${qtd(restante(ordem(id)))})`).join(" + ")}</p>
          <div className="flex flex-wrap gap-1">
            {g.travado ? <Chip><Lock className="mr-1 h-3 w-3" />Passaria à frente de entrega programada</Chip> : <>
              <Chip tom={g.economiaMinutos > 0 ? "bom" : "neutro"}>{g.economiaMinutos > 0 ? `Economiza ${duracao(g.economiaMinutos)} de preparação` : "Sem economia de preparação"}</Chip>
              {g.novasAtrasadas > 0 ? <Chip tom="ruim">{g.novasAtrasadas} ordem(ns) passam a atrasar</Chip> : g.piora ? <Chip tom="aviso">Aumenta um atraso que já existe</Chip> : <Chip tom="bom">Não atrasa ninguém</Chip>}
              {!!g.elevadas.length && <Chip tom="aviso">{g.elevadas.length} sobe(m) para rodar junto</Chip>}
              {g.riscoEntrega && <Chip tom="ruim">Há pedido com entrega em risco</Chip>}
            </>}
          </div>
        </div>
        <Button size="sm" variant="outline" disabled={g.travado} onClick={() => juntar([g])}>Juntar e simular</Button>
      </div>)}
    </CardContent></Card>}
    <details className={cn("text-xs text-muted-foreground", renderizarLinhas && semGeracao && "hidden")}><summary className="cursor-pointer">Como funcionam as prioridades e as travas?</summary><p className="pt-2">A fila segue três níveis: o que você marcou como prioridade, depois os pedidos de clientes e, por fim, a reposição de estoque. Dentro de cada nível vale a data de entrega, e você pode subir ou descer as ordens. Toda mudança é uma simulação até você aprovar. Pedido com entrega programada pelo vendedor fica com a posição travada: nenhuma outra ordem passa à frente dele{podeLiberar ? "; você tem permissão para liberar a posição" : ""}.</p></details>
    {!somenteAjustes && simulando && <Card className="border-primary/50 bg-primary/5" data-testid="impacto-simulacao"><CardContent className="space-y-2 p-3">
      <Titulo>Simulação — nada foi alterado na produção ainda</Titulo>
      {!impacto.alteradas.length && <p className="text-sm text-muted-foreground">Esta mudança não altera a previsão de nenhuma ordem.</p>}
      {!!impacto.novasAtrasadas.length && <div className="space-y-1"><p className="text-sm font-medium text-destructive">{impacto.novasAtrasadas.length} ordem(ns) passam a atrasar:</p>
        {impacto.novasAtrasadas.map(i => <p key={i.id} className="text-sm">OP nº {i.numero} · {nomes.produto(ordem(i.id).produto_id)} · {nomes.motivo(ordem(i.id))} — de {dataBr(i.antes)} para {i.depois ? dataBr(i.depois) : "sem previsão"} (prazo {dataBr(plano.ordens.find(o => o.id === i.id)?.dataNecessaria)})</p>)}</div>}
      {!!impacto.recuperadas.length && <p className="text-sm text-success">{impacto.recuperadas.length} ordem(ns) voltam ao prazo: {impacto.recuperadas.map(i => `OP nº ${i.numero}`).join(", ")}</p>}
      {impacto.alteradas.filter(i => !i.passouAAtrasar && !i.deixouDeAtrasar).map(i => <p key={i.id} className="text-sm text-muted-foreground">OP nº {i.numero} · {nomes.motivo(ordem(i.id))}: {i.dias > 0 ? `termina ${i.dias} dia(s) depois` : `termina ${-i.dias} dia(s) antes`} ({dataBr(i.depois)})</p>)}
      {!!liberadas.length && <p data-testid="aviso-posicao-liberada" className="text-sm font-medium text-warning">Você liberou a posição de {liberadas.map(id => `OP nº ${ordem(id).numero} (entrega programada para ${dataBr(entregaProgramada(dados, ordem(id)))})`).join(", ")}. Confira a previsão antes de aprovar e avise o vendedor se a data mudar.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" onClick={descartar}>Descartar simulação</Button>
        <Button size="sm" disabled={gravando} onClick={() => gravar("prioridade", `Fila alterada: ${impacto.novasAtrasadas.length} passam a atrasar, ${impacto.recuperadas.length} voltam ao prazo${liberadas.length ? `; posição liberada de ${liberadas.map(id => `OP nº ${ordem(id).numero}`).join(", ")}` : ""}`)}>{gravando ? "Aplicando..." : "Aprovar e aplicar à produção"}</Button>
      </div>
    </CardContent></Card>}

    {!renderizarLinhas && !simulando && desatualizadas > 0 && <Card><CardContent className="flex flex-wrap items-center gap-2 p-3">
      <p className="min-w-0 flex-1 text-sm">A prioridade, posição ou previsão calculada de {desatualizadas} ordem(ns) é diferente do plano gravado.</p>
      <Button size="sm" variant="outline" disabled={gravando} onClick={() => gravar("prioridade", `${desatualizadas} previsão(ões) atualizada(s)`)}>Gravar plano calculado</Button>
    </CardContent></Card>}

    {!renderizarLinhas && !!agrupamentos.length && <Card data-testid="sugestoes-agrupamento"><CardContent className="space-y-2 p-3">
      <Titulo><Sparkles className="mr-1 inline h-4 w-4 text-primary" />Agrupamentos sugeridos</Titulo>
      {agrupamentos.slice(0, 4).map(s => <div key={s.tipo + s.chave} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 text-sm">Produzir em sequência {s.ordemIds.map(id => `OP nº ${ordem(id).numero}`).join(", ")} — {s.tipo === "produto" ? `mesmo produto (${nomes.produto(s.chave)})` : `mesma matéria-prima (${nomes.produto(s.chave.split("|")[0])}) na ${nomes.maquina(s.chave.split("|")[1])}`}. <strong>Economia de {duracao(s.economiaMinutos)}</strong>, sem atrasar nenhuma ordem.</p>
        <Button size="sm" variant="outline" onClick={() => setRascunho(s.sequencia.flatMap(id => fila.filter(f => f.id === id)))}>Simular</Button>
      </div>)}
    </CardContent></Card>}

    {renderizarLinhas ? renderizarLinhas({ plano, simulando, gravando, fila, podeLiberar, juntar: somenteAjustes ? undefined : { ativo: painel === "juntar", alternar: () => setPainel(painel === "juntar" ? "" : "juntar") }, acoes: id => {
      const i = fila.findIndex(x => x.id === id), f = fila[i];
      const podeSubir = !gravando && i > 0 && podeMover(id, i - 1), podeDescer = !gravando && i >= 0 && i < fila.length - 1 && podeMover(id, i + 1);
      return { podeSubir, podeDescer, travada: travadas.has(id), prioridade: f?.nivel === 2, podeLiberar: !gravando && !!podeLiberar && travadas.has(id),
        subir: () => { if (podeSubir) setRascunho(moverNaFila(fila, id, i - 1)); },
        descer: () => { if (podeDescer) setRascunho(moverNaFila(fila, id, i + 1)); },
        priorizar: () => { if (f && !gravando && !travadas.has(id)) definirNivel(id, f.nivel === 2 ? null : 2); },
        liberar: () => { if (!gravando && podeLiberar && travadas.has(id)) setLiberadas([...liberadas, id]); },
      };
    } }) : <div className="space-y-2">
      {fila.map((f, i) => {
        const o = ordem(f.id), r = planejada.get(f.id), maquinas = [...new Set((fichas[o.produto_id]?.etapas ?? []).flatMap(e => e.opcoes.map(x => x.maquina_id)))].filter(id => dados.maquinas.some(m => m.id === id));
        const mudou = impacto.ordens.find(x => x.id === f.id);
        const n = nivel.get(f.id) ?? 0, cabecalho = i === 0 || nivel.get(fila[i - 1].id) !== n;
        return <div key={f.id} className="space-y-2">{cabecalho && <h3 data-testid="nivel-fila" className="flex items-center gap-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{n === 2 && <Star className="h-3.5 w-3.5 fill-current text-warning" />}{NIVEIS[n] ?? NIVEIS[0]}<span className="h-px flex-1 bg-border" /></h3>}<Card data-testid="ordem-fila" className={cn(f.nivel === 2 && "border-warning/50", r && (r.bloqueio || r.atrasoDias > 0) && "border-destructive/50")}><CardContent className="space-y-2 p-3">
          <div className="flex flex-wrap items-start gap-2">
            <span title="Posição na fila" className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i === 0 ? "bg-primary text-primary-foreground" : "bg-muted")}>{i + 1}</span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-medium">OP nº {o.numero} · {nomes.produto(o.produto_id)}</p>
              <SeloMotivo ordem={o} dados={dados} />
              {f.nivel === 1 && !o.orcamento_id && o.motivo !== "pedido_cliente" && <span data-testid="junto-pedidos" className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-xs font-medium text-success"><Layers className="h-3.5 w-3.5 shrink-0" />Roda junto com os pedidos<button type="button" className="inline-flex items-center gap-0.5 underline" onClick={() => definirNivel(f.id, null)}><Undo2 className="h-3 w-3" />voltar ao lugar normal</button></span>}
              {f.nivelAutomatico != null && <span data-testid="junto-automatico" className="inline-flex max-w-full items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-xs font-medium text-success"><Layers className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Junto do pedido enquanto nenhuma entrega está em risco</span></span>}
              {comEntrega.has(f.id) && !travadas.has(f.id) && <span data-testid="posicao-liberada" className="inline-flex max-w-full items-center gap-1 rounded-md bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning"><LockOpen className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Entrega programada para {dataBr(entregaProgramada(dados, o))} — posição liberada por você nesta simulação</span></span>}
              {travadas.has(f.id) && podeLiberar && <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setLiberadas([...liberadas, f.id])}><LockOpen className="mr-1 h-3.5 w-3.5" />Liberar posição</Button>}
              {travadas.has(f.id) && <span data-testid="posicao-travada" className="inline-flex max-w-full items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"><Lock className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Entrega programada para {dataBr(entregaProgramada(dados, o))} — posição travada</span></span>}
              <p className="text-xs text-muted-foreground">Falta produzir {qtd(restante(o))} de {qtd(o.quantidade)} · prazo {dataBr(r?.dataNecessaria)} · previsão <strong className={cn("text-foreground", r && r.atrasoDias > 0 && "text-destructive")}>{r?.fim ? dataBr(r.fim) : "sem previsão"}</strong>{simulando && mudou && mudou.dias !== 0 && <> (antes {dataBr(mudou.antes)})</>}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="icon" variant={f.nivel === 2 ? "default" : "ghost"} className="h-8 w-8" aria-pressed={f.nivel === 2} aria-label={f.nivel === 2 ? `Tirar a prioridade da OP nº ${o.numero}` : `Marcar a OP nº ${o.numero} como prioridade`} title={f.nivel === 2 ? "Tirar a prioridade" : "Marcar como prioridade: produzir antes de todo o resto"} disabled={travadas.has(f.id)} onClick={() => definirNivel(f.id, f.nivel === 2 ? null : 2)}><Star className={cn("h-4 w-4", f.nivel === 2 && "fill-current")} /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Passar para o início do nível" disabled={i === inicioDoNivel(f.id) || !podeMover(f.id, inicioDoNivel(f.id))} onClick={() => setRascunho(moverNaFila(fila, f.id, inicioDoNivel(f.id)))}><ChevronsUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Subir na fila" disabled={i === 0 || !podeMover(f.id, i - 1)} onClick={() => setRascunho(moverNaFila(fila, f.id, i - 1))}><ArrowUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Descer na fila" disabled={i === fila.length - 1 || !podeMover(f.id, i + 1)} onClick={() => setRascunho(moverNaFila(fila, f.id, i + 1))}><ArrowDown className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip>Máquina automática: {r?.etapas[0] ? nomes.maquina(r.etapas[0].maquinaId) : 'nenhuma disponível'}</Chip>
            {r && chips(r)}
          </div>
        </CardContent></Card></div>;
      })}
    </div>}
  </div>;
}

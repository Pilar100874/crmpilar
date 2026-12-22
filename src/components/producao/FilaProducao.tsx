import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUp, Layers, ListOrdered, Lock, LockOpen, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { entregaProgramada, fichasDe, itensDoPlano, montarEntrada, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { compararPlanos, idsTravados, moverNaFila, planejar, sugerirAgrupamentos, ultrapassagens, type OrdemPlanejada } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, duracao, mensagemErro, nomesDe, sb, SeloMotivo, Titulo, Vazio } from "./comum";
import { EstadoVazio } from "./visual";

type Fila = { id: string; maquinaId: string | null }[];
const BLOQUEIO = { sem_ficha: "Sem ficha de produção válida", sem_materia: "Sem matéria-prima nem compra que cubra", sem_maquina: "Nenhuma máquina disponível" } as const;

/** Queue with priorities: every change is a simulation until the supervisor approves it. */
export function FilaProducao({ dados, hoje, recarregar }: { dados: DadosProducao; hoje: string; recarregar: () => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]), fichas = useMemo(() => fichasDe(dados), [dados]);
  const salva: Fila = useMemo(() => montarEntrada(dados, hoje).ordens.map(o => ({ id: o.id, maquinaId: o.maquinaId ?? null })), [dados, hoje]);
  const [rascunho, setRascunho] = useState<Fila | null>(null), [gravando, setGravando] = useState(false), [liberadas, setLiberadas] = useState<string[]>([]);
  const { data: podeLiberar } = useQuery({ queryKey: ["producao", "pode-liberar-fila"], queryFn: async () => { const { data, error } = await sb.rpc("producao_pode_liberar_fila"); if (error) throw error; return data === true; } });
  const fila = rascunho ? montarEntrada(dados, hoje, rascunho).ordens.map(o => ({ id: o.id, maquinaId: o.maquinaId ?? null })) : salva, simulando = !!rascunho && JSON.stringify(rascunho) !== JSON.stringify(salva);
  const entradaAtual = useMemo(() => montarEntrada(dados, hoje), [dados, hoje]), atual = useMemo(() => planejar(entradaAtual), [entradaAtual]);
  const entrada = useMemo(() => (simulando ? montarEntrada(dados, hoje, fila) : entradaAtual), [simulando, dados, hoje, fila, entradaAtual]);
  const plano = useMemo(() => (simulando ? planejar(entrada) : atual), [simulando, entrada, atual]);
  const impacto = useMemo(() => compararPlanos(atual, plano), [atual, plano]);
  const agrupamentos = useMemo(() => sugerirAgrupamentos(entrada), [entrada]);
  const ordem = (id: string) => dados.ordens.find(o => o.id === id)!, planejada = new Map(plano.ordens.map(o => [o.id, o]));
  const baseIds = entradaAtual.ordens.map(o => o.id), comEntrega = idsTravados(entradaAtual.ordens), travadas = new Set([...comEntrega].filter(id => !liberadas.includes(id)));
  const descartar = () => { setRascunho(null); setLiberadas([]); };
  /** A move is offered only when the order is not locked and no order would pass ahead of a scheduled delivery. */
  const podeMover = (id: string, posicao: number) => !travadas.has(id) && !ultrapassagens(baseIds, moverNaFila(fila, id, posicao).map(x => x.id), travadas).length;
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
    {r.remanejada && <Chip tom="aviso">Remanejada para {nomes.maquina(r.etapas[0]?.maquinaId)}</Chip>}
    {r.materiais.filter(m => m.substitutoDe).map(m => <Chip key={m.grupoId} tom="aviso">Substituto: {nomes.produto(m.produtoId)} no lugar de {nomes.produto(m.substitutoDe)}</Chip>)}
    {r.materiais.filter(m => m.disponivelEm && m.disponivelEm > hoje).map(m => <Chip key={m.grupoId} tom="aviso">Aguarda {nomes.produto(m.produtoId)} até {dataBr(m.disponivelEm)}</Chip>)}
    {r.etapas.filter(e => e.semOperador.length).map(e => <Chip key={e.etapaId} tom="aviso">{nomes.maquina(e.maquinaId)} sem operador em {e.semOperador.slice(0, 3).map(dataBr).join(", ")}</Chip>)}
    {r.etapas.some(e => e.setupEvitado > 0) && <Chip tom="bom">Setup evitado: {duracao(r.etapas.reduce((s, e) => s + e.setupEvitado, 0))}</Chip>}
  </>;

  if (!fila.length) return <EstadoVazio icone={ListOrdered} titulo="Nenhuma ordem de produção aberta" acao={<Button size="sm" asChild><Link to="/producao/ordens?novo=1">Criar ordem de produção</Link></Button>}>A fila se forma com as ordens abertas. Crie uma ordem ou aprove uma sugestão na aba Reposição de estoque.</EstadoVazio>;
  return <div className="space-y-3" data-testid="fila-producao">
    <p className="text-xs text-muted-foreground">Pedidos de clientes têm prioridade sobre reposição. A ordem inicial considera as entregas; alterações dentro de cada grupo passam pela simulação. Pedido com entrega programada pelo vendedor fica com a posição travada: não pode ser movido e nenhuma outra ordem passa à frente dele{podeLiberar ? "; você tem permissão para liberar a posição" : ""}.</p>
    {simulando && <Card className="border-primary/50 bg-primary/5" data-testid="impacto-simulacao"><CardContent className="space-y-2 p-3">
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

    {!simulando && desatualizadas > 0 && <Card><CardContent className="flex flex-wrap items-center gap-2 p-3">
      <p className="min-w-0 flex-1 text-sm">A prioridade, posição ou previsão calculada de {desatualizadas} ordem(ns) é diferente do plano gravado.</p>
      <Button size="sm" variant="outline" disabled={gravando} onClick={() => gravar("prioridade", `${desatualizadas} previsão(ões) atualizada(s)`)}>Gravar plano calculado</Button>
    </CardContent></Card>}

    {!!agrupamentos.length && <Card data-testid="sugestoes-agrupamento"><CardContent className="space-y-2 p-3">
      <Titulo><Sparkles className="mr-1 inline h-4 w-4 text-primary" />Agrupamentos sugeridos</Titulo>
      {agrupamentos.slice(0, 4).map(s => <div key={s.tipo + s.chave} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 text-sm">Produzir em sequência {s.ordemIds.map(id => `OP nº ${ordem(id).numero}`).join(", ")} — {s.tipo === "produto" ? `mesmo produto (${nomes.produto(s.chave)})` : `mesma matéria-prima (${nomes.produto(s.chave.split("|")[0])}) na ${nomes.maquina(s.chave.split("|")[1])}`}. <strong>Economia de {duracao(s.economiaMinutos)}</strong>, sem atrasar nenhuma ordem.</p>
        <Button size="sm" variant="outline" onClick={() => setRascunho(s.sequencia.map(id => fila.find(f => f.id === id)!))}>Simular</Button>
      </div>)}
    </CardContent></Card>}

    <div className="space-y-2">
      {fila.map((f, i) => {
        const o = ordem(f.id), r = planejada.get(f.id), maquinas = [...new Set((fichas[o.produto_id]?.etapas ?? []).flatMap(e => e.opcoes.map(x => x.maquina_id)))].filter(id => dados.maquinas.some(m => m.id === id));
        const mudou = impacto.ordens.find(x => x.id === f.id);
        return <Card key={f.id} data-testid="ordem-fila" className={cn(r && (r.bloqueio || r.atrasoDias > 0) && "border-destructive/50")}><CardContent className="space-y-2 p-3">
          <div className="flex flex-wrap items-start gap-2">
            <span title="Posição na fila" className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i === 0 ? "bg-primary text-primary-foreground" : "bg-muted")}>{i + 1}</span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-medium">OP nº {o.numero} · {nomes.produto(o.produto_id)}</p>
              <SeloMotivo ordem={o} dados={dados} />
              {comEntrega.has(f.id) && !travadas.has(f.id) && <span data-testid="posicao-liberada" className="inline-flex max-w-full items-center gap-1 rounded-md bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning"><LockOpen className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Entrega programada para {dataBr(entregaProgramada(dados, o))} — posição liberada por você nesta simulação</span></span>}
              {travadas.has(f.id) && podeLiberar && <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setLiberadas([...liberadas, f.id])}><LockOpen className="mr-1 h-3.5 w-3.5" />Liberar posição</Button>}
              {travadas.has(f.id) && <span data-testid="posicao-travada" className="inline-flex max-w-full items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"><Lock className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Entrega programada para {dataBr(entregaProgramada(dados, o))} — posição travada</span></span>}
              <p className="text-xs text-muted-foreground">Falta produzir {qtd(restante(o))} de {qtd(o.quantidade)} · prazo {dataBr(r?.dataNecessaria)} · previsão <strong className={cn("text-foreground", r && r.atrasoDias > 0 && "text-destructive")}>{r?.fim ? dataBr(r.fim) : "sem previsão"}</strong>{simulando && mudou && mudou.dias !== 0 && <> (antes {dataBr(mudou.antes)})</>}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Passar para o início da fila" disabled={i === 0 || !podeMover(f.id, 0)} onClick={() => setRascunho(moverNaFila(fila, f.id, 0))}><ChevronsUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Subir na fila" disabled={i === 0 || !podeMover(f.id, i - 1)} onClick={() => setRascunho(moverNaFila(fila, f.id, i - 1))}><ArrowUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Descer na fila" disabled={i === fila.length - 1 || !podeMover(f.id, i + 1)} onClick={() => setRascunho(moverNaFila(fila, f.id, i + 1))}><ArrowDown className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={f.maquinaId ?? "auto"} onValueChange={v => setRascunho(fila.map(x => (x.id === f.id ? { ...x, maquinaId: v === "auto" ? null : v } : x)))}>
              <SelectTrigger className="h-8 w-full sm:w-56" aria-label={`Máquina da OP nº ${o.numero}`}><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="auto">Máquina automática{r?.etapas[0] && !f.maquinaId ? ` (${nomes.maquina(r.etapas[0].maquinaId)})` : ""}</SelectItem>{maquinas.map(id => <SelectItem key={id} value={id}>{nomes.maquina(id)}</SelectItem>)}</SelectContent>
            </Select>
            {r && chips(r)}
          </div>
        </CardContent></Card>;
      })}
    </div>
  </div>;
}

import { useMemo, useState } from "react";
import { Bot, CalendarX, Check, Layers, ListOrdered, Lock, UserCheck, UserX, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { montarEntrada, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { reposicoesSugeridas, simularGeracao } from "@/lib/producao/geracaoAutomatica";
import { compararPlanos, ordemAtrasada, planejar } from "@/lib/producao/planejamento";
import { cn } from "@/lib/utils";
import { Chip, mensagemErro, nomesDe, sb, SeloMotivo, Vazio } from "./comum";
import { Indicador, Passos, RodapePassos } from "./visual";

const ETAPAS = ["Quem veio trabalhar", "Máquinas em manutenção", "Conferir e aprovar"];
const BLOQUEIO = { sem_ficha: "Sem ficha de produção válida", sem_materia: "Sem matéria-prima nem compra que cubra", sem_maquina: "Nenhuma máquina disponível" } as const;

const Linha = ({ marcado, fixo, nome, detalhe, aoAlternar, sim, nao, testId }: { marcado: boolean; fixo?: string; nome: string; detalhe?: string; aoAlternar: () => void; sim: string; nao: string; testId: string }) =>
    <button type="button" disabled={!!fixo} aria-pressed={marcado} onClick={aoAlternar} data-testid={testId} className={cn("flex w-full min-w-0 items-center gap-2 rounded-lg border p-2.5 text-left transition-colors", marcado ? "border-destructive/40 bg-destructive/5" : "bg-card hover:border-primary/40", fixo && "cursor-default opacity-90")}>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", marcado ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success")}>{marcado ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}</span>
      <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{nome}</span>{(fixo || detalhe) && <span className="block break-words text-xs text-muted-foreground">{fixo ?? detalhe}</span>}</span>
      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", marcado ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success")}>{marcado ? nao : sim}</span>
    </button>;

/** "Generate everything": two questions (who came to work, which machines are under maintenance) and the system builds the whole queue. */
export function GerarProducaoAutomatica({ dados, hoje, usuarioId, estabelecimentoId, recarregar, aoFechar }: { dados: DadosProducao; hoje: string; usuarioId: string | null; estabelecimentoId: string; recarregar: () => void; aoFechar: () => void }) {
  const equipe = [...new Map([...dados.operadores, ...(dados.ajudantes ?? [])].map(p => [p.id, p])).values()];
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const faltasJa = useMemo(() => new Set(dados.faltas.filter(f => f.data === hoje).map(f => f.funcionario_id)), [dados, hoje]);
  const paradasJa = useMemo(() => new Set([...dados.paradas.map(p => p.maquina_id), ...dados.maquinas.filter(m => m.em_manutencao).map(m => m.id)]), [dados]);
  const sugestoes = useMemo(() => reposicoesSugeridas(dados), [dados]);
  const [passo, setPasso] = useState(0), [ausentes, setAusentes] = useState<string[]>([]), [manutencao, setManutencao] = useState<string[]>([]), [comReposicao, setComReposicao] = useState(true), [gravando, setGravando] = useState(false);
  const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter(x => x !== id) : [...lista, id]);

  const atual = useMemo(() => planejar(montarEntrada(dados, hoje)), [dados, hoje]);
  const resultado = useMemo(() => (passo === 2 ? simularGeracao(dados, hoje, { ausentes, emManutencao: manutencao, reposicoes: comReposicao ? sugestoes : [] }) : null), [passo, dados, hoje, ausentes, manutencao, comReposicao, sugestoes]);
  const impacto = useMemo(() => (resultado ? compararPlanos(atual, resultado.plano) : null), [atual, resultado]);

  const aprovar = async () => {
    if (!resultado) return;
    setGravando(true);
    const falhou = (erro: any, padrao: string) => { setGravando(false); toast.error(mensagemErro(erro, padrao)); recarregar(); };
    if (resultado.novasFaltas.length) {
      const { error } = await sb.from("producao_faltas").insert(resultado.novasFaltas.map(id => ({ funcionario_id: id, data: hoje, motivo: null })));
      if (error) return falhou(error, "Não foi possível registrar quem faltou");
    }
    if (resultado.novasParadas.length) {
      const { error } = await sb.from("producao_paradas").insert(resultado.novasParadas.map(id => ({ maquina_id: id, motivo: "manutencao", descricao: "Informada ao gerar a produção automaticamente", previsao_retorno: null })));
      if (error) return falhou(error, "Não foi possível registrar as máquinas em manutenção");
    }
    const criadas = new Map<string, string>();
    for (const o of resultado.novasOrdens) {
      const { data, error } = await sb.from("producao_ordens").insert({ produto_id: o.produto_id, quantidade: o.quantidade, data_prevista: o.data_prevista, data_necessaria: o.data_necessaria, motivo: "reposicao_estoque", motivo_detalhe: o.motivo_detalhe,
        reposicao_unidade_id: o.reposicao_unidade_id, unidade_id: o.unidade_id, usuario_id: usuarioId, estabelecimento_id: estabelecimentoId }).select("id").single();
      if (error) return falhou(error, "Não foi possível criar as ordens de reposição de estoque");
      criadas.set(o.id, data.id);
    }
    const partes = [`${resultado.itens.length} ordem(ns) organizadas`, resultado.novasOrdens.length && `${resultado.novasOrdens.length} reposição(ões) de estoque criada(s)`, resultado.agrupadas && `${resultado.agrupadas} agrupada(s)`, resultado.remanejadas && `${resultado.remanejadas} remanejada(s) de máquina`, resultado.novasFaltas.length && `${resultado.novasFaltas.length} falta(s)`, resultado.novasParadas.length && `${resultado.novasParadas.length} máquina(s) em manutenção`].filter(Boolean).join(", ");
    const { error } = await sb.rpc("producao_aplicar_plano", { p_itens: resultado.itens.map(i => ({ ...i, id: criadas.get(i.id) ?? i.id })), p_tipo: resultado.remanejadas ? "remanejamento" : resultado.agrupadas ? "agrupamento" : "prioridade", p_resumo: `Produção gerada automaticamente: ${partes}`, p_automatico: false });
    if (error) return falhou(error, "As informações do dia foram registradas, mas não foi possível aplicar a fila gerada");
    setGravando(false); toast.success("Produção gerada e aplicada"); recarregar(); aoFechar();
  };

  return <Card className="border-primary/50" data-testid="gerar-producao-automatica"><CardContent className="space-y-3 p-3 sm:p-4">
    <div className="flex flex-wrap items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Bot className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1 basis-48"><h2 className="text-base font-semibold leading-tight">Gerar tudo automaticamente</h2><p className="text-xs text-muted-foreground">Responda duas perguntas e o sistema monta a fila inteira. Nada muda na produção até você aprovar.</p></div></div>
    <Passos etapas={ETAPAS} atual={passo} aoIr={setPasso} />

    {passo === 0 && <section className="space-y-2" aria-label="Quem veio trabalhar">
      <div className="flex flex-wrap items-center gap-2"><UserCheck className="h-4 w-4 shrink-0 text-primary" /><h3 className="min-w-0 flex-1 text-sm font-semibold">Quem veio trabalhar hoje?</h3><Chip tom={ausentes.length + faltasJa.size ? "aviso" : "bom"}>{equipe.filter(p => !ausentes.includes(p.id) && !faltasJa.has(p.id)).length} de {equipe.length} presentes</Chip></div>
      <p className="text-xs text-muted-foreground">Todos começam como presentes. Toque em quem <strong>não veio</strong>: a máquina que ficar sem operador habilitado não entra no plano de hoje.</p>
      {!equipe.length ? <Vazio>Nenhum usuário está marcado como operador de máquina. Cadastre operadores habilitados e ajudantes do setor produtivo; a agenda avisará da equipe faltante.</Vazio>
        : <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{equipe.map(o => { const maquinas = dados.habilitados.filter(h => h.usuario_id === o.id).map(h => nomes.maquina(h.maquina_id));
          return <Linha key={o.id} testId="presenca" nome={o.nome} detalhe={maquinas.length ? `Opera: ${maquinas.join(", ")}` : (dados.ajudantes?.some(a => a.id === o.id) ? "Ajudante do setor produtivo" : "Sem máquina vinculada")} marcado={faltasJa.has(o.id) || ausentes.includes(o.id)} fixo={faltasJa.has(o.id) ? "Falta já registrada hoje" : undefined} aoAlternar={() => setAusentes(alternar(ausentes, o.id))} sim="Veio" nao="Faltou" />; })}</div>}
    </section>}

    {passo === 1 && <section className="space-y-2" aria-label="Máquinas em manutenção">
      <div className="flex flex-wrap items-center gap-2"><Wrench className="h-4 w-4 shrink-0 text-primary" /><h3 className="min-w-0 flex-1 text-sm font-semibold">Tem máquina em manutenção?</h3><Chip tom={manutencao.length + paradasJa.size ? "aviso" : "bom"}>{dados.maquinas.length - manutencao.length - paradasJa.size} de {dados.maquinas.length} funcionando</Chip></div>
      <p className="text-xs text-muted-foreground">Todas começam como funcionando. Toque na máquina que está <strong>em manutenção</strong>: as ordens dela passam para as máquinas alternativas da ficha do produto.</p>
      {!dados.maquinas.length ? <Vazio>Nenhuma máquina cadastrada.</Vazio>
        : <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{dados.maquinas.map(m => <Linha key={m.id} testId="maquina-geracao" nome={m.nome} detalhe={nomes.setor(m.id)?.nome} marcado={paradasJa.has(m.id) || manutencao.includes(m.id)} fixo={paradasJa.has(m.id) ? "Parada já registrada — libere em Faltas e máquinas paradas" : undefined} aoAlternar={() => setManutencao(alternar(manutencao, m.id))} sim="Funcionando" nao="Em manutenção" />)}</div>}
    </section>}

    {passo === 2 && resultado && impacto && <section className="space-y-3" aria-label="Fila gerada" data-testid="fila-gerada">
      {!!sugestoes.length && <label className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2.5 text-sm"><span className="min-w-0 flex-1"><span className="block font-medium">Incluir {sugestoes.length} reposição(ões) de estoque mínimo</span><span className="block text-xs text-muted-foreground">Produtos abaixo do mínimo viram ordem de produção ao aprovar, com prazo em {dataBr(resultado.prazoReposicao)}, depois dos pedidos de clientes.</span></span><Switch checked={comReposicao} onCheckedChange={setComReposicao} aria-label="Incluir reposições de estoque mínimo" /></label>}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Indicador icone={ListOrdered} rotulo="Ordens na fila" valor={resultado.plano.ordens.length} tom="primario" detalhe={resultado.novasOrdens.length ? `${resultado.novasOrdens.length} nova(s) de reposição` : undefined} />
        <Indicador icone={CalendarX} rotulo="Fora do prazo" valor={resultado.plano.ordens.filter(ordemAtrasada).length} tom={resultado.plano.ordens.some(ordemAtrasada) ? "ruim" : "bom"} detalhe={impacto.novasAtrasadas.some(i => !i.id.startsWith("nova:")) ? `${impacto.novasAtrasadas.filter(i => !i.id.startsWith("nova:")).length} das atuais passam a atrasar` : impacto.recuperadas.length ? `${impacto.recuperadas.length} voltam ao prazo` : undefined} />
        <Indicador icone={Layers} rotulo="Agrupadas" valor={resultado.agrupadas} tom={resultado.agrupadas ? "bom" : "neutro"} detalhe="rodam juntas, sem novo setup" />
        <Indicador icone={Wrench} rotulo="Trocaram de máquina" valor={resultado.remanejadas} tom={resultado.remanejadas ? "aviso" : "neutro"} />
      </div>
      <p className="text-xs text-muted-foreground">Ordem gerada: primeiro o que você marcou como prioridade, depois os pedidos de clientes pelo prazo de entrega e, por fim, a reposição de estoque. Itens iguais ou de mesma matéria-prima e máquina foram juntados quando isso economiza preparação sem atrasar ninguém. Pedido com entrega programada mantém a posição.</p>
      {!resultado.plano.ordens.length ? <Vazio>Não há nada para produzir: nenhuma ordem aberta nem produto abaixo do estoque mínimo.</Vazio> : <ol className="space-y-1.5">{resultado.plano.ordens.map((r, i) => {
        const o = resultado.dados.ordens.find(x => x.id === r.id)!, entrada = resultado.entrada.ordens.find(x => x.id === r.id);
        return <li key={r.id} data-testid="ordem-gerada" className={cn("flex min-w-0 flex-wrap items-start gap-2 rounded-lg border p-2", ordemAtrasada(r) && "border-destructive/50")}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{i + 1}</span>
          <div className="min-w-0 flex-1 basis-48 space-y-1">
            <p className="break-words text-sm font-medium">{o.numero ? `OP nº ${o.numero}` : "Nova ordem"} · {nomes.produto(o.produto_id)}</p>
            <SeloMotivo ordem={o} dados={resultado.dados} />
            <p className="text-xs text-muted-foreground">{qtd(restante(o))} a produzir · {r.etapas[0] ? nomes.maquina(r.etapas[0].maquinaId) : "sem máquina"} · prazo {dataBr(r.dataNecessaria)} · previsão <strong className={cn("text-foreground", r.atrasoDias > 0 && "text-destructive")}>{r.fim ? dataBr(r.fim) : "sem previsão"}</strong></p>
          </div>
          <div className="flex flex-wrap gap-1">
            {entrada?.nivel === 2 && <Chip tom="bom">Prioridade</Chip>}
            {entrada?.travada && <Chip><Lock className="mr-1 h-3 w-3" />Entrega programada</Chip>}
            {r.bloqueio && <Chip tom="ruim">{BLOQUEIO[r.bloqueio]}</Chip>}
            {r.atrasoDias > 0 && <Chip tom="ruim">Atrasa {r.atrasoDias} dia(s)</Chip>}
            {r.remanejada && <Chip tom="aviso">Trocou de máquina</Chip>}
            {r.etapas.some(e => e.semOperador.length) && <Chip tom="aviso"><UserX className="mr-1 h-3 w-3" />Sem operador em {dataBr(r.etapas.find(e => e.semOperador.length)!.semOperador[0])}</Chip>}
            {r.etapas.some(e => e.setupEvitado > 0) && <Chip tom="bom">Sem novo setup</Chip>}
          </div>
        </li>; })}</ol>}
    </section>}

    <RodapePassos atual={passo} total={ETAPAS.length} aoCancelar={aoFechar} aoVoltar={() => setPasso(passo - 1)} aoAvancar={() => setPasso(passo + 1)}
      final={<Button type="button" size="sm" disabled={gravando || !resultado?.plano.ordens.length} onClick={aprovar}>{gravando ? "Aplicando..." : "Aprovar e aplicar à produção"}</Button>} />
  </CardContent></Card>;
}

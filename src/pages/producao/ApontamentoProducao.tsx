import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ClipboardPen, Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BobinasProducao, type Bobina } from "@/components/producao/BobinasProducao";
import { Chip, mensagemErro, nomesDe, numero, sb, SeloMotivo, Titulo, Vazio } from "@/components/producao/comum";
import { ConcluirOrdemDialog } from "@/components/producao/ConcluirOrdemDialog";
import { useDadosProducao } from "@/hooks/useProducao";
import { qtd } from "@/lib/estoque/contexto";
import { consumoTeorico, metaDoApontamento, MOTIVOS_PERDA, pendentesParaIniciar } from "@/lib/producao/chaoDeFabrica";
import { calendarioDe, fichasDe, hojeIso, restante, type OrdemProducao } from "@/lib/producao/dadosProducao";
import { minutosDoTurno } from "@/lib/producao/planejamento";

const vazio = { ordem: "", maquina: "", boa: "", perda: "", motivo: "", horas: "", pessoas: [] as string[], obs: "", bobinas: {} as Record<string, { consumo?: string; perda?: string }> };

/** End-of-day note: what each machine made, what was lost, who worked and what was used from the reels. */
export default function ApontamentoProducao() {
  const { data: dados, isLoading, isError, estabelecimentoId, recarregar } = useDadosProducao();
  const [params, setParams] = useSearchParams(), aba = params.get("aba") === "bobinas" ? "bobinas" : "dia";
  const hoje = hojeIso(), dia = /^\d{4}-\d{2}-\d{2}$/.test(params.get("data") ?? "") ? params.get("data")! : hoje;
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); n.set(chave, valor); return n; }, { replace: true });
  const [f, setF] = useState(vazio), [salvando, setSalvando] = useState(false), [excluir, setExcluir] = useState<any | null>(null), [concluir, setConcluir] = useState<OrdemProducao | null>(null);

  const { data: apontamentos = [] } = useQuery({ queryKey: ["producao", "apontamentos-dia", estabelecimentoId, dia], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("*").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).order("created_at", { ascending: false }).limit(500);
    if (error) throw error; return data as any[];
  } });
  const { data: bobinas = [] } = useQuery({ queryKey: ["producao", "bobinas", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_bobinas").select("*, producao_bobina_usos(consumo, perda, data)").eq("estabelecimento_id", estabelecimentoId).or(`retirada_em.is.null,retirada_em.gte.${hoje.slice(0, 8)}01`).order("colocada_em").limit(500);
    if (error) throw error; return data as Bobina[];
  } });
  const { data: limpezas = [] } = useQuery({ queryKey: ["producao", "limpezas", estabelecimentoId, hoje], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_limpezas").select("maquina_id, concluida_em").eq("estabelecimento_id", estabelecimentoId).eq("data", hoje).order("concluida_em", { ascending: false });
    if (error) throw error; return data as { maquina_id: string; concluida_em: string }[];
  } });

  const nomes = useMemo(() => (dados ? nomesDe(dados) : null), [dados]), fichas = useMemo(() => (dados ? fichasDe(dados) : {}), [dados]);
  if (isLoading || !estabelecimentoId) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (isError || !dados || !nomes) return <div className="space-y-2 p-6 text-center text-sm"><p>Não foi possível carregar os dados da produção.</p><Button size="sm" variant="outline" onClick={recarregar}>Tentar novamente</Button></div>;

  const unidades = Object.fromEntries(dados.materias.map(m => [m.id, m.unidade]));
  const ordem = dados.ordens.find(o => o.id === f.ordem), ficha = ordem ? fichas[ordem.produto_id] : undefined;
  const maquinasDaOrdem = dados.maquinas.filter(m => !ficha || ficha.etapas.some(e => e.opcoes.some(o => o.maquina_id === m.id)));
  const turnoHoras = minutosDoTurno(calendarioDe(dados.config)) / 60, minutos = Math.round((numero(f.horas || String(turnoHoras).replace(".", ",")) || 0) * 60);
  const boa = numero(f.boa || "0") || 0, perda = numero(f.perda || "0") || 0;
  const pendentes = ordem && ordem.status === "aberta" ? pendentesParaIniciar(dados.requisicoes.filter(q => q.ordem_id === ordem.id)) : [];
  const meta = metaDoApontamento(ficha, f.maquina, minutos);
  const naMaquina = bobinas.filter(b => !b.retirada_em && b.maquina_id === f.maquina && ficha?.materiais.some(g => g.opcoes.some(o => o.produto_id === b.produto_id)));
  const consumoPadrao = (b: Bobina) => (naMaquina.find(x => x.produto_id === b.produto_id)?.id === b.id ? consumoTeorico(ficha, b.produto_id, boa + perda, unidades) ?? 0 : 0);
  const pessoasDaMaquina = dados.habilitados.filter(h => h.maquina_id === f.maquina).map(h => h.usuario_id);
  const pessoas = [...dados.operadores].sort((a, b) => Number(pessoasDaMaquina.includes(b.id)) - Number(pessoasDaMaquina.includes(a.id)));

  const escolherOrdem = (id: string) => { const o = dados.ordens.find(x => x.id === id), fi = o ? fichas[o.produto_id] : undefined; setF({ ...f, ordem: id, bobinas: {}, maquina: o?.maquina_id ?? fi?.etapas[0]?.opcoes.find(x => dados.maquinas.some(m => m.id === x.maquina_id))?.maquina_id ?? "" }); };
  const salvar = async () => {
    if (!ordem) return toast.error("Escolha a ordem de produção");
    if (!f.maquina) return toast.error("Escolha a máquina");
    if (!(boa + perda > 0)) return toast.error("Informe a quantidade produzida ou a perda");
    if (perda > 0 && !f.motivo) return toast.error("Informe o motivo da perda");
    if (pendentes.length) return toast.error("Confira as matérias-primas no local antes de iniciar a produção");
    setSalvando(true);
    const { error } = await sb.from("producao_apontamentos").insert({ ordem_id: ordem.id, maquina_id: f.maquina, data: dia, quantidade_boa: boa, quantidade_perda: perda, motivo_perda: perda > 0 ? f.motivo : null, minutos_trabalhados: minutos > 0 ? minutos : null, meta_quantidade: meta, operadores: f.pessoas, observacoes: f.obs.trim() || null });
    let erroUso = null;
    if (!error) {
      const usos = naMaquina.map(b => ({ bobina_id: b.id, ordem_id: ordem.id, data: dia, consumo: numero(f.bobinas[b.id]?.consumo ?? String(consumoPadrao(b)).replace(".", ",")) || 0, perda: numero(f.bobinas[b.id]?.perda || "0") || 0 })).filter(u => u.consumo + u.perda > 0);
      if (usos.length) erroUso = (await sb.from("producao_bobina_usos").insert(usos)).error;
    }
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar o apontamento"));
    if (erroUso) toast.error("O apontamento foi salvo, mas o uso da bobina não. Lance o uso na aba Bobinas."); else toast.success("Apontamento salvo");
    setF({ ...vazio, maquina: f.maquina, pessoas: f.pessoas }); recarregar();
  };
  const limpar = async (maquinaId: string, min: number) => {
    const { error } = await sb.from("producao_limpezas").insert({ maquina_id: maquinaId, minutos_previstos: min });
    if (error) return toast.error("Não foi possível registrar a limpeza"); toast.success("Limpeza do setor registrada"); recarregar();
  };

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="apontamento-producao">
    <header className="flex flex-wrap items-center gap-2">
      <ClipboardPen className="h-6 w-6 text-primary" />
      <div className="min-w-0 flex-1"><h1 className="text-xl font-semibold sm:text-2xl">Apontamento da Produção</h1><p className="text-sm text-muted-foreground">Ao fim do dia, registre o que cada máquina produziu, a perda, as pessoas e o uso das bobinas.</p></div>
      <Button size="sm" variant="outline" asChild><Link to={`/producao/metas?data=${dia}`}>Metas x produzido</Link></Button>
    </header>
    <Tabs value={aba} onValueChange={v => definir("aba", v)}>
      <TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="dia">Apontamento do dia</TabsTrigger><TabsTrigger value="bobinas">Bobinas em máquina</TabsTrigger></TabsList>
      <TabsContent value="dia" className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <Card><CardContent className="space-y-3 p-3">
            <Titulo lado={<Input type="date" className="h-8 w-36" aria-label="Dia do apontamento" max={hoje} value={dia} onChange={e => e.target.value && definir("data", e.target.value)} />}>Novo apontamento</Titulo>
            <div className="min-w-0 space-y-1"><Label htmlFor="ap-ordem">Ordem de produção</Label>
              <Select value={f.ordem} onValueChange={escolherOrdem}><SelectTrigger id="ap-ordem" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{dados.ordens.map(o => <SelectItem key={o.id} value={o.id}>OP nº {o.numero} · {nomes.produto(o.produto_id)}</SelectItem>)}</SelectContent></Select>
              {ordem && <div className="space-y-1 pt-1"><SeloMotivo ordem={ordem} dados={dados} /><p className="text-xs text-muted-foreground">Falta produzir {qtd(restante(ordem))} de {qtd(ordem.quantidade)}</p></div>}
            </div>
            {!!pendentes.length && <p className="rounded-md border border-destructive/50 bg-destructive/5 p-2 text-sm" data-testid="bloqueio-materia">Esta ordem ainda não pode começar: {pendentes.length} matéria(s)-prima(s) não foram conferidas no local ({pendentes.map(p => nomes.produto(p.produto_id)).join(", ")}). <Link className="underline" to="/producao/encarregado?aba=materia">Conferir agora</Link></p>}
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="min-w-0 space-y-1"><Label htmlFor="ap-maquina">Máquina</Label>
                <Select value={f.maquina} onValueChange={v => setF({ ...f, maquina: v, bobinas: {} })}><SelectTrigger id="ap-maquina" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>{maquinasDaOrdem.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1"><Label htmlFor="ap-horas">Horas trabalhadas</Label><Input id="ap-horas" inputMode="decimal" className="h-8" placeholder={String(turnoHoras).replace(".", ",")} value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="ap-boa">Produzido (bom)</Label><Input id="ap-boa" inputMode="decimal" className="h-8" value={f.boa} onChange={e => setF({ ...f, boa: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="ap-perda">Perda</Label><Input id="ap-perda" inputMode="decimal" className="h-8" value={f.perda} onChange={e => setF({ ...f, perda: e.target.value })} /></div>
            </div>
            {perda > 0 && <div className="min-w-0 space-y-1"><Label htmlFor="ap-motivo">Motivo da perda</Label>
              <Select value={f.motivo} onValueChange={v => setF({ ...f, motivo: v })}><SelectTrigger id="ap-motivo" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{MOTIVOS_PERDA.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>}
            {meta != null && <p className="text-xs text-muted-foreground">Meta para {(minutos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h nesta máquina: <strong className="text-foreground">{qtd(meta)}</strong>{boa > 0 && ` · atingido ${Math.round((boa / meta) * 100)}%`}</p>}
            {!!naMaquina.length && <div className="space-y-2 rounded-md border p-2"><p className="text-xs font-medium">Uso das bobinas que estão na máquina</p>
              {naMaquina.map(b => <div key={b.id} className="flex flex-wrap items-end gap-2">
                <p className="min-w-0 flex-1 basis-40 text-sm">{nomes.produto(b.produto_id)}{b.identificacao && ` · ${b.identificacao}`}</p>
                <label className="space-y-1 text-xs text-muted-foreground">Usado ({b.unidade})<Input className="h-8 w-24" inputMode="decimal" value={f.bobinas[b.id]?.consumo ?? String(Number(consumoPadrao(b).toFixed(3))).replace(".", ",")} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], consumo: e.target.value } } })} /></label>
                <label className="space-y-1 text-xs text-muted-foreground">Apara pesada ({b.unidade})<Input className="h-8 w-24" inputMode="decimal" value={f.bobinas[b.id]?.perda ?? ""} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], perda: e.target.value } } })} /></label>
              </div>)}
              <p className="text-xs text-muted-foreground">O usado vem calculado pela ficha; a bobina continua na máquina e o acerto real é feito quando ela for retirada e pesada.</p></div>}
            {!!pessoas.length && <div className="space-y-1"><p className="text-sm font-medium">Pessoas envolvidas</p><div className="flex flex-wrap gap-x-3 gap-y-2">{pessoas.map(p => <label key={p.id} className="flex items-center gap-1 text-sm"><Checkbox checked={f.pessoas.includes(p.id)} onCheckedChange={v => setF({ ...f, pessoas: v === true ? [...f.pessoas, p.id] : f.pessoas.filter(x => x !== p.id) })} />{p.nome}</label>)}</div></div>}
            <div className="space-y-1"><Label htmlFor="ap-obs">Observações</Label><Input id="ap-obs" className="h-8" value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} /></div>
            <div className="flex justify-end"><Button size="sm" onClick={salvar} disabled={salvando || !!pendentes.length}>{salvando ? "Salvando..." : "Salvar apontamento"}</Button></div>
          </CardContent></Card>

          <div className="space-y-3">
            <Card><CardContent className="space-y-2 p-3"><Titulo>Ordens em aberto</Titulo>
              {!dados.ordens.length ? <Vazio>Nenhuma ordem de produção aberta.</Vazio> : dados.ordens.map(o => <div key={o.id} className="space-y-1 rounded-md border p-2" data-testid="ordem-aberta">
                <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 text-sm font-medium">OP nº {o.numero} · {nomes.produto(o.produto_id)}</p><Chip tom={o.status === "em_producao" ? "bom" : "neutro"}>{o.status === "em_producao" ? "Em produção" : "Aberta"}</Chip></div>
                <SeloMotivo ordem={o} dados={dados} />
                <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 text-xs text-muted-foreground">Produzido {qtd(o.quantidade_produzida)} de {qtd(o.quantidade)} · perda {qtd(o.quantidade_perda)}</p>
                  {Number(o.quantidade_produzida) > 0 && <Button size="sm" variant="outline" onClick={() => setConcluir(o)}><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Concluir ordem</Button>}</div>
              </div>)}
            </CardContent></Card>
            {dados.maquinas.some(m => m.limpeza_minutos > 0) && <Card><CardContent className="space-y-2 p-3"><Titulo><Sparkles className="mr-1 inline h-4 w-4" />Limpeza do setor</Titulo>
              {dados.maquinas.filter(m => m.limpeza_minutos > 0).map(m => { const ultima = limpezas.find(l => l.maquina_id === m.id); return <div key={m.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2" data-testid="limpeza-maquina">
                <p className="min-w-0 flex-1 text-sm"><strong>{m.nome}</strong> · {m.limpeza_minutos} min {m.limpeza_quando === "fim_dia" ? "ao fim do dia" : m.limpeza_quando === "troca_produto" ? "ao trocar de produto" : "ao fim de cada ordem"}<span className="block text-xs text-muted-foreground">{ultima ? `Última limpeza hoje às ${new Date(ultima.concluida_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Nenhuma limpeza registrada hoje"}</span></p>
                <Button size="sm" variant="outline" onClick={() => limpar(m.id, m.limpeza_minutos)}>Limpeza concluída</Button></div>; })}
            </CardContent></Card>}
          </div>
        </div>

        <Card><CardContent className="space-y-2 p-3"><Titulo>Apontamentos de {dia.split("-").reverse().join("/")}</Titulo>
          {!apontamentos.length ? <Vazio>Nenhum apontamento neste dia.</Vazio> : <div className="grid gap-2 md:grid-cols-2">{apontamentos.map(a => { const o = dados.ordens.find(x => x.id === a.ordem_id); return <div key={a.id} className="flex flex-wrap items-start gap-2 rounded-md border p-2" data-testid="apontamento">
            <p className="min-w-0 flex-1 text-sm"><strong>{nomes.maquina(a.maquina_id)}</strong>{o ? ` · OP nº ${o.numero} · ${nomes.produto(o.produto_id)}` : " · ordem já concluída"}<span className="block text-xs text-muted-foreground">Produzido {qtd(a.quantidade_boa)}{a.meta_quantidade != null && ` de ${qtd(a.meta_quantidade)} da meta`} · perda {qtd(a.quantidade_perda)}{a.motivo_perda && ` (${a.motivo_perda})`}{(a.operadores ?? []).length > 0 && ` · ${a.operadores.map((p: string) => nomes.pessoa(p)).join(", ")}`}</span></p>
            {o && <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir apontamento" onClick={() => setExcluir(a)}><Trash2 className="h-4 w-4" /></Button>}
          </div>; })}</div>}
        </CardContent></Card>
      </TabsContent>
      <TabsContent value="bobinas"><BobinasProducao dados={dados} bobinas={bobinas} hoje={hoje} recarregar={recarregar} /></TabsContent>
    </Tabs>
    <ConcluirOrdemDialog ordem={concluir} dados={dados} aoFechar={() => setConcluir(null)} recarregar={recarregar} />
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="apontamento de produção"
      onConfirm={async () => { const { error } = await sb.from("producao_apontamentos").delete().eq("id", excluir.id); setExcluir(null); if (error) return toast.error(mensagemErro(error, "Não foi possível excluir")); recarregar(); }} />
  </div>;
}

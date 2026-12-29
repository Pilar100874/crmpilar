import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ClipboardPen, Cylinder, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BobinasProducao, type Bobina } from "@/components/producao/BobinasProducao";
import { Chip, mensagemErro, nomesDe, sb, SeloMotivo, Titulo, Vazio } from "@/components/producao/comum";
import { NovoApontamento } from "@/components/producao/NovoApontamento";
import { ConcluirOrdemDialog } from "@/components/producao/ConcluirOrdemDialog";
import { CabecalhoPcp, Carregando, ComoUsar, ErroCarga } from "@/components/producao/visual";
import { useDadosProducao } from "@/hooks/useProducao";
import { qtd } from "@/lib/estoque/contexto";
import { hojeIso, type OrdemProducao } from "@/lib/producao/dadosProducao";

/** End-of-day note: what each machine made, what was lost, who worked and what was used from the reels. */
export default function ApontamentoProducao() {
  const { data: dados, isLoading, isError, estabelecimentoId, recarregar, recarregarAposProducao } = useDadosProducao();
  const [params, setParams] = useSearchParams(), aba = params.get("aba") === "bobinas" ? "bobinas" : "dia";
  const hoje = hojeIso(), dia = /^\d{4}-\d{2}-\d{2}$/.test(params.get("data") ?? "") ? params.get("data")! : hoje;
  const definir = (chave: string, valor: string) => setParams(p => { const n = new URLSearchParams(p); n.set(chave, valor); return n; }, { replace: true });
  const [excluir, setExcluir] = useState<any | null>(null), [concluir, setConcluir] = useState<OrdemProducao | null>(null);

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

  const nomes = useMemo(() => (dados ? nomesDe(dados) : null), [dados]);
  if (isLoading || !estabelecimentoId) return <Carregando />;
  if (isError || !dados || !nomes) return <div className="p-3 sm:p-6"><ErroCarga aoTentar={recarregar} /></div>;

  const limpar = async (maquinaId: string, min: number) => {
    const { error } = await sb.from("producao_limpezas").insert({ maquina_id: maquinaId, minutos_previstos: min });
    if (error) return toast.error("Não foi possível registrar a limpeza"); toast.success("Limpeza do setor registrada"); recarregar();
  };

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="apontamento-producao">
    <CabecalhoPcp tela="apontamento" icone={ClipboardPen} titulo="Apontamento da Produção" descricao="Ao fim do dia, registre o que cada máquina produziu, a perda, quem trabalhou e o uso das bobinas."
      acoes={<Button size="sm" variant="outline" className="w-full sm:w-auto" asChild><Link to={`/producao/metas?data=${dia}`}>Ver metas deste dia</Link></Button>} />
    <ComoUsar id="apontamento" passos={[
      { titulo: "Escolha a ordem", texto: "No passo a passo, toque na ordem em que a máquina trabalhou." },
      { titulo: "Informe as quantidades", texto: "O que saiu bom, a perda (com o motivo) e as horas trabalhadas." },
      { titulo: "Bobinas e equipe", texto: "Confirme o uso das bobinas da máquina e marque quem trabalhou." },
      { titulo: "Conclua a ordem", texto: "Quando tudo foi produzido, use Concluir ordem: o produto entra no estoque e a matéria-prima é baixada." },
    ]} />
    <Tabs value={aba} onValueChange={v => definir("aba", v)}>
      <TabsList className="grid h-auto w-full grid-cols-2 sm:inline-flex sm:w-auto"><TabsTrigger value="dia" className="gap-1.5"><ClipboardPen className="h-3.5 w-3.5" />Apontamento do dia</TabsTrigger><TabsTrigger value="bobinas" className="gap-1.5"><Cylinder className="h-3.5 w-3.5" />Bobinas em máquina{!!bobinas.filter(b => !b.retirada_em).length && <span className="rounded-full bg-primary/15 px-1.5 text-[11px] font-semibold text-primary">{bobinas.filter(b => !b.retirada_em).length}</span>}</TabsTrigger></TabsList>
      <TabsContent value="dia" className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <NovoApontamento dados={dados} dia={dia} bobinas={bobinas} recarregar={recarregarAposProducao} lado={<Input type="date" className="h-8 w-36" aria-label="Dia do apontamento" max={hoje} value={dia} onChange={e => e.target.value && definir("data", e.target.value)} />} />

          <div className="space-y-3">
            <Card><CardContent className="space-y-2 p-3"><Titulo>Ordens em aberto</Titulo><p className="text-xs text-muted-foreground">O botão Concluir ordem aparece depois do primeiro apontamento.</p>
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
    <ConcluirOrdemDialog ordem={concluir} dados={dados} aoFechar={() => setConcluir(null)} recarregar={recarregarAposProducao} />
    <DeleteConfirmDialog open={!!excluir} onOpenChange={a => !a && setExcluir(null)} itemName="apontamento de produção"
      onConfirm={async () => { const { error } = await sb.from("producao_apontamentos").delete().eq("id", excluir.id); setExcluir(null); if (error) return toast.error(mensagemErro(error, "Não foi possível excluir")); void recarregarAposProducao(); }} />
  </div>;
}

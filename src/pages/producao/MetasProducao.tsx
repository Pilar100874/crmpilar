import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Chip, nomesDe, sb, Vazio } from "@/components/producao/comum";
import { useDadosProducao } from "@/hooks/useProducao";
import { qtd } from "@/lib/estoque/contexto";
import { resumoPorMaquina } from "@/lib/producao/chaoDeFabrica";
import { hojeIso } from "@/lib/producao/dadosProducao";
import { somarDias } from "@/lib/producao/planejamento";

/** Daily goal against what each machine made, with losses and the people involved. */
export default function MetasProducao() {
  const { data: dados, estabelecimentoId } = useDadosProducao();
  const [params, setParams] = useSearchParams(), dia = /^\d{4}-\d{2}-\d{2}$/.test(params.get("data") ?? "") ? params.get("data")! : hojeIso();
  const irPara = (d: string) => setParams(p => { const n = new URLSearchParams(p); n.set("data", d); return n; }, { replace: true });
  const { data: apontamentos, isLoading, isError } = useQuery({ queryKey: ["producao", "apontamentos", estabelecimentoId, dia], enabled: !!estabelecimentoId, queryFn: async () => {
    const { data, error } = await sb.from("producao_apontamentos").select("maquina_id, quantidade_boa, quantidade_perda, motivo_perda, meta_quantidade, operadores, registrado_por").eq("estabelecimento_id", estabelecimentoId).eq("data", dia).limit(1000);
    if (error) throw error; return data as any[];
  } });
  const { data: pessoas = [] } = useQuery({ queryKey: ["producao", "pessoas", estabelecimentoId], enabled: !!estabelecimentoId, queryFn: async () => (await sb.from("usuarios").select("id, nome").eq("estabelecimento_id", estabelecimentoId)).data as { id: string; nome: string }[] ?? [] });
  const nomes = useMemo(() => (dados ? nomesDe(dados) : null), [dados]), nome = (id: string) => pessoas.find(p => p.id === id)?.nome ?? "Funcionário";
  const resumo = useMemo(() => resumoPorMaquina((apontamentos ?? []).map(a => ({ maquinaId: a.maquina_id, boa: Number(a.quantidade_boa), perda: Number(a.quantidade_perda), meta: a.meta_quantidade == null ? null : Number(a.meta_quantidade), operadores: a.operadores ?? [], motivoPerda: a.motivo_perda }))), [apontamentos]);
  const total = resumo.reduce((t, r) => ({ boa: t.boa + r.boa, perda: t.perda + r.perda, meta: t.meta + r.meta }), { boa: 0, perda: 0, meta: 0 });

  return <div className="min-w-0 space-y-3 p-3 sm:p-6" data-testid="metas-producao">
    <header className="flex flex-wrap items-center gap-2">
      <Target className="h-6 w-6 text-primary" />
      <div className="min-w-0 flex-1"><h1 className="text-xl font-semibold sm:text-2xl">Metas x Produzido</h1><p className="text-sm text-muted-foreground">Meta do dia de cada máquina, o que foi produzido, as perdas e as pessoas envolvidas.</p></div>
      <div className="flex items-center gap-1">
        <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Dia anterior" onClick={() => irPara(somarDias(dia, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="date" className="h-8 w-36" aria-label="Dia" value={dia} onChange={e => e.target.value && irPara(e.target.value)} />
        <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Próximo dia" onClick={() => irPara(somarDias(dia, 1))}><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </header>
    {isLoading && <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}
    {isError && <Vazio>Não foi possível carregar os apontamentos deste dia.</Vazio>}
    {apontamentos && !resumo.length && <Vazio>Nenhum apontamento neste dia. <Link className="underline" to="/producao/apontamento">Fazer o apontamento do dia</Link></Vazio>}
    {!!resumo.length && <>
      <div className="flex flex-wrap gap-2"><Chip>Meta {qtd(total.meta)}</Chip><Chip tom={total.meta && total.boa >= total.meta ? "bom" : "aviso"}>Produzido {qtd(total.boa)}{total.meta > 0 && ` (${Math.round((total.boa / total.meta) * 100)}%)`}</Chip><Chip tom={total.perda ? "ruim" : "bom"}>Perda {qtd(total.perda)}</Chip></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{resumo.map(r => <Card key={r.maquinaId} data-testid="meta-maquina"><CardContent className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 truncate text-sm font-semibold">{nomes?.maquina(r.maquinaId) ?? "Máquina"}</p>{r.atingido != null && <Chip tom={r.atingido >= 100 ? "bom" : r.atingido >= 80 ? "aviso" : "ruim"}>{Math.round(r.atingido)}% da meta</Chip>}</div>
        <Progress value={Math.min(100, r.atingido ?? 0)} className="h-2" />
        <p className="text-sm">Produzido <strong>{qtd(r.boa)}</strong>{r.meta > 0 ? <> de {qtd(r.meta)}</> : <span className="text-muted-foreground"> · sem meta (capacidade não cadastrada na ficha)</span>}</p>
        <p className="text-sm">Perda <strong className={r.perda ? "text-destructive" : ""}>{qtd(r.perda)}</strong> ({r.percentualPerda.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)</p>
        {Object.entries(r.motivos).map(([m, v]) => <p key={m} className="text-xs text-muted-foreground">{m}: {qtd(v)}</p>)}
        <p className="text-xs text-muted-foreground">Pessoas: {r.pessoas.length ? r.pessoas.map(nome).join(", ") : "não informadas"}</p>
      </CardContent></Card>)}</div>
    </>}
  </div>;
}

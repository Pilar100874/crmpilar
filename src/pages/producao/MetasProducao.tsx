import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, CircleCheck, Factory, Target, Trash, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Chip, nomesDe, sb, Vazio } from "@/components/producao/comum";
import { DocumentoMetas } from "@/components/producao/DocumentoMetas";
import { CabecalhoPcp, Carregando, ComoUsar, ErroCarga, EstadoVazio, Indicador } from "@/components/producao/visual";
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
    <CabecalhoPcp tela="metas" icone={Target} titulo="Metas x Produzido" descricao="A meta de cada máquina no dia, o que foi produzido, as perdas e quem trabalhou."
      acoes={<div className="flex w-full flex-wrap items-center gap-1 sm:w-auto">
        <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label="Dia anterior" onClick={() => irPara(somarDias(dia, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="date" className="h-9 min-w-0 flex-1 sm:w-40 sm:flex-none" aria-label="Dia" value={dia} onChange={e => e.target.value && irPara(e.target.value)} />
        <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" aria-label="Próximo dia" onClick={() => irPara(somarDias(dia, 1))}><ChevronRight className="h-4 w-4" /></Button>
        {dia !== hojeIso() && <Button size="sm" variant="outline" className="h-9 shrink-0" onClick={() => irPara(hojeIso())}>Hoje</Button>}
        {dados && estabelecimentoId && <DocumentoMetas dados={dados} dia={dia} estabelecimentoId={estabelecimentoId} className="h-9 shrink-0" />}
      </div>} />
    <ComoUsar id="metas" passos={[
      { titulo: "De onde vem a meta", texto: "Da capacidade da máquina na ficha do produto, multiplicada pelas horas trabalhadas no apontamento." },
      { titulo: "De onde vem o produzido", texto: "Dos apontamentos do dia, feitos em Rotina do Dia → Apontamento ou na Rotina do Setor." },
      { titulo: "Como ler as cores", texto: "Verde: bateu a meta. Amarelo: acima de 80%. Vermelho: abaixo de 80%." },
      { titulo: "Para ver um período", texto: "Use a Análise da Produção para comparar semanas, setores e máquinas." },
    ]} />
    {isLoading && <Carregando />}
    {isError && <ErroCarga>Não foi possível carregar os apontamentos deste dia.</ErroCarga>}
    {apontamentos && !resumo.length && <EstadoVazio icone={Target} titulo="Nenhum apontamento neste dia" acao={<Button size="sm" asChild><Link to="/producao/encarregado?aba=rotina&ver=historico">Fazer o apontamento do dia</Link></Button>}>As metas aparecem aqui assim que a produção do dia for apontada.</EstadoVazio>}
    {!!resumo.length && <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" data-testid="metas-resumo">
        <Indicador icone={Target} rotulo="Meta do dia" valor={qtd(total.meta)} tom="primario" />
        <Indicador icone={Factory} rotulo="Produzido" valor={qtd(total.boa)} detalhe={total.meta > 0 ? `${Math.round((total.boa / total.meta) * 100)}% da meta` : "sem meta cadastrada"} tom={total.meta && total.boa >= total.meta ? "bom" : "aviso"} />
        <Indicador icone={Trash} rotulo="Perda" valor={qtd(total.perda)} detalhe={total.boa + total.perda > 0 ? `${((total.perda / (total.boa + total.perda)) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% do que passou na máquina` : undefined} tom={total.perda ? "ruim" : "bom"} />
        <Indicador icone={Trophy} rotulo="Máquinas que bateram a meta" valor={`${resumo.filter(r => (r.atingido ?? 0) >= 100).length} de ${resumo.length}`} tom="bom" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{resumo.map(r => <Card key={r.maquinaId} data-testid="meta-maquina" className="transition-shadow hover:shadow-md"><CardContent className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 truncate text-sm font-semibold">{nomes?.maquina(r.maquinaId) ?? "Máquina"}</p>{r.atingido != null ? <Chip tom={r.atingido >= 100 ? "bom" : r.atingido >= 80 ? "aviso" : "ruim"}>{r.atingido >= 100 && <CircleCheck className="mr-1 h-3 w-3" />}{Math.round(r.atingido)}% da meta</Chip> : <Chip>sem meta</Chip>}</div>
        <Progress value={Math.min(100, r.atingido ?? 0)} className="h-2" />
        <p className="text-sm">Produzido <strong>{qtd(r.boa)}</strong>{r.meta > 0 ? <> de {qtd(r.meta)}</> : <span className="text-muted-foreground"> · sem meta (capacidade não cadastrada na ficha)</span>}</p>
        <p className="text-sm">Perda <strong className={r.perda ? "text-destructive" : ""}>{qtd(r.perda)}</strong> ({r.percentualPerda.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)</p>
        {Object.entries(r.motivos).map(([m, v]) => <p key={m} className="text-xs text-muted-foreground">{m}: {qtd(v)}</p>)}
        <p className="text-xs text-muted-foreground">Pessoas: {r.pessoas.length ? r.pessoas.map(nome).join(", ") : "não informadas"}</p>
      </CardContent></Card>)}</div>
    </>}
  </div>;
}

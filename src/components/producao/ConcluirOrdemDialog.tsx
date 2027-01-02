import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { qtd } from "@/lib/estoque/contexto";
import { consumoRegistrado, type ExecucaoApontamento } from "@/lib/producao/execucaoApontamento";
import { consumoTeorico } from "@/lib/producao/chaoDeFabrica";
import { fichasDe, type DadosProducao, type OrdemProducao } from "@/lib/producao/dadosProducao";
import { mensagemErro, nomesDe, numero, sb } from "./comum";

/** Concluding an order posts the finished product to stock and writes off the raw materials confirmed here. */
export function ConcluirOrdemDialog({ ordem, dados, aoFechar, recarregar }: { ordem: OrdemProducao | null; dados: DadosProducao; aoFechar: () => void; recarregar: () => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]), ficha = ordem ? fichasDe(dados)[ordem.produto_id] : undefined;
  const unidades = useMemo(() => Object.fromEntries(dados.materias.map(m => [m.id, m.unidade])), [dados]);
  const { data: porBobina = [] } = useQuery({ queryKey: ["producao", "bobinas-da-ordem", ordem?.id], enabled: !!ordem, queryFn: async () => {
    // Same rule as producao_concluir_ordem: a material on a reel is written off only when the reel is weighed.
    const [usadas, abertas] = await Promise.all([
      sb.from("producao_bobina_usos").select("producao_bobinas(produto_id)").eq("ordem_id", ordem!.id),
      sb.from("producao_bobinas").select("produto_id").is("retirada_em", null),
    ]);
    if (usadas.error || abertas.error) throw usadas.error ?? abertas.error;
    return [...new Set([...(usadas.data ?? []).map((u: any) => u.producao_bobinas?.produto_id), ...(abertas.data ?? []).map((b: any) => b.produto_id)])] as string[];
  } });
  const { data: notas = [], isPending: carregandoNotas, isError: erroNotas } = useQuery({ queryKey: ["producao", "consumos-da-ordem", ordem?.id], enabled: !!ordem, queryFn: async () => {
    const linhas: { quantidade_boa: number; quantidade_perda: number; execucao: ExecucaoApontamento | null }[] = [];
    for (;;) {
      const { data, error } = await sb.from("producao_apontamentos").select("quantidade_boa,quantidade_perda,execucao").eq("ordem_id", ordem!.id).order("id").range(linhas.length, linhas.length + 199);
      if (error) throw error;
      if (!data?.length) return linhas;
      linhas.push(...data as any[]);
    }
  } });
  const [escolhas, setEscolhas] = useState<Record<string, string>>({}), [quantidades, setQuantidades] = useState<Record<string, string>>({}), [salvando, setSalvando] = useState(false);
  useEffect(() => { setEscolhas({}); setQuantidades({}); }, [ordem?.id]);
  if (!ordem) return null;
  const processado = Number(ordem.quantidade_produzida) + Number(ordem.quantidade_perda);
  const linhas = (ficha?.materiais ?? []).flatMap(g => {
    const registrados = g.opcoes.filter(o => notas.some(n => n.execucao?.consumos.some(c => c.produto_id === o.produto_id))).map(o => o.produto_id);
    const produtoId = escolhas[g.id] ?? registrados[0] ?? g.opcoes[0].produto_id;
    return [...new Set([produtoId, ...registrados])].map(pid => {
      const registrado = consumoRegistrado(notas, pid);
      const semConsumo = notas.filter(n => !n.execucao?.consumos.some(c => g.opcoes.some(o => o.produto_id === c.produto_id))).reduce((n, a) => n + Number(a.quantidade_boa) + Number(a.quantidade_perda), 0);
      const teorico = consumoTeorico(ficha, pid, processado, unidades) ?? 0;
      const sugerido = registrado == null ? (registrados.length ? 0 : teorico) : registrado + (pid === produtoId ? consumoTeorico(ficha, pid, semConsumo, unidades) ?? 0 : 0);
      const chave = `${g.id}:${pid}`;
      return { grupo: g, produtoId: pid, chave, registrado, bobina: porBobina.includes(pid), quantidade: quantidades[chave] ?? String(Number(sugerido.toFixed(3))).replace(".", ",") };
    });
  });
  const destino = nomes.unidade(ordem.reposicao_unidade_id ?? ordem.unidade_id);
  const concluir = async () => {
    const baixas = linhas.filter(l => !l.bobina).map(l => ({ produto_id: l.produtoId, quantidade: numero(l.quantidade) }));
    if (baixas.some(b => !Number.isFinite(b.quantidade) || b.quantidade < 0)) return toast.error("Confira as quantidades de matéria-prima");
    setSalvando(true);
    const { error } = await sb.rpc("producao_concluir_ordem", { p_ordem: ordem.id, p_baixas: baixas.filter(b => b.quantidade > 0) });
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível concluir a ordem"));
    toast.success("Ordem concluída e estoque atualizado"); aoFechar(); recarregar();
  };
  return <Dialog open onOpenChange={a => !a && aoFechar()}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="concluir-ordem">
      <DialogHeader><DialogTitle>Concluir OP nº {ordem.numero}</DialogTitle>
        <DialogDescription>Entrada de {qtd(ordem.quantidade_produzida)} de {nomes.produto(ordem.produto_id)} no estoque{destino ? ` da unidade ${destino}` : " (sem unidade definida na ordem)"}. A perda apontada foi de {qtd(ordem.quantidade_perda)}.</DialogDescription></DialogHeader>
      <div className="space-y-2">
        <p className="text-sm font-medium">Baixa das matérias-primas usadas</p>{erroNotas && <p className="text-sm text-destructive">Não foi possível consultar os consumos. Feche e tente novamente.</p>}
        {!linhas.length && <p className="text-sm text-muted-foreground">A ficha de produção não tem matérias-primas; nada será baixado.</p>}
        {linhas.map(l => <div key={l.chave} className="grid items-end gap-2 rounded-md border p-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <div className="min-w-0 space-y-1"><p className="text-xs text-muted-foreground">{l.grupo.nome}</p>
            {l.grupo.opcoes.length > 1 && l.produtoId === (escolhas[l.grupo.id] ?? linhas.find(x => x.grupo.id === l.grupo.id)?.produtoId) ? <Select value={l.produtoId} onValueChange={v => { setEscolhas({ ...escolhas, [l.grupo.id]: v }); setQuantidades({}); }}>
              <SelectTrigger className="h-8" aria-label={`Matéria-prima usada em ${l.grupo.nome}`}><SelectValue /></SelectTrigger>
              <SelectContent>{l.grupo.opcoes.map(o => <SelectItem key={o.id} value={o.produto_id}>{nomes.produto(o.produto_id)}</SelectItem>)}</SelectContent></Select> : <p className="truncate text-sm font-medium">{nomes.produto(l.produtoId)}</p>}
          </div>
          {l.registrado != null && !l.bobina && <p className="text-xs text-muted-foreground sm:col-span-2">Sugerido pelos consumos e perdas dos apontamentos. Confira antes de concluir.</p>}
          {l.bobina ? <p className="text-xs text-muted-foreground">Baixada quando a bobina for retirada e pesada.</p>
            : <label className="space-y-1 text-xs text-muted-foreground">Quantidade ({unidades[l.produtoId] || "un"})<Input className="h-8" inputMode="decimal" value={l.quantidade} onChange={e => setQuantidades({ ...quantidades, [l.chave]: e.target.value })} /></label>}
        </div>)}
      </div>
      <DialogFooter><Button variant="outline" onClick={aoFechar}>Cancelar</Button><Button onClick={concluir} disabled={salvando || carregandoNotas || erroNotas}>{salvando ? "Concluindo..." : "Concluir e lançar no estoque"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

import { useMemo, useState } from "react";
import { Boxes } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { qtd } from "@/lib/estoque/contexto";
import { sugerirReposicao, type SugestaoReposicao } from "@/lib/producao/chaoDeFabrica";
import { fichasDe, pedidoPrioritario, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { somarDias } from "@/lib/producao/planejamento";
import { mensagemErro, nomesDe, numero, sb, Titulo, Vazio } from "./comum";

/** Stock replenishment: suggested by unit minimums, turned into a production order only when approved. */
export function ReposicaoProducao({ dados, hoje, usuarioId, estabelecimentoId, recarregar }: { dados: DadosProducao; hoje: string; usuarioId: string | null; estabelecimentoId: string; recarregar: () => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]), fichas = useMemo(() => fichasDe(dados), [dados]);
  const sugestoes = useMemo(() => sugerirReposicao(
    dados.saldosUnidade.map(s => ({ produtoId: s.produto_id, unidadeId: s.unidade_id, saldo: Number(s.saldo), minimo: Number(s.estoque_minimo) })),
    // Everything being produced into the unit's stock: replenishment and what customer orders are waiting for.
    dados.ordens.filter(o => o.motivo === "reposicao_estoque" || pedidoPrioritario(o)).map(o => ({ produtoId: o.produto_id, reposicaoUnidadeId: o.reposicao_unidade_id ?? o.unidade_id, restante: restante(o) })),
    Object.fromEntries(Object.entries(fichas).map(([id, f]) => [id, f.quantidade_base])),
    dados.comprometidos ?? [],
  ), [dados, fichas]);
  const [edicao, setEdicao] = useState<Record<string, { quantidade?: string; prazo?: string }>>({}), [gravando, setGravando] = useState(false);
  const chave = (s: SugestaoReposicao) => `${s.produtoId}|${s.unidadeId}`;
  const valores = (s: SugestaoReposicao) => ({ quantidade: edicao[chave(s)]?.quantidade ?? String(s.sugerido).replace(".", ","), prazo: edicao[chave(s)]?.prazo ?? somarDias(hoje, 7) });

  const aprovar = async (lista: SugestaoReposicao[]) => {
    const linhas = lista.map(s => ({ s, ...valores(s) }));
    if (linhas.some(l => !(numero(l.quantidade) > 0) || !l.prazo)) return toast.error("Informe quantidade e prazo de cada reposição");
    setGravando(true);
    const { error } = await sb.from("producao_ordens").insert(linhas.map(l => ({
      produto_id: l.s.produtoId, quantidade: numero(l.quantidade), data_prevista: l.prazo, data_necessaria: l.prazo, motivo: "reposicao_estoque", motivo_detalhe: l.s.detalhe,
      reposicao_unidade_id: l.s.unidadeId, unidade_id: fichas[l.s.produtoId]?.unidade_id ?? null, usuario_id: usuarioId, estabelecimento_id: estabelecimentoId,
    })));
    if (!error) await sb.from("producao_decisoes").insert({ tipo: "reposicao", resumo: `${linhas.length} ordem(ns) de reposição de estoque aprovada(s)`, detalhes: linhas.map(l => ({ produto_id: l.s.produtoId, unidade_id: l.s.unidadeId, quantidade: numero(l.quantidade) })) });
    setGravando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível criar as ordens de reposição"));
    toast.success("Ordens de reposição criadas e colocadas na fila"); recarregar();
  };

  return <Card data-testid="reposicao-producao"><CardContent className="space-y-3 p-3">
    <Titulo lado={sugestoes.length > 1 && <Button size="sm" disabled={gravando} onClick={() => aprovar(sugestoes)}>Aprovar todas</Button>}><Boxes className="mr-1 inline h-4 w-4" />Reposição de estoque sugerida</Titulo>
    <p className="text-xs text-muted-foreground">Produtos produzidos na empresa cujo saldo da unidade, descontado o que já está prometido em pedidos aprovados e ainda não faturados e somado ao que está em produção para ela, fica abaixo do estoque mínimo da unidade.</p>
    {!sugestoes.length ? <Vazio>Nenhum produto produzido está abaixo do mínimo. O mínimo por unidade é definido no cadastro do produto.</Vazio> : sugestoes.map(s => {
      const v = valores(s), mudar = (campo: "quantidade" | "prazo", valor: string) => setEdicao({ ...edicao, [chave(s)]: { ...edicao[chave(s)], [campo]: valor } });
      return <div key={chave(s)} className="flex flex-wrap items-end gap-2 rounded-md border p-2" data-testid="sugestao-reposicao">
        <p className="min-w-0 flex-1 basis-56 text-sm"><strong>{nomes.produto(s.produtoId)}</strong> · {nomes.unidade(s.unidadeId)}<span className="block text-xs text-muted-foreground" data-testid="reposicao-detalhe">{s.detalhe} · sugerido {qtd(s.sugerido)}</span></p>
        <label className="space-y-1 text-xs text-muted-foreground">Quantidade<Input className="h-8 w-24" inputMode="decimal" value={v.quantidade} onChange={e => mudar("quantidade", e.target.value)} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Prazo<Input className="h-8 w-36" type="date" min={hoje} value={v.prazo} onChange={e => mudar("prazo", e.target.value)} /></label>
        <Button size="sm" variant="outline" disabled={gravando} onClick={() => aprovar([s])}>Aprovar e criar ordem</Button>
      </div>;
    })}
  </CardContent></Card>;
}

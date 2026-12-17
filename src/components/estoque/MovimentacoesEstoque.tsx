import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDownCircle, ArrowLeftRight, ArrowUpCircle, Building2, Search } from "lucide-react";
import { qtd } from "@/lib/estoque/contexto";
import { paginarLista } from "@/lib/estoque/listagemEstoque";
import { PaginacaoEstoque } from "./PaginacaoEstoque";
import { useFilialPadrao } from "@/lib/unidade/unidadeSelecionada";
import { SeletorProdutoBusca } from "./SeletorProdutoBusca";

const sb = supabase as any;
const ORIGENS: Record<string, string> = {
  ajuste: "Ajuste",
  saldo_inicial: "Saldo inicial",
  compra_nfe: "Compra (NF-e)",
  venda: "Venda faturada",
  producao_entrada: "Produção (entrada)",
  producao_consumo: "Consumo na produção",
  perda: "Perda/avaria",
  devolucao: "Devolução",
  inventario: "Inventário",
};

interface Unidade {
  id: string;
  nome: string;
  cidade?: string | null;
  uf?: string | null;
}

export function MovimentacoesEstoque({ produtos, ctx }: { produtos: any[]; ctx: any }) {
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [filialId, setFilialId] = useState("todas");
  useFilialPadrao(unidades, setFilialId);
  const [produtoId, setProdutoId] = useState("todos");
  const [tipo, setTipo] = useState("todos");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(50);
  const [lista, setLista] = useState<any[]>([]);

  useEffect(() => {
    if (!ctx.estabelecimentoId) return;
    sb.from("unidades")
      .select("id, nome, cidade, uf")
      .eq("estabelecimento_id", ctx.estabelecimentoId)
      .order("nome")
      .then(({ data }: any) => setUnidades(data ?? []));
  }, [ctx.estabelecimentoId]);

  useEffect(() => {
    (async () => {
      if (!ctx.estabelecimentoId) return;
      let q = sb
        .from("estoque_movimentos")
        .select("*, produtos(nome, codigo, unidade), unidades(nome)")
        .eq("estabelecimento_id", ctx.estabelecimentoId)
        .order("created_at", { ascending: false })
        .limit(500);
      if (produtoId !== "todos") q = q.eq("produto_id", produtoId);
      if (filialId !== "todas") q = q.eq("unidade_id", filialId);
      if (tipo !== "todos") q = q.eq("tipo", tipo);
      const { data } = await q;
      setLista(data ?? []);
    })();
  }, [ctx.estabelecimentoId, produtoId, filialId, tipo]);
  useEffect(() => { setPagina(1); }, [busca, produtoId, filialId, tipo, porPagina]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return lista;
    return lista.filter((m) =>
      `${m.produtos?.nome ?? ""} ${m.produtos?.codigo ?? ""} ${m.unidades?.nome ?? ""} ${m.documento ?? ""} ${m.observacao ?? ""} ${ORIGENS[m.origem] ?? m.origem ?? ""}`
        .toLowerCase()
        .includes(termo)
    );
  }, [lista, busca]);

  const kpis = useMemo(() => {
    let entradas = 0;
    let saidas = 0;
    const filiaisComMov = new Set<string>();
    for (const m of filtradas) {
      if (m.tipo === "entrada") entradas++;
      else saidas++;
      if (m.unidade_id) filiaisComMov.add(m.unidade_id);
    }
    return { total: filtradas.length, entradas, saidas, filiais: filiaisComMov.size };
  }, [filtradas]);

  const paginacao = useMemo(() => paginarLista(filtradas, pagina, porPagina), [filtradas, pagina, porPagina]);

  return (
    <div className="space-y-3 min-w-0">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Movimentações</span><ArrowLeftRight className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{kpis.total.toLocaleString("pt-BR")}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Entradas</span><ArrowDownCircle className="h-3.5 w-3.5 text-primary" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{kpis.entradas.toLocaleString("pt-BR")}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Saídas</span><ArrowUpCircle className="h-3.5 w-3.5 text-destructive" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{kpis.saidas.toLocaleString("pt-BR")}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Filiais com registro</span><Building2 className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{kpis.filiais}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="h-9 pl-8 text-sm" placeholder="Buscar produto, SKU, documento ou observação..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={filialId} onValueChange={setFilialId}>
          <SelectTrigger className="h-9 w-full sm:w-48 text-sm">
            <div className="flex items-center gap-2 truncate"><Building2 className="h-4 w-4 shrink-0 text-muted-foreground" /><SelectValue placeholder="Todas as filiais" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as filiais</SelectItem>
            {unidades.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.nome}{u.uf ? ` (${u.cidade ? `${u.cidade}/${u.uf}` : u.uf})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SeletorProdutoBusca
          produtos={produtos}
          value={produtoId}
          onChange={setProdutoId}
          incluirTodos
          className="h-9 w-full sm:w-56 text-sm"
        />
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className="h-9 w-full sm:w-36 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            <SelectItem value="entrada">Entradas</SelectItem>
            <SelectItem value="saida">Saídas</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!paginacao.total ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhuma movimentação encontrada com os filtros aplicados.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <th className="hidden w-32 px-3 py-2 md:table-cell">Data</th>
                <th className="px-3 py-2">Produto / Detalhes</th>
                <th className="hidden w-36 px-3 py-2 sm:table-cell">Filial</th>
                <th className="hidden w-36 px-3 py-2 lg:table-cell">Origem</th>
                <th className="w-28 px-3 py-2 text-right">Quantidade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginacao.itensPagina.map((m) => (
                <tr key={m.id} className="transition-colors hover:bg-muted/30">
                  <td className="hidden px-3 py-2 text-xs tabular-nums text-muted-foreground md:table-cell">
                    {new Date(m.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  </td>
                  <td className="px-3 py-2 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {m.tipo === "entrada" ? (
                        <ArrowDownCircle className="h-3.5 w-3.5 shrink-0 text-primary" />
                      ) : (
                        <ArrowUpCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                      )}
                      <span className="truncate font-medium text-foreground">{m.produtos?.nome ?? "Produto"}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {[
                        m.produtos?.codigo ? `SKU ${m.produtos.codigo}` : null,
                        m.documento ? `Doc. ${m.documento}` : null,
                        m.observacao || null,
                      ].filter(Boolean).join(" • ") || "—"}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1 sm:hidden">
                      <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">{m.unidades?.nome ?? "Geral"}</Badge>
                      <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-normal">{ORIGENS[m.origem] ?? m.origem}</Badge>
                    </div>
                  </td>
                  <td className="hidden px-3 py-2 text-xs text-muted-foreground sm:table-cell">
                    <span className="truncate block">{m.unidades?.nome ?? "Geral"}</span>
                  </td>
                  <td className="hidden px-3 py-2 lg:table-cell">
                    <Badge variant="secondary" className="max-w-full truncate text-[11px] font-normal">
                      {ORIGENS[m.origem] ?? m.origem}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <p className={`text-sm font-semibold tabular-nums ${m.tipo === "entrada" ? "text-primary" : "text-destructive"}`}>
                      {m.tipo === "entrada" ? "+" : "−"}{qtd(m.quantidade)} <span className="text-[11px] font-normal text-muted-foreground">{m.produtos?.unidade}</span>
                    </p>
                    <p className="text-[10px] tabular-nums text-muted-foreground">
                      {qtd(m.saldo_anterior)} → {qtd(m.saldo_posterior)}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginacaoEstoque
        paginaAtual={paginacao.paginaAtual}
        totalPaginas={paginacao.totalPaginas}
        inicioExibido={paginacao.inicioExibido}
        fimExibido={paginacao.fimExibido}
        total={paginacao.total}
        porPagina={porPagina}
        onMudarPagina={setPagina}
        onMudarPorPagina={setPorPagina}
        rotuloItem="movimentações"
      />
    </div>
  );
}
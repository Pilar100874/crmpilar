import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDownCircle, ArrowLeftRight, ArrowUpCircle, Building2, Package, Search } from "lucide-react";
import { qtd } from "@/lib/estoque/contexto";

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
  const [produtoId, setProdutoId] = useState("todos");
  const [tipo, setTipo] = useState("todos");
  const [busca, setBusca] = useState("");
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
        .limit(300);
      if (produtoId !== "todos") q = q.eq("produto_id", produtoId);
      if (filialId !== "todas") q = q.eq("unidade_id", filialId);
      if (tipo !== "todos") q = q.eq("tipo", tipo);
      const { data } = await q;
      setLista(data ?? []);
    })();
  }, [ctx.estabelecimentoId, produtoId, filialId, tipo]);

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

  return (
    <div className="space-y-4 min-w-0">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Movimentações</span><ArrowLeftRight className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{kpis.total}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Entradas</span><ArrowDownCircle className="h-3.5 w-3.5 text-primary" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{kpis.entradas}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Saídas</span><ArrowUpCircle className="h-3.5 w-3.5 text-destructive" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{kpis.saidas}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Filiais com registro</span><Building2 className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{kpis.filiais}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Buscar produto, documento ou observação..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={filialId} onValueChange={setFilialId}>
          <SelectTrigger className="w-full sm:w-56">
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
        <Select value={produtoId} onValueChange={setProdutoId}>
          <SelectTrigger className="w-full sm:w-56">
            <div className="flex items-center gap-2 truncate"><Package className="h-4 w-4 shrink-0 text-muted-foreground" /><SelectValue placeholder="Todos os produtos" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os produtos</SelectItem>
            {produtos.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={tipo} onValueChange={setTipo}>
          <SelectTrigger className="w-full sm:w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            <SelectItem value="entrada">Entradas</SelectItem>
            <SelectItem value="saida">Saídas</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!filtradas.length ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhuma movimentação encontrada com os filtros aplicados.
        </div>
      ) : (
        <div className="space-y-2">
          {filtradas.map((m) => (
            <Card key={m.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  {m.tipo === "entrada" ? (
                    <ArrowDownCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  ) : (
                    <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-foreground">{m.produtos?.nome ?? "Produto"}</span>
                      <Badge variant="outline" className="gap-1 text-[11px] font-normal">
                        <Building2 className="h-3 w-3" />
                        {m.unidades?.nome ?? "Geral"}
                      </Badge>
                      <Badge variant="secondary" className="text-[11px] font-normal">
                        {ORIGENS[m.origem] ?? m.origem}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground break-words">
                      {[m.documento ? `Doc. ${m.documento}` : null, m.observacao || null, new Date(m.created_at).toLocaleString("pt-BR")].filter(Boolean).join(" • ")}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`text-sm font-semibold tabular-nums ${m.tipo === "entrada" ? "text-primary" : "text-destructive"}`}>
                    {m.tipo === "entrada" ? "+" : "−"}{qtd(m.quantidade)} <span className="text-xs font-normal text-muted-foreground">{m.produtos?.unidade}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    saldo {qtd(m.saldo_anterior)} → {qtd(m.saldo_posterior)}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
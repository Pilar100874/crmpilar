import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Boxes, Building2, FileDown, Package, Search } from "lucide-react";
import { toast } from "sonner";
import { baixarCsv, qtd } from "@/lib/estoque/contexto";

const sb = supabase as any;
const ORIGENS: Record<string, string> = {
  ajuste: "Ajuste",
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

export function SaldosEstoque({ produtos, ctx, onMudou }: { produtos: any[]; ctx: any; onMudou: () => void }) {
  const [busca, setBusca] = useState("");
  const [abaixo, setAbaixo] = useState(false);
  const [filialId, setFilialId] = useState("todas");
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [saldosUnidade, setSaldosUnidade] = useState<Map<string, Map<string, { saldo: number; minimo: number }>>>(new Map());
  const [mov, setMov] = useState<any | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregarPorFilial = async () => {
    if (!ctx.estabelecimentoId) return;
    const [uRes, sRes] = await Promise.all([
      sb.from("unidades").select("id, nome, cidade, uf").eq("estabelecimento_id", ctx.estabelecimentoId).order("nome"),
      sb.from("estoque_saldos_unidade").select("produto_id, unidade_id, saldo, estoque_minimo").eq("estabelecimento_id", ctx.estabelecimentoId),
    ]);
    setUnidades(uRes.data ?? []);
    const mapa = new Map<string, Map<string, { saldo: number; minimo: number }>>();
    for (const s of sRes.data ?? []) {
      let porUn = mapa.get(s.produto_id);
      if (!porUn) { porUn = new Map(); mapa.set(s.produto_id, porUn); }
      porUn.set(s.unidade_id, { saldo: Number(s.saldo ?? 0), minimo: Number(s.estoque_minimo ?? 0) });
    }
    setSaldosUnidade(mapa);
  };

  useEffect(() => { carregarPorFilial(); }, [ctx.estabelecimentoId, produtos]);

  const filialAtual = useMemo(() => unidades.find((u) => u.id === filialId) ?? null, [unidades, filialId]);

  const saldoNaFilial = (produtoId: string, unidadeId: string) => saldosUnidade.get(produtoId)?.get(unidadeId)?.saldo ?? 0;
  const minimoNaFilial = (produtoId: string, unidadeId: string) => saldosUnidade.get(produtoId)?.get(unidadeId)?.minimo ?? 0;

  const saldoVisivel = (p: any) => (filialId === "todas" ? Number(p.estoque ?? 0) : saldoNaFilial(p.id, filialId));
  const minimoVisivel = (p: any) => (filialId === "todas" ? Number(p.estoque_minimo ?? 0) : minimoNaFilial(p.id, filialId));

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return produtos.filter((p) => {
      const bateTexto = !termo || `${p.nome} ${p.codigo ?? ""} ${p.sku_secundario ?? ""}`.toLowerCase().includes(termo);
      const min = minimoVisivel(p);
      const bateMin = !abaixo || (min > 0 ? saldoVisivel(p) <= min : saldoVisivel(p) <= 0);
      return bateTexto && bateMin;
    });
  }, [produtos, busca, abaixo, filialId, saldosUnidade]);

  const kpis = useMemo(() => {
    let totalItens = 0;
    let emAlerta = 0;
    let semEstoque = 0;
    for (const p of lista) {
      const s = saldoVisivel(p);
      totalItens += s;
      const min = minimoVisivel(p);
      if (min > 0 && s <= min) emAlerta++;
      if (s <= 0) semEstoque++;
    }
    return { totalItens, emAlerta, semEstoque };
  }, [lista, filialId, saldosUnidade]);

  const abrirMov = (produto: any, tipo: "entrada" | "saida", unidadePre?: string) => {
    const unidadePadrao = unidadePre ?? (filialId !== "todas" ? filialId : unidades[0]?.id ?? "");
    setMov({ produto, tipo, origem: "ajuste", unidade_id: unidadePadrao, quantidade: "", custo: "", observacao: "" });
  };

  const salvar = async () => {
    const q = Number(mov.quantidade);
    if (!(q > 0)) return toast.error("Informe uma quantidade maior que zero");
    if (!mov.observacao?.trim()) return toast.error("Informe o motivo do ajuste");
    if (unidades.length > 0 && !mov.unidade_id) return toast.error("Selecione a filial");
    setSalvando(true);
    try {
      const { error } = await sb.from("estoque_movimentos").insert({
        estabelecimento_id: ctx.estabelecimentoId,
        produto_id: mov.produto.id,
        unidade_id: mov.unidade_id || null,
        tipo: mov.tipo,
        origem: mov.origem,
        quantidade: q,
        custo_unitario: mov.custo ? Number(mov.custo) : null,
        observacao: mov.observacao.trim(),
        usuario_id: ctx.usuarioId,
      });
      if (error) return toast.error(error.message);
      toast.success("Movimentação registrada");
      setMov(null);
      onMudou();
      carregarPorFilial();
    } finally {
      setSalvando(false);
    }
  };

  const exportar = () => {
    if (filialId === "todas") {
      const cab = ["Produto", "SKU", "Unidade", "Mínimo", "Saldo Total", ...unidades.map((u) => u.nome)];
      const linhas = lista.map((p) => [
        p.nome, p.codigo ?? "", p.unidade ?? "", p.estoque_minimo ?? 0, Number(p.estoque ?? 0),
        ...unidades.map((u) => saldoNaFilial(p.id, u.id)),
      ]);
      baixarCsv("estoque-por-filiais.csv", [cab, ...linhas]);
    } else {
      const nomeFilial = filialAtual?.nome ?? "filial";
      const cab = ["Produto", "SKU", "Unidade", "Filial", "Saldo na Filial", "Saldo Geral", "Mínimo"];
      const linhas = lista.map((p) => [
        p.nome, p.codigo ?? "", p.unidade ?? "", nomeFilial, saldoNaFilial(p.id, filialId), Number(p.estoque ?? 0), p.estoque_minimo ?? 0,
      ]);
      baixarCsv(`estoque-${nomeFilial.toLowerCase().replace(/\s+/g, "-")}.csv`, [cab, ...linhas]);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Produtos</span><Package className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{lista.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span className="truncate">{filialAtual ? `Saldo • ${filialAtual.nome}` : "Saldo consolidado"}</span><Boxes className="h-3.5 w-3.5 shrink-0" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{qtd(kpis.totalItens)}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Abaixo do mínimo</span><AlertTriangle className="h-3.5 w-3.5" /></div>
          <p className={`mt-1 text-xl font-semibold ${kpis.emAlerta > 0 ? "text-destructive" : "text-foreground"}`}>{kpis.emAlerta}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Filiais</span><Building2 className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{unidades.length}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-52">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Buscar produto, SKU..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={filialId} onValueChange={setFilialId}>
          <SelectTrigger className="w-full sm:w-60">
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
        <Button size="sm" variant={abaixo ? "default" : "outline"} onClick={() => setAbaixo(!abaixo)}>Abaixo do mínimo</Button>
        <Button size="sm" variant="outline" onClick={exportar}><FileDown className="mr-1.5 h-4 w-4" />Exportar</Button>
      </div>

      {!lista.length ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhum produto encontrado com os filtros aplicados.
        </div>
      ) : (
        <div className="space-y-3">
          {lista.map((p) => {
            const saldoPrincipal = saldoVisivel(p);
            const min = minimoVisivel(p);
            const emAlerta = min > 0 && saldoPrincipal <= min;
            const un = p.unidade || "UN";
            return (
              <Card key={p.id} className="overflow-hidden">
                <CardContent className="p-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-muted/20 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-foreground">{p.nome}</h3>
                        {emAlerta && <Badge variant="destructive" className="text-[11px]">Abaixo do mínimo</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {p.codigo ? `SKU ${p.codigo}` : "Sem SKU"}
                        {p.sku_secundario ? ` • Sec. ${p.sku_secundario}` : ""}
                        {` • Mínimo ${qtd(min)} ${un}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                          {filialAtual ? filialAtual.nome : "Total geral"}
                        </p>
                        <p className={`text-lg font-bold leading-tight ${emAlerta || saldoPrincipal < 0 ? "text-destructive" : "text-foreground"}`}>
                          {qtd(saldoPrincipal)} <span className="text-xs font-normal text-muted-foreground">{un}</span>
                        </p>
                        {filialAtual && (
                          <p className="text-[11px] text-muted-foreground">Geral: {qtd(Number(p.estoque ?? 0))} {un}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="icon" variant="outline" title="Registrar entrada" onClick={() => abrirMov(p, "entrada")}>
                          <ArrowDownCircle className="h-4 w-4 text-primary" />
                        </Button>
                        <Button size="icon" variant="outline" title="Registrar saída" onClick={() => abrirMov(p, "saida")}>
                          <ArrowUpCircle className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {filialId === "todas" && unidades.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
                      {unidades.map((u) => {
                        const sFilial = saldoNaFilial(p.id, u.id);
                        const mFilial = minimoNaFilial(p.id, u.id);
                        const baixoFilial = mFilial > 0 && sFilial < mFilial;
                        return (
                          <div key={u.id} className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-background px-3 py-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                                <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">{u.nome}</span>
                              </div>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {[u.cidade && u.uf ? `${u.cidade}/${u.uf}` : u.uf, mFilial > 0 ? `Mín. ${qtd(mFilial)} ${un}` : null].filter(Boolean).join(" • ") || "Sem mínimo definido"}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`text-sm font-semibold tabular-nums ${sFilial < 0 || baixoFilial ? "text-destructive" : sFilial > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                                {qtd(sFilial)} <span className="text-[11px] font-normal text-muted-foreground">{un}</span>
                              </span>
                              <Button size="icon" variant="ghost" className="h-7 w-7" title={`Entrada em ${u.nome}`} onClick={() => abrirMov(p, "entrada", u.id)}>
                                <ArrowDownCircle className="h-3.5 w-3.5 text-primary" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" title={`Saída em ${u.nome}`} onClick={() => abrirMov(p, "saida", u.id)}>
                                <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!mov} onOpenChange={(o) => !o && setMov(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{mov?.tipo === "entrada" ? "Entrada" : "Saída"} — {mov?.produto?.nome}</DialogTitle></DialogHeader>
          {mov && (
            <div className="grid gap-3 sm:grid-cols-2">
              {unidades.length > 0 && (
                <div className="sm:col-span-2">
                  <Label>Filial *</Label>
                  <Select value={mov.unidade_id} onValueChange={(v) => setMov({ ...mov, unidade_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione a filial" /></SelectTrigger>
                    <SelectContent>{unidades.map((u) => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label>Motivo</Label>
                <Select value={mov.origem} onValueChange={(v) => setMov({ ...mov, origem: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(mov.tipo === "entrada" ? ["ajuste", "producao_entrada", "devolucao", "inventario"] : ["ajuste", "producao_consumo", "perda", "inventario"]).map((o) => (
                      <SelectItem key={o} value={o}>{ORIGENS[o]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Quantidade ({mov.produto.unidade || "UN"}) *</Label>
                <Input type="number" step="any" min="0" value={mov.quantidade ?? ""} onChange={(e) => setMov({ ...mov, quantidade: e.target.value })} />
              </div>
              {mov.tipo === "entrada" && (
                <div>
                  <Label>Custo unitário</Label>
                  <Input type="number" step="0.01" min="0" value={mov.custo ?? ""} onChange={(e) => setMov({ ...mov, custo: e.target.value })} />
                </div>
              )}
              <div className="sm:col-span-2">
                <Label>Observação *</Label>
                <Input value={mov.observacao ?? ""} onChange={(e) => setMov({ ...mov, observacao: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMov(null)}>Cancelar</Button>
            <Button disabled={salvando} onClick={salvar}>{salvando ? "Salvando..." : "Registrar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
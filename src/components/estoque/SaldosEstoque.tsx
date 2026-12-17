import { Fragment, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, ArrowUpDown, Boxes, Building2, ChevronDown, ChevronRight, FileDown, Package, PackageX, Search } from "lucide-react";
import { toast } from "sonner";
import { baixarCsv, carregarTodosPaginado, qtd } from "@/lib/estoque/contexto";
import { filtrarEOrdenarSaldos, paginarLista, type FiltroSituacaoSaldo, type OrdenacaoSaldo } from "@/lib/estoque/listagemEstoque";
import { PaginacaoEstoque } from "./PaginacaoEstoque";
import { useFilialPadrao } from "@/lib/unidade/unidadeSelecionada";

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
  const [situacao, setSituacao] = useState<FiltroSituacaoSaldo>("todos");
  const [ordenacao, setOrdenacao] = useState<OrdenacaoSaldo>("nome_asc");
  const [filialId, setFilialId] = useState("todas");
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(50);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [saldosUnidade, setSaldosUnidade] = useState<Map<string, Map<string, { saldo: number; minimo: number }>>>(new Map());
  const [mov, setMov] = useState<any | null>(null);
  const [salvando, setSalvando] = useState(false);

  useFilialPadrao(unidades, setFilialId);
  const carregarPorFilial = async () => {
    if (!ctx.estabelecimentoId) return;
    const [uRes, saldosRows] = await Promise.all([
      sb.from("unidades").select("id, nome, cidade, uf").eq("estabelecimento_id", ctx.estabelecimentoId).order("nome"),
      carregarTodosPaginado((ini, fim) =>
        sb
          .from("estoque_saldos_unidade")
          .select("produto_id, unidade_id, saldo, estoque_minimo")
          .eq("estabelecimento_id", ctx.estabelecimentoId)
          .order("produto_id")
          .range(ini, fim),
      ),
    ]);
    setUnidades(uRes.data ?? []);
    const mapa = new Map<string, Map<string, { saldo: number; minimo: number }>>();
    for (const s of saldosRows) {
      let porUn = mapa.get(s.produto_id);
      if (!porUn) { porUn = new Map(); mapa.set(s.produto_id, porUn); }
      porUn.set(s.unidade_id, { saldo: Number(s.saldo ?? 0), minimo: Number(s.estoque_minimo ?? 0) });
    }
    setSaldosUnidade(mapa);
  };

  useEffect(() => { carregarPorFilial(); }, [ctx.estabelecimentoId, produtos]);
  useEffect(() => { setPagina(1); }, [busca, situacao, ordenacao, filialId, porPagina]);

  const filialAtual = useMemo(() => unidades.find((u) => u.id === filialId) ?? null, [unidades, filialId]);

  const saldoNaFilial = (produtoId: string, unidadeId: string) => saldosUnidade.get(produtoId)?.get(unidadeId)?.saldo ?? 0;
  const minimoNaFilial = (produtoId: string, unidadeId: string) => saldosUnidade.get(produtoId)?.get(unidadeId)?.minimo ?? 0;

  const saldoVisivel = (p: any) => (filialId === "todas" ? Number(p.estoque ?? 0) : saldoNaFilial(p.id, filialId));
  const minimoVisivel = (p: any) => (filialId === "todas" ? Number(p.estoque_minimo ?? 0) : minimoNaFilial(p.id, filialId));

  const lista = useMemo(
    () =>
      filtrarEOrdenarSaldos(produtos, {
        busca,
        situacao,
        ordenacao,
        saldoDe: saldoVisivel,
        minimoDe: minimoVisivel,
      }),
    [produtos, busca, situacao, ordenacao, filialId, saldosUnidade],
  );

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

  const paginacao = useMemo(() => paginarLista(lista, pagina, porPagina), [lista, pagina, porPagina]);
  const mostrarExpansaoFiliais = filialId === "todas" && unidades.length > 0;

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
    <div className="space-y-3 min-w-0">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>SKUs</span><Package className="h-3.5 w-3.5 shrink-0" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{lista.length.toLocaleString("pt-BR")}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span className="truncate">{filialAtual ? `Saldo • ${filialAtual.nome}` : "Saldo consolidado"}</span><Boxes className="h-3.5 w-3.5 shrink-0" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{qtd(kpis.totalItens)}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Abaixo do mínimo</span><AlertTriangle className="h-3.5 w-3.5 shrink-0" /></div>
          <p className={`mt-0.5 text-lg font-semibold tabular-nums ${kpis.emAlerta > 0 ? "text-destructive" : "text-foreground"}`}>{kpis.emAlerta.toLocaleString("pt-BR")}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Zerados / negativos</span><PackageX className="h-3.5 w-3.5 shrink-0" /></div>
          <p className={`mt-0.5 text-lg font-semibold tabular-nums ${kpis.semEstoque > 0 ? "text-destructive" : "text-foreground"}`}>{kpis.semEstoque.toLocaleString("pt-BR")}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-52">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="h-9 pl-8 text-sm" placeholder="Buscar por nome, SKU ou SKU secundário..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={filialId} onValueChange={setFilialId}>
          <SelectTrigger className="h-9 w-full sm:w-52 text-sm">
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
        <Select value={ordenacao} onValueChange={(v) => setOrdenacao(v as OrdenacaoSaldo)}>
          <SelectTrigger className="h-9 w-full sm:w-44 text-sm">
            <div className="flex items-center gap-1.5 truncate"><ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><SelectValue /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nome_asc">Nome (A–Z)</SelectItem>
            <SelectItem value="sku_asc">SKU (crescente)</SelectItem>
            <SelectItem value="saldo_asc">Menor saldo</SelectItem>
            <SelectItem value="saldo_desc">Maior saldo</SelectItem>
            <SelectItem value="minimo_desc">Maior mínimo</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" className="h-9" onClick={exportar}><FileDown className="mr-1.5 h-4 w-4" />Exportar CSV</Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {([
          ["todos", "Todos"],
          ["alerta", "Abaixo do mínimo"],
          ["zerado", "Zerado / negativo"],
          ["positivo", "Com saldo"],
        ] as [FiltroSituacaoSaldo, string][]).map(([id, label]) => (
          <Button key={id} size="sm" variant={situacao === id ? "default" : "outline"} className="h-7 px-2.5 text-xs" onClick={() => setSituacao(id)}>
            {label}
          </Button>
        ))}
        {mostrarExpansaoFiliais && (
          <span className="ml-auto hidden text-[11px] text-muted-foreground md:inline">
            Clique em uma linha para abrir o saldo por filial
          </span>
        )}
      </div>

      {!paginacao.total ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhum produto encontrado com os filtros aplicados.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {mostrarExpansaoFiliais && <th className="w-8 px-2 py-2" aria-label="Expandir" />}
                <th className="px-3 py-2">Produto / SKU</th>
                <th className="hidden w-36 px-3 py-2 md:table-cell">{filialAtual ? "Saldo geral" : "Filiais"}</th>
                <th className="hidden w-24 px-3 py-2 text-right sm:table-cell">Mínimo</th>
                <th className="w-28 px-3 py-2 text-right">{filialAtual ? "Saldo filial" : "Saldo"}</th>
                <th className="w-20 px-2 py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginacao.itensPagina.map((p) => {
                const saldoPrincipal = saldoVisivel(p);
                const min = minimoVisivel(p);
                const emAlerta = min > 0 && saldoPrincipal <= min;
                const un = p.unidade || "UN";
                const aberto = mostrarExpansaoFiliais && expandidoId === p.id;
                const filiaisComSaldo = mostrarExpansaoFiliais ? unidades.filter((u) => saldoNaFilial(p.id, u.id) > 0).length : 0;
                return (
                  <Fragment key={p.id}>
                    <tr
                      className={`transition-colors hover:bg-muted/30 ${mostrarExpansaoFiliais ? "cursor-pointer" : ""} ${aberto ? "bg-muted/25" : ""}`}
                      onClick={() => mostrarExpansaoFiliais && setExpandidoId(aberto ? null : p.id)}
                    >
                      {mostrarExpansaoFiliais && (
                        <td className="px-2 py-2 text-muted-foreground">
                          {aberto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </td>
                      )}
                      <td className="px-3 py-2 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate font-medium text-foreground">{p.nome}</span>
                          {emAlerta && <Badge variant="destructive" className="shrink-0 px-1.5 py-0 text-[10px]">Mínimo</Badge>}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                          <span className="truncate">{p.codigo ? `SKU ${p.codigo}` : "Sem SKU"}{p.sku_secundario ? ` • ${p.sku_secundario}` : ""}</span>
                          <span className="sm:hidden">Mín. {qtd(min)} {un}</span>
                          {mostrarExpansaoFiliais && <span className="md:hidden">{filiaisComSaldo}/{unidades.length} filiais</span>}
                        </div>
                      </td>
                      <td className="hidden px-3 py-2 text-xs text-muted-foreground md:table-cell">
                        {filialAtual ? (
                          <span className="tabular-nums">{qtd(Number(p.estoque ?? 0))} {un}</span>
                        ) : (
                          <Badge variant="outline" className="gap-1 font-normal text-[11px]">
                            <Building2 className="h-3 w-3" />
                            {filiaisComSaldo}/{unidades.length} com saldo
                          </Badge>
                        )}
                      </td>
                      <td className="hidden px-3 py-2 text-right text-xs tabular-nums text-muted-foreground sm:table-cell">
                        {qtd(min)} <span className="text-[10px]">{un}</span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className={`font-semibold tabular-nums ${emAlerta || saldoPrincipal <= 0 ? "text-destructive" : "text-foreground"}`}>
                          {qtd(saldoPrincipal)}
                        </span>{" "}
                        <span className="text-[11px] text-muted-foreground">{un}</span>
                      </td>
                      <td className="px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Registrar entrada" onClick={() => abrirMov(p, "entrada")}>
                            <ArrowDownCircle className="h-4 w-4 text-primary" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Registrar saída" onClick={() => abrirMov(p, "saida")}>
                            <ArrowUpCircle className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {aberto && (
                      <tr className="bg-muted/15">
                        <td colSpan={6} className="p-2.5">
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                            {unidades.map((u) => {
                              const sFilial = saldoNaFilial(p.id, u.id);
                              const mFilial = minimoNaFilial(p.id, u.id);
                              const baixoFilial = mFilial > 0 && sFilial < mFilial;
                              return (
                                <div key={u.id} className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-background px-2.5 py-1.5">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                                      <Building2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                                      <span className="truncate">{u.nome}</span>
                                    </div>
                                    <p className="truncate text-[11px] text-muted-foreground">
                                      {[u.cidade && u.uf ? `${u.cidade}/${u.uf}` : u.uf, mFilial > 0 ? `Mín. ${qtd(mFilial)} ${un}` : null].filter(Boolean).join(" • ") || "Sem mínimo"}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span className={`text-xs font-semibold tabular-nums ${sFilial < 0 || baixoFilial ? "text-destructive" : sFilial > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                                      {qtd(sFilial)} <span className="text-[10px] font-normal text-muted-foreground">{un}</span>
                                    </span>
                                    <Button size="icon" variant="ghost" className="h-6 w-6" title={`Entrada em ${u.nome}`} onClick={() => abrirMov(p, "entrada", u.id)}>
                                      <ArrowDownCircle className="h-3.5 w-3.5 text-primary" />
                                    </Button>
                                    <Button size="icon" variant="ghost" className="h-6 w-6" title={`Saída em ${u.nome}`} onClick={() => abrirMov(p, "saida", u.id)}>
                                      <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" />
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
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
        rotuloItem="SKUs"
      />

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
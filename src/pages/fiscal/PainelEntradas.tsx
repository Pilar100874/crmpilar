import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Building2, ClipboardCheck, DollarSign, FileInput, Search } from "lucide-react";
import { brl, dataBr, useContextoInterno } from "@/lib/estoque/contexto";
import { paginarLista } from "@/lib/estoque/listagemEstoque";
import { PaginacaoEstoque } from "@/components/estoque/PaginacaoEstoque";

import {TituloFiscal} from '@/components/fiscal/TituloFiscal';
import { useFilialPadrao } from "@/lib/unidade/unidadeSelecionada";
const sb = supabase as any;
export default function PainelEntradas({ embedded = false }: { embedded?: boolean }) {
  const ctx = useContextoInterno();
  const [notas, setNotas] = useState<any[]>([]);
  const [unidades, setUnidades] = useState<any[]>([]);
  const [filialId, setFilialId] = useState("todas");
  useFilialPadrao(unidades, setFilialId);
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(25);
  const [conf, setConf] = useState<Record<string, any>>({});
  useEffect(() => {
    if (!ctx.estabelecimentoId) return;
    (async () => {
      const [n, c, u] = await Promise.all([
        sb.from("notas_fiscais").select("id, numero, serie, participante_nome, valor_total, data_emissao, created_at, unidade_id, unidades(nome)").eq("estabelecimento_id", ctx.estabelecimentoId).eq("tipo", "entrada").order("created_at", { ascending: false }).limit(500),
        sb.from("nfe_entrada_conferencia").select("nota_id, situacao").eq("estabelecimento_id", ctx.estabelecimentoId).limit(5000),
        sb.from("unidades").select("id, nome, cidade, uf").eq("estabelecimento_id", ctx.estabelecimentoId).order("nome"),
      ]);
      setNotas(n.data ?? []); setConf(Object.fromEntries((c.data ?? []).map((x: any) => [x.nota_id, x])));
      setUnidades(u.data ?? []);
    })();
  }, [ctx.estabelecimentoId]);
  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return notas.filter((n) => {
      const bateFilial = filialId === "todas" || n.unidade_id === filialId;
      const bateBusca = !termo || `${n.numero ?? ""} ${n.participante_nome ?? ""} ${n.unidades?.nome ?? ""}`.toLowerCase().includes(termo);
      return bateFilial && bateBusca;
    });
  }, [notas, filialId, busca]);
  const total = useMemo(() => filtradas.reduce((s, n) => s + Number(n.valor_total ?? 0), 0), [filtradas]);
  const semConf = filtradas.filter((n) => !conf[n.id] || conf[n.id].situacao === "pendente").length;
  const diverg = filtradas.filter((n) => conf[n.id]?.situacao === "divergente").length;
  const paginacao = useMemo(() => paginarLista(filtradas, pagina, porPagina), [filtradas, pagina, porPagina]);
  useEffect(() => { setPagina(1); }, [filialId, busca, porPagina]);
  return (
    <div className={embedded ? "space-y-3 min-w-0" : "space-y-3 p-3 sm:p-6 min-w-0"}>
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><TituloFiscal icone={FileInput} titulo="Painel de Entradas" descricao="Notas de entrada recebidas e situação da conferência"/></div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Notas recebidas</span><FileInput className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{filtradas.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Valor total</span><DollarSign className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground truncate">{brl(total)}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Sem conferência</span><ClipboardCheck className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{semConf}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Com divergência</span><AlertTriangle className="h-3.5 w-3.5" /></div>
          <p className={`mt-0.5 text-lg font-semibold tabular-nums ${diverg > 0 ? "text-destructive" : "text-foreground"}`}>{diverg}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="h-9 pl-8 text-sm" placeholder="Buscar fornecedor ou número da NF-e..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={filialId} onValueChange={setFilialId}>
          <SelectTrigger className="h-9 w-full sm:w-52 text-sm">
            <div className="flex items-center gap-2 truncate"><Building2 className="h-4 w-4 shrink-0 text-muted-foreground" /><SelectValue placeholder="Todas as filiais" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as filiais</SelectItem>
            {unidades.map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.nome}{u.uf ? ` (${u.cidade ? `${u.cidade}/${u.uf}` : u.uf})` : ""}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" className="h-9" asChild><Link to="/estoque/entrada">Importar XML</Link></Button>
      </div>
      {!paginacao.total ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhuma nota de entrada encontrada com os filtros aplicados.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <th className="w-20 px-3 py-2">NF-e</th>
                <th className="px-3 py-2">Fornecedor</th>
                <th className="hidden w-36 px-3 py-2 md:table-cell">Filial</th>
                <th className="hidden w-24 px-3 py-2 sm:table-cell">Emissão</th>
                <th className="w-28 px-3 py-2 text-right">Valor</th>
                <th className="hidden w-28 px-3 py-2 text-right lg:table-cell">Conferência</th>
                <th className="w-24 px-3 py-2 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginacao.itensPagina.map((n) => (
                <tr key={n.id} className="transition-colors hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium tabular-nums text-foreground">{n.numero ?? "-"}</td>
                  <td className="px-3 py-2 min-w-0">
                    <p className="truncate font-medium text-foreground">{n.participante_nome ?? "Fornecedor"}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground lg:hidden">
                      <span className="truncate md:hidden">{n.unidades?.nome ?? "Sem filial"}</span>
                      <Badge variant={conf[n.id]?.situacao === "divergente" ? "destructive" : conf[n.id]?.situacao === "aprovada" ? "default" : "outline"} className="px-1.5 py-0 text-[10px]">
                        {conf[n.id]?.situacao === "aprovada" ? "Conferida" : conf[n.id]?.situacao === "divergente" ? "Divergência" : "Pendente"}
                      </Badge>
                    </div>
                  </td>
                  <td className="hidden px-3 py-2 text-xs text-muted-foreground md:table-cell">
                    <span className="truncate block">{n.unidades?.nome ?? "Sem filial"}</span>
                  </td>
                  <td className="hidden px-3 py-2 text-xs tabular-nums text-muted-foreground sm:table-cell">{dataBr(n.data_emissao ?? n.created_at)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground">{brl(Number(n.valor_total ?? 0))}</td>
                  <td className="hidden px-3 py-2 text-right lg:table-cell">
                    <Badge variant={conf[n.id]?.situacao === "divergente" ? "destructive" : conf[n.id]?.situacao === "aprovada" ? "default" : "outline"} className="text-[11px]">
                      {conf[n.id]?.situacao === "aprovada" ? "Conferida" : conf[n.id]?.situacao === "divergente" ? "Divergência" : "Sem conferência"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" asChild>
                      <Link to={`/entradas/conferencia/${n.id}`}>Conferir</Link>
                    </Button>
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
        rotuloItem="notas"
      />
    </div>
  );
}

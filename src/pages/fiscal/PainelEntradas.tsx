import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Building2, ClipboardCheck, DollarSign, FileInput, Search } from "lucide-react";
import { brl, dataBr, useContextoInterno } from "@/lib/estoque/contexto";

import {TituloFiscal} from '@/components/fiscal/TituloFiscal';
const sb = supabase as any;
export default function PainelEntradas({ embedded = false }: { embedded?: boolean }) {
  const ctx = useContextoInterno();
  const [notas, setNotas] = useState<any[]>([]);
  const [unidades, setUnidades] = useState<any[]>([]);
  const [filialId, setFilialId] = useState("todas");
  const [busca, setBusca] = useState("");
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
  return (
    <div className={embedded ? "space-y-4 min-w-0" : "space-y-4 p-3 sm:p-6 min-w-0"}>
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><TituloFiscal icone={FileInput} titulo="Painel de Entradas" descricao="Notas de entrada recebidas e situação da conferência"/></div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Notas recebidas</span><FileInput className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{filtradas.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Valor total</span><DollarSign className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-lg font-semibold text-foreground truncate">{brl(total)}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Sem conferência</span><ClipboardCheck className="h-3.5 w-3.5" /></div>
          <p className="mt-1 text-xl font-semibold text-foreground">{semConf}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Com divergência</span><AlertTriangle className="h-3.5 w-3.5" /></div>
          <p className={`mt-1 text-xl font-semibold ${diverg > 0 ? "text-destructive" : "text-foreground"}`}>{diverg}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Buscar fornecedor ou número da NF-e..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Select value={filialId} onValueChange={setFilialId}>
          <SelectTrigger className="w-full sm:w-56">
            <div className="flex items-center gap-2 truncate"><Building2 className="h-4 w-4 shrink-0 text-muted-foreground" /><SelectValue placeholder="Todas as filiais" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as filiais</SelectItem>
            {unidades.map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.nome}{u.uf ? ` (${u.cidade ? `${u.cidade}/${u.uf}` : u.uf})` : ""}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" asChild><Link to="/estoque/entrada">Importar XML</Link></Button>
      </div>
      {!filtradas.length ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhuma nota de entrada encontrada com os filtros aplicados.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtradas.slice(0, 50).map((n) => (
            <Card key={n.id}>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-semibold text-foreground">{n.participante_nome ?? "Fornecedor"}</p>
                    <Badge variant="outline" className="gap-1 text-[11px] font-normal">
                      <Building2 className="h-3 w-3" />
                      {n.unidades?.nome ?? "Sem filial"}
                    </Badge>
                  </div>
                  <Badge variant={conf[n.id]?.situacao === "divergente" ? "destructive" : conf[n.id]?.situacao === "aprovada" ? "default" : "outline"}>
                    {conf[n.id]?.situacao === "aprovada" ? "Conferida" : conf[n.id]?.situacao === "divergente" ? "Divergência" : "Sem conferência"}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>NF-e {n.numero ?? "-"} • {dataBr(n.data_emissao ?? n.created_at)} • <b className="text-foreground">{brl(Number(n.valor_total ?? 0))}</b></span>
                  <Button size="sm" variant="outline" asChild><Link to={`/entradas/conferencia/${n.id}`}>Conferir</Link></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

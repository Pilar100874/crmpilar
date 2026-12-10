import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/toast-config";
import { CAMPOS_CUSTOS_COMUNS, lerCustosComuns, rascunhoCustosComuns, type RascunhoCustosComuns } from "@/lib/orcamento/custosComunsVeiculos";

export function CustosComunsVeiculos({ estabelecimentoId, onSaved }: { estabelecimentoId: string; onSaved: () => void }) {
  const [rascunho, setRascunho] = useState<RascunhoCustosComuns>(() => rascunhoCustosComuns([]));
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErroCarga(false);
    const carregar = async () => {
      try {
        const { data, error } = await supabase.from("veiculos_custos_comuns").select("*").eq("estabelecimento_id", estabelecimentoId).maybeSingle();
        if (error) throw error;
        if (data) {
          if (ativo) setRascunho(rascunhoCustosComuns([data]));
        } else {
          const { data: custos, error: erro } = await supabase.from("veiculos_custos").select("horas_mensais,valor_ajudante,valor_refeicao,jornada_base_dia,adic_hora_extra_perc").eq("estabelecimento_id", estabelecimentoId);
          if (erro) throw erro;
          if (ativo) setRascunho(rascunhoCustosComuns(custos ?? []));
        }
      } catch {
        if (ativo) { setErroCarga(true); toast.error("Não foi possível carregar os custos comuns"); }
      } finally {
        if (ativo) setCarregando(false);
      }
    };
    void carregar();
    return () => { ativo = false; };
  }, [estabelecimentoId]);

  const salvar = async () => {
    const valores = lerCustosComuns(rascunho);
    if (!valores) { toast.error("Preencha os cinco valores. Horas e jornada devem ser maiores que zero; custos e percentual não podem ser negativos."); return; }
    setSalvando(true);
    try {
      const { error } = await supabase.from("veiculos_custos_comuns").upsert({ estabelecimento_id: estabelecimentoId, ...valores });
      if (error) throw error;
      toast.success("Custos comuns salvos para todos os veículos");
      onSaved();
    } catch { toast.error("Não foi possível salvar os custos comuns"); }
    finally { setSalvando(false); }
  };

  return <section className="space-y-3 border-b border-border pb-4" aria-label="Custos comuns a todos os veículos">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">Custos comuns a todos os veículos</h3>
      <Button size="sm" onClick={salvar} disabled={carregando || salvando || erroCarga}><Save className="mr-1 h-4 w-4" />{salvando ? "Salvando..." : "Salvar custos comuns"}</Button>
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {CAMPOS_CUSTOS_COMUNS.map(c => <div key={c.chave} className="min-w-0 space-y-1.5">
        <Label htmlFor={`custo-comum-${c.chave}`} className="text-xs">{c.rotulo}</Label>
        <Input id={`custo-comum-${c.chave}`} type="number" min={c.minimo} step={c.passo} value={rascunho[c.chave]} disabled={carregando || salvando || erroCarga} placeholder="Defina o valor comum" onChange={e => setRascunho(prev => ({ ...prev, [c.chave]: e.target.value }))} />
      </div>)}
    </div>
  </section>;
}

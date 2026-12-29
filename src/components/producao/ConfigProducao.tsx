import { useState } from "react";
import { Bot, Settings } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ConfigProducao as Config, DadosProducao } from "@/lib/producao/dadosProducao";
import { mensagemErro, sb, Titulo } from "./comum";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CARTAO_CONFIG = "min-w-0 !rounded-xl !border !border-border/70 !bg-none !bg-card !shadow-none";
export const LIMPEZA_QUANDO = [{ id: "fim_ordem", rotulo: "Ao fim de cada ordem" }, { id: "troca_produto", rotulo: "Só ao trocar de produto" }, { id: "fim_dia", rotulo: "Ao fim do dia" }];

export function ConfigProducao({ dados, estabelecimentoId, recarregar }: { dados: DadosProducao; estabelecimentoId: string; recarregar: () => void }) {
  const [c, setC] = useState<Config>(dados.config), [salvando, setSalvando] = useState(false);
  const [limpezas, setLimpezas] = useState(() => Object.fromEntries(dados.maquinas.map(m => [m.id, { minutos: String(m.limpeza_minutos), quando: m.limpeza_quando as string }])));
  const [alterandoPiloto, setAlterandoPiloto] = useState(false);
  const alternarPiloto = async (ligado: boolean) => {
    setAlterandoPiloto(true);
    const { error } = await sb.from("producao_config").upsert({ estabelecimento_id: estabelecimentoId, piloto_automatico: ligado, updated_at: new Date().toISOString() });
    setAlterandoPiloto(false);
    if (error) return toast.error("Não foi possível alterar o piloto automático");
    setC(atual => ({ ...atual, piloto_automatico: ligado }));
    toast.success(ligado ? "Piloto automático ligado" : "Piloto automático desligado"); recarregar();
  };
  const inteiro = (campo: keyof Config, v: string) => setC({ ...c, [campo]: Math.max(0, Math.round(Number(v) || 0)) });
  const salvar = async () => {
    if (!Number.isInteger(c.prazo_padrao_dias) || c.prazo_padrao_dias < 1) return toast.error("Informe um prazo padrão de pelo menos 1 dia");
    const margem = c.margem_entrega_dias ?? 2;
    if (!Number.isInteger(margem) || margem < 0 || margem > 30) return toast.error("Informe uma margem de entrega entre 0 e 30 dias");
    if (c.hora_fim <= c.hora_inicio) return toast.error("O fim do turno deve ser depois do início");
    if (!c.dias_semana.length) return toast.error("Marque ao menos um dia de trabalho");
    if (!Number.isFinite(c.reposicao_limite_percentual ?? 50) || (c.reposicao_limite_percentual ?? 50) < 0 || (c.reposicao_limite_percentual ?? 50) > 100) return toast.error("Informe um percentual de reposição entre 0 e 100");
    setSalvando(true);
    const { gerar_ordens_pedidos = true, gerar_ordens_reposicao = true, reposicao_limite_percentual = 50, piloto_automatico, hora_inicio, hora_fim, intervalo_minutos, dias_semana, antecedencia_materia_horas, max_hora_extra_dia_minutos, prazo_padrao_dias, prazo_dias_trabalho, margem_entrega_dias = 2 } = c;
    const custos = { custo_hora_operador: Number(c.custo_hora_operador) || 0, adicional_hora_extra_pct: Number(c.adicional_hora_extra_pct) || 0, adicional_folga_pct: Number(c.adicional_folga_pct) || 0 };
    if (Object.values(custos).some(v => v < 0)) { setSalvando(false); return toast.error("Os valores do custo da hora extra não podem ser negativos"); }
    let { error } = await sb.from("producao_config").upsert({ estabelecimento_id: estabelecimentoId, gerar_ordens_pedidos, gerar_ordens_reposicao, reposicao_limite_percentual, piloto_automatico, hora_inicio, hora_fim, intervalo_minutos, dias_semana, antecedencia_materia_horas, max_hora_extra_dia_minutos, prazo_padrao_dias, prazo_dias_trabalho, margem_entrega_dias, ...custos, updated_at: new Date().toISOString() });
    for (const m of dados.maquinas) {
      const l = limpezas[m.id], minutos = Math.max(0, Math.round(Number(l.minutos) || 0));
      if (!error && (minutos !== m.limpeza_minutos || l.quando !== m.limpeza_quando)) ({ error } = await sb.from("producao_maquinas").update({ limpeza_minutos: minutos, limpeza_quando: l.quando }).eq("id", m.id));
    }
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar a configuração"));
    toast.success("Configuração da produção salva"); recarregar();
  };
  return <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2" data-testid="config-producao">
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-card p-3 lg:col-span-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Settings className="h-4 w-4" /></span>
      <div className="min-w-0">
        <h2 className="font-cardTitle text-base font-semibold">Configurações da produção</h2>
        <p className="text-xs text-muted-foreground">Ajustes de turno, prazos, reposição e limpeza que orientam o planejamento.</p>
      </div>
    </div>
    <Card className={CARTAO_CONFIG}><CardContent className="space-y-3 p-3">
      <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
        <Bot className="h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <Label htmlFor="cfg-piloto">Piloto automático</Label>
          <p className="text-xs text-muted-foreground" data-testid="piloto-ultima">{c.piloto_automatico ? dados.config.piloto_ultima_execucao ? `Ativo · ${new Date(dados.config.piloto_ultima_execucao).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Ativo" : "Desligado"}</p>
        </div>
        <Switch id="cfg-piloto" checked={c.piloto_automatico} onCheckedChange={alternarPiloto} disabled={alterandoPiloto || salvando} aria-label="Piloto automático" />
      </div>
      <p className="text-xs text-muted-foreground">Ao alterar este controle, a mudança é salva imediatamente. Quando ligado, o sistema cria as ordens conforme as opções abaixo e replaneja ao registrar faltas ou máquinas paradas, preservando entregas travadas. Depois de cada apontamento ou conclusão de produção, o sistema sempre se recalcula e ajusta a sequência, as máquinas e as previsões.</p>
      <Titulo>Prioridades e prazo de entrega</Titulo>
      <p className="text-xs text-muted-foreground">Pedidos de clientes vêm antes da reposição de estoque. A fila considera as datas de entrega e os agrupamentos só são sugeridos sem aumentar atrasos. Itens de estoque mínimo só são produzidos junto de um pedido enquanto nenhuma data de entrega estiver em risco. Quando uma OP corre risco de atrasar, o sistema pode rodá-la em mais de uma máquina ao mesmo tempo, dividindo a quantidade entre as máquinas da ficha.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="cfg-prazo">Prazo padrão de produção (dias)</Label><Input id="cfg-prazo" type="number" min="1" step="1" className="h-8" value={c.prazo_padrao_dias ?? 10} onChange={e => inteiro("prazo_padrao_dias", e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="cfg-contagem">Contagem do prazo</Label><Select value={c.prazo_dias_trabalho ? "trabalho" : "corridos"} onValueChange={v => setC({ ...c, prazo_dias_trabalho: v === "trabalho" })}><SelectTrigger id="cfg-contagem" className="h-8"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="corridos">Dias corridos</SelectItem><SelectItem value="trabalho">Dias de trabalho da produção</SelectItem></SelectContent></Select></div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cfg-margem-entrega">Margem para sugerir entrega no pedido (dias)</Label>
        <Input id="cfg-margem-entrega" type="number" min="0" max="30" step="1" className="h-8 max-w-32" value={c.margem_entrega_dias ?? 2} onChange={e => inteiro("margem_entrega_dias", e.target.value)} />
        <p className="text-xs text-muted-foreground">Somada ao término provável da produção para alertar o vendedor e sugerir outra data no orçamento ou pedido. Sem entrega informada no pedido nem prazo específico na ordem, o prazo padrão conta da criação do pedido (ou da ordem sem pedido).</p>
      </div>
      <Titulo>Ordens criadas pelo sistema</Titulo>
      <p className="text-xs text-muted-foreground">Com o piloto automático ligado, o sistema cria as ordens de produção sozinho e já as coloca no planejamento dia a dia.</p>
      <div className="flex flex-col gap-2">
        <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={c.gerar_ordens_pedidos !== false} onCheckedChange={v => setC({ ...c, gerar_ordens_pedidos: v === true })} data-testid="cfg-gerar-pedidos" /><span>Criar ordens dos itens de pedidos que o estoque não cobre</span></label>
        <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={c.gerar_ordens_reposicao !== false} onCheckedChange={v => setC({ ...c, gerar_ordens_reposicao: v === true })} data-testid="cfg-gerar-reposicao" /><span>Criar ordens de reposição pelo limite do estoque mínimo</span></label>
      </div>
      <div className="space-y-1">
        <Label htmlFor="cfg-reposicao-limite">Criar reposição ao atingir (%) do estoque mínimo</Label>
        <Input id="cfg-reposicao-limite" type="number" min="0" max="100" step="1" className="h-8 max-w-32" value={Number.isFinite(c.reposicao_limite_percentual ?? 50) ? c.reposicao_limite_percentual ?? 50 : ""} onChange={e => setC({ ...c, reposicao_limite_percentual: e.target.value === "" ? NaN : Number(e.target.value) })} />
        <p className="text-xs text-muted-foreground">Mínimo de 100 e limite de {Number.isFinite(c.reposicao_limite_percentual ?? 50) ? c.reposicao_limite_percentual ?? 50 : "—"}%: cria reposição quando o saldo considerado chega a {Number.isFinite(c.reposicao_limite_percentual ?? 50) ? c.reposicao_limite_percentual ?? 50 : "—"} ou menos, para completar 100 (respeitando o lote). Desconta pedidos comprometidos e soma a produção já coberta. Não altera ordens existentes nem a criação para pedidos de clientes.</p>
      </div>
      <Titulo>Turno de trabalho</Titulo>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1"><Label htmlFor="cfg-inicio">Início</Label><Input id="cfg-inicio" type="time" className="h-8" value={c.hora_inicio.slice(0, 5)} onChange={e => setC({ ...c, hora_inicio: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="cfg-fim">Fim</Label><Input id="cfg-fim" type="time" className="h-8" value={c.hora_fim.slice(0, 5)} onChange={e => setC({ ...c, hora_fim: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="cfg-intervalo">Intervalo (min)</Label><Input id="cfg-intervalo" inputMode="numeric" className="h-8" value={c.intervalo_minutos} onChange={e => inteiro("intervalo_minutos", e.target.value)} /></div>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-2">{DIAS.map((d, i) => <label key={d} className="flex items-center gap-1 text-sm"><Checkbox checked={c.dias_semana.includes(i)} onCheckedChange={v => setC({ ...c, dias_semana: v === true ? [...c.dias_semana, i].sort() : c.dias_semana.filter(x => x !== i) })} />{d}</label>)}</div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="cfg-antecedencia">Pedir matéria-prima com antecedência de (horas)</Label><Input id="cfg-antecedencia" inputMode="numeric" className="h-8" value={c.antecedencia_materia_horas} onChange={e => inteiro("antecedencia_materia_horas", e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="cfg-extra">Máximo de hora extra por dia (min)</Label><Input id="cfg-extra" inputMode="numeric" className="h-8" value={c.max_hora_extra_dia_minutos} onChange={e => inteiro("max_hora_extra_dia_minutos", e.target.value)} /></div>
      </div>
      <Titulo>Custo da hora extra</Titulo>
      <p className="text-xs text-muted-foreground">Usado para mostrar quanto a hora extra custa antes de aprovar: horas × pessoas × valor da hora, mais o adicional. Dia de folga é qualquer dia fora dos dias de trabalho marcados acima.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1"><Label htmlFor="cfg-custo-hora">Valor da hora por pessoa (R$)</Label><Input id="cfg-custo-hora" type="number" min="0" step="0.01" className="h-8" value={c.custo_hora_operador ?? 0} onChange={e => setC({ ...c, custo_hora_operador: Number(e.target.value) })} /></div>
        <div className="space-y-1"><Label htmlFor="cfg-adicional">Adicional em dia de trabalho (%)</Label><Input id="cfg-adicional" type="number" min="0" step="1" className="h-8" value={c.adicional_hora_extra_pct ?? 50} onChange={e => setC({ ...c, adicional_hora_extra_pct: Number(e.target.value) })} /></div>
        <div className="space-y-1"><Label htmlFor="cfg-adicional-folga">Adicional em dia de folga (%)</Label><Input id="cfg-adicional-folga" type="number" min="0" step="1" className="h-8" value={c.adicional_folga_pct ?? 100} onChange={e => setC({ ...c, adicional_folga_pct: Number(e.target.value) })} /></div>
      </div>
    </CardContent></Card>
    <Card className={CARTAO_CONFIG}><CardContent className="space-y-3 p-3">
      <Titulo>Limpeza do setor por máquina</Titulo>
      <p className="text-xs text-muted-foreground">O tempo de limpeza entra no planejamento: a próxima ordem só começa depois dele.</p>
      {!dados.maquinas.length && <p className="text-sm text-muted-foreground">Nenhuma máquina ativa cadastrada.</p>}
      {dados.maquinas.map(m => <div key={m.id} className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_12rem]">
        <p className="min-w-0 truncate text-sm font-medium">{m.nome}</p>
        <label className="space-y-1 text-xs text-muted-foreground">Minutos<Input className="h-8" inputMode="numeric" aria-label={`Minutos de limpeza da ${m.nome}`} value={limpezas[m.id].minutos} onChange={e => setLimpezas({ ...limpezas, [m.id]: { ...limpezas[m.id], minutos: e.target.value } })} /></label>
        <Select value={limpezas[m.id].quando} onValueChange={v => setLimpezas({ ...limpezas, [m.id]: { ...limpezas[m.id], quando: v } })}><SelectTrigger className="h-8" aria-label={`Quando limpar a ${m.nome}`}><SelectValue /></SelectTrigger>
          <SelectContent>{LIMPEZA_QUANDO.map(q => <SelectItem key={q.id} value={q.id}>{q.rotulo}</SelectItem>)}</SelectContent></Select>
      </div>)}
    </CardContent></Card>
    <div className="flex justify-end lg:col-span-2"><Button onClick={salvar} disabled={salvando || alterandoPiloto}>{salvando ? "Salvando..." : "Salvar configuração"}</Button></div>
  </div>;
}

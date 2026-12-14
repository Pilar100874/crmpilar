import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, Plus, RefreshCw, Scale, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lerValorFrete } from "@/lib/orcamento/freteNoPreco";
import {
  assinaturaCarga, compararFretes, cotacaoEscolhida, MAX_COTACOES_FRETE, novaCotacaoManual, prazoTexto, substituirCotacoesAutomaticas,
  type CargaCotacao, type CotacaoFrete, type FreteTerceiros,
} from "@/lib/orcamento/freteTerceiros";
import { ListaSuspensa } from "./ListaSuspensa";

const moeda = (valor: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
const kg = (valor: number) => `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
const cepTexto = (cep: string | null) => { const d = (cep ?? "").replace(/\D/g, ""); return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : "sem CEP"; };
const OUTRA = "__outra__";

interface Props {
  id: string;
  tipoFrete: "cif" | "fob";
  estabelecimentoId: string;
  carga: CargaCotacao | null;
  origem: { cep: string | null; endereco: string | null };
  destino: { cep: string | null; endereco: string | null };
  /** CIF: custo da nossa frota (veículo + pedágio) já calculado para o pedido; `null` enquanto não calculado. */
  custoProprio: number | null;
  estado: FreteTerceiros;
  aoMudar: (novo: FreteTerceiros) => void;
  /** FOB: a cotação escolhida veio de uma transportadora do cadastro. */
  aoUsarTransportadora?: (transportadoraId: string) => void;
  bloqueado?: boolean;
}

/** Fretes de terceiros na aba Frete: cotação escolhida e a tela que compara as cotações. */
export function FreteTerceirosOrcamento(p: Props) {
  const [aberto, setAberto] = useState(false);
  const [consultando, setConsultando] = useState(false);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [transportadoraId, setTransportadoraId] = useState("");
  const [nome, setNome] = useState("");
  const [valor, setValor] = useState("");
  const [prazo, setPrazo] = useState("");
  const cif = p.tipoFrete === "cif";

  const { data: transportadoras = [] } = useQuery({
    queryKey: ["orcamento-transportadoras-nomes", p.estabelecimentoId],
    enabled: aberto && !!p.estabelecimentoId,
    queryFn: async () => {
      const { data, error } = await supabase.from("empresas").select("id, nome, nome_fantasia")
        .eq("estabelecimento_id", p.estabelecimentoId).eq("eh_transportadora", true).order("nome");
      if (error) throw error;
      return (data ?? []).map((t) => ({ id: t.id as string, rotulo: (t.nome_fantasia || t.nome || "Sem nome") as string }));
    },
  });

  const assinatura = p.carga ? assinaturaCarga(p.carga, p.origem.cep, p.destino.cep) : "";
  const escolhida = cotacaoEscolhida(p.estado);
  const vigente = !!escolhida && escolhida.carga === assinatura;
  const linhas = compararFretes(p.estado.cotacoes, assinatura, cif ? p.custoProprio : null);
  const cheio = p.estado.cotacoes.length >= MAX_COTACOES_FRETE;

  const consultar = async () => {
    if (!p.carga) return;
    setConsultando(true);
    setAvisos([]);
    try {
      const { data, error } = await supabase.functions.invoke("frete-entrega-expressa", {
        body: {
          coleta: { endereco: p.origem.endereco ?? "", cep: p.origem.cep ?? undefined },
          entrega: { endereco: p.destino.endereco ?? "", cep: p.destino.cep ?? undefined },
          volumes: p.carga.volumes,
        },
      });
      if (error) throw error;
      const recebidas = ((data as any)?.cotacoes ?? []) as any[];
      const novas: CotacaoFrete[] = recebidas.filter((c) => !c.erro && Number(c.valor) > 0).map((c) => ({
        id: `${c.provider}:${c.cotacao_id ?? c.servico ?? c.nome}`, origem: "integracao", provider: c.provider, nome: c.nome, servico: c.servico ?? null,
        valor: Number(c.valor), prazoDias: c.prazo_dias ?? null, prazoMinutos: c.prazo_minutos ?? null, carga: assinatura,
      }));
      const falhas = recebidas.filter((c) => c.erro).map((c) => `${c.nome}: ${c.erro}`);
      setAvisos((data as any)?.aviso ? [(data as any).aviso, ...falhas] : falhas);
      p.aoMudar(substituirCotacoesAutomaticas(p.estado, novas));
      if (novas.length) toast.success(`${novas.length} cotação(ões) recebida(s).`);
    } catch {
      setAvisos(["Não foi possível consultar as integrações agora. Tente de novo ou lance a cotação manualmente."]);
    } finally {
      setConsultando(false);
    }
  };

  const adicionar = () => {
    const doCadastro = transportadoraId && transportadoraId !== OUTRA ? transportadoras.find((t) => t.id === transportadoraId) : null;
    const nova = novaCotacaoManual({
      id: crypto.randomUUID(), nome: doCadastro?.rotulo ?? nome, valor: lerValorFrete(valor), prazoDias: prazo.trim() === "" ? null : Number(prazo),
      transportadoraId: doCadastro?.id ?? null, carga: assinatura,
    });
    if (typeof nova === "string") { toast.error(nova); return; }
    p.aoMudar({ ...p.estado, cotacoes: [...p.estado.cotacoes, nova] });
    setTransportadoraId(""); setNome(""); setValor(""); setPrazo("");
  };

  const usar = (cotacao: CotacaoFrete) => {
    p.aoMudar({ ...p.estado, escolhidaId: cotacao.id });
    if (!cif && cotacao.transportadoraId) p.aoUsarTransportadora?.(cotacao.transportadoraId);
    toast.success(`Frete de ${cotacao.nome} escolhido.`);
    setAberto(false);
  };
  const remover = (cotacaoId: string) => p.aoMudar({
    cotacoes: p.estado.cotacoes.filter((c) => c.id !== cotacaoId),
    escolhidaId: p.estado.escolhidaId === cotacaoId ? null : p.estado.escolhidaId,
  });
  const semCep = (p.origem.cep ?? "").replace(/\D/g, "").length !== 8 || (p.destino.cep ?? "").replace(/\D/g, "").length !== 8;

  return (
    <div className="space-y-2" data-testid="frete-terceiros">
      {escolhida ? (
        <div className={`rounded-md border p-2 ${vigente ? "border-success/40 bg-success/10" : "border-warning/40 bg-warning/10"}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words text-xs font-semibold text-foreground">{escolhida.nome}{escolhida.servico ? ` · ${escolhida.servico}` : ""}</p>
              <p className="text-[11px] text-muted-foreground">Entrega: {prazoTexto(escolhida)}</p>
            </div>
            <p className="shrink-0 text-sm font-bold tabular-nums text-foreground">{moeda(escolhida.valor)}</p>
          </div>
          {!vigente && (
            <p role="status" className="mt-1.5 flex items-start gap-1 text-[10px] font-medium text-warning">
              <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
              O peso, os volumes ou o destino mudaram depois desta cotação. Cote de novo{cif ? "; até lá vale o custo da nossa frota." : "."}
            </p>
          )}
          {!p.bloqueado && (
            <Button type="button" variant="ghost" size="sm" className="mt-1 h-6 px-1.5 text-[11px] text-muted-foreground" onClick={() => p.aoMudar({ ...p.estado, escolhidaId: null })}>
              {cif ? "Voltar para a nossa frota" : "Tirar este frete"}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          {cif ? "Compare o custo da nossa frota com o de transportadoras e escolha qual usar." : "Compare cotações de transportadoras e escolha a que será usada."}
        </p>
      )}
      <Button id={p.id} type="button" variant="outline" size="sm" className="h-8 w-full text-xs" onClick={() => setAberto(true)} disabled={!p.carga}>
        <Scale className="mr-1.5 h-3.5 w-3.5" />Comparar fretes de terceiros
      </Button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="flex max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-border px-4 py-3 text-left">
            <DialogTitle className="flex items-center gap-2 text-base"><Truck className="h-4 w-4 text-primary" />Comparar fretes de terceiros</DialogTitle>
            <DialogDescription className="text-xs">
              {cif ? "Frete CIF: veja o custo da nossa frota ao lado das cotações e escolha qual vale como custo do frete." : "Frete FOB: compare as cotações e escolha a transportadora que será usada."}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-3">
            {p.carga && (
              <section aria-label="Carga cotada" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {[["Volumes", String(p.carga.totalVolumes)], ["Peso", kg(p.carga.pesoKg)], ["Valor da carga", moeda(p.carga.valor)], ["Origem → destino", `${cepTexto(p.origem.cep)} → ${cepTexto(p.destino.cep)}`]].map(([rotulo, texto]) => (
                  <div key={rotulo} className="min-w-0 rounded-md bg-muted/60 p-2">
                    <p className="text-[10px] text-muted-foreground">{rotulo}</p>
                    <p className="break-words text-xs font-bold text-foreground">{texto}</p>
                  </div>
                ))}
              </section>
            )}
            {p.carga && p.carga.faltando.length > 0 && (
              <div role="status" className="rounded-md border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">
                <p className="flex items-start gap-1 font-medium"><AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />Produtos fora da cotação por falta de dados no cadastro:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {p.carga.faltando.map((f) => <li key={f.nome} className="break-words">{f.nome}: falta {f.campos.join(", ")}</li>)}
                </ul>
              </div>
            )}

            <section className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-foreground">Integrações de frete</h3>
                  <p className="text-[11px] text-muted-foreground">Consulta as transportadoras ativas em Configurações de Vendas → Fretes de terceiros.</p>
                </div>
                <Button type="button" size="sm" className="h-8 text-xs" onClick={consultar} disabled={consultando || p.bloqueado || !p.carga?.volumes.length || semCep}>
                  {consultando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                  {consultando ? "Consultando..." : "Consultar preços"}
                </Button>
              </div>
              {semCep && <p className="mt-2 text-[11px] text-destructive">Falta o CEP da unidade de origem ou do cliente para consultar.</p>}
              {avisos.length > 0 && (
                <ul role="status" className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                  {avisos.map((a) => <li key={a} className="break-words">{a}</li>)}
                </ul>
              )}
            </section>

            {!p.bloqueado && (
              <section className="rounded-lg border border-border p-3">
                <h3 className="text-xs font-semibold text-foreground">Lançar cotação recebida</h3>
                <p className="mb-2 text-[11px] text-muted-foreground">Use quando a transportadora passou o valor por telefone, e-mail ou WhatsApp.</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="min-w-0">
                    <Label htmlFor={`${p.id}-transportadora`} className="text-[10px] text-muted-foreground">Transportadora</Label>
                    <ListaSuspensa id={`${p.id}-transportadora`} valor={transportadoraId} vazio="Selecione" aoEscolher={setTransportadoraId}
                      opcoes={[...transportadoras, { id: OUTRA, rotulo: "Outra (digitar o nome)" }]} />
                  </div>
                  {transportadoraId === OUTRA && (
                    <div className="min-w-0">
                      <Label htmlFor={`${p.id}-nome`} className="text-[10px] text-muted-foreground">Nome da transportadora</Label>
                      <Input id={`${p.id}-nome`} className="h-7 text-xs" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <Label htmlFor={`${p.id}-valor`} className="text-[10px] text-muted-foreground">Valor do frete (R$)</Label>
                    <Input id={`${p.id}-valor`} className="h-7 text-xs" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor={`${p.id}-prazo`} className="text-[10px] text-muted-foreground">Prazo de entrega (dias)</Label>
                    <Input id={`${p.id}-prazo`} className="h-7 text-xs" inputMode="numeric" placeholder="Opcional" value={prazo} onChange={(e) => setPrazo(e.target.value.replace(/\D/g, "").slice(0, 3))} />
                  </div>
                </div>
                <Button type="button" variant="outline" size="sm" className="mt-2 h-8 text-xs" onClick={adicionar} disabled={cheio || !transportadoraId}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />Adicionar à comparação
                </Button>
                {cheio && <p className="mt-1 text-[11px] text-muted-foreground">Limite de {MAX_COTACOES_FRETE} cotações: remova alguma para lançar outra.</p>}
              </section>
            )}

            <section aria-label="Comparação" className="space-y-2">
              <h3 className="text-xs font-semibold text-foreground">Comparação</h3>
              {cif && (
                <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${!vigente ? "border-primary/50 bg-primary/5" : "border-border"}`} data-testid="frete-nossa-frota">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-foreground">Nossa frota{!vigente && <Badge variant="secondary" className="text-[10px]">Em uso</Badge>}</p>
                    <p className="text-[11px] text-muted-foreground">{p.custoProprio !== null ? "Custo do veículo com pedágio" : "Clique em Calcular na aba Frete para ter o nosso custo."}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold tabular-nums text-foreground">{p.custoProprio !== null ? moeda(p.custoProprio) : "A calcular"}</p>
                    {vigente && !p.bloqueado && (
                      <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => { p.aoMudar({ ...p.estado, escolhidaId: null }); setAberto(false); }}>Usar nossa frota</Button>
                    )}
                  </div>
                </div>
              )}
              {linhas.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">Nenhuma cotação ainda. Consulte as integrações ou lance uma cotação recebida.</p>}
              {linhas.map(({ cotacao, atual, diferenca, menorValor, menorPrazo }) => {
                const emUso = cotacao.id === p.estado.escolhidaId;
                return (
                  <div key={cotacao.id} className={`rounded-lg border p-3 ${emUso ? "border-primary/50 bg-primary/5" : "border-border"} ${atual ? "" : "opacity-70"}`} data-testid="cotacao-frete">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 break-words text-xs font-semibold text-foreground">
                          {cotacao.nome}{cotacao.servico ? ` · ${cotacao.servico}` : ""}
                          {emUso && <Badge variant="secondary" className="text-[10px]">Em uso</Badge>}
                          {menorValor && <Badge className="bg-success text-[10px] text-success-foreground hover:bg-success">Menor valor</Badge>}
                          {menorPrazo && <Badge variant="outline" className="text-[10px]">Menor prazo</Badge>}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Entrega: {prazoTexto(cotacao)} · {cotacao.origem === "manual" ? "lançada à mão" : "consulta automática"}
                        </p>
                        {!atual && <p className="mt-0.5 text-[11px] font-medium text-warning">Cotada para outra carga ou destino: cote de novo para usar.</p>}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold tabular-nums text-foreground">{moeda(cotacao.valor)}</p>
                        {diferenca !== null && diferenca !== 0 && (
                          <p className={`text-[11px] font-medium tabular-nums ${diferenca < 0 ? "text-success" : "text-destructive"}`}>
                            {diferenca < 0 ? "−" : "+"} {moeda(Math.abs(diferenca))} {cif && p.custoProprio !== null ? "que a nossa frota" : "que a mais barata"}
                          </p>
                        )}
                      </div>
                    </div>
                    {!p.bloqueado && (
                      <div className="mt-2 flex items-center justify-end gap-1.5">
                        <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" aria-label={`Remover cotação de ${cotacao.nome}`} title="Remover cotação" onClick={() => remover(cotacao.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" className="h-7 text-xs" disabled={!atual || emUso} onClick={() => usar(cotacao)}>
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />{emUso ? "Em uso" : "Usar este frete"}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Building2, CheckCircle2, Loader2, Mail, MessageCircle, Radar, RefreshCw, Search, ShieldAlert, Sparkles, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/lib/toast-config";
import { cn } from "@/lib/utils";
import { useEtapasPendentes } from "@/contexts/UnsavedChangesContext";
import { PainelAtendimentoHeader } from "../PainelAtendimentoHeader";
import WizardProspeccao from "@/pages/WizardProspeccao";
import { MonitorEnvio } from "@/components/envio-massa/steps/MonitorEnvio";
import { executarSequencial, type ItemEnvio } from "@/components/envio-massa/hooks/execucaoSequencial";
import {
  avaliarProspect, canaisDoProspect, emailDoProspect, preencherMensagem, pausaWhatsapp, validarMensagens, variaveisSemDado, whatsappDoProspect,
  MAX_PROSPECTS_POR_DISPARO, MENSAGENS_PADRAO, VARIAVEIS_PROSPECCAO,
  type CanalProspeccao, type MensagensProspeccao, type Prospect,
} from "@/lib/atendimento/prospeccaoAutomatica";
import { aprimorarEConferir, carregarProspects, carregarRemetente, enviarProspeccao, type ProspectConferido, type RemetenteProspeccao } from "@/lib/atendimento/prospeccaoEnvio";

type Etapa = "empresas" | "conferencia" | "mensagem" | "envio";
const ETAPAS: { id: Etapa; rotulo: string }[] = [
  { id: "empresas", rotulo: "Empresas" }, { id: "conferencia", rotulo: "Conferência" }, { id: "mensagem", rotulo: "Mensagem" }, { id: "envio", rotulo: "Envio" },
];
const TOM: Record<string, string> = { ok: "bg-success/10 text-success", aviso: "bg-warning/10 text-warning", bloqueado: "bg-destructive/10 text-destructive" };
const ROTULO_CAMPO: Record<string, string> = {
  nome: "razão social", nome_fantasia: "nome fantasia", endereco: "endereço", bairro: "bairro", cidade: "cidade", estado: "UF", cep: "CEP",
  cnae_principal: "CNAE", cnae_descricao: "atividade", email: "e-mail", telefone: "telefone", porte: "porte", data_fundacao: "abertura", situacao_cadastral: "situação",
};
const nomeDe = (p: Prospect) => p.nome_fantasia || p.nome;
const espera = (ms: number, cancelado: () => boolean) => new Promise<void>((resolver) => {
  const fim = Date.now() + ms;
  const tique = () => (cancelado() || Date.now() >= fim ? resolver() : setTimeout(tique, 250));
  tique();
});

interface Props { onVoltar: () => void; onClose: () => void }

/** Prospecção automática dentro do Disparo em massa: escolher empresas, aprimorar e conferir a carteira, personalizar e enviar. */
export function ProspeccaoAutomaticaPanel({ onVoltar, onClose }: Props) {
  const [etapa, setEtapa] = useState<Etapa>("empresas");
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [buscandoNovas, setBuscandoNovas] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [conferidos, setConferidos] = useState<ProspectConferido[]>([]);
  const [conferindo, setConferindo] = useState<{ feitos: number; total: number } | null>(null);
  const [liberados, setLiberados] = useState<Set<string>>(new Set());
  const [canais, setCanais] = useState<CanalProspeccao[]>(["whatsapp", "email"]);
  const [mensagens, setMensagens] = useState<MensagensProspeccao>(MENSAGENS_PADRAO);
  const [campoAtivo, setCampoAtivo] = useState<keyof MensagensProspeccao>("whatsapp");
  const [previaId, setPreviaId] = useState<string>("");
  const [remetente, setRemetente] = useState<RemetenteProspeccao | null>(null);
  const [itens, setItens] = useState<ItemEnvio[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [cancelamento, setCancelamento] = useState(false);
  const cancelarRef = useRef(false);
  useEffect(() => () => { cancelarRef.current = true; }, []);

  const reiniciar = () => { setEtapa("empresas"); setSelecionados(new Set()); setConferidos([]); setLiberados(new Set()); setItens([]); };
  useEtapasPendentes("prospeccao-automatica", selecionados.size > 0 && !(etapa === "envio" && !enviando), "Prospecção automática", () => { cancelarRef.current = true; reiniciar(); onClose(); });

  const carregar = async () => {
    setCarregando(true);
    try { setProspects(await carregarProspects()); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao carregar as empresas"); }
    finally { setCarregando(false); }
  };
  useEffect(() => { void carregar(); void carregarRemetente().then(setRemetente).catch((e) => toast.error(e.message)); }, []);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return prospects;
    return prospects.filter((p) => [p.nome, p.nome_fantasia, p.cnpj, p.cidade, p.estado, p.segmento_nome].some((v) => (v || "").toLowerCase().includes(termo)));
  }, [prospects, busca]);

  const alternar = (id: string) => setSelecionados((ant) => {
    const n = new Set(ant);
    if (n.has(id)) n.delete(id);
    else if (n.size >= MAX_PROSPECTS_POR_DISPARO) toast.info(`Escolha até ${MAX_PROSPECTS_POR_DISPARO} empresas por disparo.`);
    else n.add(id);
    return n;
  });
  const marcarVisiveis = () => setSelecionados((ant) => {
    const todos = filtrados.length > 0 && filtrados.every((p) => ant.has(p.id));
    if (todos) return new Set([...ant].filter((id) => !filtrados.some((p) => p.id === id)));
    const n = new Set(ant);
    for (const p of filtrados) { if (n.size >= MAX_PROSPECTS_POR_DISPARO) break; n.add(p.id); }
    return n;
  });

  const conferir = async () => {
    const escolhidos = prospects.filter((p) => selecionados.has(p.id));
    setEtapa("conferencia");
    setConferindo({ feitos: 0, total: escolhidos.length });
    try {
      const resultado = await aprimorarEConferir(escolhidos, (feitos) => setConferindo({ feitos, total: escolhidos.length }));
      setConferidos(resultado);
      // Empresas que já são do próprio usuário ficam fora por padrão; ele pode incluí-las.
      setLiberados(new Set(resultado.filter((c) => { const a = avaliarProspect(c.prospect, c.carteira); return a.pode && c.carteira?.situacao !== "meu"; }).map((c) => c.prospect.id)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível conferir as empresas");
      setEtapa("empresas");
    } finally { setConferindo(null); }
  };

  const aEnviar = useMemo(() => conferidos.filter((c) => liberados.has(c.prospect.id)).map((c) => c.prospect), [conferidos, liberados]);
  const comCanal = useMemo(() => aEnviar.filter((p) => canaisDoProspect(p, canais).length > 0), [aEnviar, canais]);
  const previa = aEnviar.find((p) => p.id === previaId) || aEnviar[0];
  const erroMensagem = validarMensagens(canais, mensagens);
  const semDado = useMemo(() => {
    if (!remetente) return [] as { chave: string; total: number }[];
    const textos = [canais.includes("whatsapp") ? mensagens.whatsapp : "", canais.includes("email") ? `${mensagens.assunto} ${mensagens.email}` : ""].join(" ");
    const contagem = new Map<string, number>();
    for (const p of comCanal) for (const chave of variaveisSemDado(textos, p, remetente)) contagem.set(chave, (contagem.get(chave) || 0) + 1);
    return [...contagem].map(([chave, total]) => ({ chave, total }));
  }, [comCanal, canais, mensagens, remetente]);

  const inserirVariavel = (chave: string) => setMensagens((m) => ({ ...m, [campoAtivo]: `${m[campoAtivo]}{{${chave}}}` }));
  const alternarCanal = (canal: CanalProspeccao) => setCanais((ant) => (ant.includes(canal) ? ant.filter((c) => c !== canal) : [...ant, canal]));

  const enviar = async () => {
    if (!remetente || erroMensagem || comCanal.length === 0 || enviando) return;
    cancelarRef.current = false;
    setCancelamento(false);
    setEnviando(true);
    setEtapa("envio");
    setItens(comCanal.map((p) => ({ id: p.id, nome: nomeDe(p), destino: [canais.includes("whatsapp") && whatsappDoProspect(p), canais.includes("email") && emailDoProspect(p)].filter(Boolean).join(" · "), status: "aguardando" })));
    try {
      await executarSequencial(comCanal, () => cancelarRef.current, async (p, indice) => {
        const usaWhats = canaisDoProspect(p, canais).includes("whatsapp");
        if (indice > 0 && usaWhats) await espera(pausaWhatsapp(), () => cancelarRef.current);
        if (cancelarRef.current) throw new Error("Cancelado antes do envio");
        const r = await enviarProspeccao(p, canais, mensagens, remetente);
        if (r.canais.length === 0) throw new Error(r.erro || "Mensagem não enviada; a empresa não foi vinculada");
        const por = r.canais.map((c) => (c === "whatsapp" ? "WhatsApp" : "e-mail")).join(" e ");
        return { status: "encaminhado", detalhe: `Enviado por ${por}; cliente vinculado a você. A tarefa será criada quando ele responder.${r.erro ? ` ${r.erro}` : ""}` };
      }, (indice, resultado) => setItens((ant) => ant.map((item, i) => (i === indice ? { ...item, ...resultado } : item))));
    } finally {
      setEnviando(false);
      void carregar();
    }
  };

  const finalizados = itens.filter((i) => !["aguardando", "processando"].includes(i.status)).length;
  const indiceEtapa = ETAPAS.findIndex((e) => e.id === etapa);
  const voltar = () => {
    if (enviando) return;
    if (etapa === "empresas") onVoltar();
    else if (etapa === "envio") reiniciar();
    else setEtapa(ETAPAS[indiceEtapa - 1].id);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background" data-testid="prospeccao-automatica">
      <PainelAtendimentoHeader title="Prospecção automática" icon={Radar} subtitle="Disparo em massa" onClose={enviando ? undefined : onClose} closeLabel="Fechar prospecção automática" actions={<>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={voltar} disabled={enviando} aria-label="Voltar"><ArrowLeft className="h-4 w-4" /></Button>
        {ETAPAS.map((e, i) => (
          <span key={e.id} className={cn("hidden h-6 items-center gap-1 rounded-full px-2 text-[10px] font-semibold sm:flex", e.id === etapa ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{i + 1} {e.rotulo}</span>
        ))}
      </>} />

      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto w-full max-w-5xl space-y-4">
          {etapa === "empresas" && (<>
            <div className="rounded-2xl border border-border/60 bg-card p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Sparkles className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Buscar novas empresas com IA</p>
                  <p className="text-xs text-muted-foreground">A mesma busca da Prospecção de Empresas (IA) das Listas. As empresas encontradas entram na lista abaixo.</p>
                </div>
                <Button variant={buscandoNovas ? "outline" : "default"} size="sm" onClick={() => setBuscandoNovas((v) => !v)}>{buscandoNovas ? "Fechar busca" : "Buscar empresas"}</Button>
              </div>
              {buscandoNovas && <div className="mt-4 border-t border-border/60 pt-4"><WizardProspeccao embedded onCompleted={() => { setBuscandoNovas(false); void carregar(); }} /></div>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 basis-56">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, CNPJ, cidade ou segmento" className="h-9 pl-8 text-sm" />
              </div>
              <Button variant="outline" size="sm" onClick={marcarVisiveis} disabled={filtrados.length === 0}>Marcar todas</Button>
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => void carregar()} aria-label="Atualizar lista"><RefreshCw className={cn("h-4 w-4", carregando && "animate-spin")} /></Button>
              <Badge variant="secondary">{selecionados.size} de {MAX_PROSPECTS_POR_DISPARO}</Badge>
            </div>

            {carregando ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
              : filtrados.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{prospects.length === 0 ? "Nenhuma empresa prospectada ainda. Use a busca com IA acima para encontrar empresas." : "Nenhuma empresa encontrada para essa busca."}</p>
              : <ul className="divide-y divide-border/60 rounded-xl border border-border/60 bg-card">
                {filtrados.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-start gap-3 p-3 hover:bg-muted/40">
                      <Checkbox className="mt-0.5" checked={selecionados.has(p.id)} onCheckedChange={() => alternar(p.id)} />
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-medium">{nomeDe(p)}</p>
                        <p className="break-words text-xs text-muted-foreground">{[p.cnpj, [p.cidade, p.estado].filter(Boolean).join("/"), p.segmento_nome].filter(Boolean).join(" · ") || "Sem dados complementares"}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                        {whatsappDoProspect(p) && <MessageCircle className="h-4 w-4 text-success" aria-label="Tem WhatsApp" />}
                        {emailDoProspect(p) && <Mail className="h-4 w-4 text-info" aria-label="Tem e-mail" />}
                      </div>
                    </label>
                  </li>
                ))}
              </ul>}
          </>)}

          {etapa === "conferencia" && (conferindo ? (
            <div className="space-y-3 rounded-2xl border border-border/60 bg-card p-6 text-center">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium">Aprimorando os dados na Receita Federal e conferindo a carteira…</p>
              <Progress value={conferindo.total ? (conferindo.feitos / conferindo.total) * 100 : 0} className="h-2" />
              <p className="text-xs text-muted-foreground">{conferindo.feitos} de {conferindo.total} empresas</p>
            </div>
          ) : (<>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="secondary">{liberados.size} liberadas para envio</Badge>
              <Badge variant="outline">{conferidos.filter((c) => !avaliarProspect(c.prospect, c.carteira).pode).length} bloqueadas</Badge>
              <Badge variant="outline">{conferidos.filter((c) => c.aprimorados.length > 0).length} com dados aprimorados</Badge>
            </div>
            <ul className="space-y-2">
              {conferidos.map(({ prospect: p, aprimorados, carteira }) => {
                const a = avaliarProspect(p, carteira);
                const Icone = a.tom === "bloqueado" ? ShieldAlert : a.tom === "aviso" ? UserCheck : CheckCircle2;
                return (
                  <li key={p.id} className={cn("rounded-xl border bg-card p-3", a.pode ? "border-border/60" : "border-destructive/30")} data-testid={`conferencia-${a.tom}`}>
                    <label className={cn("flex items-start gap-3", a.pode && "cursor-pointer")}>
                      <Checkbox className="mt-0.5" disabled={!a.pode} checked={liberados.has(p.id)} onCheckedChange={() => setLiberados((ant) => { const n = new Set(ant); n.has(p.id) ? n.delete(p.id) : n.add(p.id); return n; })} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="break-words text-sm font-medium">{nomeDe(p)}</p>
                          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", TOM[a.tom])}><Icone className="h-3 w-3" />{a.rotulo}</span>
                        </div>
                        <p className="break-words text-xs text-muted-foreground">{a.motivo}</p>
                        <p className="break-words text-xs text-muted-foreground">{[p.cnpj, [p.cidade, p.estado].filter(Boolean).join("/"), whatsappDoProspect(p) && "WhatsApp", emailDoProspect(p)].filter(Boolean).join(" · ")}</p>
                        {aprimorados.length > 0 && <p className="break-words text-[11px] text-info">Aprimorado pela Receita Federal: {[...new Set(aprimorados)].map((c) => ROTULO_CAMPO[c] || c).join(", ")}</p>}
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>))}

          {etapa === "mensagem" && remetente && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-4 rounded-2xl border border-border/60 bg-card p-4">
                <div>
                  <p className="text-sm font-semibold">Canais</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {([["whatsapp", "WhatsApp", MessageCircle], ["email", "E-mail", Mail]] as const).map(([id, rotulo, Icone]) => (
                      <Button key={id} type="button" size="sm" variant={canais.includes(id) ? "default" : "outline"} className="gap-2" onClick={() => alternarCanal(id)} aria-pressed={canais.includes(id)}>
                        <Icone className="h-4 w-4" />{rotulo}
                        <span className="text-[10px] opacity-80">{aEnviar.filter((p) => canaisDoProspect(p, [id]).length > 0).length}</span>
                      </Button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Clique para inserir no campo em edição</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {VARIAVEIS_PROSPECCAO.map((v) => <button key={v.chave} type="button" onClick={() => inserirVariavel(v.chave)} className="rounded-full border border-border/60 bg-muted px-2 py-1 text-[11px] font-medium hover:border-primary/50 hover:text-primary">{`{{${v.chave}}}`}</button>)}
                  </div>
                </div>
                {canais.includes("whatsapp") && (
                  <div className="space-y-1.5">
                    <Label htmlFor="prospeccao-whats">Mensagem do WhatsApp</Label>
                    <Textarea id="prospeccao-whats" rows={5} value={mensagens.whatsapp} onFocus={() => setCampoAtivo("whatsapp")} onChange={(e) => setMensagens((m) => ({ ...m, whatsapp: e.target.value }))} />
                  </div>
                )}
                {canais.includes("email") && (<>
                  <div className="space-y-1.5">
                    <Label htmlFor="prospeccao-assunto">Assunto do e-mail</Label>
                    <Input id="prospeccao-assunto" value={mensagens.assunto} onFocus={() => setCampoAtivo("assunto")} onChange={(e) => setMensagens((m) => ({ ...m, assunto: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prospeccao-email">Texto do e-mail</Label>
                    <Textarea id="prospeccao-email" rows={8} value={mensagens.email} onFocus={() => setCampoAtivo("email")} onChange={(e) => setMensagens((m) => ({ ...m, email: e.target.value }))} />
                  </div>
                </>)}
              </div>

              <div className="min-w-0 space-y-3 rounded-2xl border border-border/60 bg-card p-4">
                <div className="space-y-1.5">
                  <Label>Ver como fica para</Label>
                  <Select value={previa?.id || ""} onValueChange={setPreviaId}>
                    <SelectTrigger><SelectValue placeholder="Escolha uma empresa" /></SelectTrigger>
                    <SelectContent>{aEnviar.map((p) => <SelectItem key={p.id} value={p.id}>{nomeDe(p)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {previa && canais.includes("whatsapp") && (
                  <div data-testid="previa-whatsapp">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><MessageCircle className="h-3.5 w-3.5 text-success" />WhatsApp {whatsappDoProspect(previa) ? "" : "· esta empresa não tem WhatsApp"}</p>
                    <p className="whitespace-pre-wrap break-words rounded-xl bg-success/10 p-3 text-sm">{preencherMensagem(mensagens.whatsapp, previa, remetente)}</p>
                  </div>
                )}
                {previa && canais.includes("email") && (
                  <div data-testid="previa-email">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Mail className="h-3.5 w-3.5 text-info" />E-mail {emailDoProspect(previa) ? `para ${emailDoProspect(previa)}` : "· esta empresa não tem e-mail"}</p>
                    <div className="rounded-xl border border-border/60 p-3">
                      <p className="break-words text-sm font-semibold">{preencherMensagem(mensagens.assunto, previa, remetente)}</p>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm">{preencherMensagem(mensagens.email, previa, remetente)}</p>
                    </div>
                  </div>
                )}
                {semDado.map((s) => <p key={s.chave} className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">{`{{${s.chave}}}`} fica em branco para {s.total} {s.total === 1 ? "empresa" : "empresas"}.</p>)}
                <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5 font-medium text-foreground"><Building2 className="h-3.5 w-3.5" />O que acontece ao enviar</p>
                  <p className="mt-1">Cada empresa é cadastrada como prospect e fica vinculada a você assim que a mensagem sair. Nenhuma tarefa é criada agora: quando o cliente responder por WhatsApp ou e-mail, a tarefa aparece na sua agenda para continuar a conversa.</p>
                </div>
              </div>
            </div>
          )}

          {etapa === "envio" && <MonitorEnvio itens={itens} isSending={enviando} progress={itens.length ? (finalizados / itens.length) * 100 : 0} cancelamentoSolicitado={cancelamento} onCancel={() => { cancelarRef.current = true; setCancelamento(true); }} onClose={onClose} />}
        </div>
      </div>

      {etapa !== "envio" && !conferindo && (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-background py-3 pl-4 pr-20 sm:pl-6">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            {etapa === "empresas" && "Escolha as empresas. Antes do envio, os dados são aprimorados e a carteira é conferida."}
            {etapa === "conferencia" && "Clientes de outros usuários ficam bloqueados. Desmarque quem não deve receber."}
            {etapa === "mensagem" && (erroMensagem || `${comCanal.length} ${comCanal.length === 1 ? "empresa receberá" : "empresas receberão"} a mensagem. O WhatsApp sai com pausas entre os envios.`)}
          </p>
          {etapa === "empresas" && <Button onClick={() => void conferir()} disabled={selecionados.size === 0}>Aprimorar e conferir ({selecionados.size})</Button>}
          {etapa === "conferencia" && <Button onClick={() => setEtapa("mensagem")} disabled={liberados.size === 0}>Escrever mensagem ({liberados.size})</Button>}
          {etapa === "mensagem" && <Button onClick={() => void enviar()} disabled={!!erroMensagem || comCanal.length === 0 || !remetente}>Enviar para {comCanal.length}</Button>}
        </footer>
      )}
    </div>
  );
}

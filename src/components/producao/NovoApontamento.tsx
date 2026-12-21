import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { qtd } from "@/lib/estoque/contexto";
import { consumoTeorico, metaDoApontamento, MOTIVOS_PERDA, ordensDaMaquina, pendentesParaIniciar } from "@/lib/producao/chaoDeFabrica";
import { calendarioDe, fichasDe, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { minutosDoTurno } from "@/lib/producao/planejamento";
import type { Bobina } from "./BobinasProducao";
import { mensagemErro, nomesDe, numero, sb, SeloMotivo, Titulo } from "./comum";

const vazio = { ordem: "", maquina: "", boa: "", perda: "", motivo: "", horas: "", pessoas: [] as string[], obs: "", bobinas: {} as Record<string, { consumo?: string; perda?: string }> };

/**
 * The production note form (made, lost, why, hours, people and reel use), shared by the end-of-day screen and the
 * sector routine opened by QR code; `maquinaId` fixes the machine and lists only the orders that run on it.
 */
export function NovoApontamento({ dados, dia, bobinas, recarregar, maquinaId, lado, linkConferencia = "/producao/encarregado?aba=materia" }: { dados: DadosProducao; dia: string; bobinas: Bobina[]; recarregar: () => void; maquinaId?: string; lado?: ReactNode; linkConferencia?: string }) {
  const [f, setF] = useState({ ...vazio, maquina: maquinaId ?? "" }), [salvando, setSalvando] = useState(false);
  const nomes = useMemo(() => nomesDe(dados), [dados]), fichas = useMemo(() => fichasDe(dados), [dados]);
  const ordens = useMemo(() => (maquinaId ? ordensDaMaquina(dados.ordens, fichas, maquinaId) : dados.ordens), [dados, fichas, maquinaId]);
  const unidades = Object.fromEntries(dados.materias.map(m => [m.id, m.unidade]));
  const ordem = ordens.find(o => o.id === f.ordem), ficha = ordem ? fichas[ordem.produto_id] : undefined;
  const maquinasDaOrdem = dados.maquinas.filter(m => !ficha || ficha.etapas.some(e => e.opcoes.some(o => o.maquina_id === m.id)));
  const turnoHoras = minutosDoTurno(calendarioDe(dados.config)) / 60, minutos = Math.round((numero(f.horas || String(turnoHoras).replace(".", ",")) || 0) * 60);
  const boa = numero(f.boa || "0") || 0, perda = numero(f.perda || "0") || 0;
  const pendentes = ordem && ordem.status === "aberta" ? pendentesParaIniciar(dados.requisicoes.filter(q => q.ordem_id === ordem.id)) : [];
  const meta = metaDoApontamento(ficha, f.maquina, minutos);
  const naMaquina = bobinas.filter(b => !b.retirada_em && b.maquina_id === f.maquina && ficha?.materiais.some(g => g.opcoes.some(o => o.produto_id === b.produto_id)));
  const consumoPadrao = (b: Bobina) => (naMaquina.find(x => x.produto_id === b.produto_id)?.id === b.id ? consumoTeorico(ficha, b.produto_id, boa + perda, unidades) ?? 0 : 0);
  const pessoasDaMaquina = dados.habilitados.filter(h => h.maquina_id === f.maquina).map(h => h.usuario_id);
  const pessoas = [...dados.operadores].sort((a, b) => Number(pessoasDaMaquina.includes(b.id)) - Number(pessoasDaMaquina.includes(a.id)));

  const escolherOrdem = (id: string) => { const o = dados.ordens.find(x => x.id === id), fi = o ? fichas[o.produto_id] : undefined; setF({ ...f, ordem: id, bobinas: {}, maquina: maquinaId ?? o?.maquina_id ?? fi?.etapas[0]?.opcoes.find(x => dados.maquinas.some(m => m.id === x.maquina_id))?.maquina_id ?? "" }); };
  const salvar = async () => {
    if (!ordem) return toast.error("Escolha a ordem de produção");
    if (!f.maquina) return toast.error("Escolha a máquina");
    if (!(boa + perda > 0)) return toast.error("Informe a quantidade produzida ou a perda");
    if (perda > 0 && !f.motivo) return toast.error("Informe o motivo da perda");
    if (pendentes.length) return toast.error("Confira as matérias-primas no local antes de iniciar a produção");
    setSalvando(true);
    const { error } = await sb.from("producao_apontamentos").insert({ ordem_id: ordem.id, maquina_id: f.maquina, data: dia, quantidade_boa: boa, quantidade_perda: perda, motivo_perda: perda > 0 ? f.motivo : null, minutos_trabalhados: minutos > 0 ? minutos : null, meta_quantidade: meta, operadores: f.pessoas, observacoes: f.obs.trim() || null });
    let erroUso = null;
    if (!error) {
      const usos = naMaquina.map(b => ({ bobina_id: b.id, ordem_id: ordem.id, data: dia, consumo: numero(f.bobinas[b.id]?.consumo ?? String(consumoPadrao(b)).replace(".", ",")) || 0, perda: numero(f.bobinas[b.id]?.perda || "0") || 0 })).filter(u => u.consumo + u.perda > 0);
      if (usos.length) erroUso = (await sb.from("producao_bobina_usos").insert(usos)).error;
    }
    setSalvando(false);
    if (error) return toast.error(mensagemErro(error, "Não foi possível salvar o apontamento"));
    if (erroUso) toast.error("O apontamento foi salvo, mas o uso da bobina não. Lance o uso na aba Bobinas."); else toast.success("Apontamento salvo");
    setF({ ...vazio, maquina: f.maquina, pessoas: f.pessoas }); recarregar();
  };

  return <Card data-testid="novo-apontamento"><CardContent className="space-y-3 p-3">
    <Titulo lado={lado}>Novo apontamento</Titulo>
    <div className="min-w-0 space-y-1"><Label htmlFor="ap-ordem">Ordem de produção</Label>
      <Select value={f.ordem} onValueChange={escolherOrdem}><SelectTrigger id="ap-ordem" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>{ordens.map(o => <SelectItem key={o.id} value={o.id}>OP nº {o.numero} · {nomes.produto(o.produto_id)}</SelectItem>)}</SelectContent></Select>
      {!ordens.length && <p className="text-xs text-muted-foreground">Nenhuma ordem aberta {maquinaId ? "para esta máquina" : ""}.</p>}
      {ordem && <div className="space-y-1 pt-1"><SeloMotivo ordem={ordem} dados={dados} /><p className="text-xs text-muted-foreground">Falta produzir {qtd(restante(ordem))} de {qtd(ordem.quantidade)}</p></div>}
    </div>
    {!!pendentes.length && <p className="rounded-md border border-destructive/50 bg-destructive/5 p-2 text-sm" data-testid="bloqueio-materia">Esta ordem ainda não pode começar: {pendentes.length} matéria(s)-prima(s) não foram conferidas no local ({pendentes.map(p => nomes.produto(p.produto_id)).join(", ")}). <Link className="underline" to={linkConferencia}>Conferir agora</Link></p>}
    <div className="grid gap-2 sm:grid-cols-2">
      {!maquinaId && <div className="min-w-0 space-y-1"><Label htmlFor="ap-maquina">Máquina</Label>
        <Select value={f.maquina} onValueChange={v => setF({ ...f, maquina: v, bobinas: {} })}><SelectTrigger id="ap-maquina" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent>{maquinasDaOrdem.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>}
      <div className="space-y-1"><Label htmlFor="ap-horas">Horas trabalhadas</Label><Input id="ap-horas" inputMode="decimal" className="h-8" placeholder={String(turnoHoras).replace(".", ",")} value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></div>
      <div className="space-y-1"><Label htmlFor="ap-boa">Produzido (bom)</Label><Input id="ap-boa" inputMode="decimal" className="h-8" value={f.boa} onChange={e => setF({ ...f, boa: e.target.value })} /></div>
      <div className="space-y-1"><Label htmlFor="ap-perda">Perda</Label><Input id="ap-perda" inputMode="decimal" className="h-8" value={f.perda} onChange={e => setF({ ...f, perda: e.target.value })} /></div>
    </div>
    {perda > 0 && <div className="min-w-0 space-y-1"><Label htmlFor="ap-motivo">Motivo da perda</Label>
      <Select value={f.motivo} onValueChange={v => setF({ ...f, motivo: v })}><SelectTrigger id="ap-motivo" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger>
        <SelectContent>{MOTIVOS_PERDA.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>}
    {meta != null && <p className="text-xs text-muted-foreground">Meta para {(minutos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h nesta máquina: <strong className="text-foreground">{qtd(meta)}</strong>{boa > 0 && ` · atingido ${Math.round((boa / meta) * 100)}%`}</p>}
    {!!naMaquina.length && <div className="space-y-2 rounded-md border p-2"><p className="text-xs font-medium">Uso das bobinas que estão na máquina</p>
      {naMaquina.map(b => <div key={b.id} className="flex flex-wrap items-end gap-2">
        <p className="min-w-0 flex-1 basis-40 text-sm">{nomes.produto(b.produto_id)}{b.identificacao && ` · ${b.identificacao}`}</p>
        <label className="space-y-1 text-xs text-muted-foreground">Usado ({b.unidade})<Input className="h-8 w-24" inputMode="decimal" value={f.bobinas[b.id]?.consumo ?? String(Number(consumoPadrao(b).toFixed(3))).replace(".", ",")} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], consumo: e.target.value } } })} /></label>
        <label className="space-y-1 text-xs text-muted-foreground">Apara pesada ({b.unidade})<Input className="h-8 w-24" inputMode="decimal" value={f.bobinas[b.id]?.perda ?? ""} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], perda: e.target.value } } })} /></label>
      </div>)}
      <p className="text-xs text-muted-foreground">O usado vem calculado pela ficha; a bobina continua na máquina e o acerto real é feito quando ela for retirada e pesada.</p></div>}
    {!!pessoas.length && <div className="space-y-1"><p className="text-sm font-medium">Pessoas envolvidas</p><div className="flex flex-wrap gap-x-3 gap-y-2">{pessoas.map(p => <label key={p.id} className="flex items-center gap-1 text-sm"><Checkbox checked={f.pessoas.includes(p.id)} onCheckedChange={v => setF({ ...f, pessoas: v === true ? [...f.pessoas, p.id] : f.pessoas.filter(x => x !== p.id) })} />{p.nome}</label>)}</div></div>}
    <div className="space-y-1"><Label htmlFor="ap-obs">Observações</Label><Input id="ap-obs" className="h-8" value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} /></div>
    <div className="flex justify-end"><Button size="sm" onClick={salvar} disabled={salvando || !!pendentes.length}>{salvando ? "Salvando..." : "Salvar apontamento"}</Button></div>
  </CardContent></Card>;
}

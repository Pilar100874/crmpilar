import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ClipboardPen, Factory } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { qtd } from "@/lib/estoque/contexto";
import { consumoTeorico, metaDoApontamento, MOTIVOS_PERDA, ordensDaMaquina, pendentesParaIniciar } from "@/lib/producao/chaoDeFabrica";
import { calendarioDe, fichasDe, restante, type DadosProducao } from "@/lib/producao/dadosProducao";
import { minutosDoTurno } from "@/lib/producao/planejamento";
import type { Bobina } from "./BobinasProducao";
import { cn } from "@/lib/utils";
import { mensagemErro, nomesDe, numero, sb, SeloMotivo, Titulo } from "./comum";
import { Dica, EstadoVazio, OpcaoCartao, Passos, RodapePassos } from "./visual";

const vazio = { ordem: "", maquina: "", boa: "", perda: "", motivo: "", horas: "", pessoas: [] as string[], obs: "", bobinas: {} as Record<string, { consumo?: string; perda?: string }> };

/**
 * The production note form (made, lost, why, hours, people and reel use), shared by the end-of-day screen and the
 * sector routine opened by QR code; `maquinaId` fixes the machine and lists only the orders that run on it.
 */
export function NovoApontamento({ dados, dia, bobinas, recarregar, maquinaId, lado, linkConferencia = "/producao/agenda?ver=conferencia" }: { dados: DadosProducao; dia: string; bobinas: Bobina[]; recarregar: () => void; maquinaId?: string; lado?: ReactNode; linkConferencia?: string }) {
  const [f, setF] = useState({ ...vazio, maquina: maquinaId ?? "" }), [salvando, setSalvando] = useState(false), [passo, setPasso] = useState(0);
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
    setF({ ...vazio, maquina: maquinaId ?? "", pessoas: f.pessoas }); setPasso(0); recarregar();
  };

  const ETAPAS = ["Ordem", "Quantidades", "Bobinas e equipe", "Conferir"];
  /** What stops the user from leaving a step; the same checks run again before saving. */
  const pendencia = (etapa: number) => {
    if (etapa >= 0 && !ordem) return "Escolha a ordem de produção";
    if (etapa >= 0 && !f.maquina) return "Escolha a máquina";
    if (etapa >= 0 && pendentes.length) return "Confira as matérias-primas no local antes de iniciar a produção";
    if (etapa >= 1 && !(boa + perda > 0)) return "Informe a quantidade produzida ou a perda";
    if (etapa >= 1 && perda > 0 && !f.motivo) return "Informe o motivo da perda";
    return null;
  };
  const avancar = () => { const erro = pendencia(passo); if (erro) return toast.error(erro); setPasso(passo + 1); };
  const horasTexto = (minutos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  return <Card data-testid="novo-apontamento"><CardContent className="space-y-3 p-3 sm:p-4">
    <Titulo lado={lado}><ClipboardPen className="mr-1 inline h-4 w-4 text-primary" />Novo apontamento</Titulo>
    <Passos etapas={ETAPAS} atual={passo} aoIr={setPasso} />

    {passo === 0 && <div className="space-y-3" data-testid="passo-ordem">
      <div className="min-w-0 space-y-1.5"><p className="text-sm font-medium" id="ap-ordem">Qual ordem foi produzida?</p><Dica>Toque na ordem em que a máquina trabalhou{maquinaId ? " hoje" : " neste dia"}.</Dica>
        {!ordens.length ? <EstadoVazio titulo={`Nenhuma ordem aberta${maquinaId ? " para esta máquina" : ""}`} acao={<Button size="sm" variant="outline" asChild><Link to="/producao/encarregado?aba=ordens&novo=1">Criar ordem de produção</Link></Button>}>Só é possível apontar produção de uma ordem aberta.</EstadoVazio>
          : <div role="group" aria-labelledby="ap-ordem" className={cn("grid gap-2", ordens.length > 5 && "max-h-72 overflow-y-auto pr-1")}>{ordens.map(o => <OpcaoCartao key={o.id} testId="opcao-ordem" icone={Factory} marcado={f.ordem === o.id} aoEscolher={() => escolherOrdem(o.id)}
            titulo={<>OP nº {o.numero} · {nomes.produto(o.produto_id)}</>} texto={<>{nomes.motivo(o)} · falta produzir {qtd(restante(o))} de {qtd(o.quantidade)}{nomes.exigencia(o) && <> · cliente exige: {nomes.exigencia(o)}</>}</>} />)}</div>}
      </div>
      {!!pendentes.length && <p className="rounded-md border border-destructive/50 bg-destructive/5 p-2 text-sm" data-testid="bloqueio-materia">Esta ordem ainda não pode começar: {pendentes.length} matéria(s)-prima(s) não foram conferidas no local ({pendentes.map(p => nomes.produto(p.produto_id)).join(", ")}). <Link className="underline" to={linkConferencia}>Conferir agora</Link></p>}
      {!maquinaId && ordem && <div className="min-w-0 space-y-1"><Label htmlFor="ap-maquina">Em qual máquina?</Label>
        <Select value={f.maquina} onValueChange={v => setF({ ...f, maquina: v, bobinas: {} })}><SelectTrigger id="ap-maquina"><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent>{maquinasDaOrdem.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select>
        <Dica>Já vem a máquina do plano; troque só se a ordem rodou em outra.</Dica></div>}
    </div>}

    {passo === 1 && <div className="space-y-3" data-testid="passo-quantidades">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="ap-boa">Produzido (bom)</Label><Input id="ap-boa" inputMode="decimal" className="h-11 text-base" placeholder="0" value={f.boa} onChange={e => setF({ ...f, boa: e.target.value })} /><Dica>O que saiu bom e vai para o estoque.{ordem && ` Falta produzir ${qtd(restante(ordem))}.`}</Dica></div>
        <div className="space-y-1"><Label htmlFor="ap-perda">Perda</Label><Input id="ap-perda" inputMode="decimal" className="h-11 text-base" placeholder="0" value={f.perda} onChange={e => setF({ ...f, perda: e.target.value })} /><Dica>O que foi descartado ou refugado. Deixe vazio se não houve.</Dica></div>
      </div>
      {perda > 0 && <div className="min-w-0 space-y-1"><Label htmlFor="ap-motivo">Motivo da perda</Label>
        <Select value={f.motivo} onValueChange={v => setF({ ...f, motivo: v })}><SelectTrigger id="ap-motivo"><SelectValue placeholder="Selecione" /></SelectTrigger>
          <SelectContent>{MOTIVOS_PERDA.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select><Dica>Obrigatório quando há perda; é o que alimenta a análise.</Dica></div>}
      <div className="space-y-1"><Label htmlFor="ap-horas">Horas trabalhadas</Label><Input id="ap-horas" inputMode="decimal" className="h-11 text-base sm:max-w-40" placeholder={String(turnoHoras).replace(".", ",")} value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /><Dica>Deixe vazio para o turno inteiro ({String(turnoHoras).replace(".", ",")} h). A meta é calculada por essas horas.</Dica></div>
      {meta != null && <div className="space-y-1 rounded-lg bg-muted/50 p-2.5" data-testid="meta-apontamento"><p className="text-sm">Meta para {horasTexto} h nesta máquina: <strong>{qtd(meta)}</strong>{boa > 0 && ` · atingido ${Math.round((boa / meta) * 100)}%`}</p><Progress value={Math.min(100, meta > 0 ? (boa / meta) * 100 : 0)} className="h-2" /></div>}
    </div>}

    {passo === 2 && <div className="space-y-3" data-testid="passo-equipe">
      {!!naMaquina.length ? <div className="space-y-2 rounded-lg border p-2.5"><p className="text-sm font-medium">Uso das bobinas que estão na máquina</p>
        {naMaquina.map(b => <div key={b.id} className="flex flex-wrap items-end gap-2">
          <p className="min-w-0 flex-1 basis-40 text-sm">{nomes.produto(b.produto_id)}{b.identificacao && ` · ${b.identificacao}`}</p>
          <label className="space-y-1 text-xs text-muted-foreground">Usado ({b.unidade})<Input className="h-9 w-24" inputMode="decimal" value={f.bobinas[b.id]?.consumo ?? String(Number(consumoPadrao(b).toFixed(3))).replace(".", ",")} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], consumo: e.target.value } } })} /></label>
          <label className="space-y-1 text-xs text-muted-foreground">Apara pesada ({b.unidade})<Input className="h-9 w-24" inputMode="decimal" value={f.bobinas[b.id]?.perda ?? ""} onChange={e => setF({ ...f, bobinas: { ...f.bobinas, [b.id]: { ...f.bobinas[b.id], perda: e.target.value } } })} /></label>
        </div>)}
        <Dica>O usado vem calculado pela ficha; a bobina continua na máquina e o acerto real é feito quando ela for retirada e pesada.</Dica></div>
        : <Dica>Nenhuma bobina desta ordem está nesta máquina, então não há uso de bobina a informar.</Dica>}
      {!!pessoas.length && <div className="space-y-1.5"><p className="text-sm font-medium">Quem trabalhou?</p><Dica>Quem é habilitado nesta máquina aparece primeiro.</Dica><div className="flex flex-wrap gap-2">{pessoas.map(p => <label key={p.id} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-sm", f.pessoas.includes(p.id) && "border-primary bg-primary/5")}><Checkbox checked={f.pessoas.includes(p.id)} onCheckedChange={v => setF({ ...f, pessoas: v === true ? [...f.pessoas, p.id] : f.pessoas.filter(x => x !== p.id) })} />{p.nome}</label>)}</div></div>}
      <div className="space-y-1"><Label htmlFor="ap-obs">Observações (opcional)</Label><Input id="ap-obs" value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} placeholder="Algo que o próximo turno precise saber" /></div>
    </div>}

    {passo === 3 && ordem && <div className="space-y-2" data-testid="passo-conferir">
      <p className="text-sm font-medium">Confira antes de salvar</p>
      <dl className="grid gap-x-3 gap-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Ordem</dt><dd className="min-w-0 break-words font-medium">OP nº {ordem.numero} · {nomes.produto(ordem.produto_id)}</dd>
        <dt className="text-muted-foreground">Motivo</dt><dd className="min-w-0"><SeloMotivo ordem={ordem} dados={dados} /></dd>
        <dt className="text-muted-foreground">Máquina</dt><dd className="min-w-0 break-words">{nomes.maquina(f.maquina)}</dd>
        <dt className="text-muted-foreground">Dia</dt><dd>{dia.split("-").reverse().join("/")} · {horasTexto} h trabalhadas</dd>
        <dt className="text-muted-foreground">Produzido</dt><dd><strong>{qtd(boa)}</strong>{meta != null && ` de ${qtd(meta)} da meta (${Math.round((boa / meta) * 100)}%)`}</dd>
        <dt className="text-muted-foreground">Perda</dt><dd className={cn(perda > 0 && "text-destructive")}>{qtd(perda)}{perda > 0 && ` · ${f.motivo}`}</dd>
        <dt className="text-muted-foreground">Equipe</dt><dd className="min-w-0 break-words">{f.pessoas.length ? f.pessoas.map(id => nomes.pessoa(id)).join(", ") : "não informada"}</dd>
        {f.obs.trim() && <><dt className="text-muted-foreground">Observações</dt><dd className="min-w-0 break-words">{f.obs}</dd></>}
      </dl>
      <Dica>Ao salvar, a quantidade soma na ordem e entra nas metas do dia. O estoque só é movimentado quando a ordem for concluída.</Dica>
    </div>}

    <RodapePassos atual={passo} total={ETAPAS.length} aoVoltar={() => setPasso(passo - 1)} aoAvancar={avancar} final={<Button size="sm" onClick={salvar} disabled={salvando || !!pendentes.length}>{salvando ? "Salvando..." : "Salvar apontamento"}</Button>} />
  </CardContent></Card>;
}

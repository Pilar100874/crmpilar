import { useMemo, useState } from "react";
import { Cylinder } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dataBr, qtd } from "@/lib/estoque/contexto";
import { conciliarBobina } from "@/lib/producao/chaoDeFabrica";
import type { DadosProducao } from "@/lib/producao/dadosProducao";
import { Chip, mensagemErro, nomesDe, numero, sb, Titulo, Vazio } from "./comum";
import { ComoUsar } from "./visual";

export interface Bobina { id: string; maquina_id: string; produto_id: string; identificacao: string | null; peso_inicial: number; unidade: string; colocada_em: string; retirada_em: string | null; sobra_pesada: number | null; perda_conciliada: number | null; producao_bobina_usos: { consumo: number; perda: number; data: string }[] }
const usos = (b: Bobina) => b.producao_bobina_usos.map(u => ({ consumo: Number(u.consumo), perda: Number(u.perda) }));

/** Reels stay on the machine for days: daily use is noted and the real loss is settled when the reel is weighed. */
export function BobinasProducao({ dados, bobinas, hoje, recarregar }: { dados: DadosProducao; bobinas: Bobina[]; hoje: string; recarregar: () => void }) {
  const nomes = useMemo(() => nomesDe(dados), [dados]);
  const [nova, setNova] = useState({ maquina: "", produto: "", identificacao: "", peso: "" }), [ocupado, setOcupado] = useState(false);
  const [retirada, setRetirada] = useState<Record<string, { sobra?: string; continua?: boolean }>>({}), [uso, setUso] = useState<Record<string, { consumo?: string; perda?: string; ordem?: string }>>({});
  const fim = (erro: any, certo: string) => { setOcupado(false); if (erro) return toast.error(mensagemErro(erro, "Não foi possível salvar")); toast.success(certo); recarregar(); };
  const unidade = (produtoId: string) => dados.materias.find(m => m.id === produtoId)?.unidade || "kg";

  const colocar = async () => {
    if (!nova.maquina || !nova.produto) return toast.error("Escolha a máquina e a matéria-prima");
    if (!(numero(nova.peso) > 0)) return toast.error("Informe o peso inicial da bobina");
    setOcupado(true);
    const { error } = await sb.from("producao_bobinas").insert({ maquina_id: nova.maquina, produto_id: nova.produto, identificacao: nova.identificacao.trim() || null, peso_inicial: numero(nova.peso), unidade: unidade(nova.produto), colocada_em: hoje });
    if (!error) setNova({ maquina: nova.maquina, produto: "", identificacao: "", peso: "" });
    fim(error, "Bobina colocada na máquina");
  };
  const apontarUso = async (b: Bobina) => {
    const consumo = numero(uso[b.id]?.consumo || "0") || 0, perda = numero(uso[b.id]?.perda || "0") || 0;
    if (!uso[b.id]?.ordem) return toast.error("Escolha a ordem de produção que usou a bobina");
    if (!(consumo + perda > 0)) return toast.error("Informe o que foi usado ou a apara do dia");
    setOcupado(true);
    const { error } = await sb.from("producao_bobina_usos").insert({ bobina_id: b.id, ordem_id: uso[b.id].ordem, data: hoje, consumo, perda });
    if (!error) setUso({ ...uso, [b.id]: {} });
    fim(error, "Uso do dia apontado");
  };
  const retirar = async (b: Bobina) => {
    const r = retirada[b.id] ?? {}, sobra = numero(r.sobra ?? "");
    if (!Number.isFinite(sobra) || sobra < 0) return toast.error("Informe quanto sobrou na bobina (0 se acabou)");
    if (sobra > Number(b.peso_inicial)) return toast.error("A sobra não pode ser maior que o peso inicial");
    setOcupado(true);
    let { error } = await sb.from("producao_bobinas").update({ retirada_em: hoje, sobra_pesada: sobra }).eq("id", b.id);
    if (!error && r.continua && sobra > 0) ({ error } = await sb.from("producao_bobinas").insert({ maquina_id: b.maquina_id, produto_id: b.produto_id, identificacao: b.identificacao, peso_inicial: sobra, unidade: b.unidade, colocada_em: hoje, origem_bobina_id: b.id }));
    fim(error, "Bobina conciliada e consumo real baixado do estoque");
  };
  const emMaquina = bobinas.filter(b => !b.retirada_em), conciliadas = bobinas.filter(b => b.retirada_em);

  return <div className="space-y-3" data-testid="bobinas-producao">
    <ComoUsar id="bobinas" titulo="Como funciona o controle de bobinas" passos={[
      { titulo: "Coloque a bobina", texto: "Informe a máquina, a matéria-prima e o peso inicial quando a bobina entra na máquina." },
      { titulo: "Aponte o uso do dia", texto: "A bobina fica dias na máquina: a cada dia informe o usado e a apara pesada." },
      { titulo: "Retire e pese", texto: "No fim do mês ou da bobina, pese a sobra. O sistema calcula o consumo real e a perda não apontada." },
      { titulo: "Estoque acertado", texto: "Só na pesagem o consumo real é baixado do estoque. Se a sobra volta para a máquina, marque a opção." },
    ]} />
    <Card><CardContent className="space-y-3 p-3">
      <Titulo><Cylinder className="mr-1 inline h-4 w-4" />Colocar bobina na máquina</Titulo>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem_8rem_auto] lg:items-end">
        <div className="min-w-0 space-y-1"><Label htmlFor="bo-maq">Máquina</Label><Select value={nova.maquina} onValueChange={v => setNova({ ...nova, maquina: v })}><SelectTrigger id="bo-maq" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{dados.maquinas.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="min-w-0 space-y-1"><Label htmlFor="bo-prod">Matéria-prima</Label><Select value={nova.produto} onValueChange={v => setNova({ ...nova, produto: v })}><SelectTrigger id="bo-prod" className="h-8"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{dados.materias.map(m => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="bo-id">Identificação / lote</Label><Input id="bo-id" className="h-8" value={nova.identificacao} onChange={e => setNova({ ...nova, identificacao: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="bo-peso">Peso inicial{nova.produto && ` (${unidade(nova.produto)})`}</Label><Input id="bo-peso" inputMode="decimal" className="h-8" value={nova.peso} onChange={e => setNova({ ...nova, peso: e.target.value })} /></div>
        <Button size="sm" onClick={colocar} disabled={ocupado}>Colocar na máquina</Button>
      </div>
      {!dados.materias.length && <p className="text-xs text-muted-foreground">As matérias-primas vêm das fichas de produção dos produtos produzidos.</p>}
    </CardContent></Card>

    <Titulo>Bobinas em máquina ({emMaquina.length})</Titulo>
    {!emMaquina.length ? <Vazio>Nenhuma bobina em máquina.</Vazio> : <div className="grid gap-3 lg:grid-cols-2">{emMaquina.map(b => {
      const r = retirada[b.id] ?? {}, sobra = r.sobra?.trim() ? numero(r.sobra) : null, c = conciliarBobina(Number(b.peso_inicial), usos(b), sobra != null && Number.isFinite(sobra) ? sobra : null);
      return <Card key={b.id} data-testid="bobina"><CardContent className="space-y-2 p-3">
        <p className="text-sm font-medium">{nomes.produto(b.produto_id)}{b.identificacao && ` · ${b.identificacao}`}<span className="block text-xs font-normal text-muted-foreground">{nomes.maquina(b.maquina_id)} · na máquina desde {dataBr(b.colocada_em)}</span></p>
        <div className="flex flex-wrap gap-1"><Chip>Inicial {qtd(b.peso_inicial)} {b.unidade}</Chip><Chip>Usado {qtd(c.usado)}</Chip><Chip tom={c.perdaApontada ? "aviso" : "neutro"}>Apara apontada {qtd(c.perdaApontada)}</Chip><Chip tom="bom">Saldo estimado {qtd(c.saldoEstimado)}</Chip></div>
        <div className="flex flex-wrap items-end gap-2 rounded-md border p-2">
          <div className="min-w-0 flex-1 basis-40 space-y-1"><p className="text-xs text-muted-foreground">Ordem que usou</p><Select value={uso[b.id]?.ordem ?? ""} onValueChange={v => setUso({ ...uso, [b.id]: { ...uso[b.id], ordem: v } })}><SelectTrigger className="h-8" aria-label={`Ordem que usou ${nomes.produto(b.produto_id)}`}><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{dados.ordens.map(o => <SelectItem key={o.id} value={o.id}>OP nº {o.numero} · {nomes.produto(o.produto_id)}</SelectItem>)}</SelectContent></Select></div>
          <label className="space-y-1 text-xs text-muted-foreground">Usado hoje<Input className="h-8 w-24" inputMode="decimal" value={uso[b.id]?.consumo ?? ""} onChange={e => setUso({ ...uso, [b.id]: { ...uso[b.id], consumo: e.target.value } })} /></label>
          <label className="space-y-1 text-xs text-muted-foreground">Apara pesada<Input className="h-8 w-24" inputMode="decimal" value={uso[b.id]?.perda ?? ""} onChange={e => setUso({ ...uso, [b.id]: { ...uso[b.id], perda: e.target.value } })} /></label>
          <Button size="sm" variant="outline" disabled={ocupado} onClick={() => apontarUso(b)}>Apontar uso do dia</Button>
        </div>
        <div className="space-y-2 rounded-md border p-2">
          <p className="text-xs font-medium">Retirar da máquina e pesar (fim do mês ou fim da bobina)</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">Sobra pesada ({b.unidade})<Input className="h-8 w-28" inputMode="decimal" aria-label={`Sobra pesada de ${nomes.produto(b.produto_id)}`} value={r.sobra ?? ""} onChange={e => setRetirada({ ...retirada, [b.id]: { ...r, sobra: e.target.value } })} /></label>
            <label className="flex items-center gap-1 pb-1.5 text-sm"><Checkbox checked={!!r.continua} onCheckedChange={v => setRetirada({ ...retirada, [b.id]: { ...r, continua: v === true } })} />Volta para a máquina</label>
            <Button size="sm" disabled={ocupado || sobra == null} onClick={() => retirar(b)}>Conciliar</Button>
          </div>
          {c.perdaOculta != null && <p className="text-sm" data-testid="previa-conciliacao">Consumo real <strong>{qtd(c.consumoReal)}</strong> · perda não apontada <strong className={c.perdaOculta > 0 ? "text-destructive" : ""}>{qtd(c.perdaOculta)}</strong> · perda total {qtd(c.perdaTotal)} ({c.percentualPerda!.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%). O consumo real será baixado do estoque.</p>}
        </div>
      </CardContent></Card>;
    })}</div>}

    {!!conciliadas.length && <Card><CardContent className="space-y-2 p-3"><Titulo>Conciliadas neste mês</Titulo>
      {conciliadas.map(b => { const c = conciliarBobina(Number(b.peso_inicial), usos(b), Number(b.sobra_pesada)); return <p key={b.id} className="rounded-md border p-2 text-sm" data-testid="bobina-conciliada">
        <strong>{nomes.produto(b.produto_id)}</strong>{b.identificacao && ` · ${b.identificacao}`} · {nomes.maquina(b.maquina_id)} · retirada em {dataBr(b.retirada_em)}
        <span className="block text-xs text-muted-foreground">Inicial {qtd(b.peso_inicial)} · sobra {qtd(b.sobra_pesada)} · consumo real {qtd(c.consumoReal)} · apara apontada {qtd(c.perdaApontada)} · perda não apontada {qtd(b.perda_conciliada)} · perda total {c.percentualPerda!.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span></p>; })}
    </CardContent></Card>}
  </div>;
}

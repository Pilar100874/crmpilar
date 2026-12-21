import { AvisoProducao } from '@/components/separacao/AvisoProducao';
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, MapPin, PackageCheck, Route, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { POSICAO_CHAO_INICIAL, codigoLocalizacao, ehChaoFixo, ehVagaChao, geometriaModulo, geometriaPosicao, modulosAtivos, vagaDeSeparacao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { chaveVaga, coletasPorPedido, letraPedido, paresDeVaga, planejarPicking, pontoEntrada, vagasPorProximidade, type ColetaFeita, type EstoqueEndereco, type ParadaPicking, type PedidoPicking, type Ponto, type VagaSeparacao } from "@/lib/estoque/picking";
import { obstaculosDoSetor, type Obstaculo } from "@/lib/estoque/rotaPicking";
import { usePickingPedidos } from "@/hooks/usePickingPedidos";
import { rotuloEstagio } from "@/lib/orcamento/estagiosPedido";
import { useSearchParams } from 'react-router-dom';
import { pedidoNosDepositos } from '@/lib/estoque/depositosPicking';

export { ETAPAS_PICKING } from "@/hooks/usePickingPedidos";
export interface TrajetoPicking { ids: string[]; pontos: Ponto[] }
interface Props {
  estabelecimentoId: string;
  setorId: string;
  setores: SetorEstoque[];
  /** Changes whenever links are saved or moved, so the plan follows the stock. */
  versao: unknown;
  selecionado?: string;
  onIniciar: () => void;
  onTrajeto: (trajeto: TrajetoPicking | null) => void;
  onAbrir: (setorId: string, localizacaoId: string) => void;
  /** Reloads the map after a confirmed pick moved material to a picking slot. */
  onAtualizar: () => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;
const metros = (valor: number) => `${Math.round(valor).toLocaleString("pt-BR")} m`;
const curto = (codigo: string) => codigo.replace("CHÃO · ", "");

/** Picks one or several orders together: shortest walk through the addresses, the order of every item and the picking slot it goes to. */
export function PickingPainel({ estabelecimentoId, setorId, setores, versao, selecionado, onIniciar, onTrajeto, onAbrir, onAtualizar }: Props) {
  const [texto, setTexto] = useState("");
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [confirmando, setConfirmando] = useState("");
  const [encerrar, setEncerrar] = useState<string | null>(null);
  // Order → picking slot the user chose instead of the suggested (closest) one.
  const [escolhidas, setEscolhidas] = useState<Record<string, string>>({});

  const [parametros, setParametros] = useSearchParams();
  const depositos = useMemo(() => (parametros.get('depositos') ?? '').split(',').filter(Boolean), [parametros]);
  const { opcoes, separacoes, reservas, concluidos, abertos, ativos, dados, plano, carregando, erro, recarregar, itensDepositos = [], externos = [], carregandoDepositos, erroDepositos } = usePickingPedidos({ estabelecimentoId, setores, setorId, versao, escolhidos, escolhidas, depositos });
  const trocarDepositos = (ids: string[]) => {
    setEscolhidos([]); setEscolhidas({});
    setParametros(p => { const novo = new URLSearchParams(p); if (ids.length) novo.set('depositos', ids.join(',')); else novo.delete('depositos'); return novo; }, { replace: true });
  };
  const setRecarga = (_: unknown) => recarregar();

  // The open sector's stops and picking slots are painted and the walk is drawn on its map.
  const trajeto = useMemo<TrajetoPicking | null>(() => {
    if (!plano || !dados) return null;
    const vagasDoSetor = dados.vagas.filter(v => v.setorId === setorId && Object.values(plano.vagas).includes(v.id)).map(v => v.id);
    return { ids: [...plano.paradas.filter(p => p.setorId === setorId).map(p => p.localizacaoId), ...vagasDoSetor], pontos: plano.caminhos[setorId] ?? [] };
  }, [plano, dados, setorId]);
  const chaveTrajeto = JSON.stringify(trajeto);
  useEffect(() => { onTrajeto(trajeto); }, [chaveTrajeto]);

  const proximas = useMemo(() => coletasPorPedido(plano?.paradas ?? []), [plano]);
  const letra = (pedidoId: string) => letraPedido(ativos.indexOf(pedidoId));
  const produto = (pedidoId: string, produtoId: string) => dados?.pedidos.find(p => p.id === pedidoId)?.itens.find(i => i.produtoId === produtoId);
  const vagaDe = (pedidoId: string, setor: string) => dados?.vagas.find(v => v.id === plano?.vagas[chaveVaga(pedidoId, setor)]);
  /** Every order × sector that needs a picking slot: the material never crosses sectors. */
  const pares = useMemo(() => paresDeVaga(plano?.paradas ?? []), [plano]);
  const separacaoDe = (pedidoId: string) => separacoes.find(s => s.orcamento_id === pedidoId && s.status === "em_separacao");
  const alternar = (id: string) => { onIniciar(); setEscolhidos(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]); };

  async function confirmar(parada: ParadaPicking) {
    if (!plano) return;
    setConfirmando(parada.localizacaoId);
    // Items of an order that has no picking slot yet stay in the plan for later.
    const linhas = parada.linhas.filter(l => plano.vagas[chaveVaga(l.pedidoId, parada.setorId)]);
    let feitas = 0;
    try {
      for (const l of linhas) {
        const { error } = await supabase.rpc("estoque_confirmar_coleta", { p_orcamento: l.pedidoId, p_produto: l.produtoId, p_origem: parada.localizacaoId, p_quantidade: l.quantidade, p_vaga: plano.vagas[chaveVaga(l.pedidoId, parada.setorId)] ?? undefined });
        if (error) throw error;
        feitas++;
      }
      toast.success(`Coleta de ${parada.codigo} confirmada. Material levado para a vaga de separação.`);
    } catch (e) {
      toast.error(`${feitas} de ${linhas.length} itens coletados. ${e && typeof e === "object" && "message" in e ? String(e.message) : "Tente novamente."}`);
    } finally { setConfirmando(""); setRecarga(v => v + 1); onAtualizar(); }
  }
  async function encerrarSeparacao() {
    const id = encerrar; setEncerrar(null);
    const separacao = id && separacaoDe(id); if (!separacao) return;
    const { error } = await supabase.from("estoque_separacoes").update({ status: "concluida", concluida_em: new Date().toISOString() }).eq("id", separacao.id);
    if (error) { toast.error("Separe todos os itens de todos os depósitos antes de encerrar a separação."); return; }
    toast.success("Separação encerrada."); setRecarga(v => v + 1);
  }

  const filtro = texto.toLocaleLowerCase("pt-BR").trim();
  const visiveis = abertos.filter(p => pedidoNosDepositos(p.id, depositos, itensDepositos)).filter(p => ativos.includes(p.id) || !filtro || `${numeroPedido(p.id)} ${p.cliente}`.toLocaleLowerCase("pt-BR").includes(filtro)).slice(0, 30);
  const semVaga = plano ? pares.filter(p => !plano.vagas[chaveVaga(p.pedidoId, p.setorId)]) : [];
  const economia = plano ? plano.distanciaSeparada - plano.distancia : 0;

  return <div className="space-y-2 py-1 pr-1">
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-border p-2">
      <legend className="px-1 text-xs font-semibold">Depósitos da separação</legend>
      <Button type="button" size="sm" variant={!depositos.length ? 'default' : 'outline'} onClick={() => trocarDepositos([])}>Todos os depósitos</Button>
      {setores.map(s => <label key={s.id} className="flex min-w-0 items-center gap-2 text-xs"><Checkbox aria-label={`Ver pedidos do depósito ${s.nome}`} checked={depositos.includes(s.id)} onCheckedChange={() => trocarDepositos(depositos.includes(s.id) ? depositos.filter(id => id !== s.id) : [...depositos, s.id])} /><span className="break-words">{s.nome}</span></label>)}
      {carregandoDepositos && <p className="text-xs text-muted-foreground">Conferindo os depósitos dos pedidos...</p>}
      {erroDepositos && <p role="alert" className="text-xs text-destructive">Não foi possível conferir os depósitos.</p>}
    </fieldset>
    {externos.length > 0 && <div className="rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground"><p className="font-semibold">Itens pendentes em outros depósitos</p>{externos.map(f => <p key={`${f.pedidoId}:${f.produtoId}`} className="break-words">Pedido {letra(f.pedidoId)} · {produto(f.pedidoId, f.produtoId)?.nome} — fora da coleta atual</p>)}<p className="mt-1">O pedido só é liberado depois de separar todos os itens de todos os depósitos.</p></div>}
    <div className="relative">
      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input className="h-8 border-0 bg-muted/60 pl-7 text-xs shadow-sm" aria-label="Número do pedido ou cliente" placeholder="Número do pedido ou cliente..." value={texto} onChange={e => setTexto(e.target.value)} />
    </div>
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {!opcoes && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Buscando pedidos...</p>}
    {opcoes && !abertos.length && !erro && <p className="px-1 text-[11px] text-muted-foreground">Nenhum pedido liberado para separar. Entram aqui os pedidos em Pedido e A faturar.</p>}
    {opcoes && !!abertos.length && <p className="px-1 text-[10px] text-muted-foreground">Marque um ou mais pedidos para separar juntos.</p>}
    {(!carregandoDepositos && !erroDepositos ? visiveis : []).map(p => { const marcado = ativos.includes(p.id), separacao = separacaoDe(p.id); return <label key={p.id} className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-accent ${marcado ? "bg-accent" : ""}`}>
      <Checkbox className="mt-0.5" checked={marcado} onCheckedChange={() => alternar(p.id)} aria-label={`Separar pedido ${numeroPedido(p.id)} de ${p.cliente}`} />
      <span className="min-w-0 flex-1"><span className="block break-words text-xs">{marcado && <span className="mr-1 rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground">{letra(p.id)}</span>}{numeroPedido(p.id)} · {p.cliente}</span>
        <span className="block text-[10px] text-muted-foreground">{new Date(p.created_at).toLocaleDateString("pt-BR")} · {rotuloEstagio(p.etapa)}{separacao ? " · em separação" : ""}</span></span>
    </label>; })}
    {opcoes && concluidos.size > 0 && <p className="px-1 text-[10px] text-muted-foreground">{concluidos.size} {concluidos.size === 1 ? "pedido já separado não aparece" : "pedidos já separados não aparecem"} na lista.</p>}

    {carregando && <p className="flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Montando o trajeto...</p>}
    {plano && dados && !carregando && <div className="min-w-0 space-y-2">
      <div className="rounded-lg bg-primary/10 p-2 text-[11px]">
        <p className="flex items-center gap-1.5 font-semibold text-primary"><Route className="h-3.5 w-3.5 shrink-0" />{plano.paradas.length} {plano.paradas.length === 1 ? "parada" : "paradas"} · cerca de {metros(plano.distancia)}</p>
        {economia >= 1 && <p className="pt-0.5 text-muted-foreground">{metros(economia)} a menos do que separar um pedido por vez.</p>}
        {!plano.paradas.length && <p className="pt-0.5 text-muted-foreground">Nada a coletar: não há material destes pedidos nos endereços.</p>}
      </div>
      <div className="rounded-lg bg-muted/50 p-2">
        <p className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Vaga de separação de cada pedido, por depósito</p>
        {pares.map(par => { const id = par.pedidoId, k = chaveVaga(id, par.setorId), v = vagaDe(id, par.setorId), separacao = reservas[k] ? separacaoDe(id) : undefined, primeiro = pares.find(x => x.pedidoId === id) === par; return <div key={k} className="flex items-center gap-1.5 py-0.5 text-[11px]">
          <span className="shrink-0 rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground">{letra(id)}</span>
          <span className="min-w-0 flex-1 truncate">{numeroPedido(id)}</span>
          {!v ? <span className="shrink-0 font-medium text-destructive">sem vaga livre em {setores.find(x => x.id === par.setorId)?.nome ?? "outro depósito"}</span>
            // A slot already reserved for the order holds its material, so it can no longer change.
            : separacao ? <span className="shrink-0 font-semibold">{curto(v.codigo)}{v.setorId !== setorId ? ` · ${v.setor}` : ""}</span>
            : (() => { const outras = new Set(Object.entries(plano.vagas).filter(([chave]) => chave !== k).map(([, vaga]) => vaga)), opcoes = vagasPorProximidade(dados.vagas.filter(x => x.setorId === par.setorId), proximas[k] ?? [], setorId).filter(o => !outras.has(o.id));
              return <Select value={v.id} onValueChange={valor => setEscolhidas(a => ({ ...a, [k]: valor }))}>
                <SelectTrigger className="h-7 w-auto min-w-0 max-w-[60%] shrink-0 gap-1 px-2 text-[11px] font-semibold" aria-label={`Vaga de separação do pedido ${numeroPedido(id)}`}><SelectValue>{curto(v.codigo)}{v.setorId !== setorId ? ` · ${v.setor}` : ""}</SelectValue></SelectTrigger>
                <SelectContent>{opcoes.map((o, n) => <SelectItem key={o.id} value={o.id} className="text-xs">{curto(o.codigo)}{o.setorId !== setorId ? ` · ${o.setor}` : ""}{n === 0 ? " · mais próxima" : ""}</SelectItem>)}</SelectContent>
              </Select>; })()}
          {v && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" title="Ver a vaga no mapa" aria-label={`Ver a vaga do pedido ${numeroPedido(id)} no mapa`} onClick={() => onAbrir(v.setorId, v.id)}><MapPin className="h-3 w-3" /></Button>}
          {separacao && primeiro && <Button type="button" variant="ghost" size="sm" className="h-6 shrink-0 px-1.5 text-[10px]" onClick={() => setEncerrar(id)}>Encerrar</Button>}
        </div>; })}
        {pares.some(p => vagaDe(p.pedidoId, p.setorId) && !reservas[chaveVaga(p.pedidoId, p.setorId)]) && <p className="pt-1 text-[10px] text-muted-foreground">O sistema sugere a vaga livre mais próxima da coleta; troque na lista se quiser outra.</p>}
        {semVaga.length > 0 && <p role="alert" className="flex gap-1.5 pt-1 text-[10px] text-destructive"><TriangleAlert className="h-3 w-3 shrink-0" />{dados.vagas.length ? "Falta vaga de separação livre em um dos depósitos. O material fica no depósito de onde sai: libere ou marque uma vaga nesse depósito." : "Nenhuma vaga fixa está marcada como separação. Marque no Editar, nas propriedades da vaga fixa."}</p>}
      </div>
      {plano.faltas.length > 0 && <div role="alert" className="rounded-lg bg-destructive/10 p-2 text-[11px] text-destructive">
        <p className="font-semibold">Falta material nos endereços</p>
        {plano.faltas.map(f => { const p = produto(f.pedidoId, f.produtoId); return <div key={`${f.pedidoId}${f.produtoId}`}><p className="break-words">Pedido {letra(f.pedidoId)} · {p?.nome}: faltam {numero(f.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</p>{p?.produzido && <AvisoProducao falta={f} ordens={dados?.producao ?? []} className="text-[11px]" />}</div>; })}
      </div>}
      {plano.paradas.map((parada, i) => { const semVagaNaParada = parada.linhas.filter(l => !plano.vagas[chaveVaga(l.pedidoId, parada.setorId)]).length, bloqueada = semVagaNaParada === parada.linhas.length; return <div key={parada.localizacaoId} className={`min-w-0 rounded-lg border p-2 ${selecionado === parada.localizacaoId ? "border-primary bg-accent" : "border-transparent bg-muted/50"}`}>
        <button type="button" className="flex w-full items-center gap-2 text-left" title="Ver este endereço no mapa" onClick={() => onAbrir(parada.setorId, parada.localizacaoId)}>
          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-bold text-background">{i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block break-words text-xs font-semibold">{parada.codigo}</span>{parada.setorId !== setorId && <span className="block truncate text-[10px] text-muted-foreground">Depósito {parada.setor}</span>}</span>
          {i === 0 && <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Próxima</span>}
        </button>
        <ul className="mt-1.5 space-y-1">{parada.linhas.map(l => { const p = produto(l.pedidoId, l.produtoId), v = vagaDe(l.pedidoId, parada.setorId); return <li key={`${l.pedidoId}${l.produtoId}`} className="flex items-start gap-1.5 text-[11px]">
          <span className="mt-0.5 shrink-0 rounded bg-primary px-1 text-[10px] font-bold text-primary-foreground" title={`Pedido ${numeroPedido(l.pedidoId)}`}>{letra(l.pedidoId)}</span>
          <span className="min-w-0 flex-1"><span className="block break-words"><strong>{numero(l.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</strong> · {p?.nome}</span>
            <span className="block text-[10px] text-muted-foreground">Pedido {numeroPedido(l.pedidoId)} → colocar em {v ? curto(v.codigo) : "— sem vaga"}</span></span>
        </li>; })}</ul>
        <Button type="button" size="sm" className="mt-2 h-8 w-full text-xs" disabled={!!confirmando || bloqueada} onClick={() => void confirmar(parada)}>
          {confirmando === parada.localizacaoId ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}Confirmar coleta
        </Button>
        {semVagaNaParada > 0 && <p className="pt-1 text-[10px] text-destructive">{bloqueada ? "Sem vaga de separação para os pedidos desta parada." : "Os itens de pedido sem vaga ficam para depois."}</p>}
      </div>; })}
      {plano.paradas.some(p => p.setorId !== setorId) && <p className="px-1 text-[10px] text-muted-foreground">O mapa mostra o trajeto do depósito aberto; clique numa parada para ir ao depósito dela.</p>}
      <p className="flex gap-1.5 px-1 text-[10px] text-muted-foreground"><PackageCheck className="h-3 w-3 shrink-0" />Ao confirmar, o material sai do endereço e passa para a vaga de separação do pedido.</p>
    </div>}
    <AlertDialog open={!!encerrar} onOpenChange={aberto => { if (!aberto) setEncerrar(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Encerrar a separação deste pedido?</AlertDialogTitle><AlertDialogDescription>O pedido sai da lista de separação e não poderá mais receber coletas. O material já colocado na vaga continua lá até ser retirado.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => void encerrarSeparacao()}>Encerrar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}

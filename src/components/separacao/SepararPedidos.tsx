import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, CircleCheck, Layers, Loader2, MapPin, Package, SkipForward, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePickingPedidos } from "@/hooks/usePickingPedidos";
import { useTravasSeparacao } from "@/hooks/useTravasSeparacao";
import { geometriaModulo, modulosAtivos, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { coletasPorPedido, letraPedido, pontoEntrada, vagasPorProximidade, type ParadaPicking, type Ponto } from "@/lib/estoque/picking";
import { criarNavegador } from "@/lib/estoque/rotaPicking";
import { chaveItem, filtrarPedidos, partesEndereco } from "@/lib/estoque/travasSeparacao";
import { rotuloEstagio } from "@/lib/orcamento/estagiosPedido";
import { MapaSeparacao, type MarcaMapa } from "./MapaSeparacao";

interface Props { estabelecimentoId: string; usuarioId: string; setores: SetorEstoque[]; onInicio: () => void }
type Modo = "um" | "varios";
interface Entrega { setorId: string; de: Ponto; origem: string; itens: { pedidoId: string; vagaId: string }[] }
const ETAPAS = ["Como separar", "Escolher pedido", "Onde colocar", "Separar"];
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;
const curto = (codigo: string) => codigo.replace("CHÃO · ", "");
const mensagem = (e: unknown) => e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Tente novamente.";
const semMovimento = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Picking in four guided steps for an operator: how to pick, which orders, where to put them and one stop at a time with a map. */
export function SepararPedidos({ estabelecimentoId, usuarioId, setores, onInicio }: Props) {
  const [parametros, setParametros] = useSearchParams();
  const [modo, setModo] = useState<Modo | null>(null);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [escolhidas, setEscolhidas] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [atualId, setAtualId] = useState("");
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const [posicao, setPosicao] = useState<(Ponto & { setorId: string }) | null>(null);
  const [travaPronta, setTravaPronta] = useState("");
  const [animar, setAnimar] = useState(() => !semMovimento());
  const codigosVaga = useRef(new Map<string, string>());

  const { travados, deOutros, travar, liberar } = useTravasSeparacao(estabelecimentoId, usuarioId);
  const { opcoes, separacoes, concluidos, abertos, ativos, dados, plano, carregando, erro, recarregar } = usePickingPedidos({ estabelecimentoId, setores, escolhidos, escolhidas, travados });
  useEffect(() => { dados?.vagas.forEach(v => codigosVaga.current.set(v.id, curto(v.codigo))); }, [dados]);

  // The step lives in the address bar; a step whose earlier answers are missing falls back to the first one still open.
  const pedida = Math.min(4, Math.max(1, Number(parametros.get("etapa")) || 1));
  const etapa = !modo ? 1 : !escolhidos.length ? Math.min(pedida, 2) : pedida;
  const irPara = (n: number) => setParametros(p => { const novo = new URLSearchParams(p); novo.set("etapa", String(n)); return novo; });
  const filtro = { texto: parametros.get("q") ?? "", de: parametros.get("de") ?? "", ate: parametros.get("ate") ?? "" };
  const filtrar = (campo: "q" | "de" | "ate", valor: string) => setParametros(p => { const novo = new URLSearchParams(p); if (valor) novo.set(campo, valor); else novo.delete(campo); return novo; }, { replace: true });

  const letra = (pedidoId: string) => letraPedido(Math.max(0, escolhidos.indexOf(pedidoId)));
  const cliente = (pedidoId: string) => opcoes?.find(p => p.id === pedidoId)?.cliente ?? "";
  const produto = (pedidoId: string, produtoId: string) => dados?.pedidos.find(p => p.id === pedidoId)?.itens.find(i => i.produtoId === produtoId);
  const vagaDe = (pedidoId: string) => dados?.vagas.find(v => v.id === plano?.vagas[pedidoId]);
  const separacaoDe = (pedidoId: string) => separacoes.find(s => s.orcamento_id === pedidoId && s.status === "em_separacao");
  const proximas = useMemo(() => coletasPorPedido(plano?.paradas ?? []), [plano]);

  async function registrar(etapaFeita: "pedido_escolhido" | "vaga_definida", linhas: { pedidoId: string; detalhes: Record<string, unknown> }[]) {
    if (!linhas.length) return true;
    setSalvando(true);
    const { error } = await supabase.from("estoque_separacao_etapas").insert(linhas.map(l => ({ estabelecimento_id: estabelecimentoId, orcamento_id: l.pedidoId, etapa: etapaFeita, usuario_id: usuarioId, detalhes: l.detalhes as any })));
    setSalvando(false);
    if (error) { toast.error("Não foi possível registrar esta etapa. Verifique a internet e tente de novo."); return false; }
    return true;
  }
  const escolherModo = (m: Modo) => { setModo(m); if (m === "um") setEscolhidos(a => a.slice(0, 1)); irPara(2); };
  const alternar = (id: string) => setEscolhidos(a => modo === "um" ? (a.includes(id) ? [] : [id]) : a.includes(id) ? a.filter(x => x !== id) : [...a, id]);
  async function confirmarPedidos() { if (await registrar("pedido_escolhido", escolhidos.map(pedidoId => ({ pedidoId, detalhes: { modo } })))) irPara(3); }
  async function confirmarVagas() {
    if (!plano || !dados) return;
    // Orders already being picked keep their slot; only a slot decided now is logged.
    const novas = ativos.filter(id => !separacaoDe(id) && plano.vagas[id]).map(id => {
      const v = vagaDe(id)!, sugerida = vagasPorProximidade(dados.vagas, proximas[id] ?? [])[0]?.id === v.id || !escolhidas[id];
      return { pedidoId: id, detalhes: { vaga_id: v.id, codigo: curto(v.codigo), sugerida } };
    });
    if (await registrar("vaga_definida", novas)) { setAtualId(""); setPosicao(null); irPara(4); }
  }

  const paradas = plano?.paradas ?? [];
  const parada = paradas.find(p => p.localizacaoId === atualId) ?? paradas[0];
  const coletando = etapa === 4 && !entrega && !!parada;
  const chaveTrava = coletando ? parada.linhas.map(l => chaveItem(l.pedidoId, l.produtoId)).sort().join("|") : "";
  // Only the items of the stop the operator is at are locked for him; leaving the stop frees them.
  useEffect(() => {
    if (!chaveTrava) { liberar(); return; }
    const itens = chaveTrava.split("|").map(c => { const [orcamento_id, produto_id] = c.split(":"); return { orcamento_id, produto_id }; });
    let ativo = true;
    const renovar = () => travar(itens).then(() => { if (ativo) setTravaPronta(chaveTrava); }, e => { if (ativo) toast.error(`Não foi possível reservar os itens desta parada. ${mensagem(e)}`); });
    renovar();
    const timer = setInterval(renovar, 4 * 60000);
    return () => { ativo = false; clearInterval(timer); };
  }, [chaveTrava]);
  useEffect(() => () => liberar(), []);

  const entradas = useMemo(() => Object.fromEntries(setores.map(s => [s.id, pontoEntrada(modulosAtivos(s).map(m => geometriaModulo(s, m.rua, m.modulo)))])), [setores]);
  const navegadores = useMemo(() => {
    const mapa = new Map<string, ReturnType<typeof criarNavegador>>();
    if (dados) for (const [setorId, obstaculos] of Object.entries(dados.obstaculos)) if (obstaculos.length)
      mapa.set(setorId, criarNavegador(obstaculos, [...(entradas[setorId] ? [entradas[setorId]!] : []), ...dados.estoque.filter(e => e.setorId === setorId), ...dados.vagas.filter(v => v.setorId === setorId)]));
    return mapa;
  }, [dados, entradas]);
  /** The walk between two places of a sector, around racks and slots; a straight line when the plan has no obstacles. */
  const andar = (setorId: string, de: Ponto | undefined, ate: Ponto): Ponto[] => {
    const nav = navegadores.get(setorId);
    if (!de) return [];
    try { return nav ? nav.caminho(nav.acesso(de), nav.acesso(ate)) : [de, ate]; } catch { return [de, ate]; }
  };
  const partida = (setorId: string) => posicao?.setorId === setorId ? posicao : entradas[setorId];

  async function confirmar(alvo: ParadaPicking) {
    if (!plano) return;
    const linhas = alvo.linhas.filter(l => plano.vagas[l.pedidoId]);
    const destinos = new Map<string, string>();
    let feitas = 0;
    setSalvando(true);
    try {
      for (const l of linhas) {
        const { data, error } = await supabase.rpc("estoque_confirmar_coleta", { p_orcamento: l.pedidoId, p_produto: l.produtoId, p_origem: alvo.localizacaoId, p_quantidade: l.quantidade, p_vaga: plano.vagas[l.pedidoId] ?? undefined });
        if (error) throw error;
        feitas++;
        const vagaId = (data as { vaga_id?: string } | null)?.vaga_id;
        if (vagaId) destinos.set(l.pedidoId, vagaId);
      }
    } catch (e) {
      toast.error(`${feitas} de ${linhas.length} itens registrados. ${mensagem(e)}`);
    } finally {
      setSalvando(false);
      if (destinos.size) setEntrega({ setorId: alvo.setorId, de: { x: alvo.x, z: alvo.z }, origem: alvo.codigo, itens: [...destinos].map(([pedidoId, vagaId]) => ({ pedidoId, vagaId })) });
      setAtualId(""); recarregar();
    }
  }
  function pular() {
    const i = paradas.findIndex(p => p.localizacaoId === parada?.localizacaoId);
    setAtualId(paradas[(i + 1) % paradas.length]?.localizacaoId ?? "");
  }
  function coloquei() {
    const ultima = entrega && dados?.vagas.find(v => v.id === entrega.itens[entrega.itens.length - 1]?.vagaId);
    if (ultima) setPosicao({ setorId: ultima.setorId, x: ultima.x, z: ultima.z });
    setEntrega(null);
  }
  function recomecar() { setEscolhidos([]); setEscolhidas({}); setEntrega(null); setAtualId(""); setPosicao(null); irPara(1); setModo(null); }

  const visiveis = filtrarPedidos(abertos, filtro);
  const semVaga = plano ? ativos.filter(id => !plano.vagas[id]) : [];
  const comOutros = dados ? dados.pedidos.flatMap(p => p.itens.filter(i => deOutros.has(chaveItem(p.id, i.produtoId))).map(i => ({ pedidoId: p.id, nome: i.nome, quem: deOutros.get(chaveItem(p.id, i.produtoId))! }))) : [];

  return <div className="mx-auto w-full max-w-5xl space-y-4" data-testid="separar-pedidos">
    <ol className="grid grid-cols-4 gap-1" aria-label="Etapas da separação">{ETAPAS.map((nome, i) => { const n = i + 1, feita = n < etapa, atual = n === etapa; return <li key={nome} aria-current={atual ? "step" : undefined} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center ${atual ? "bg-primary text-primary-foreground" : feita ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-background/90 text-sm font-bold text-foreground">{feita ? <Check className="h-4 w-4" /> : n}</span>
      <span className="w-full break-words text-xs font-semibold leading-tight">{nome}</span>
    </li>; })}</ol>
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}

    {etapa === 1 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <h2 id="titulo-etapa" className="text-xl font-bold">Etapa 1 · Como você vai separar?</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={() => escolherModo("um")} className="flex min-h-36 flex-col items-start gap-2 rounded-xl border-2 border-border bg-card p-5 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none">
          <Package className="h-10 w-10 text-primary" /><span className="text-lg font-bold">Um pedido</span><span className="text-sm text-muted-foreground">Separo um pedido de cada vez, do começo ao fim.</span>
        </button>
        <button type="button" onClick={() => escolherModo("varios")} className="flex min-h-36 flex-col items-start gap-2 rounded-xl border-2 border-border bg-card p-5 text-left hover:border-primary focus-visible:border-primary focus-visible:outline-none">
          <Layers className="h-10 w-10 text-primary" /><span className="text-lg font-bold">Vários pedidos ao mesmo tempo</span><span className="text-sm text-muted-foreground">Pego os itens de vários pedidos no mesmo caminho. O sistema mostra de qual pedido é cada item.</span>
        </button>
      </div>
    </section>}

    {etapa === 2 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <h2 id="titulo-etapa" className="text-xl font-bold">Etapa 2 · {modo === "um" ? "Escolha o pedido" : "Escolha os pedidos"}</h2>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <div><Label htmlFor="filtro-cliente">Cliente ou número do pedido</Label><Input id="filtro-cliente" className="h-12 text-base" placeholder="Digite o nome do cliente" value={filtro.texto} onChange={e => filtrar("q", e.target.value)} /></div>
        <div><Label htmlFor="filtro-de">Pedidos a partir de</Label><Input id="filtro-de" type="date" className="h-12 text-base" value={filtro.de} max={filtro.ate || undefined} onChange={e => filtrar("de", e.target.value)} /></div>
        <div><Label htmlFor="filtro-ate">Até o dia</Label><Input id="filtro-ate" type="date" className="h-12 text-base" value={filtro.ate} min={filtro.de || undefined} onChange={e => filtrar("ate", e.target.value)} /></div>
      </div>
      {!opcoes && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Buscando pedidos...</p>}
      {opcoes && !abertos.length && !erro && <p className="rounded-lg bg-muted p-4 text-muted-foreground">Não há pedido liberado para separar agora.</p>}
      {opcoes && !!abertos.length && !visiveis.length && <p className="rounded-lg bg-muted p-4 text-muted-foreground">Nenhum pedido com esse cliente ou nessas datas. Mude a busca.</p>}
      <ul className="space-y-2">{visiveis.slice(0, 60).map(p => { const marcado = escolhidos.includes(p.id); return <li key={p.id}>
        <label className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${marcado ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
          <Checkbox className="h-6 w-6" checked={marcado} onCheckedChange={() => alternar(p.id)} aria-label={`Separar o pedido ${numeroPedido(p.id)} de ${p.cliente}`} />
          <span className="min-w-0 flex-1"><span className="block break-words text-base font-semibold">{p.cliente}</span>
            <span className="block text-sm text-muted-foreground">Pedido {numeroPedido(p.id)} · {new Date(p.created_at).toLocaleDateString("pt-BR")} · {rotuloEstagio(p.etapa)}{separacaoDe(p.id) ? " · já começou a ser separado" : ""}</span></span>
          {marcado && modo === "varios" && <span className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-base font-bold text-primary-foreground">{letra(p.id)}</span>}
        </label>
      </li>; })}</ul>
      {visiveis.length > 60 && <p className="text-sm text-muted-foreground">Mostrando os 60 primeiros. Use a busca para achar os demais.</p>}
      <p className="text-sm text-muted-foreground" aria-live="polite">{escolhidos.length ? `${escolhidos.length} ${escolhidos.length === 1 ? "pedido escolhido" : "pedidos escolhidos"}` : modo === "um" ? "Toque no pedido que vai separar." : "Toque nos pedidos que vai separar juntos."}</p>
      <div className="sticky bottom-0 flex gap-2 bg-background py-3">
        <Button type="button" variant="outline" className="h-14 flex-1 text-base" onClick={() => irPara(1)}><ArrowLeft className="mr-2 h-5 w-5" />Voltar</Button>
        <Button type="button" className="h-14 flex-[2] text-base" disabled={!escolhidos.length || salvando} onClick={() => void confirmarPedidos()}>{salvando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}Continuar{escolhidos.length ? ` (${escolhidos.length})` : ""}<ArrowRight className="ml-2 h-5 w-5" /></Button>
      </div>
    </section>}

    {etapa === 3 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <h2 id="titulo-etapa" className="text-xl font-bold">Etapa 3 · Onde colocar o pedido separado</h2>
      <p className="text-muted-foreground">O sistema já escolheu a vaga livre mais perto. Se preferir outra, troque.</p>
      {(carregando || !plano || !dados) && !erro && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Montando o caminho...</p>}
      {plano && dados && !carregando && <>
        <ul className="space-y-2">{ativos.map(id => { const v = vagaDe(id), reservada = !!separacaoDe(id);
          const outras = new Set(ativos.filter(x => x !== id).map(x => plano.vagas[x])), livres = vagasPorProximidade(dados.vagas, proximas[id] ?? []).filter(o => !outras.has(o.id));
          return <li key={id} className="rounded-xl border-2 border-border bg-card p-3">
            <p className="flex items-center gap-2"><span className="rounded-lg bg-primary px-2.5 py-1 text-base font-bold text-primary-foreground">{letra(id)}</span><span className="min-w-0 break-words text-base font-semibold">{cliente(id)}</span></p>
            <p className="text-sm text-muted-foreground">Pedido {numeroPedido(id)}</p>
            {!v ? <p role="alert" className="mt-2 flex gap-2 font-medium text-destructive"><TriangleAlert className="h-5 w-5 shrink-0" />Sem vaga livre para este pedido.</p>
              : reservada ? <p className="mt-2 flex items-center gap-2 text-lg font-bold text-success"><MapPin className="h-5 w-5" />Vaga {curto(v.codigo)} · {v.setor}<span className="text-sm font-normal text-muted-foreground">(já tem material deste pedido)</span></p>
              : <div className="mt-2"><Label>Vaga de separação</Label>
                <Select value={v.id} onValueChange={valor => setEscolhidas(a => ({ ...a, [id]: valor }))}>
                  <SelectTrigger className="h-14 text-lg font-bold" aria-label={`Vaga de separação do pedido de ${cliente(id)}`}><SelectValue>Vaga {curto(v.codigo)} · {v.setor}</SelectValue></SelectTrigger>
                  <SelectContent>{livres.map((o, n) => <SelectItem key={o.id} value={o.id} className="py-3 text-base">Vaga {curto(o.codigo)} · {o.setor}{n === 0 ? " · mais perto (sugerida)" : ""}</SelectItem>)}</SelectContent>
                </Select></div>}
          </li>; })}</ul>
        {semVaga.length > 0 && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{dados.vagas.length ? "Todas as vagas de separação estão ocupadas. Peça para liberar uma vaga." : "Nenhuma vaga de separação foi marcada no galpão. Avise o responsável pelo estoque."}</p>}
        {plano.faltas.length > 0 && <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"><p className="font-semibold">Falta material nos endereços</p>
          {plano.faltas.map(f => { const p = produto(f.pedidoId, f.produtoId); return <p key={`${f.pedidoId}${f.produtoId}`} className="break-words">Pedido {letra(f.pedidoId)} · {p?.nome}: faltam {numero(f.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</p>; })}</div>}
        <p className="rounded-lg bg-primary/10 p-3 text-base font-semibold text-primary">{paradas.length} {paradas.length === 1 ? "parada" : "paradas"} · cerca de {Math.round(plano.distancia).toLocaleString("pt-BR")} metros de caminhada</p>
      </>}
      <div className="sticky bottom-0 flex gap-2 bg-background py-3">
        <Button type="button" variant="outline" className="h-14 flex-1 text-base" onClick={() => irPara(2)}><ArrowLeft className="mr-2 h-5 w-5" />Voltar</Button>
        <Button type="button" className="h-14 flex-[2] text-base" disabled={!plano || carregando || salvando || !paradas.length || semVaga.length === ativos.length} onClick={() => void confirmarVagas()}>{salvando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}Começar a separar<ArrowRight className="ml-2 h-5 w-5" /></Button>
      </div>
    </section>}

    {etapa === 4 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-etapa" className="text-xl font-bold">Etapa 4 · {entrega ? "Leve para a vaga" : parada ? `Parada ${paradas.indexOf(parada) + 1} de ${paradas.length}` : "Separação"}</h2>
        <label className="flex items-center gap-2 text-sm"><Switch checked={animar} onCheckedChange={setAnimar} aria-label="Mostrar o caminho com animação" />Animação</label>
      </div>

      {entrega && (() => {
        const destinos = entrega.itens.map(i => ({ ...i, vaga: dados?.vagas.find(v => v.id === i.vagaId), codigo: codigosVaga.current.get(i.vagaId) ?? "vaga" }));
        const noSetor = destinos.filter(d => d.vaga?.setorId === entrega.setorId);
        const marcas: MarcaMapa[] = [{ ...entrega.de, rotulo: "Você", tipo: "voce" }, ...noSetor.map((d, n) => ({ x: d.vaga!.x, z: d.vaga!.z, rotulo: `${letra(d.pedidoId)} · ${d.codigo}`, tipo: (n === 0 ? "destino" : "vaga") as MarcaMapa["tipo"] }))];
        return <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-base text-muted-foreground">Você pegou o material em {entrega.origem}. Agora coloque cada pedido na sua vaga:</p>
            <ul className="space-y-2">{destinos.map(d => <li key={d.pedidoId} className="flex items-center gap-3 rounded-xl border-2 border-success/50 bg-success/10 p-4">
              <span className="rounded-lg bg-primary px-3 py-1.5 text-xl font-bold text-primary-foreground">{letra(d.pedidoId)}</span>
              <span className="min-w-0 flex-1"><span className="block text-2xl font-bold text-success">Vaga {d.codigo}</span><span className="block break-words text-sm text-muted-foreground">{cliente(d.pedidoId)} · pedido {numeroPedido(d.pedidoId)}{d.vaga && d.vaga.setorId !== entrega.setorId ? ` · setor ${d.vaga.setor}` : ""}</span></span>
            </li>)}</ul>
            <Button type="button" className="h-16 w-full text-lg" onClick={coloquei}><Check className="mr-2 h-6 w-6" />Coloquei na vaga</Button>
          </div>
          {dados && <MapaSeparacao obstaculos={dados.obstaculos[entrega.setorId] ?? []} trecho={noSetor[0] ? andar(entrega.setorId, entrega.de, noSetor[0].vaga!) : []} marcas={marcas} animar={animar} descricao={`Caminho de ${entrega.origem} até a vaga ${destinos[0]?.codigo ?? ""}`} />}
        </div>;
      })()}

      {!entrega && (carregando || (!plano && ativos.length > 0)) && !erro && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Preparando a próxima parada...</p>}

      {!entrega && parada && plano && dados && !carregando && (() => {
        const de = partida(parada.setorId), partes = partesEndereco(parada.codigo);
        const vagasDaParada = [...new Set(parada.linhas.map(l => l.pedidoId))].map(id => ({ id, vaga: vagaDe(id) })).filter(v => v.vaga && v.vaga.setorId === parada.setorId);
        const marcas: MarcaMapa[] = [...(de ? [{ ...de, rotulo: "Você", tipo: "voce" as const }] : []), { x: parada.x, z: parada.z, rotulo: partes ? `M${partes[2].valor} N${partes[3].valor}` : curto(parada.codigo), tipo: "destino" },
          ...vagasDaParada.map(v => ({ x: v.vaga!.x, z: v.vaga!.z, rotulo: `${letra(v.id)} · ${curto(v.vaga!.codigo)}`, tipo: "vaga" as const }))];
        const coletaveis = parada.linhas.filter(l => plano.vagas[l.pedidoId]);
        return <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="rounded-xl border-2 border-primary bg-primary/10 p-4">
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">Vá até</p>
              <p className="break-words text-3xl font-black tracking-tight" data-testid="endereco-parada">{parada.codigo}</p>
              {partes && <p className="mt-2 flex flex-wrap gap-1.5">{partes.map(p => <span key={p.rotulo} className="rounded-lg bg-background px-2.5 py-1 text-sm"><span className="text-muted-foreground">{p.rotulo} </span><strong>{p.valor}</strong></span>)}</p>}
              <p className="mt-1 text-sm text-muted-foreground">Setor {parada.setor}</p>
            </div>
            <p className="text-base font-semibold">Pegue aqui:</p>
            <ul className="space-y-2">{parada.linhas.map(l => { const p = produto(l.pedidoId, l.produtoId), v = vagaDe(l.pedidoId); return <li key={`${l.pedidoId}${l.produtoId}`} className="rounded-xl border-2 border-border bg-card p-3">
              <p className="flex items-start gap-3"><span className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xl font-bold text-primary-foreground" title={`Pedido ${numeroPedido(l.pedidoId)}`}>{letra(l.pedidoId)}</span>
                <span className="min-w-0 flex-1"><span className="block text-2xl font-bold">{numero(l.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</span><span className="block break-words text-base">{p?.nome}</span>{p?.codigo && <span className="block text-sm text-muted-foreground">Código {p.codigo}</span>}</span></p>
              <p className="mt-2 break-words text-sm text-muted-foreground">Pedido {numeroPedido(l.pedidoId)} · {cliente(l.pedidoId)}</p>
              <p className={`text-base font-semibold ${v ? "text-success" : "text-destructive"}`}>{v ? `Depois coloque na vaga ${curto(v.codigo)}` : "Sem vaga livre: este item fica para depois"}</p>
            </li>; })}</ul>
            {comOutros.length > 0 && <p className="flex gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground"><Users className="h-5 w-5 shrink-0" /><span>{comOutros.length === 1 ? "1 item está" : `${comOutros.length} itens estão`} sendo pego por {[...new Set(comOutros.map(c => c.quem))].join(", ")} e não aparece no seu caminho.</span></p>}
            <Button type="button" className="h-16 w-full text-lg" disabled={salvando || !coletaveis.length || travaPronta !== chaveTrava} onClick={() => void confirmar(parada)}>{salvando || travaPronta !== chaveTrava ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : <Check className="mr-2 h-6 w-6" />}Peguei tudo desta parada</Button>
            {paradas.length > 1 && <Button type="button" variant="outline" className="h-12 w-full text-base" disabled={salvando} onClick={pular}><SkipForward className="mr-2 h-5 w-5" />Pular esta parada por enquanto</Button>}
          </div>
          <MapaSeparacao obstaculos={dados.obstaculos[parada.setorId] ?? []} trecho={andar(parada.setorId, de, parada)} marcas={marcas} animar={animar} descricao={`Caminho até o endereço ${parada.codigo} no setor ${parada.setor}`} />
        </div>;
      })()}

      {!entrega && !parada && !carregando && (!ativos.length || !!plano) && <div className="space-y-3" data-testid="separacao-fim">
        <p className="flex items-center gap-2 text-xl font-bold text-success"><CircleCheck className="h-7 w-7" />Não há mais nada para pegar agora</p>
        <ul className="space-y-2">{escolhidos.map(id => { const pronto = concluidos.has(id), s = separacoes.find(x => x.orcamento_id === id), vaga = s?.vaga_id ? codigosVaga.current.get(s.vaga_id) : undefined;
          const faltas = plano?.faltas.filter(f => f.pedidoId === id) ?? [], outros = comOutros.filter(c => c.pedidoId === id);
          return <li key={id} className={`rounded-xl border-2 p-3 ${pronto ? "border-success/50 bg-success/10" : "border-border bg-card"}`}>
            <p className="break-words text-base font-semibold">{letra(id)} · {cliente(id)} · pedido {numeroPedido(id)}</p>
            <p className={`text-base ${pronto ? "font-bold text-success" : "text-muted-foreground"}`}>{pronto ? `Pedido completo${vaga ? ` na vaga ${vaga}` : ""}` : outros.length ? `Itens restantes estão com ${[...new Set(outros.map(o => o.quem))].join(", ")}` : faltas.length ? "Falta material no estoque para completar" : vaga ? `Parte do pedido está na vaga ${vaga}` : "Nada foi separado"}</p>
            {!pronto && faltas.map(f => { const p = produto(f.pedidoId, f.produtoId); return <p key={f.produtoId} className="break-words text-sm text-destructive">{p?.nome}: faltam {numero(f.quantidade)}{p?.unidade ? ` ${p.unidade}` : ""}</p>; })}
          </li>; })}</ul>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" className="h-14 flex-1 text-base" onClick={recomecar}>Separar outros pedidos</Button>
          <Button type="button" variant="outline" className="h-14 flex-1 text-base" onClick={onInicio}>Voltar ao início</Button>
        </div>
      </div>}
    </section>}
  </div>;
}

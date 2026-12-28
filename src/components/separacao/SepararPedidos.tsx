import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Box, CalendarDays, Check, CircleCheck, CirclePause, Layers, LayoutGrid, List, ListChecks, Loader2, MapPin, Minus, Package, PackageOpen, PencilLine, Plus, Route, ScanLine, Search, SkipForward, TrendingDown, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BotaoCancelarPreparacao } from '@/components/estoque/CancelarSeparacao';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { chaveEndereco, usePickingPedidos } from "@/hooks/usePickingPedidos";
import { useTravasSeparacao } from "@/hooks/useTravasSeparacao";
import { geometriaModulo, modulosAtivos, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { avaliarColeta, unidadePorMedida } from "@/lib/estoque/ajusteSeparacao";
import { leituraConfere, produtosLidos } from "@/lib/estoque/leituraProduto";
import { chaveVaga, coletasPorPedido, letraPedido, necessidades, paresDeVaga, pontoEntrada, vagasPorProximidade, type LinhaColeta, type ParadaPicking, type Ponto } from "@/lib/estoque/picking";
import { criarNavegador } from "@/lib/estoque/rotaPicking";
import { chaveItem, filtrarPedidos, partesEndereco } from "@/lib/estoque/travasSeparacao";
import { rotuloEstagio } from "@/lib/orcamento/estagiosPedido";
import { Mapa3DSeparacao, MapaSeparacaoConteudo } from "./Mapa3DSeparacao";
import { CodigoBarras, FotoProduto, LeitorCodigo, PainelEstacao, Segmentos, SeloEstado, SeloLido, useTelaLarga } from "./PainelEstacao";
import { FaturarParcialDialog } from "./FaturarParcialDialog";
import { descreverProgresso, dividirPedido } from "@/lib/estoque/separacaoParcial";
import { SituacaoPreparacaoCarga } from "./SituacaoPreparacaoCarga";
import { pedidoNosDepositos } from '@/lib/estoque/depositosPicking';
import { itensParaOffline, pedidosAguardandoBaixa } from '@/lib/estoque/offlineSeparacao';
import { prepararPaginaOffline } from '@/lib/estoque/offlineApp';
import { useSeparacaoOffline } from '@/hooks/useSeparacaoOffline';
import { ColetaOffline } from './ColetaOffline';
import { AvisoProducao } from './AvisoProducao';
import { aguardaProducao, analisarSituacaoSeparacao, AVISO_AGUARDA_PRODUCAO, chaveSituacaoSeparacao } from '@/lib/estoque/situacaoSeparacao';
import { CLASSE_SITUACAO, SituacaoSeparacao } from './SituacaoSeparacao';

interface Props { estabelecimentoId: string; usuarioId: string; setores: SetorEstoque[]; onInicio: () => void }
type Modo = "um" | "varios";
interface Entrega { setorId: string; de: Ponto; origem: string; itens: { pedidoId: string; vagaId: string }[] }
interface AjusteFeito { pedidoId: string; nome: string; unidade: string | null; de: number; para: number }
const ETAPAS = ["Como separar", "Escolher pedido", "Onde colocar", "Separar"];
const CARTAO = "rounded-xl border border-border bg-card shadow-sm";
const ler = (texto: string) => texto.trim() === "" ? NaN : Number(texto.replace(/\./g, "").replace(",", "."));
const escrever = (valor: number) => String(Math.round(valor * 1000) / 1000).replace(".", ",");
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;
const curto = (codigo: string) => codigo.replace("CHÃO · ", "");
const mensagem = (e: unknown) => e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Tente novamente.";

/** Picking in four guided steps for an operator: how to pick, which orders, where to put them and one stop at a time with a map. */
export function SepararPedidos({ estabelecimentoId, usuarioId, setores, onInicio }: Props) {
  const offline = useSeparacaoOffline();
  const [verOffline, setVerOffline] = useState(false);
  const [parametros, setParametros] = useSearchParams();
  const [modo, setModo] = useState<Modo | null>(null);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [escolhidas, setEscolhidas] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [atualId, setAtualId] = useState("");
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const [posicao, setPosicao] = useState<(Ponto & { setorId: string }) | null>(null);
  const [travaPronta, setTravaPronta] = useState("");
  const [mapaAberto, setMapaAberto] = useState(false);
  const [mapaVaga, setMapaVaga] = useState<{ chave: string; setorId: string; livres: string[] } | null>(null);
  const codigosVaga = useRef(new Map<string, string>());
  /** What the operator typed for each line of the stop he is at; empty means the suggested quantity. */
  const [digitadas, setDigitadas] = useState<Record<string, string>>({});
  /** Lines the operator closes with less than the order asks. */
  const [fechados, setFechados] = useState<Record<string, boolean>>({});
  /** Addresses he took less from than suggested: the rest is looked for elsewhere. */
  const [evitar, setEvitar] = useState<Set<string>>(new Set());
  const [ajustes, setAjustes] = useState<AjusteFeito[]>([]);
  /** Products (stop + product) whose code the operator already read at the stop he is at. */
  const [lidos, setLidos] = useState<Set<string>>(new Set());
  const [lendo, setLendo] = useState(false);
  /** The comparison between picking the orders together and one at a time is open. */
  const [comparar, setComparar] = useState(false);
  const telaLarga = useTelaLarga();
  /** The operator stopped on purpose: what is picked stays in the slot and the order can be resumed later. */
  const [pausado, setPausado] = useState(false);
  const [parcial, setParcial] = useState<string | null>(null);
  /** Orders released for invoicing with only what was picked → their balance order. */
  const [parciais, setParciais] = useState<Record<string, string>>({});
  const limparLeitura = () => setLidos(new Set());

  const { travados, deOutros, travar, liberar } = useTravasSeparacao(estabelecimentoId, usuarioId);
  const depositos = useMemo(() => (parametros.get('depositos') ?? '').split(',').filter(Boolean), [parametros]);
  const { opcoes, separacoes, reservas, concluidos, abertos, ativos, dados, plano, carregando, erro, recarregar, itensDepositos = [], carregandoDepositos = false, erroDepositos = false, externos = [] } = usePickingPedidos({ estabelecimentoId, setores, escolhidos, escolhidas, travados, evitar, depositos });
  const trocarDepositos = (ids: string[]) => {
    setEscolhidos([]); setEscolhidas({}); setEntrega(null); setAtualId(''); setEvitar(new Set());
    setParametros(p => { const novo = new URLSearchParams(p); if (ids.length) novo.set('depositos', ids.join(',')); else novo.delete('depositos'); novo.set('etapa', '2'); return novo; }, { replace: true });
  };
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
  /** The order's picking slot in a sector: material never crosses sectors. */
  const vagaDe = (pedidoId: string, setorId: string) => dados?.vagas.find(v => v.id === plano?.vagas[chaveVaga(pedidoId, setorId)]);
  /** Every order × sector that needs a picking slot. */
  const pares = useMemo(() => paresDeVaga(plano?.paradas ?? []), [plano]);
  const vagasDoSetor = (setorId: string) => dados?.vagas.filter(v => v.setorId === setorId) ?? [];
  const separacaoDe = (pedidoId: string) => separacoes.find(s => s.orcamento_id === pedidoId && s.status === "em_separacao");
  const proximas = useMemo(() => coletasPorPedido(plano?.paradas ?? []), [plano]);
  const visualizacao = parametros.get('visual') === 'lista' ? 'lista' : 'cards';
  const mudarVisualizacao = (valor: 'cards' | 'lista') => setParametros(p => { const novo = new URLSearchParams(p); if (valor === 'lista') novo.set('visual', 'lista'); else novo.delete('visual'); return novo; }, { replace: true });
  const situacoes = useMemo(() => dados ? analisarSituacaoSeparacao({
    pedidos: dados.pedidos, coletas: dados.coletas, estoque: dados.estoque, producao: dados.producao, compras: dados.compras,
    criados: Object.fromEntries((opcoes ?? []).map(o => [o.id, o.created_at])), depositos,
  }) : new Map(), [dados, opcoes, depositos]);
  const situacaoDe = (pedidoId: string, produtoId: string) => situacoes.get(chaveSituacaoSeparacao(pedidoId, produtoId));
  const classeLista = visualizacao === 'cards' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-2';

  async function registrar(etapaFeita: "pedido_escolhido" | "vaga_definida" | "pausa", linhas: { pedidoId: string; detalhes: Record<string, unknown> }[]) {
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
    const novas = pares.filter(p => !reservas[chaveVaga(p.pedidoId, p.setorId)] && plano.vagas[chaveVaga(p.pedidoId, p.setorId)]).map(p => {
      const k = chaveVaga(p.pedidoId, p.setorId), v = vagaDe(p.pedidoId, p.setorId)!, sugerida = vagasPorProximidade(vagasDoSetor(p.setorId), proximas[k] ?? [])[0]?.id === v.id || !escolhidas[k];
      return { pedidoId: p.pedidoId, detalhes: { vaga_id: v.id, codigo: curto(v.codigo), setor: v.setor, sugerida } };
    });
    if (await registrar("vaga_definida", novas)) { setAtualId(""); setPosicao(null); setPausado(false); irPara(4); }
  }

  const paradas = plano?.paradas ?? [];
  const parada = paradas.find(p => p.localizacaoId === atualId) ?? paradas[0];
  const coletando = etapa === 4 && !entrega && !!parada && !pausado;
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

  // What each order still needs, what it asks and what each address holds, to judge a typed quantity.
  const pendentes = useMemo(() => dados ? necessidades(dados.pedidos, dados.coletas) : [], [dados]);
  const faltaDe = (pedidoId: string, produtoId: string) => pendentes.find(f => f.pedidoId === pedidoId && f.produtoId === produtoId)?.quantidade ?? 0;
  const pedidaDe = (pedidoId: string, produtoId: string) => dados?.pedidos.find(p => p.id === pedidoId)?.itens.filter(i => i.produtoId === produtoId).reduce((s, i) => s + i.quantidade, 0) ?? 0;
  const itemExterno = (pedidoId: string, produtoId: string) => externos.some(f => f.pedidoId === pedidoId && f.produtoId === produtoId);
  /** In-house item not yet available to pick: the order waits for it and nothing closes it with less. */
  const emProducao = (pedidoId: string, produtoId: string) => aguardaProducao(situacaoDe(pedidoId, produtoId), produto(pedidoId, produtoId)?.produzido);
  const podeFechar = (pedidoId: string, produtoId: string) => !itemExterno(pedidoId, produtoId) && !emProducao(pedidoId, produtoId);
  const noEndereco = (localizacaoId: string, produtoId: string) => dados?.estoque.filter(e => e.localizacaoId === localizacaoId && e.produtoId === produtoId).reduce((s, e) => s + e.quantidade, 0) ?? 0;
  const chaveLinha = (paradaId: string, l: LinhaColeta) => `${paradaId}|${chaveItem(l.pedidoId, l.produtoId)}`;
  const com = (valor: number, unidade?: string | null) => `${numero(valor)}${unidade ? ` ${unidade}` : ""}`;
  function avaliar(alvo: ParadaPicking, l: LinhaColeta) {
    const k = chaveLinha(alvo.localizacaoId, l), texto = digitadas[k];
    const digitada = texto === undefined ? l.quantidade : ler(texto);
    const pedida = pedidaDe(l.pedidoId, l.produtoId), falta = faltaDe(l.pedidoId, l.produtoId), ha = noEndereco(alvo.localizacaoId, l.produtoId);
    return { k, digitada, pedida, falta, ha, ...avaliarColeta({ pedida, falta, noEndereco: ha, digitada, unidade: produto(l.pedidoId, l.produtoId)?.unidade, fechar: !!fechados[k] && podeFechar(l.pedidoId, l.produtoId) }) };
  }
  async function confirmar(alvo: ParadaPicking, item: LinhaColeta) {
    if (offline.preparacao?.pendentes.length) { setVerOffline(true); return; }
    if (!plano) return;
    const linhas = alvo.linhas.filter(l => l === item && plano.vagas[chaveVaga(l.pedidoId, alvo.setorId)]).map(l => ({ l, a: avaliar(alvo, l) }));
    if (salvando || travaPronta !== chaveTrava || !linhas.length || linhas.some(x => x.a.erro || (produto(x.l.pedidoId, x.l.produtoId)?.exigeLeitura && x.a.situacao !== "nada" && !lidos.has(chaveLido(alvo.localizacaoId, x.l.produtoId))))) return;
    const destinos = new Map<string, string>(), novos: AjusteFeito[] = [], deixados: string[] = [];
    const pegas = linhas.filter(x => x.a.situacao !== "nada");
    let feitas = 0, falhou = false;
    setSalvando(true);
    try {
      if (offline.preparacao) await offline.salvar({ ...offline.preparacao, itens: [] });
      for (const { l, a } of linhas) {
        if (a.situacao !== "nada") {
          const { data, error } = await supabase.rpc("estoque_confirmar_coleta", { p_orcamento: l.pedidoId, p_produto: l.produtoId, p_origem: alvo.localizacaoId, p_quantidade: a.digitada, p_vaga: plano.vagas[chaveVaga(l.pedidoId, alvo.setorId)] ?? undefined, p_fechar: a.situacao === "menos" && !!fechados[a.k] && podeFechar(l.pedidoId, l.produtoId) } as any);
          if (error) throw error;
          feitas++;
          const r = data as { vaga_id?: string; ajustado?: boolean; de?: number; para?: number } | null;
          if (r?.vaga_id) destinos.set(l.pedidoId, r.vaga_id);
          const p = produto(l.pedidoId, l.produtoId);
          if (r?.ajustado) novos.push({ pedidoId: l.pedidoId, nome: p?.nome ?? "Item", unidade: p?.unidade ?? null, de: Number(r.de), para: Number(r.para) });
        }
        // Took less than suggested here: the rest of this product is looked for at another address.
        if (a.digitada < l.quantidade - 1e-6) deixados.push(chaveEndereco(alvo.localizacaoId, l.produtoId));
      }
    } catch (e) {
      falhou = true;
      toast.error(`${feitas} de ${pegas.length} itens registrados. ${mensagem(e)}`);
    } finally {
      setSalvando(false);
      if (novos.length) { setAjustes(a => [...a, ...novos]); novos.forEach(n => toast.info(`Pedido ajustado: ${n.nome} de ${com(n.de, n.unidade)} para ${com(n.para, n.unidade)}`)); }
      if (deixados.length) setEvitar(a => new Set([...a, ...deixados]));
      if (destinos.size) setEntrega({ setorId: alvo.setorId, de: { x: alvo.x, z: alvo.z }, origem: alvo.codigo, itens: [...destinos].map(([pedidoId, vagaId]) => ({ pedidoId, vagaId })) });
      if (!falhou) {
        setDigitadas(d => { const novo = { ...d }; linhas.forEach(x => delete novo[x.a.k]); return novo; });
        setFechados(d => { const novo = { ...d }; linhas.forEach(x => delete novo[x.a.k]); return novo; });
        limparLeitura(); setAtualId(alvo.localizacaoId);
      }
      recarregar();
    }
  }
  /** Closes an item with what was already picked: the order follows the picked quantity. */
  async function fecharItem(pedidoId: string, produtoId: string) {
    setSalvando(true);
    const { data, error } = await supabase.rpc("estoque_fechar_item_separacao" as any, { p_orcamento: pedidoId, p_produto: produtoId } as any);
    setSalvando(false);
    if (error) { toast.error(`Não foi possível fechar o item. ${mensagem(error)}`); return; }
    const r = data as { de?: number; para?: number } | null, p = produto(pedidoId, produtoId);
    if (r && Number(r.de) !== Number(r.para)) setAjustes(a => [...a, { pedidoId, nome: p?.nome ?? "Item", unidade: p?.unidade ?? null, de: Number(r.de), para: Number(r.para) }]);
    recarregar();
  }
  /** Products of the stop, once each even when several orders ask it; `exige` marks the ones that may only be picked after their code is read. */
  const produtosDaParada = (alvo: ParadaPicking) => {
    const mapa = new Map<string, { id: string; nome: string; codigo: string | null; codigos: string[]; pedidos: string[]; exige: boolean; foto?: string | null; quantidade: number; unidade: string | null }>();
    for (const l of alvo.linhas) { const p = produto(l.pedidoId, l.produtoId); if (!p || !plano?.vagas[chaveVaga(l.pedidoId, alvo.setorId)]) continue;
      const atual = mapa.get(l.produtoId); if (atual) { atual.pedidos.push(l.pedidoId); atual.quantidade += l.quantidade; } else mapa.set(l.produtoId, { id: l.produtoId, nome: p.nome, codigo: p.codigo, codigos: p.codigos ?? [], pedidos: [l.pedidoId], exige: !!p.exigeLeitura, foto: p.foto, quantidade: l.quantidade, unidade: p.unidade }); }
    return [...mapa.values()];
  };
  const chaveLido = (paradaId: string, produtoId: string) => `${paradaId}|${produtoId}`;
  /** A code read by a reader, the camera or typed: confers the product it belongs to, and records who read it when the product requires reading. Returns what is wrong with the code, if anything. */
  async function lerCodigo(alvo: ParadaPicking, texto: string): Promise<string | void> {
    if (lendo) return;
    const achados = produtosLidos(texto, produtosDaParada(alvo));
    if (!achados.length) {
      for (const outra of paradas) if (outra !== alvo) for (const l of outra.linhas) { const p = produto(l.pedidoId, l.produtoId);
        if (p && leituraConfere(texto, { id: p.produtoId, codigos: p.codigos ?? [] })) return `Item errado: este código é de ${p.nome}, que fica em ${outra.codigo}.`; }
      return "Item errado: este código não é de nenhum item desta parada.";
    }
    setLendo(true);
    try {
      for (const a of achados.filter(x => x.exige)) for (const pedidoId of a.pedidos) {
        const { error } = await supabase.rpc("estoque_registrar_leitura" as any, { p_orcamento: pedidoId, p_produto: a.id, p_codigo: texto.trim() } as any);
        if (error) throw error;
      }
      setLidos(atual => new Set([...atual, ...achados.map(a => chaveLido(alvo.localizacaoId, a.id))]));
      toast.success(`Código conferido: ${achados.map(a => a.nome).join(", ")}`);
    } catch (e) { return `Não foi possível registrar a leitura. ${mensagem(e)}`; }
    finally { setLendo(false); }
  }
  function irParaParada(id: string) { setDigitadas({}); setFechados({}); limparLeitura(); setAtualId(id); }
  function pular() {
    const i = paradas.findIndex(p => p.localizacaoId === parada?.localizacaoId);
    setDigitadas({}); setFechados({}); limparLeitura();
    setAtualId(paradas[(i + 1) % paradas.length]?.localizacaoId ?? "");
  }
  function coloquei() {
    const ultima = entrega && dados?.vagas.find(v => v.id === entrega.itens[entrega.itens.length - 1]?.vagaId);
    if (ultima) setPosicao({ setorId: ultima.setorId, x: ultima.x, z: ultima.z });
    setEntrega(null);
  }
  /** Stops now: the picked material stays in the slot and the stop's items are freed for other operators. */
  async function pausar() {
    const comMaterial = ativos.filter(id => separacaoDe(id));
    await registrar("pausa", comMaterial.map(pedidoId => ({ pedidoId, detalhes: { paradas_restantes: paradas.length } })));
    setDigitadas({}); setFechados({}); limparLeitura(); setPausado(true);
  }
  /** Stops still waiting, leaving out orders already released with what was picked. */
  const restam = paradas.some(p => p.linhas.some(l => !parciais[l.pedidoId]));
  const divisaoDe = (pedidoId: string) => { const p = dados?.pedidos.find(x => x.id === pedidoId); return p ? dividirPedido(p.itens, (dados?.coletas ?? []).filter(c => c.pedidoId === pedidoId)) : null; };
  function recomecar() { setPausado(false); setParciais({}); setEscolhidos([]); setEscolhidas({}); setEntrega(null); setAtualId(""); setPosicao(null); setDigitadas({}); setFechados({}); setEvitar(new Set()); setAjustes([]); limparLeitura(); irPara(1); setModo(null); }

  const visiveis = filtrarPedidos(abertos, filtro).filter(p => pedidoNosDepositos(p.id, depositos, itensDepositos));
  const semVaga = plano ? pares.filter(p => !plano.vagas[chaveVaga(p.pedidoId, p.setorId)]) : [];
  const comOutros = dados ? dados.pedidos.flatMap(p => p.itens.filter(i => deOutros.has(chaveItem(p.id, i.produtoId))).map(i => ({ pedidoId: p.id, nome: i.nome, quem: deOutros.get(chaveItem(p.id, i.produtoId))! }))) : [];
  const selo = (pedidoId: string, grande = false) => <span className={`shrink-0 rounded-md bg-primary font-semibold text-primary-foreground ${grande ? "px-2 py-0.5 text-sm" : "px-1.5 py-0.5 text-xs"}`} title={`Pedido ${numeroPedido(pedidoId)}`}>{letra(pedidoId)}</span>;
  const botaoMapa = <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setMapaAberto(true)}><Box className="mr-1.5 h-4 w-4" />Ver no mapa</Button>;
  const listaAjustes = (itens: AjusteFeito[]) => itens.length > 0 && <div className="rounded-lg border border-warning/40 bg-warning/10 p-3" data-testid="ajustes-separacao">
    <p className="flex items-center gap-2 text-sm font-semibold text-warning"><PencilLine className="h-4 w-4" />Quantidade alterada no pedido</p>
    <ul className="mt-1 space-y-0.5">{itens.map((a, i) => <li key={i} className="break-words text-sm">{letra(a.pedidoId)} · {a.nome}: pedido original <strong>{com(a.de, a.unidade)}</strong>, separado <strong>{com(a.para, a.unidade)}</strong></li>)}</ul>
  </div>;

  async function prepararOffline() {
    if (!dados || !plano || salvando) return;
    setSalvando(true);
    try {
      if (offline.preparacao?.pendentes.length) throw new Error('Sincronize as pendências antes de preparar novos pedidos.');
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw new Error('Entre no sistema para preparar a coleta.');
      const itens = itensParaOffline(dados, plano.paradas, plano.vagas);
      if (!itens.length) throw new Error('Nenhum item com vaga disponível para preparar.');
      const paginaPronta = await prepararPaginaOffline();
      await offline.salvar({ authId: data.user.id, estabelecimentoId, usuarioId, preparadaEm: new Date().toISOString(), pedidos: (opcoes ?? []).filter(p => escolhidos.includes(p.id)), itens, pendentes: [] });
      toast.success(paginaPronta ? 'Pedidos preparados para uso offline neste aparelho.' : 'Dados guardados. Reabrir sem internet funciona somente no aplicativo publicado.');
      setVerOffline(true);
    } catch (e) { toast.error(mensagem(e)); }
    finally { setSalvando(false); }
  }
  if (!offline.online || verOffline || (offline.preparacao && pedidosAguardandoBaixa(offline.preparacao).length > 0)) return <ColetaOffline estado={offline} onVoltar={() => { setVerOffline(false); recarregar(); }} />;
  return <div className={cn("mx-auto w-full space-y-4", etapa === 4 ? "max-w-6xl" : "max-w-5xl")} data-testid="separar-pedidos">
    {etapa === 4 && <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 text-xs"><Button size="sm" variant="outline" disabled={salvando || !plano || !offline.carregado} onClick={() => void prepararOffline()}>Preparar uso offline</Button><span className="text-muted-foreground">Guarda os pedidos escolhidos e as vagas para continuar sem internet.</span>{!!offline.preparacao?.pendentes.length && <Button size="sm" variant="outline" onClick={() => setVerOffline(true)}>Ver coletas pendentes</Button>}</div>}
    {etapa >= 2 && <details open={etapa < 4} className="min-w-0 rounded-xl border border-border bg-card px-3 py-2">
      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Depósitos da separação · {depositos.length ? setores.filter(s => depositos.includes(s.id)).map(s => s.nome).join(', ') : 'Todos os depósitos'}</summary>
      <fieldset className="mt-2 min-w-0">
      <legend className="px-1 text-sm font-semibold">Depósitos da separação</legend>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant={!depositos.length ? 'default' : 'outline'} onClick={() => trocarDepositos([])}>Todos os depósitos</Button>
        {setores.map(s => <label key={s.id} className={cn('flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs', depositos.includes(s.id) ? 'border-primary bg-primary/5' : 'border-border')}>
          <Checkbox aria-label={`Ver pedidos do depósito ${s.nome}`} checked={depositos.includes(s.id)} onCheckedChange={() => trocarDepositos(depositos.includes(s.id) ? depositos.filter(id => id !== s.id) : [...depositos, s.id])} />
          <span className="break-words">{s.nome}</span>
        </label>)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Escolha um ou mais depósitos. Alterar a seleção volta à escolha do pedido, sem desfazer as coletas já salvas.</p>
      {carregandoDepositos && <p className="mt-2 text-xs text-muted-foreground">Conferindo os depósitos dos pedidos...</p>}
      {erroDepositos && <p role="alert" className="mt-2 text-xs text-destructive">Não foi possível conferir os depósitos. Tente novamente antes de selecionar o pedido.</p>}
    </fieldset></details>}
    {etapa >= 3 && externos.length > 0 && <section aria-label="Itens de outros depósitos" className="rounded-xl border border-border bg-muted/40 p-3">
      <p className="text-sm font-semibold">Itens pendentes em outros depósitos</p>
      <p className="mt-1 text-xs text-muted-foreground">Estes itens não entram nesta coleta. O pedido só fica disponível para embalagem, paletização e carga depois da separação de todos os itens.</p>
      <ul className="mt-2 space-y-1 text-xs text-muted-foreground">{externos.map(f => {
        const p = produto(f.pedidoId, f.produtoId);
        const nomes = [...new Set(dados?.estoque.filter(e => e.produtoId === f.produtoId && !depositos.includes(e.setorId)).map(e => e.setor) ?? [])];
        return <li key={`${f.pedidoId}:${f.produtoId}`} className="break-words">Pedido {letra(f.pedidoId)} · {p?.nome} · {nomes.join(', ')} — fora da coleta atual</li>;
      })}</ul>
    </section>}
    {escolhidos.some(id => separacoes.some(s => s.orcamento_id === id)) && <div className="flex flex-wrap items-center gap-2">
      {escolhidos.filter(id => separacoes.some(s => s.orcamento_id === id) && !parciais[id]).map(id => <div key={id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-2">
        <span className="text-xs text-muted-foreground">Pedido {numeroPedido(id)}</span>
        <BotaoCancelarPreparacao pedidoId={id} cliente={cliente(id)} onFeito={() => { recomecar(); recarregar(); }} />
      </div>)}
    </div>}
    <ol className={cn("flex items-start rounded-xl border border-border/60 bg-muted/30 px-1 py-3", etapa === 4 && "border-0 bg-transparent py-1")} aria-label="Etapas da separação">{ETAPAS.map((nome, i) => { const n = i + 1, feita = n < etapa, atual = n === etapa; return <li key={nome} aria-current={atual ? "step" : undefined} className={cn("relative flex min-w-0 flex-1 items-center gap-1.5 px-1 text-center", etapa === 4 ? 'justify-center' : 'flex-col')}>
      {i > 0 && etapa !== 4 && <span aria-hidden className={`absolute right-1/2 top-[14px] h-0.5 w-full -translate-y-1/2 ${n <= etapa ? "bg-primary" : "bg-border"}`} />}
      <span className={cn("relative z-10 flex shrink-0 items-center justify-center rounded-full border font-bold", etapa === 4 ? 'h-5 w-5 text-xs' : 'h-7 w-7 text-sm', atual ? "border-primary bg-primary text-primary-foreground" : feita ? "border-primary bg-background text-primary" : "border-border bg-background text-muted-foreground")}>{feita ? <Check className="h-3.5 w-3.5" /> : n}</span>
      <span className={cn("break-words text-xs leading-tight", etapa !== 4 && 'w-full', atual ? "font-bold text-foreground" : feita ? "font-medium text-primary" : "text-muted-foreground")}>{nome}</span>
    </li>; })}</ol>
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}

    {etapa === 1 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <h2 id="titulo-etapa" className="text-base font-semibold">Como você vai separar?</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {([["um", Package, "Um pedido", "Separo um pedido de cada vez, do começo ao fim."], ["varios", Layers, "Vários pedidos ao mesmo tempo", "Pego os itens de vários pedidos no mesmo caminho. O sistema mostra de qual pedido é cada item."]] as const).map(([m, Icone, titulo, ajuda]) =>
          <button key={m} type="button" onClick={() => escolherModo(m)} className={cn("flex min-h-0 items-start gap-4 p-4 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:border-primary focus-visible:outline-none", CARTAO, "border")}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10"><Icone className="h-5 w-5 text-primary" /></span>
            <span className="min-w-0"><span className="block text-sm font-bold">{titulo}</span><span className="mt-1 block text-sm text-muted-foreground">{ajuda}</span></span>
          </button>)}
      </div>
    </section>}

    {etapa === 2 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <h2 id="titulo-etapa" className="text-base font-semibold">{modo === "um" ? "Escolha o pedido" : "Escolha os pedidos"}</h2>
      <div className={`grid grid-cols-2 gap-3 p-3 sm:grid-cols-[1fr_auto_auto] ${CARTAO}`}>
        <div className="col-span-2 sm:col-span-1"><Label htmlFor="filtro-cliente">Cliente ou número do pedido</Label>
          <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input id="filtro-cliente" className="h-9 pl-9 text-sm" placeholder="Digite o nome do cliente" value={filtro.texto} onChange={e => filtrar("q", e.target.value)} /></div></div>
        <div className="min-w-0"><Label htmlFor="filtro-de">Pedidos a partir de</Label><Input id="filtro-de" type="date" className="h-9 min-w-0 text-sm" value={filtro.de} max={filtro.ate || undefined} onChange={e => filtrar("de", e.target.value)} /></div>
        <div className="min-w-0"><Label htmlFor="filtro-ate">Até o dia</Label><Input id="filtro-ate" type="date" className="h-9 min-w-0 text-sm" value={filtro.ate} min={filtro.de || undefined} onChange={e => filtrar("ate", e.target.value)} /></div>
      </div>
      {!opcoes && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Buscando pedidos...</p>}
      {opcoes && !abertos.length && !erro && <p className="rounded-lg bg-muted p-3 text-muted-foreground">Não há pedido liberado para separar agora.</p>}
      {opcoes && !!abertos.length && !visiveis.length && !carregandoDepositos && !erroDepositos && <p className="rounded-lg bg-muted p-3 text-muted-foreground">Nenhum pedido com itens nos depósitos escolhidos ou com esses filtros. Mude a busca ou os depósitos.</p>}
      <ul className="grid gap-2 lg:grid-cols-2">{(!carregandoDepositos && !erroDepositos ? visiveis : []).slice(0, 60).map(p => { const marcado = escolhidos.includes(p.id); return <li key={p.id}>
        <label className={cn("flex min-h-0 cursor-pointer items-center gap-3 p-3", CARTAO, "border", marcado ? "border-primary bg-primary/10" : "hover:border-primary/50")}>
          <Checkbox className="h-4 w-4" checked={marcado} onCheckedChange={() => alternar(p.id)} aria-label={`Separar o pedido ${numeroPedido(p.id)} de ${p.cliente}`} />
          <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{p.cliente}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"><span>Pedido {numeroPedido(p.id)}</span><span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{new Date(p.created_at).toLocaleDateString("pt-BR")}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">{rotuloEstagio(p.etapa)}</span>{separacaoDe(p.id) && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">já começou a ser separado</span>}</span></span>
          {marcado && modo === "varios" && selo(p.id)}
        </label>
      </li>; })}</ul>
      {visiveis.length > 60 && <p className="text-sm text-muted-foreground">Mostrando os 60 primeiros. Use a busca para achar os demais.</p>}
      <p className="text-sm text-muted-foreground" aria-live="polite">{escolhidos.length ? `${escolhidos.length} ${escolhidos.length === 1 ? "pedido escolhido" : "pedidos escolhidos"}` : modo === "um" ? "Toque no pedido que vai separar." : "Toque nos pedidos que vai separar juntos."}</p>
      <div className="sticky bottom-0 z-10 flex gap-2 bg-background/95 py-3 backdrop-blur">
        <Button type="button" variant="outline" className="h-9 flex-1 text-sm" onClick={() => irPara(1)}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>
        <Button type="button" className="h-9 flex-[2] text-sm" disabled={!escolhidos.length || salvando} onClick={() => void confirmarPedidos()}>{salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Continuar{escolhidos.length ? ` (${escolhidos.length})` : ""}<ArrowRight className="ml-2 h-4 w-4" /></Button>
      </div>
    </section>}

    {etapa === 3 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <div><h2 id="titulo-etapa" className="text-base font-semibold">Onde colocar o pedido separado</h2>
        <p className="text-sm text-muted-foreground">O sistema já escolheu a vaga livre mais perto. Se preferir outra, troque. Pedido com itens em mais de um depósito ganha uma vaga em cada depósito.</p></div>
      {(carregando || !plano || !dados) && !erro && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Montando o caminho...</p>}
      {plano && dados && !carregando && <>
        <ul className="grid gap-2 lg:grid-cols-2">{pares.map(par => { const id = par.pedidoId, k = chaveVaga(id, par.setorId), v = vagaDe(id, par.setorId), reservada = !!reservas[k], nomeSetor = setores.find(x => x.id === par.setorId)?.nome ?? "";
          const outras = new Set(Object.entries(plano.vagas).filter(([chave]) => chave !== k).map(([, vaga]) => vaga)), livres = vagasPorProximidade(vagasDoSetor(par.setorId), proximas[k] ?? []).filter(o => !outras.has(o.id));
          return <li key={k} className={`p-3 ${CARTAO}`} data-testid="vaga-do-pedido">
            <p className="flex items-center gap-2">{selo(id)}<span className="min-w-0 break-words text-sm font-semibold">{cliente(id)}</span></p>
            <p className="mt-0.5 text-sm text-muted-foreground">Pedido {numeroPedido(id)} · itens do depósito <strong className="text-foreground">{nomeSetor}</strong></p>
            {!v ? <p role="alert" className="mt-2 flex gap-2 font-medium text-destructive"><TriangleAlert className="h-4 w-4 shrink-0" />Sem vaga de separação livre no depósito {nomeSetor}.</p>
              : reservada ? <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-bold text-success"><MapPin className="h-4 w-4" />Vaga {curto(v.codigo)} · {v.setor}<span className="text-sm font-normal text-muted-foreground">(já tem material deste pedido)</span></p>
              : <div className="mt-2"><Label>Vaga de separação</Label>
                <Select value={v.id} onValueChange={valor => setEscolhidas(a => ({ ...a, [k]: valor }))}>
                  <SelectTrigger className="h-9 text-sm font-bold" aria-label={`Vaga de separação do pedido de ${cliente(id)}`}><SelectValue>Vaga {curto(v.codigo)} · {v.setor}</SelectValue></SelectTrigger>
                  <SelectContent>{livres.map((o, n) => <SelectItem key={o.id} value={o.id} className="py-1.5 text-sm">Vaga {curto(o.codigo)} · {o.setor}{n === 0 ? " · mais perto (sugerida)" : ""}</SelectItem>)}</SelectContent>
                </Select>
                <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setMapaVaga({ chave: k, setorId: par.setorId, livres: livres.map(o => o.id) })}><MapPin className="mr-1.5 h-4 w-4" />Escolher no mapa</Button></div>}
          </li>; })}</ul>
        {semVaga.length > 0 && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{dados.vagas.length ? "Falta vaga de separação livre em um dos depósitos. O material fica no depósito de onde sai: peça para liberar ou marcar uma vaga nesse depósito." : "Nenhuma vaga de separação foi marcada no galpão. Avise o responsável pelo estoque."}</p>}
        {plano.faltas.length > 0 && <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"><p className="font-semibold">Falta material nos endereços</p>
          {plano.faltas.map(f => { const p = produto(f.pedidoId, f.produtoId); return <div key={`${f.pedidoId}${f.produtoId}`}><p className="break-words">Pedido {letra(f.pedidoId)} · {p?.nome}: faltam {com(f.quantidade, p?.unidade)}</p>{p?.produzido && <AvisoProducao falta={f} ordens={dados?.producao ?? []} />}</div>; })}
          <p className="mt-1 text-foreground">{plano.faltas.some(f => emProducao(f.pedidoId, f.produtoId)) ? "Separe agora os itens disponíveis. O item em produção fica pendente e a separação só é finalizada quando ele estiver disponível para separar." : "Você pode separar o que houver e, no fim, fechar o item com a quantidade separada."}</p></div>}
        <p className="flex items-center gap-2 rounded-lg bg-primary/10 p-3 text-sm font-semibold text-primary"><MapPin className="h-4 w-4 shrink-0" />{paradas.length} {paradas.length === 1 ? "parada" : "paradas"} · cerca de {Math.round(plano.distancia).toLocaleString("pt-BR")} metros de caminhada</p>
      </>}
      <div className="sticky bottom-0 z-10 flex gap-2 bg-background/95 py-3 backdrop-blur">
        <Button type="button" variant="outline" className="h-9 flex-1 text-sm" onClick={() => irPara(2)}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Button>
        <Button type="button" className="h-9 flex-[2] text-sm" disabled={!plano || carregando || salvando || !paradas.length || semVaga.length === pares.length} onClick={() => void confirmarVagas()}>{salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Começar a separar<ArrowRight className="ml-2 h-4 w-4" /></Button>
      </div>
    </section>}

    {etapa === 3 && mapaVaga && <Mapa3DSeparacao aberto onFechar={() => setMapaVaga(null)} setor={setores.find(s => s.id === mapaVaga.setorId)} titulo="Escolher vaga de separação" descricao="Toque em uma vaga destacada. Só as vagas disponíveis podem ser escolhidas." selecionado={plano?.vagas[mapaVaga.chave]} destacados={mapaVaga.livres} selecionaveis={mapaVaga.livres} onSelecionar={id => { if (mapaVaga.livres.includes(id)) { setEscolhidas(a => ({ ...a, [mapaVaga.chave]: id })); setMapaVaga(null); } }} />}

    {etapa === 4 && <section className="space-y-3" aria-labelledby="titulo-etapa">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-etapa" className="text-lg font-semibold tracking-tight">{entrega ? "Leve para a vaga" : pausado ? "Separação pausada" : "Estação de separação"}</h2>
        {!entrega && !pausado && parada && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1"><Package className="h-3.5 w-3.5" />{escolhidos.length} {escolhidos.length === 1 ? "pedido" : "pedidos"}</span><span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1"><MapPin className="h-3.5 w-3.5" />{parada.setor}</span></div>}
      </div>
      {!entrega && !pausado && restam && paradas.length > 1 && <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Paradas restantes" aria-valuemin={1} aria-valuemax={paradas.length} aria-valuenow={paradas.indexOf(parada) + 1}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((paradas.indexOf(parada) + 1) / paradas.length) * 100}%` }} /></div>}

      {entrega && (() => {
        const destinos = entrega.itens.map(i => ({ ...i, vaga: dados?.vagas.find(v => v.id === i.vagaId), codigo: codigosVaga.current.get(i.vagaId) ?? "vaga" }));
        const noSetor = destinos.filter(d => d.vaga?.setorId === entrega.setorId);
        return <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Você pegou o material em {entrega.origem}. Agora coloque cada pedido na sua vaga:</p>{botaoMapa}</div>
            <ul className="space-y-2">{destinos.map(d => <li key={d.pedidoId} className="flex items-center gap-3 rounded-lg border border-success/50 bg-success/10 p-3">
              {selo(d.pedidoId, true)}
              <span className="min-w-0 flex-1"><span className="block text-lg font-bold text-success">Vaga {d.codigo}</span><span className="block break-words text-sm text-muted-foreground">{cliente(d.pedidoId)} · pedido {numeroPedido(d.pedidoId)}{d.vaga && d.vaga.setorId !== entrega.setorId ? ` · depósito ${d.vaga.setor}` : ""}</span></span>
            </li>)}</ul>
            {listaAjustes(ajustes.filter(a => entrega.itens.some(i => i.pedidoId === a.pedidoId)))}
            <Button type="button" className="h-10 w-full text-sm" onClick={coloquei}><Check className="mr-2 h-4 w-4" />Coloquei na vaga</Button>
          <Mapa3DSeparacao aberto={mapaAberto} onFechar={() => setMapaAberto(false)} setor={setores.find(x => x.id === entrega.setorId)} titulo={`Vaga ${destinos[0]?.codigo ?? ""}`} descricao={`Caminho de ${entrega.origem} até a vaga.`}
            selecionado={noSetor[0]?.vagaId} destacados={noSetor.map(d => d.vagaId)} trajeto={noSetor[0] ? andar(entrega.setorId, entrega.de, noSetor[0].vaga!) : undefined} />
        </div>;
      })()}

      {!entrega && (carregando || (!plano && ativos.length > 0)) && !erro && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Preparando a próxima parada...</p>}

      {!entrega && !pausado && restam && plano && dados && !carregando && (() => {
        const de = partida(parada.setorId), partes = partesEndereco(parada.codigo);
        const vagasDaParada = [...new Set(parada.linhas.map(l => l.pedidoId))].map(id => ({ id, vaga: vagaDe(id, parada.setorId) })).filter(v => v.vaga);
        const coletaveis = parada.linhas.filter(l => plano.vagas[chaveVaga(l.pedidoId, parada.setorId)]);
        const pronta = travaPronta === chaveTrava;
        const todos = produtosDaParada(parada), exigem = todos.filter(t => t.exige), semLeitura = exigem.filter(e => !lidos.has(chaveLido(parada.localizacaoId, e.id)));
        const conferidos = todos.filter(t => lidos.has(chaveLido(parada.localizacaoId, t.id))).length, foco = todos.find(t => !lidos.has(chaveLido(parada.localizacaoId, t.id))) ?? todos[0];
        const codigoFoco = foco?.codigos.find(c => /^\d{13}$/.test(c)) ?? foco?.codigos[0];
        const indice = paradas.indexOf(parada), trajetoParada = de ? andar(parada.setorId, de, parada) : undefined;
        const economia = Math.round(plano.distanciaSeparada - plano.distancia), setorDaParada = setores.find(x => x.id === parada.setorId);
        const tituloMapa = `Endereço ${parada.codigo}`, descricaoMapa = `Caminho até o endereço no depósito ${parada.setor}.`, destacadosMapa = vagasDaParada.map(v => v.vaga!.id);
        const faltaLer = semLeitura.filter(e => coletaveis.some(l => l.produtoId === e.id && avaliar(parada, l).situacao !== "nada"));
        return <div className="space-y-3" data-testid="estacao-separacao">
          <div className="grid items-stretch gap-4 min-[600px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
            <PainelEstacao icone={Route} titulo="Trajeto" lateral={telaLarga ? undefined : botaoMapa} data-testid="painel-trajeto">
              {telaLarga && <div className="rounded-xl bg-muted/30 [&_[data-scene-ready]]:h-[370px] lg:[&_[data-scene-ready]]:h-[410px] [&_[data-testid=mapa-simples]]:h-[370px] lg:[&_[data-testid=mapa-simples]]:h-[410px]"><MapaSeparacaoConteudo controlesNoCabecalho aberto setor={setorDaParada} titulo={tituloMapa} descricao={descricaoMapa} selecionado={parada.localizacaoId} destacados={destacadosMapa} trajeto={trajetoParada} /></div>}
              <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1.5", telaLarga && "mt-2")}>
                <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-1" aria-label="Paradas do trajeto">{paradas.slice(0, 14).map((p, i) => <li key={p.localizacaoId} className="flex items-center gap-1">
                  {i > 0 && <span aria-hidden className="h-px w-2 bg-border" />}
                  <button type="button" title={p.codigo} aria-label={`Parada ${i + 1}: ${p.codigo}`} aria-current={p === parada ? "step" : undefined} disabled={salvando} onClick={() => irParaParada(p.localizacaoId)}
                    className={cn("inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors", p === parada ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                    <span className="tabular-nums">{i + 1}</span>{p === parada && <span className="truncate">{curto(p.codigo)}</span>}</button>
                </li>)}{paradas.length > 14 && <li className="text-xs text-muted-foreground">+{paradas.length - 14}</li>}</ol>
                <span className="text-sm font-semibold tabular-nums" title="Caminhada total do trajeto">{Math.round(plano.distancia).toLocaleString("pt-BR")} m</span>
                {economia > 0 && <button type="button" onClick={() => setComparar(true)} className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success hover:bg-success/20" data-testid="economia-trajeto"><TrendingDown className="h-3.5 w-3.5" />{economia.toLocaleString("pt-BR")} m a menos</button>}
              </div>
            </PainelEstacao>
            <PainelEstacao icone={ScanLine} titulo="Leitor do item" className="flex flex-col" data-testid="leitura-produto" lateral={<SeloEstado tom={semLeitura.length ? "aviso" : conferidos === todos.length && todos.length > 0 ? "ok" : "pronto"}>{semLeitura.length ? "Leitura obrigatória" : conferidos === todos.length && todos.length > 0 ? "Conferido" : "Pronto"}</SeloEstado>}>
              <div className="relative h-44 overflow-hidden rounded-xl border border-border/60 bg-muted/30 sm:h-52 lg:h-60" data-testid="foto-leitor">
                {foco && <FotoProduto src={foco.foto} nome={foco.nome} destaque />}
                <span className="absolute left-3 top-3 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1 rounded-md border border-primary/15 bg-background/95 px-2 py-1 text-xs font-semibold text-primary"><MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{curto(parada.codigo)}</span></span>
                <span aria-hidden className="absolute bottom-3 left-3 h-4 w-4 rounded-bl border-b-2 border-l-2 border-muted-foreground/40" /><span aria-hidden className="absolute right-3 top-3 h-4 w-4 rounded-tr border-r-2 border-t-2 border-muted-foreground/40" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary"><MapPin className="h-4 w-4" />Vá até</p>
                <p className="break-words font-semibold text-foreground" data-testid="endereco-parada">{parada.codigo}</p>
                {partes && <p className="sr-only">{partes.map(p => `${p.rotulo} ${p.valor}`).join(' · ')}</p>}
                <p>Depósito {parada.setor}</p>
              </div>
              {foco && <div className="mt-3 flex items-center gap-3" data-testid="item-em-foco">
                <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold leading-tight">{foco.nome}</p>
                  <p className="text-xs text-muted-foreground">{foco.codigo ? `Código ${foco.codigo} · ` : ""}há {com(noEndereco(parada.localizacaoId, foco.id), foco.unidade)} aqui</p></div>
                <span className="shrink-0 rounded-lg bg-muted px-2 py-1 text-sm font-bold tabular-nums">× {com(foco.quantidade, foco.unidade)}</span>
              </div>}
              {codigoFoco && <div className="mt-2"><CodigoBarras codigo={codigoFoco} /></div>}
              <div className="mt-auto pt-3"><LeitorCodigo key={parada.localizacaoId} rotulo="Código lido do produto" desabilitado={!todos.length} onLer={texto => lerCodigo(parada, texto)}
                ajuda={semLeitura.length ? `Falta ler: ${semLeitura.map(e => e.nome).join(", ")}. Use o leitor, a câmera ou digite o código.` : todos.length > conferidos ? "Bipe o código de barras ou o QR do produto para conferir se é o item certo." : "Todos os itens desta parada foram conferidos."} /></div>
            </PainelEstacao>
          </div>
          <PainelEstacao icone={ListChecks} titulo="Lista de separação" data-testid="lista-separacao" data-visualizacao={visualizacao} lateral={<div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex rounded-lg border border-border bg-background p-0.5" role="group" aria-label="Modo de visualização da lista">
              <Button type="button" size="sm" variant={visualizacao === 'cards' ? 'default' : 'ghost'} className="h-7 px-2 text-xs" aria-label="Ver em cartões" aria-pressed={visualizacao === 'cards'} onClick={() => mudarVisualizacao('cards')}><LayoutGrid className="mr-1 h-3.5 w-3.5" />Cartões</Button>
              <Button type="button" size="sm" variant={visualizacao === 'lista' ? 'default' : 'ghost'} className="h-7 px-2 text-xs" aria-label="Ver em lista" aria-pressed={visualizacao === 'lista'} onClick={() => mudarVisualizacao('lista')}><List className="mr-1 h-3.5 w-3.5" />Lista</Button>
            </div>
            <span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="tabular-nums">Parada {indice + 1} de {paradas.length}</span><span className="w-24"><Segmentos total={paradas.length} feitos={indice} rotulo="Paradas já feitas" /></span></span>
          </div>}>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Confirme cada item depois de pegar. Os demais ficam pendentes para outro dia. Se a quantidade for diferente, corrija abaixo.</p>
            <ul className={classeLista}>{parada.linhas.map(l => { const p = produto(l.pedidoId, l.produtoId), v = vagaDe(l.pedidoId, parada.setorId), a = avaliar(parada, l), unidade = p?.unidade, situacao = situacaoDe(l.pedidoId, l.produtoId);
              const texto = digitadas[a.k] ?? escrever(l.quantidade), definir = (valor: string) => setDigitadas(d => ({ ...d, [a.k]: valor }));
              const passo = (delta: number) => definir(escrever(Math.max(0, (Number.isFinite(a.digitada) ? a.digitada : 0) + delta)));
              const erroLinha = a.erro ?? "";
              const depois = a.pedida - a.falta + (Number.isFinite(a.digitada) ? a.digitada : 0), rotulo = `${p?.nome ?? "item"} do pedido ${letra(l.pedidoId)}`;
              return <li key={a.k} className={cn("flex flex-col rounded-xl border border-border/70 bg-background p-3", foco?.id === l.produtoId && "ring-1 ring-primary/25", situacao && CLASSE_SITUACAO[situacao.situacao], erroLinha && "border-destructive")} data-testid="linha-coleta" data-situacao={situacao?.situacao}>
                <p className="flex items-start gap-3"><FotoProduto src={p?.foto} nome={p?.nome ?? "item"} />
                  <span className="min-w-0 flex-1"><span className="flex items-start gap-2">{selo(l.pedidoId)}<span className="min-w-0 break-words text-sm font-bold leading-tight">{p?.nome}</span></span>{p?.codigo && <span className="block text-sm text-muted-foreground">Código {p.codigo}</span>}
                    <span className="mt-0.5 block break-words text-xs text-muted-foreground">Pedido {numeroPedido(l.pedidoId)} · {cliente(l.pedidoId)}</span></span></p>
                <SituacaoSeparacao item={situacao} produzido={p?.produzido} />
                <p className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-xs"><span className="font-semibold text-primary">Sugerido: {com(l.quantidade, unidade)}</span><span className="text-muted-foreground">Pedido precisa de {com(a.falta, unidade)}</span><span className="text-muted-foreground">Há {com(a.ha, unidade)} aqui</span></p>
                {v ? <>
                  {lidos.has(chaveLido(parada.localizacaoId, l.produtoId)) ? <p className="mt-2"><SeloLido /></p>
                    : p?.exigeLeitura && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning"><ScanLine className="h-3.5 w-3.5" />Aguardando a leitura do código</p>}
                  <Label htmlFor={`qtd-${a.k}`} className="mt-3 block text-xs text-muted-foreground">Quanto você pegou?</Label>
                  <div className="mt-1 flex items-center gap-2">
                    <Button type="button" variant="outline" className="h-9 w-9 shrink-0 p-0" aria-label={`Diminuir a quantidade de ${rotulo}`} onClick={() => passo(-1)}><Minus className="h-4 w-4" /></Button>
                    <Input id={`qtd-${a.k}`} inputMode="decimal" autoComplete="off" className="h-9 min-w-0 flex-1 text-center text-sm font-bold tabular-nums" aria-label={`Quantidade que você pegou de ${rotulo}`} aria-invalid={!!erroLinha} value={texto} onChange={e => definir(e.target.value.replace(/[^\d.,]/g, ""))} onFocus={e => e.target.select()} />
                    {unidade && <span className="shrink-0 text-sm font-semibold text-muted-foreground">{unidade}</span>}
                    <Button type="button" variant="outline" className="h-9 w-9 shrink-0 p-0" aria-label={`Aumentar a quantidade de ${rotulo}`} onClick={() => passo(1)}><Plus className="h-4 w-4" /></Button>
                  </div>
                  {erroLinha && <p role="alert" className="mt-2 flex gap-2 text-sm font-medium text-destructive"><TriangleAlert className="h-4 w-4 shrink-0" />{erroLinha}</p>}
                  {!erroLinha && a.situacao === "nada" && <p className="mt-2 text-sm text-muted-foreground">Nada pego aqui: este item será procurado em outro endereço.</p>}
                  {!erroLinha && a.situacao === "mais" && <p className="mt-2 rounded-lg bg-warning/10 p-2 text-sm font-medium text-warning" data-testid="aviso-ajuste">O pedido passa de {com(a.pedida, unidade)} para {com(a.pedidoDepois ?? depois, unidade)}. A quantidade original fica registrada no pedido.</p>}
                  {!erroLinha && a.situacao === "menos" && <fieldset className="mt-2 grid gap-2 sm:grid-cols-2">
                    <legend className="sr-only">O que fazer com o que faltou de {rotulo}</legend>
                    <label className={`flex cursor-pointer gap-2 rounded-lg border p-3 ${!fechados[a.k] ? "border-primary bg-primary/10" : "border-border"}`}><input type="radio" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" name={`resto-${a.k}`} checked={!fechados[a.k]} onChange={() => setFechados(f => ({ ...f, [a.k]: false }))} />
                      <span className="min-w-0"><span className="block text-sm font-semibold">Pegar o resto em outro lugar</span><span className="block text-sm text-muted-foreground">Ficam faltando {com(a.falta - a.digitada, unidade)}.</span></span></label>
                    <label className={`flex gap-2 rounded-lg border p-3 ${!podeFechar(l.pedidoId, l.produtoId) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${fechados[a.k] && podeFechar(l.pedidoId, l.produtoId) ? "border-warning bg-warning/10" : "border-border"}`}><input type="radio" disabled={!podeFechar(l.pedidoId, l.produtoId)} className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" name={`resto-${a.k}`} checked={!!fechados[a.k] && podeFechar(l.pedidoId, l.produtoId)} onChange={() => setFechados(f => ({ ...f, [a.k]: true }))} />
                      <span className="min-w-0"><span className="block text-sm font-semibold">É só isso: fechar este item</span><span className="block text-sm text-muted-foreground">{emProducao(l.pedidoId, l.produtoId) ? AVISO_AGUARDA_PRODUCAO : `O pedido passa de ${com(a.pedida, unidade)} para ${com(depois, unidade)}.`}</span></span></label>
                  </fieldset>}
                  {!erroLinha && a.situacao === "igual" && l.quantidade < a.falta - 1e-6 && <p className="mt-2 text-sm text-muted-foreground">O resto deste item está em outro endereço.</p>}
                  <p className="mt-2 text-sm font-semibold text-success">Depois coloque na vaga {curto(v.codigo)}</p>
                </> : <p className="mt-2 text-sm font-semibold text-destructive">Sem vaga livre neste depósito: este item fica para depois</p>}
                {v && !erroLinha && unidadePorMedida(unidade) && a.situacao !== "mais" && <p className="mt-1 text-xs text-muted-foreground">Produto por peso ou medida: se der mais ou menos que o pedido, digite o que pesou.</p>}
                {v && <div className="mt-auto pt-3"><Button type="button" className="h-9 w-full text-sm" aria-label={`Confirmar item ${rotulo}`} disabled={salvando || !pronta || !!erroLinha || (a.situacao !== "nada" && !!p?.exigeLeitura && !lidos.has(chaveLido(parada.localizacaoId, l.produtoId)))} onClick={() => void confirmar(parada, l)}><Check className="mr-1.5 h-4 w-4" />{a.situacao === "nada" ? "Deixar este item para depois" : "Confirmar este item"}</Button></div>}
              </li>; })}</ul>
            {plano.faltas.length > 0 && <div className="mt-4 border-t border-border pt-3" data-testid="pendencias-fora-da-parada">
              <p className="text-sm font-semibold">Pendências fora desta parada</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Estes itens ainda não têm endereço disponível nesta coleta. A cor mostra o que falta para liberá-los.</p>
              <ul className={cn('mt-2', classeLista)}>{plano.faltas.map(f => {
                const p = produto(f.pedidoId, f.produtoId), situacao = situacaoDe(f.pedidoId, f.produtoId);
                return <li key={`${f.pedidoId}:${f.produtoId}`} className={cn('min-w-0 rounded-xl border p-3', CLASSE_SITUACAO[situacao?.situacao ?? 'sem_cobertura'])} data-testid="item-fora-da-parada" data-situacao={situacao?.situacao}>
                  <div className="flex items-start gap-3"><FotoProduto src={p?.foto} nome={p?.nome ?? 'item'} />
                    <div className="min-w-0 flex-1"><p className="flex items-start gap-2">{selo(f.pedidoId)}<span className="min-w-0 break-words text-sm font-bold leading-tight">{p?.nome}</span></p>
                      <p className="mt-0.5 break-words text-xs text-muted-foreground">Pedido {numeroPedido(f.pedidoId)} · {cliente(f.pedidoId)}</p></div></div>
                  <SituacaoSeparacao item={situacao} produzido={p?.produzido} />
                  <p className="mt-2 text-xs font-medium">Faltam {com(f.quantidade, p?.unidade)} para concluir a separação.</p>
                  {p?.produzido && <AvisoProducao falta={f} ordens={dados.producao ?? []} className="text-xs" />}
                </li>;
              })}</ul>
            </div>}
            {paradas.length > 1 && <div className="mt-3 border-t border-border pt-2" data-testid="proximas-paradas">
              <p className="pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Próximas paradas</p>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{paradas.filter(p => p !== parada).slice(0, 8).map(p => { const primeiro = produto(p.linhas[0].pedidoId, p.linhas[0].produtoId); return <li key={p.localizacaoId}>
                <button type="button" disabled={salvando} onClick={() => irParaParada(p.localizacaoId)} className="flex w-full items-center gap-2 rounded-xl border border-border bg-background p-2 text-left hover:border-primary/50">
                  <FotoProduto src={primeiro?.foto} nome={primeiro?.nome ?? "item"} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{primeiro?.nome}{p.linhas.length > 1 ? ` +${p.linhas.length - 1}` : ""}</span>
                    <span className="block truncate text-xs text-muted-foreground">Parada {String(paradas.indexOf(p) + 1).padStart(2, "0")} · {curto(p.codigo)}</span></span>
                </button></li>; })}</ul>
            </div>}
          </PainelEstacao>
            {comOutros.length > 0 && <p className="flex gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground"><Users className="h-4 w-4 shrink-0" /><span>{comOutros.length === 1 ? "1 item está" : `${comOutros.length} itens estão`} sendo pego por {[...new Set(comOutros.map(c => c.quem))].join(", ")} e não aparece no seu caminho.</span></p>}
            <div className="sticky bottom-0 z-10 space-y-2 bg-background/95 py-3 backdrop-blur">
              {faltaLer.length > 0 && <p className="text-sm text-warning" data-testid="falta-leitura">Leia o código de {faltaLer.map(e => e.nome).join(", ")} para confirmar.</p>}
              {paradas.length > 1 && <Button type="button" variant="outline" className="h-9 w-full text-sm" disabled={salvando} onClick={pular}><SkipForward className="mr-2 h-4 w-4" />Pular esta parada por enquanto</Button>}
              <Button type="button" variant="ghost" className="h-9 w-full text-sm" disabled={salvando} onClick={() => void pausar()}><CirclePause className="mr-2 h-4 w-4" />Parar agora e continuar depois</Button>
            </div>
          {!telaLarga && <Mapa3DSeparacao aberto={mapaAberto} onFechar={() => setMapaAberto(false)} setor={setorDaParada} titulo={tituloMapa} descricao={descricaoMapa} selecionado={parada.localizacaoId} destacados={destacadosMapa} trajeto={trajetoParada} />}
          <Dialog open={comparar} onOpenChange={setComparar}>
            <DialogContent className="w-[calc(100vw-1rem)] max-w-md" data-testid="comparar-trajeto">
              <DialogHeader className="text-left"><DialogTitle className="text-base">Comparação do trajeto</DialogTitle><DialogDescription>Caminhada dentro dos depósitos, já contando levar o material até as vagas de separação.</DialogDescription></DialogHeader>
              <div className="grid grid-cols-2 gap-2">
                {([["Um pedido de cada vez", plano.distanciaSeparada, false], ["Juntos, pelo trajeto sugerido", plano.distancia, true]] as const).map(([nome, metros, melhor]) => <div key={nome} className={cn("rounded-xl border p-3", melhor ? "border-primary/40 bg-primary/5" : "border-border bg-muted/40")}>
                  <p className={cn("text-xs", melhor ? "font-medium text-primary" : "text-muted-foreground")}>{nome}</p>
                  <p className="text-2xl font-bold tabular-nums">{Math.round(metros).toLocaleString("pt-BR")} m</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", melhor ? "bg-primary" : "bg-muted-foreground/50")} style={{ width: `${Math.max(4, (metros / Math.max(plano.distanciaSeparada, 1)) * 100)}%` }} /></div>
                </div>)}
              </div>
              <p className="text-sm font-semibold">{economia.toLocaleString("pt-BR")} m a menos · {Math.round((economia / Math.max(plano.distanciaSeparada, 1)) * 100)}% mais curto</p>
            </DialogContent>
          </Dialog>
        </div>;
      })()}

      {!entrega && (!parada || pausado) && !carregando && (!ativos.length || !!plano) && <div className="space-y-3" data-testid="separacao-fim">
        {pausado && restam ? <div className="rounded-lg border border-primary/40 bg-primary/5 p-3" data-testid="separacao-pausada">
          <p className="flex gap-2 text-sm text-muted-foreground"><CirclePause className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>O que você já pegou fica guardado na vaga. Para continuar em outro momento, escolha o mesmo pedido de novo: o sistema pede só o que falta.</span></p>
        </div> : <p className="flex items-center gap-2 text-base font-bold text-success"><CircleCheck className="h-5 w-5" />Não há mais nada para pegar agora</p>}
        <ul className="space-y-2">{escolhidos.map(id => { const pronto = concluidos.has(id), s = separacoes.find(x => x.orcamento_id === id), vaga = s?.vaga_id ? codigosVaga.current.get(s.vaga_id) : undefined;
          const faltas = plano?.faltas.filter(f => f.pedidoId === id) ?? [], outros = comOutros.filter(c => c.pedidoId === id);
          const saldoId = parciais[id], divisao = pronto || saldoId ? null : divisaoDe(id);
          const aguardando = pronto || saldoId ? [] : (dados?.pedidos.find(p => p.id === id)?.itens ?? []).filter((i, n, todos) => todos.findIndex(x => x.produtoId === i.produtoId) === n && faltaDe(id, i.produtoId) > 1e-6 && emProducao(id, i.produtoId));
          return <li key={id} className={cn("p-3", CARTAO, pronto && "border-success/50 bg-success/10")}>
            <p className="break-words text-sm font-semibold">{letra(id)} · {cliente(id)} · pedido {numeroPedido(id)}</p>
            <p className={`text-sm ${pronto ? "font-bold text-success" : "text-muted-foreground"}`}>{saldoId ? `Liberado para faturar com o que foi separado${vaga ? ` (vaga ${vaga})` : ""}. O que faltou virou o pedido de saldo ${numeroPedido(saldoId)}.` : pronto ? `Pedido completo${vaga ? ` na vaga ${vaga}` : ""}` : outros.length ? `Itens restantes estão com ${[...new Set(outros.map(o => o.quem))].join(", ")}` : aguardando.length ? "Aguardando a produção para finalizar a separação" : faltas.length ? "Falta material nos endereços para completar" : vaga ? `Parte do pedido está na vaga ${vaga}` : "Nada foi separado"}</p>
            {!pronto && faltas.map(f => { const p = produto(f.pedidoId, f.produtoId), separado = pedidaDe(f.pedidoId, f.produtoId) - faltaDe(f.pedidoId, f.produtoId);
              return <div key={f.produtoId} className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3" data-testid="item-em-falta">
                <p className="break-words text-sm font-semibold">{p?.nome}</p>
                <p className="text-sm text-destructive">Pedido: {com(pedidaDe(f.pedidoId, f.produtoId), p?.unidade)} · separado: {com(separado, p?.unidade)} · faltam {com(f.quantidade, p?.unidade)}</p>
                {p?.produzido && <AvisoProducao falta={f} ordens={dados?.producao ?? []} />}
                {emProducao(f.pedidoId, f.produtoId) ? <p className="mt-1 text-sm font-medium text-foreground" data-testid="aguarda-producao">{separado > 1e-6 ? "O que você já separou fica guardado na vaga. " : ""}{AVISO_AGUARDA_PRODUCAO}</p>
                  : separado > 1e-6 ? <Button type="button" variant="outline" className="mt-2 h-9 w-full whitespace-normal text-sm" disabled={salvando} onClick={() => void fecharItem(f.pedidoId, f.produtoId)}>{salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PencilLine className="mr-2 h-4 w-4 shrink-0" />}Fechar este item com {com(separado, p?.unidade)}</Button>
                  : <p className="mt-1 text-sm text-muted-foreground">Nada deste item foi separado; ele continua pendente no pedido.</p>}
              </div>; })}
            {s && (pronto || !!saldoId) && <Button type="button" size="sm" className="mt-2" onClick={() => setParametros({ tela: "embalar", pedido: id })} data-testid="ir-para-embalagem"><PackageOpen className="mr-1.5 h-4 w-4" />Embalar e etiquetar<ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
            {s && (pronto || !!saldoId) && <SituacaoPreparacaoCarga pedidoId={id} revisao={s} onPaletizar={() => setParametros({ tela: 'palete', pedido: id })} />}
            {aguardando.length > 0 && <p className="mt-2 rounded-lg bg-primary/5 p-2 text-sm text-foreground" data-testid="pedido-aguarda-producao">Em produção: <strong>{aguardando.map(i => i.nome).join(", ")}</strong>. Os outros itens já podem ser separados; o pedido só é finalizado quando {aguardando.length === 1 ? "este item estiver disponível" : "estes itens estiverem disponíveis"} para separar.</p>}
            {divisao && divisao.total > 0 && <div className="mt-2 flex flex-wrap items-center justify-between gap-2" data-testid="progresso-pedido">
              <p className="text-sm text-muted-foreground">{descreverProgresso(divisao)}</p>
              {divisao.pode && !outros.length && !aguardando.length && !externos.some(f => f.pedidoId === id) && <Button type="button" variant="outline" size="sm" className="whitespace-normal" disabled={salvando} onClick={() => setParcial(id)}>Faturar só o que foi separado</Button>}
            </div>}
          </li>; })}</ul>
        <FaturarParcialDialog pedidoId={parcial} cliente={parcial ? cliente(parcial) : undefined} onFechar={() => setParcial(null)}
          onFeito={(pedidoId, saldo) => { setParciais(a => ({ ...a, [pedidoId]: saldo })); setParcial(null); recarregar(); }} />
        {listaAjustes(ajustes)}
        {evitar.size > 0 && plano && plano.faltas.length > 0 && <Button type="button" variant="outline" className="h-9 w-full text-sm" onClick={() => setEvitar(new Set())}>Procurar de novo nos endereços em que peguei menos</Button>}
        {pausado && restam && <Button type="button" className="h-9 w-full text-sm" onClick={() => setPausado(false)}><ArrowRight className="mr-2 h-4 w-4" />Continuar separando agora</Button>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant={pausado && restam ? "outline" : "default"} className="h-9 flex-1 text-sm" onClick={recomecar}>Separar outros pedidos</Button>
          <Button type="button" variant="outline" className="h-9 flex-1 text-sm" onClick={onInicio}>Voltar ao início</Button>
        </div>
      </div>}
    </section>}
  </div>;
}

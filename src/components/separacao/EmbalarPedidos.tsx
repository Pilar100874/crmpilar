import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, ClipboardList, Lightbulb, Loader2, LockOpen, PackageCheck, PackageOpen, Plus, Printer, Scale, Search, ShieldCheck, Sticker, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { MAX_VOLUMES_PEDIDO, avaliarItemVolume, faltaEmbalar, medidasDaEmbalagem, litrosDaEmbalagem, pesoDoVolume, pesoParaFechar, proximoNumero, resumoEmbalagem, semPesoNoVolume, volumesParaEtiqueta, type Embalagem, type ItemSeparado, type VolumePedido } from "@/lib/estoque/embalagem";
import { etiquetasDosVolumes, gerarPdfEtiquetasSeparacao, numeroNfeDoPedido, type FormatoEtiquetaSeparacao } from "@/lib/estoque/etiquetaSeparacao";
import { codigosDoProduto, produtosLidos } from "@/lib/estoque/leituraProduto";
import { arranjarNaCaixa, medidasDoProduto, sugerirEmbalagem, type ItemArranjo } from "@/lib/estoque/arranjoCaixa";
import { Caixa3D, TOKENS_ITENS } from "./Caixa3D";
import { FotoProduto, LeitorCodigo, PainelEstacao, Segmentos, SeloEstado, SeloLido } from "./PainelEstacao";

interface PedidoFila { id: string; cliente: string; ordemCompra: string; separado: boolean; volumes: number; fechados: number }
interface Pedido { itens: ItemSeparado[]; volumes: VolumePedido[]; nfe: string }
type Excluir = { tipo: "item"; volume: VolumePedido; produtoId: string; nome: string } | { tipo: "volume"; volume: VolumePedido } | { tipo: "embalagem"; embalagem: Embalagem };
const FORMATOS: { id: FormatoEtiquetaSeparacao; nome: string }[] = [{ id: "termica", nome: "Etiqueta 100 × 75 mm" }, { id: "a4", nome: "Folha A4 · 8 por folha" }];
const ETAPAS = ["Carregar", "Conferir", "Fechar", "Etiquetar"];
const sb = supabase as any;
const numeroPedido = (id: string) => `#${id.slice(0, 8).toUpperCase()}`;
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const ler = (texto: string) => texto.trim() === "" ? NaN : Number(texto.replace(/\./g, "").replace(",", "."));
const mensagem = (e: unknown) => e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Tente novamente.";
const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));
/** Labels printed from a preview address would open the preview, so they always point at the published app. */
const origemEtiqueta = () => /localhost|lovable\.app|lovableproject\.com/.test(window.location.hostname) ? "https://crm.pilar.com.br" : window.location.origin;

/** Packing bench: the picked order is checked item by item (reader, camera or by hand) into volumes, each volume is closed with its package and weight, and one label per volume is printed. */
export function EmbalarPedidos({ estabelecimentoId, usuarioId }: { estabelecimentoId: string; usuarioId: string }) {
  const [parametros, setParametros] = useSearchParams();
  const pedidoId = parametros.get("pedido") ?? "";
  const abrirPedido = (id: string) => setParametros(p => { const novo = new URLSearchParams(p); if (id) novo.set("pedido", id); else novo.delete("pedido"); return novo; });
  const [fila, setFila] = useState<PedidoFila[] | null>(null);
  const [embalagens, setEmbalagens] = useState<Embalagem[]>([]);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [erro, setErro] = useState("");
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao(v => v + 1), []);
  const [busca, setBusca] = useState("");
  const [volumeId, setVolumeId] = useState("");
  const [digitadas, setDigitadas] = useState<Record<string, string>>({});
  /** Products whose code was read at the bench for the volume being packed. */
  const [lidos, setLidos] = useState<Set<string>>(new Set());
  const [codigosLidos, setCodigosLidos] = useState<Record<string, string>>({});
  const [peso, setPeso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<Excluir | null>(null);
  const [formato, setFormato] = useState<FormatoEtiquetaSeparacao>("termica");
  const [etiquetado, setEtiquetado] = useState(false);
  const [tipos, setTipos] = useState(false);
  const [nova, setNova] = useState({ nome: "", comprimento: "", largura: "", altura: "", peso: "" });

  // Orders with picked material, their customers and how many volumes each already has.
  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const [sep, emb] = await Promise.all([
          sb.from("estoque_separacoes").select("id,orcamento_id,status,created_at").eq("estabelecimento_id", estabelecimentoId).order("created_at", { ascending: false }).order("id").limit(300),
          sb.from("estoque_embalagens").select("*").eq("estabelecimento_id", estabelecimentoId).order("nome").limit(200),
        ]);
        if (sep.error || emb.error) throw sep.error ?? emb.error;
        const ids = [...new Set((sep.data as any[]).map(s => s.orcamento_id as string))];
        const pedidos: any[] = [], volumes: any[] = [];
        for (const lote of emLotes(ids)) {
          const [o, v] = await Promise.all([
            sb.from("orcamentos").select("id,ordem_compra_cliente,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)").in("id", lote),
            sb.from("estoque_separacao_volumes").select("id,orcamento_id,fechado_em").in("orcamento_id", lote).order("id").limit(5000),
          ]);
          if (o.error || v.error) throw o.error ?? v.error;
          pedidos.push(...o.data); volumes.push(...v.data);
        }
        if (!ativo) return;
        setEmbalagens((emb.data as any[]).map(e => ({ ...e, comprimento_cm: Number(e.comprimento_cm), largura_cm: Number(e.largura_cm), altura_cm: Number(e.altura_cm), peso_kg: Number(e.peso_kg) })));
        setFila(ids.map(id => { const o = pedidos.find(p => p.id === id), doPedido = volumes.filter(v => v.orcamento_id === id);
          return { id, cliente: o?.empresas?.nome_fantasia || o?.empresas?.nome || o?.customers?.nome || "Cliente não informado", ordemCompra: o?.ordem_compra_cliente ?? "", separado: (sep.data as any[]).some(s => s.orcamento_id === id && s.status === "concluida"), volumes: doPedido.length, fechados: doPedido.filter(v => v.fechado_em).length }; }));
        setErro("");
      } catch { if (ativo) { setErro("Não foi possível ler os pedidos separados. Verifique a internet e tente de novo."); setFila([]); } }
    })();
    return () => { ativo = false; };
  }, [estabelecimentoId, versao]);

  // What was picked for the chosen order and the volumes already packed from it.
  useEffect(() => {
    if (!pedidoId) { setPedido(null); return; }
    let ativo = true;
    (async () => {
      try {
        const sep = await sb.from("estoque_separacoes").select("id").eq("orcamento_id", pedidoId).limit(50);
        if (sep.error) throw sep.error;
        const coletas: any[] = [];
        for (const lote of emLotes((sep.data as any[]).map(s => s.id as string)))
          coletas.push(...await carregarTodosPaginado<any>((a, b) => sb.from("estoque_separacao_coletas").select("id,produto_id,quantidade").in("separacao_id", lote).order("id").range(a, b)));
        const somas = new Map<string, number>();
        coletas.forEach(c => somas.set(c.produto_id, (somas.get(c.produto_id) ?? 0) + (Number(c.quantidade) || 0)));
        const produtos: any[] = [];
        for (const lote of emLotes([...somas.keys()])) {
          const r = await sb.from("produtos").select("id,nome,codigo,unidade,foto_url,peso_unitario,exige_leitura_separacao,sku_secundario,ean_13,ean_14_1,ean_14_2,gtin,formato_geometrico,comprimento,largura,altura,diametro,permite_girar_qualquer_angulo,permite_empilhamento_acima,peso_maximo_empilhamento_kg").in("id", lote);
          if (r.error) throw r.error; produtos.push(...r.data);
        }
        const [vol, notas] = await Promise.all([
          sb.from("estoque_separacao_volumes").select("id,numero,embalagem_id,embalagem_nome,peso_kg,fechado_em,estoque_separacao_volume_itens(produto_id,quantidade,lido)").eq("orcamento_id", pedidoId).order("numero").limit(MAX_VOLUMES_PEDIDO),
          sb.from("notas_fiscais").select("numero,serie,situacao,created_at").eq("orcamento_id", pedidoId).eq("tipo", "saida"),
        ]);
        if (vol.error) throw vol.error;
        if (!ativo) return;
        setPedido({
          itens: produtos.map(p => ({ produtoId: p.id, nome: p.nome, codigo: p.codigo, unidade: p.unidade, separado: Math.round((somas.get(p.id) ?? 0) * 1000) / 1000, pesoUnitario: p.peso_unitario == null ? null : Number(p.peso_unitario), exigeLeitura: !!p.exige_leitura_separacao, codigos: codigosDoProduto(p), foto: p.foto_url, medidas: medidasDoProduto(p) })).sort((a, b) => a.nome.localeCompare(b.nome)),
          volumes: (vol.data as any[]).map(v => ({ id: v.id, numero: v.numero, embalagemId: v.embalagem_id, embalagemNome: v.embalagem_nome, pesoKg: v.peso_kg == null ? null : Number(v.peso_kg), fechadoEm: v.fechado_em, itens: (v.estoque_separacao_volume_itens ?? []).map((i: any) => ({ produtoId: i.produto_id, quantidade: Number(i.quantidade), lido: !!i.lido })) })),
          nfe: numeroNfeDoPedido(notas.data ?? []),
        });
        setErro("");
      } catch { if (ativo) { setErro("Não foi possível ler o pedido. Verifique a internet e tente de novo."); setPedido(null); } }
    })();
    return () => { ativo = false; };
  }, [pedidoId, versao]);
  useEffect(() => { setPedido(null); setVolumeId(""); setDigitadas({}); setLidos(new Set()); setPeso(""); setEtiquetado(false); }, [pedidoId]);

  const atual = fila?.find(p => p.id === pedidoId);
  const itens = pedido?.itens ?? [], volumes = pedido?.volumes ?? [];
  const faltas = useMemo(() => faltaEmbalar(itens, volumes), [itens, volumes]);
  const resumo = useMemo(() => resumoEmbalagem(itens, volumes), [itens, volumes]);
  const aberto = volumes.find(v => !v.fechadoEm);
  const volume = volumes.find(v => v.id === volumeId) ?? aberto ?? volumes[volumes.length - 1];
  useEffect(() => { setPeso(volume?.pesoKg == null ? "" : numero(volume.pesoKg)); }, [volume?.id, volume?.pesoKg]);
  function invalidarPeso(v?: VolumePedido) {
    if (v?.pesoKg != null || peso.trim()) toast.info("Itens ou embalagem alterados: confira novamente o peso do volume.");
    setPeso("");
  }
  const ativas = embalagens.filter(e => e.ativo);
  const embalagemDe = (v?: VolumePedido) => embalagens.find(e => e.id === v?.embalagemId);
  const estimado = volume ? pesoDoVolume(volume, itens, embalagens) : 0;
  const semPeso = volume ? semPesoNoVolume(volume, itens) : [];
  const paraEtiqueta = volumesParaEtiqueta(volumes);
  const nomeDe = (id: string) => itens.find(i => i.produtoId === id)?.nome ?? "item";
  const corDoProduto = useCallback((id: string) => Math.max(0, itens.findIndex(i => i.produtoId === id)), [itens]);
  const caixaDoVolume = embalagemDe(volume);
  // The simulation is keyed on what is inside, not on object identity, so reloading after each reading does not run it again.
  const medidasDe = (id: string) => itens.find(p => p.produtoId === id)?.medidas ?? null;
  const chaveVolume = volume && caixaDoVolume ? JSON.stringify([[caixaDoVolume.comprimento_cm, caixaDoVolume.largura_cm, caixaDoVolume.altura_cm], volume.itens.map(i => ({ produtoId: i.produtoId, quantidade: i.quantidade, medidas: medidasDe(i.produtoId) }))]) : "";
  /** Where each unit of the shown volume sits inside its package. */
  const arranjo = useMemo(() => {
    if (!chaveVolume) return null;
    const [[comprimento_cm, largura_cm, altura_cm], lista] = JSON.parse(chaveVolume) as [number[], ItemArranjo[]];
    return arranjarNaCaixa({ comprimento_cm, largura_cm, altura_cm }, lista);
  }, [chaveVolume]);
  const conteudo = new Map<string, number>();
  aberto?.itens.forEach(i => conteudo.set(i.produtoId, (conteudo.get(i.produtoId) ?? 0) + i.quantidade));
  faltas.forEach(f => { if (f.falta > 0) conteudo.set(f.produtoId, (conteudo.get(f.produtoId) ?? 0) + f.falta); });
  const chaveSugestao = JSON.stringify([embalagens.filter(e => e.ativo).map(e => [e.id, e.comprimento_cm, e.largura_cm, e.altura_cm]), [...conteudo].map(([produtoId, quantidade]) => ({ produtoId, quantidade, medidas: medidasDe(produtoId) }))]);
  /** Best package for what is in the open volume plus everything still loose. */
  const sugestao = useMemo(() => {
    const [caixas, lista] = JSON.parse(chaveSugestao) as [[string, number, number, number][], ItemArranjo[]];
    return sugerirEmbalagem(caixas.map(([id, comprimento_cm, largura_cm, altura_cm]) => ({ id, comprimento_cm, largura_cm, altura_cm })), lista);
  }, [chaveSugestao]);
  const caixaSugerida = embalagens.find(e => e.id === sugestao?.embalagem.id);
  const foraDaCaixa = arranjo ? Object.entries(arranjo.fora) : [];
  const etapa = resumo.pronto ? (etiquetado ? 4 : 3) : resumo.tudoEmbalado ? 2 : volumes.some(v => v.itens.length) ? 1 : 0;

  async function executar(acao: () => Promise<{ error: unknown } | void>, falha: string) {
    setSalvando(true);
    try { const r = await acao(); if (r && r.error) throw r.error; recarregar(); return true; }
    catch (e) { toast.error(`${falha} ${mensagem(e)}`); return false; }
    finally { setSalvando(false); }
  }
  /** Opens a new volume; the package can be changed while it is open. */
  async function novoVolume(embalagemId?: string): Promise<string | null> {
    if (volumes.length >= MAX_VOLUMES_PEDIDO) { toast.error(`O pedido já tem ${MAX_VOLUMES_PEDIDO} volumes.`); return null; }
    const e = embalagens.find(x => x.id === embalagemId) ?? embalagemDe(volumes[volumes.length - 1]) ?? ativas[0];
    const { data, error } = await sb.from("estoque_separacao_volumes").insert({ estabelecimento_id: estabelecimentoId, orcamento_id: pedidoId, numero: proximoNumero(volumes), embalagem_id: e?.id ?? null, embalagem_nome: e?.nome ?? null }).select("id").single();
    if (error) { toast.error(`Não foi possível abrir o volume. ${mensagem(error)}`); return null; }
    setVolumeId(data.id); setPeso("");
    return data.id;
  }
  /** Puts a quantity of a product into the open volume, opening one when there is none. */
  async function colocar(produtoId: string, lido: boolean, codigo?: string): Promise<string | void> {
    const item = itens.find(i => i.produtoId === produtoId), falta = faltas.find(f => f.produtoId === produtoId)?.falta ?? 0;
    if (!item) return "Produto não encontrado neste pedido.";
    const digitada = digitadas[produtoId] === undefined ? falta : ler(digitadas[produtoId]);
    const problema = avaliarItemVolume({ falta, digitada, exigeLeitura: item.exigeLeitura, lido });
    if (problema) return problema;
    setSalvando(true);
    try {
      const destino = aberto?.id ?? await novoVolume();
      if (!destino) return "Não foi possível abrir um volume.";
      // Send the increment, never an absolute total computed from a stale screen.
      const r = await sb.rpc("estoque_volume_adicionar_item", { p_volume: destino, p_produto: produtoId, p_quantidade: digitada, p_codigo: codigo ?? codigosLidos[produtoId] ?? null });
      if (r.error) return `Não foi possível colocar no volume. ${mensagem(r.error)}`;
      setDigitadas(d => { const novo = { ...d }; delete novo[produtoId]; return novo; });
      invalidarPeso(aberto); setVolumeId(destino); recarregar();
    } finally { setSalvando(false); }
  }
  /** A code read at the bench: confers the product and puts what is left of it into the open volume. */
  async function lerCodigo(texto: string): Promise<string | void> {
    const achado = produtosLidos(texto, itens.map(i => ({ ...i, id: i.produtoId })))[0];
    if (!achado) return "Item errado: este código não é de nenhum item separado para este pedido.";
    setLidos(a => new Set([...a, achado.produtoId])); setCodigosLidos(a => ({ ...a, [achado.produtoId]: texto }));
    const falha = await colocar(achado.produtoId, true, texto);
    if (!falha) toast.success(`Conferido: ${achado.nome}`);
    return falha;
  }
  async function fechar() {
    if (!volume || volume.fechadoEm) return;
    const informado = peso.trim() === "" ? pesoParaFechar(volume.pesoKg, estimado) : ler(peso);
    if (!Number.isFinite(informado) || informado < 0) { toast.error("Informe o peso do volume em kg."); return; }
    const e = embalagemDe(volume);
    if (await executar(() => sb.from("estoque_separacao_volumes").update({ fechado_em: new Date().toISOString(), peso_kg: informado, embalagem_nome: e?.nome ?? volume.embalagemNome }).eq("id", volume.id), "Não foi possível fechar o volume.")) {
      await sb.from("estoque_separacao_etapas").insert({ estabelecimento_id: estabelecimentoId, orcamento_id: pedidoId, etapa: "embalagem", usuario_id: usuarioId, detalhes: { numero: volume.numero, peso_kg: informado, embalagem: e?.nome ?? null } });
      setPeso(""); setVolumeId(""); setLidos(new Set()); toast.success(`Volume ${volume.numero} fechado.`);
    }
  }
  const reabrir = (v: VolumePedido) => { setEtiquetado(false); setVolumeId(v.id); setPeso(v.pesoKg == null ? "" : numero(v.pesoKg)); return executar(() => sb.from("estoque_separacao_volumes").update({ fechado_em: null }).eq("id", v.id), "Não foi possível reabrir o volume."); };
  const trocarEmbalagem = async (v: VolumePedido, id: string) => { const e = embalagens.find(x => x.id === id);
    if (await executar(() => sb.from("estoque_separacao_volumes").update({ embalagem_id: e?.id ?? null, embalagem_nome: e?.nome ?? null }).eq("id", v.id), "Não foi possível trocar a embalagem.")) invalidarPeso(v);
  };
  async function confirmarExclusao() {
    if (!excluir) return;
    const feito = excluir.tipo === "item" ? await executar(() => sb.from("estoque_separacao_volume_itens").delete().eq("volume_id", excluir.volume.id).eq("produto_id", excluir.produtoId), "Não foi possível tirar o item do volume.")
      : excluir.tipo === "volume" ? await executar(() => sb.from("estoque_separacao_volumes").delete().eq("id", excluir.volume.id), "Não foi possível excluir o volume.")
      : await executar(() => sb.from("estoque_embalagens").delete().eq("id", excluir.embalagem.id), "Não foi possível excluir a embalagem.");
    if (feito) { if (excluir.tipo === "volume") setVolumeId(""); if (excluir.tipo === "item") invalidarPeso(excluir.volume); setExcluir(null); }
  }
  async function criarEmbalagem() {
    const medidas = [ler(nova.comprimento), ler(nova.largura), ler(nova.altura)], tara = nova.peso.trim() === "" ? 0 : ler(nova.peso);
    if (!nova.nome.trim() || medidas.some(m => !(m > 0 && m <= 1000)) || !(tara >= 0 && tara <= 1000)) { toast.error("Informe o nome, as três medidas em centímetros e o peso da embalagem vazia."); return; }
    if (await executar(() => sb.from("estoque_embalagens").insert({ estabelecimento_id: estabelecimentoId, nome: nova.nome.trim().slice(0, 60), comprimento_cm: medidas[0], largura_cm: medidas[1], altura_cm: medidas[2], peso_kg: tara }), "Não foi possível criar a embalagem."))
      setNova({ nome: "", comprimento: "", largura: "", altura: "", peso: "" });
  }
  async function emitirEtiquetas() {
    if (!atual || !paraEtiqueta.length) return;
    try {
      const etiquetas = etiquetasDosVolumes({ pedido: numeroPedido(pedidoId), cliente: atual.cliente, ordemCompra: atual.ordemCompra, nfe: pedido?.nfe },
        paraEtiqueta.map(v => ({ pesoKg: v.pesoKg, embalagem: v.embalagemNome, itens: v.itens.length })), `${origemEtiqueta()}/separacao?tela=embalar&pedido=${pedidoId}`);
      gerarPdfEtiquetasSeparacao(etiquetas, formato).save(`etiquetas-pedido-${pedidoId.slice(0, 8)}.pdf`);
      setEtiquetado(true);
      toast.success(etiquetas.length === 1 ? "1 etiqueta gerada." : `${etiquetas.length} etiquetas geradas.`);
      await sb.from("estoque_separacao_etapas").insert({ estabelecimento_id: estabelecimentoId, orcamento_id: pedidoId, etapa: "etiqueta", usuario_id: usuarioId, detalhes: { volumes: etiquetas.length, formato } });
    } catch { toast.error("Não foi possível gerar as etiquetas."); }
  }

  const visiveis = (fila ?? []).filter(p => p.id !== pedidoId && (!busca.trim() || `${p.cliente} ${p.id} ${p.ordemCompra}`.toLowerCase().includes(busca.trim().toLowerCase())));
  const proximo = (fila ?? []).find(p => p.id !== pedidoId && (!p.volumes || p.fechados < p.volumes));
  const situacao = (p: PedidoFila) => !p.volumes ? { tom: "pronto" as const, texto: "A embalar" } : p.fechados < p.volumes ? { tom: "aviso" as const, texto: "Embalando" } : { tom: "ok" as const, texto: `${p.volumes} ${p.volumes === 1 ? "volume" : "volumes"}` };
  const listaPedidos = <PainelEstacao icone={ClipboardList} titulo={pedidoId ? "Aguardando embalagem" : "Escolha o pedido para embalar"} data-testid="fila-embalagem" lateral={<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">{visiveis.length}</span>}>
    <div className="relative mb-2"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="h-9 pl-9 text-sm" aria-label="Buscar pedido separado" placeholder="Cliente, número do pedido ou ordem de compra" value={busca} onChange={e => setBusca(e.target.value)} /></div>
    {!fila && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Buscando pedidos separados...</p>}
    {fila && !visiveis.length && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{fila.length > (pedidoId ? 1 : 0) ? "Nenhum pedido com essa busca." : "Não há pedido com material separado para embalar. Separe um pedido primeiro."}</p>}
    <ul className="divide-y divide-border">{visiveis.slice(0, 40).map(p => { const s = situacao(p); return <li key={p.id}>
      <button type="button" onClick={() => abrirPedido(p.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left hover:bg-muted/40">
        <span className="font-mono text-xs text-muted-foreground">{numeroPedido(p.id)}</span>
        <span className="min-w-0 flex-1 break-words text-sm font-medium">{p.cliente}</span>
        {!p.separado && <span className="text-xs text-muted-foreground">separação em andamento</span>}
        <SeloEstado tom={s.tom}>{s.texto}</SeloEstado><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button></li>; })}</ul>
  </PainelEstacao>;

  if (!pedidoId) return <div className="mx-auto w-full max-w-3xl space-y-3" data-testid="embalar-pedidos">
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
    {listaPedidos}
  </div>;

  return <div className="mx-auto w-full max-w-6xl space-y-3" data-testid="embalar-pedidos">
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-lg border border-border bg-card px-2 py-1 font-mono text-xs">{numeroPedido(pedidoId)}</span>
      <p className="min-w-0 flex-1 break-words text-sm font-semibold">{atual?.cliente ?? ""}{atual?.ordemCompra ? <span className="font-normal text-muted-foreground"> · OC {atual.ordemCompra}</span> : null}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => abrirPedido("")}>Trocar pedido</Button>
    </div>
    {!pedido && !erro && <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo o pedido...</p>}
    {pedido && !itens.length && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">Este pedido não tem material separado. Separe o pedido antes de embalar.</p>}
    {pedido && itens.length > 0 && <div className="grid gap-3 min-[600px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <PainelEstacao icone={PackageOpen} titulo="Bancada de embalagem" data-testid="bancada-embalagem" lateral={volume ? <SeloEstado tom={volume.fechadoEm ? "ok" : volume.itens.length ? "aviso" : "pronto"}>{volume.fechadoEm ? "Fechado" : volume.itens.length ? "Montando" : "Vazio"}</SeloEstado> : undefined}>
        <div className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Volumes do pedido">
          {volumes.map(v => <button key={v.id} type="button" aria-pressed={v.id === volume?.id} onClick={() => { setVolumeId(v.id); setPeso(v.pesoKg == null ? "" : numero(v.pesoKg)); }} className={cn("inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium", v.id === volume?.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:text-foreground")}>
            {v.fechadoEm && <Check className="h-3.5 w-3.5 text-success" />}Volume {v.numero}</button>)}
          <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={salvando || !!aberto || resumo.tudoEmbalado} title={aberto ? "Feche o volume aberto antes de abrir outro" : resumo.tudoEmbalado ? "Tudo já está embalado" : undefined} onClick={() => void novoVolume().then(id => { if (id) recarregar(); })}><Plus className="mr-1 h-3.5 w-3.5" />Novo volume</Button>
        </div>
        <div className="rounded-xl bg-muted/40 p-3 sm:p-5">
          {volume && caixaDoVolume && arranjo && <Caixa3D identidade={volume.id} caixa={caixaDoVolume} unidades={arranjo.colocadas} corDoProduto={corDoProduto} fechado={!!volume.fechadoEm}
            rotulo={{ titulo: atual?.cliente ?? "", subtitulo: `Pedido ${numeroPedido(pedidoId)}`, numero: paraEtiqueta.includes(volume) ? `${paraEtiqueta.indexOf(volume) + 1}/${paraEtiqueta.length}` : String(volume.numero) }}
            descricao={`${volume.fechadoEm ? "Embalagem fechada" : "Embalagem aberta"}: ${caixaDoVolume.nome}, ${medidasDaEmbalagem(caixaDoVolume)}, com ${arranjo.colocadas.length} ${arranjo.colocadas.length === 1 ? "unidade arrumada" : "unidades arrumadas"}`} />}
          {volume && !caixaDoVolume && <p className="rounded-lg bg-background/70 p-3 text-center text-sm text-muted-foreground">Escolha a embalagem deste volume para ver a simulação dos produtos dentro dela.</p>}
          {volume && arranjo && !volume.fechadoEm && volume.itens.length > 0 && <div className="mt-2 space-y-1 text-xs" data-testid="simulacao-embalagem">
            <p className="flex items-center gap-2 text-muted-foreground"><span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-background"><span className={cn("block h-full rounded-full", foraDaCaixa.length ? "bg-warning" : "bg-success")} style={{ width: `${Math.round(arranjo.ocupacao * 100)}%` }} /></span>
              <span className="shrink-0 tabular-nums">{Math.round(arranjo.ocupacao * 100)}% da embalagem ocupada</span></p>
            {foraDaCaixa.length > 0 && <p role="status" className="flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 font-medium text-warning"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Pela simulação não {foraDaCaixa.length === 1 && foraDaCaixa[0][1] === 1 ? "cabe" : "cabem"} nesta embalagem: {foraDaCaixa.map(([id, n]) => `${n} × ${nomeDe(id)}`).join(", ")}. Troque a embalagem ou passe para outro volume.</span></p>}
            {arranjo.limite && <p className="text-muted-foreground">São muitas unidades neste volume: a simulação mostra só as primeiras {arranjo.colocadas.length}.</p>}
            {arranjo.semMedida.length > 0 && <p className="text-muted-foreground">Fora da simulação (sem medidas no cadastro ou vendido por peso): {arranjo.semMedida.map(nomeDe).join(", ")}.</p>}
          </div>}
          <div className={volume && caixaDoVolume ? "mt-2" : ""}>
          {!volume ? <p className="py-8 text-center text-sm text-muted-foreground">Nenhum volume aberto. Leia o código de um item ou toque em <strong>Colocar</strong> na conferência para começar o primeiro volume.</p>
            : volume.fechadoEm ? <div className="mx-auto w-full max-w-sm overflow-hidden rounded-lg border-2 border-border bg-accent/40" data-testid="volume-fechado">
              <div className="h-3 bg-primary/70" aria-hidden />
              <div className="m-3 rounded-md border border-border bg-background p-3 shadow-sm">
                <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span className="font-mono">{numeroPedido(pedidoId)}</span><span>{volume.embalagemNome ?? "Sem embalagem"}</span></p>
                <p className="break-words text-sm font-bold">{atual?.cliente}</p>
                <p className="mt-1 flex items-end justify-between gap-2"><span className="text-xs text-muted-foreground">{volume.itens.length} {volume.itens.length === 1 ? "item" : "itens"} · {numero(volume.pesoKg ?? 0)} kg</span><span className="text-2xl font-bold tabular-nums">{paraEtiqueta.length > 1 ? `${paraEtiqueta.indexOf(volume) + 1}/${paraEtiqueta.length}` : "1"}</span></p>
              </div>
            </div>
            : <div className="mx-auto w-full max-w-md rounded-lg border-2 border-dashed border-primary/40 bg-background p-2" data-testid="volume-aberto">
              {!volume.itens.length && <p className="py-8 text-center text-sm text-muted-foreground">Volume vazio. Leia o código ou coloque os itens da conferência.</p>}
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{volume.itens.map(i => { const p = itens.find(x => x.produtoId === i.produtoId); return <li key={i.produtoId} className="relative rounded-lg border border-border bg-card p-2 text-center">
                <button type="button" className="absolute right-1 top-1 rounded-md p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Tirar ${p?.nome ?? "item"} do volume`} disabled={salvando} onClick={() => setExcluir({ tipo: "item", volume, produtoId: i.produtoId, nome: p?.nome ?? "item" })}><X className="h-3.5 w-3.5" /></button>
                <span className="flex justify-center"><FotoProduto src={p?.foto} nome={p?.nome ?? "item"} /></span>
                <span className="mt-1 flex items-center justify-center gap-1 text-xs font-medium" title={p?.nome}><span aria-hidden className="h-2 w-2 shrink-0 rounded-sm" style={{ background: `hsl(var(${TOKENS_ITENS[corDoProduto(i.produtoId) % TOKENS_ITENS.length]}))` }} /><span className="truncate">{p?.nome}</span></span>
                <span className="block text-xs font-bold tabular-nums">× {numero(i.quantidade)} {p?.unidade ?? ""}</span>
              </li>; })}</ul>
            </div>}
          </div>
          {volume && <p className="mt-2 text-center text-xs text-muted-foreground">{embalagemDe(volume) ? `${embalagemDe(volume)!.nome} · ${medidasDaEmbalagem(embalagemDe(volume)!)} · ${numero(litrosDaEmbalagem(embalagemDe(volume)!))} L` : volume.embalagemNome ?? "Sem tipo de embalagem definido"}</p>}
        </div>
        {volume && <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-40"><Label className="text-xs text-muted-foreground">Embalagem deste volume</Label>
            <Select value={volume.embalagemId ?? ""} disabled={!!volume.fechadoEm || salvando || !ativas.length} onValueChange={id => void trocarEmbalagem(volume, id)}>
              <SelectTrigger className="h-9 text-sm" aria-label="Embalagem deste volume"><SelectValue placeholder={ativas.length ? "Escolha a embalagem" : "Nenhum tipo cadastrado"} /></SelectTrigger>
              <SelectContent>{ativas.map(e => <SelectItem key={e.id} value={e.id}>{e.nome} · {medidasDaEmbalagem(e)}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="w-32"><Label htmlFor="peso-volume" className="flex items-center gap-1 text-xs text-muted-foreground"><Scale className="h-3.5 w-3.5" />Peso (kg)</Label>
            <Input id="peso-volume" inputMode="decimal" autoComplete="off" className="h-9 text-right text-sm font-bold tabular-nums" disabled={!!volume.fechadoEm} value={volume.fechadoEm ? numero(volume.pesoKg ?? 0) : peso} placeholder={numero(pesoParaFechar(volume.pesoKg, estimado))} onChange={e => setPeso(e.target.value.replace(/[^\d.,]/g, ""))} /></div>
          {volume.fechadoEm ? <Button type="button" variant="outline" className="h-9 text-sm" disabled={salvando || !!aberto} title={aberto ? "Feche o volume aberto antes de reabrir outro" : undefined} onClick={() => void reabrir(volume)}><LockOpen className="mr-1.5 h-4 w-4" />Reabrir</Button>
            : <><Button type="button" className="h-9 text-sm" disabled={salvando || !volume.itens.length} onClick={() => void fechar()} data-testid="fechar-volume">{salvando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <PackageCheck className="mr-1.5 h-4 w-4" />}Fechar volume</Button>
              <Button type="button" variant="ghost" className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive" aria-label={`Excluir o volume ${volume.numero}`} title="Excluir este volume" disabled={salvando} onClick={() => setExcluir({ tipo: "volume", volume })}><Trash2 className="h-4 w-4" /></Button></>}
        </div>}
        {sugestao && caixaSugerida && (!volume || !volume.fechadoEm) && (aberto ? caixaSugerida.id !== aberto.embalagemId : !resumo.tudoEmbalado) && <p className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-primary/5 p-2 text-xs" data-testid="sugestao-embalagem">
          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 break-words">Embalagem sugerida: <strong>{caixaSugerida.nome}</strong> ({medidasDaEmbalagem(caixaSugerida)}). {sugestao.arranjo.limite ? `São muitas unidades: a simulação considerou só as primeiras ${sugestao.arranjo.colocadas.length}.` : sugestao.cabeTudo ? `Cabe ${sugestao.foraDaSimulacao.length ? "o que tem medidas no cadastro" : "tudo o que falta embalar"}, ocupando ${Math.round(sugestao.arranjo.ocupacao * 100)}%.` : "Nenhuma embalagem leva tudo: esta é a que leva mais, e o resto vai em outro volume."}{sugestao.foraDaSimulacao.length ? ` Fora da simulação: ${sugestao.foraDaSimulacao.map(nomeDe).join(", ")}.` : ""}</span>
          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={salvando} onClick={() => void (aberto ? trocarEmbalagem(aberto, caixaSugerida.id) : novoVolume(caixaSugerida.id).then(id => { if (id) recarregar(); }))}>Usar</Button>
        </p>}
        {volume && !volume.fechadoEm && volume.itens.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Peso estimado: {numero(estimado)} kg (embalagem vazia mais os itens). Se pesar na balança, digite o peso.{semPeso.length ? ` Sem peso no cadastro: ${semPeso.map(p => p.nome).join(", ")}.` : ""}</p>}
        <div className="mt-3 border-t border-border pt-2">
          <button type="button" aria-expanded={tipos} onClick={() => setTipos(v => !v)} className="flex w-full items-center justify-between gap-2 text-xs font-medium text-muted-foreground hover:text-foreground">Tipos de embalagem ({embalagens.length})<ChevronDown className={cn("h-4 w-4 transition-transform", tipos && "rotate-180")} /></button>
          {tipos && <div className="mt-2 space-y-2" data-testid="tipos-embalagem">
            {embalagens.length > 0 && <ul className="divide-y divide-border">{embalagens.map(e => <li key={e.id} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="min-w-0 flex-1 break-words"><strong>{e.nome}</strong> <span className="text-muted-foreground">· {medidasDaEmbalagem(e)} · {numero(e.peso_kg)} kg vazia</span></span>
              <Button type="button" variant="ghost" className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-destructive" aria-label={`Excluir a embalagem ${e.nome}`} disabled={salvando} onClick={() => setExcluir({ tipo: "embalagem", embalagem: e })}><Trash2 className="h-4 w-4" /></Button>
            </li>)}</ul>}
            <form className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]" onSubmit={e => { e.preventDefault(); void criarEmbalagem(); }}>
              <Input className="col-span-2 h-9 text-sm sm:col-span-1" aria-label="Nome da embalagem" placeholder="Nome (ex.: Caixa M)" maxLength={60} value={nova.nome} onChange={e => setNova(n => ({ ...n, nome: e.target.value }))} />
              {([["comprimento", "Compr. cm"], ["largura", "Larg. cm"], ["altura", "Alt. cm"], ["peso", "Peso kg"]] as const).map(([campo, rotulo]) =>
                <Input key={campo} inputMode="decimal" className="h-9 text-sm" aria-label={rotulo} placeholder={rotulo} value={nova[campo]} onChange={e => setNova(n => ({ ...n, [campo]: e.target.value.replace(/[^\d.,]/g, "") }))} />)}
              <Button type="submit" variant="outline" className="col-span-2 h-9 text-sm sm:col-span-1" disabled={salvando}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
            </form>
          </div>}
        </div>
      </PainelEstacao>

      <PainelEstacao icone={ShieldCheck} titulo="Conferência final" data-testid="conferencia-embalagem" lateral={<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">{resumo.linhasEmbaladas}/{resumo.linhas} itens</span>}>
        <Segmentos total={resumo.linhas} feitos={resumo.linhasEmbaladas} rotulo="Itens já embalados" />
        <ul className="mt-2 space-y-1.5">{itens.map(i => { const f = faltas.find(x => x.produtoId === i.produtoId)!, feito = f.falta <= 1e-6, lido = lidos.has(i.produtoId);
          const texto = digitadas[i.produtoId] ?? String(f.falta).replace(".", ","), problema = feito ? null : avaliarItemVolume({ falta: f.falta, digitada: ler(texto), exigeLeitura: i.exigeLeitura, lido });
          return <li key={i.produtoId} className={cn("rounded-xl border p-2", feito ? "border-success/40 bg-success/5" : "border-border bg-background")} data-testid="linha-conferencia">
            <div className="flex items-center gap-2">
              <FotoProduto src={i.foto} nome={i.nome} />
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium leading-tight">{i.nome}</span>
                <span className="block text-xs text-muted-foreground">{i.codigo ? `${i.codigo} · ` : ""}separado {numero(i.separado)} {i.unidade ?? ""} · embalado {numero(f.embalado)}</span></span>
              {feito ? <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground" aria-label="Item todo embalado"><Check className="h-3.5 w-3.5" /></span>
                : <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs font-bold tabular-nums">faltam {numero(f.falta)}</span>}
            </div>
            {!feito && <div className="mt-2 flex flex-wrap items-center gap-2">
              {lido ? <SeloLido /> : i.exigeLeitura && <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning">Exige leitura do código</span>}
              <Input inputMode="decimal" autoComplete="off" className="ml-auto h-8 w-20 text-center text-sm font-bold tabular-nums" aria-label={`Quantidade de ${i.nome} neste volume`} value={texto} onFocus={e => e.target.select()} onChange={e => setDigitadas(d => ({ ...d, [i.produtoId]: e.target.value.replace(/[^\d.,]/g, "") }))} />
              <Button type="button" size="sm" variant="outline" className="h-8" disabled={salvando || !!problema} title={problema ?? undefined} onClick={() => void colocar(i.produtoId, lido).then(falha => { if (falha) toast.error(falha); })}>Colocar</Button>
            </div>}
          </li>; })}</ul>
        {!resumo.tudoEmbalado && <div className="mt-3 border-t border-border pt-3"><LeitorCodigo rotulo="Código lido do produto" desabilitado={salvando} onLer={lerCodigo} ajuda="Bipe o código de barras ou o QR do produto: ele é conferido e entra no volume aberto com a quantidade indicada." /></div>}
        <ol className="mt-3 flex items-start border-t border-border pt-3" aria-label="Etapas da embalagem">{ETAPAS.map((nome, i) => <li key={nome} className="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
          {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-3 h-0.5 w-full -translate-y-1/2", i < etapa ? "bg-success" : "bg-border")} />}
          <span className={cn("relative z-10 flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold", i < etapa ? "border-success bg-success text-success-foreground" : i === etapa ? "border-primary bg-background text-primary" : "border-border bg-background text-muted-foreground")}>{i < etapa ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
          <span className="text-[11px] text-muted-foreground">{nome}</span>
        </li>)}</ol>
        {resumo.tudoEmbalado && !resumo.pronto && <p className="mt-3 rounded-lg bg-warning/10 p-2 text-sm font-medium text-warning">Tudo conferido. Feche o volume aberto para emitir as etiquetas.</p>}
        {paraEtiqueta.length > 0 && <div className="mt-3 space-y-2" data-testid="etiquetas-volumes">
          {!resumo.pronto && <p className="text-xs text-muted-foreground">As etiquetas saem só dos volumes fechados ({paraEtiqueta.length} até agora); a numeração muda se entrar outro volume.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Select value={formato} onValueChange={v => setFormato(v as FormatoEtiquetaSeparacao)}><SelectTrigger className="h-9 min-w-0 flex-1 basis-40 text-sm" aria-label="Formato da etiqueta"><SelectValue /></SelectTrigger><SelectContent>{FORMATOS.map(f => <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>)}</SelectContent></Select>
            <Button type="button" variant={resumo.pronto ? "default" : "outline"} className="h-9 text-sm" onClick={() => void emitirEtiquetas()}>{etiquetado ? <Sticker className="mr-1.5 h-4 w-4" /> : <Printer className="mr-1.5 h-4 w-4" />}{paraEtiqueta.length === 1 ? "Emitir etiqueta" : `Emitir ${paraEtiqueta.length} etiquetas`}</Button>
          </div>
          {resumo.pronto && proximo && <Button type="button" variant="outline" className="h-9 w-full text-sm" onClick={() => abrirPedido(proximo.id)}>Próximo pedido<ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
        </div>}
      </PainelEstacao>
    </div>}
    {listaPedidos}
    <DeleteConfirmDialog open={!!excluir} onOpenChange={v => { if (!v) setExcluir(null); }} onConfirm={() => void confirmarExclusao()} isLoading={salvando}
      title={excluir?.tipo === "item" ? "Tirar o item do volume?" : excluir?.tipo === "volume" ? "Excluir o volume?" : "Excluir a embalagem?"}
      description={excluir?.tipo === "item" ? `"${excluir.nome}" sai do volume ${excluir.volume.numero} e volta a aparecer como item a embalar.` : excluir?.tipo === "volume" ? `O volume ${excluir.volume.numero} será excluído e os itens dele voltam a aparecer como itens a embalar.` : excluir ? `A embalagem "${excluir.embalagem.nome}" deixa de aparecer para novos volumes. Volumes já montados com ela continuam com o nome registrado.` : undefined} />
  </div>;
}

import { aplicarModeloDoCliente, avisoDoModelo } from "@/lib/estoque/modeloEtiquetaPedido";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, BadgeCheck, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Layers, Lightbulb, Loader2, LockOpen, Package, PackageCheck, Plus, Printer, Scale, Search, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BotaoCancelarPreparacao } from '@/components/estoque/CancelarSeparacao';
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { arranjarNaCaixa, type ItemArranjo } from "@/lib/estoque/arranjoCaixa";
import { pesoParaFechar, type Embalagem } from "@/lib/estoque/embalagem";
import { etiquetasDosVolumes, gerarPdfEtiquetasSeparacao, type FormatoEtiquetaSeparacao } from "@/lib/estoque/etiquetaSeparacao";
import { MAX_PALETES_PEDIDO, TOLERANCIA_PESO_PALETE, alturaDaCarga, diferencaDePeso, interpretarLeituraPalete, avaliarSoltoPalete, caixasLivres, camadasDoPalete, ehCaixa, idCaixa, itensDoPalete, ordemDeMontagem, pesoDoPalete, proximoPalete, soltoDisponivel, type BasePalete, type ItemPalete, type PaletePedido } from "@/lib/estoque/montagemPalete";
import { carregarPedidoSeparado, emLotes, type PedidoSeparado } from "@/lib/estoque/pedidoSeparado";
import { Caixa3D, TOKENS_ITENS } from "./Caixa3D";
import { FORMATOS, ler, mensagem, numero, numeroPedido, origemEtiqueta } from "./comum";
import { FotoProduto, LeitorCodigo, PainelEstacao, SeloEstado } from "./PainelEstacao";
import { SituacaoPreparacaoCarga } from "./SituacaoPreparacaoCarga";

interface PedidoFila { id: string; cliente: string; ordemCompra: string; paletes: number; fechados: number }
type Excluir = { tipo: "item"; palete: PaletePedido; item: ItemPalete; nome: string } | { tipo: "palete"; palete: PaletePedido } | { tipo: "base"; base: BasePalete };
const sb = supabase as any;
const medidasDaBase = (b: BasePalete) => `${b.comprimento_cm} × ${b.largura_cm} cm · carga até ${b.altura_cm} cm`;

/** Optional second step after packing: closed boxes and/or loose picked products are stacked on pallets, with a simulated stacking guide, a 3D view of the assembly and one label per pallet. */
export function MontarPalete({ estabelecimentoId, usuarioId }: { estabelecimentoId: string; usuarioId: string }) {
  const [parametros, setParametros] = useSearchParams();
  const pedidoId = parametros.get("pedido") ?? "";
  const abrirPedido = (id: string) => setParametros(p => { const novo = new URLSearchParams(p); if (id) novo.set("pedido", id); else novo.delete("pedido"); return novo; });
  const [fila, setFila] = useState<PedidoFila[] | null>(null);
  const [embalagens, setEmbalagens] = useState<(Embalagem & { tipo: string })[]>([]);
  const [pedido, setPedido] = useState<PedidoSeparado | null>(null);
  const [erro, setErro] = useState("");
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao(v => v + 1), []);
  const [busca, setBusca] = useState("");
  const [paleteId, setPaleteId] = useState("");
  const [digitadas, setDigitadas] = useState<Record<string, string>>({});
  const [peso, setPeso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<Excluir | null>(null);
  const [tipos, setTipos] = useState(false);
  const [nova, setNova] = useState({ nome: "", comprimento: "", largura: "", altura: "", peso: "" });
  /** Assembly step being shown; null shows the whole pallet. */
  const [passo, setPasso] = useState<number | null>(null);
  /** Units of a loose product that enter with each reading of its code. */
  const [porLeitura, setPorLeitura] = useState("1");
  /** Piece of the last reading, pointed at in the 3D view. */
  const [ultima, setUltima] = useState("");
  const [formato, setFormato] = useState<FormatoEtiquetaSeparacao>("termica");

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const [sep, emb] = await Promise.all([
          sb.from("estoque_separacoes").select("id,orcamento_id,created_at").eq("estabelecimento_id", estabelecimentoId).eq('status', 'concluida').order("created_at", { ascending: false }).order("id").limit(300),
          sb.from("estoque_embalagens").select("*").eq("estabelecimento_id", estabelecimentoId).order("nome").order("id").limit(400),
        ]);
        if (sep.error || emb.error) throw sep.error ?? emb.error;
        const completos: string[] = [];
        for (const lote of emLotes([...new Set((sep.data as any[]).map(s => s.orcamento_id as string))])) {
          const r = await sb.from('pedidos_separacao_completa').select('id').in('id', lote);
          if (r.error) throw r.error; completos.push(...r.data.map((p: any) => p.id));
        }
        const ids = completos;
        const pedidos: any[] = [], paletes: any[] = [];
        for (const lote of emLotes(ids)) {
          const [o, p] = await Promise.all([
            sb.from("orcamentos").select("id,ordem_compra_cliente,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)").in("id", lote),
            sb.from("estoque_separacao_paletes").select("id,orcamento_id,fechado_em").in("orcamento_id", lote).order("id").limit(5000),
          ]);
          if (o.error || p.error) throw o.error ?? p.error;
          pedidos.push(...o.data); paletes.push(...p.data);
        }
        if (!ativo) return;
        setEmbalagens((emb.data as any[]).map(e => ({ ...e, comprimento_cm: Number(e.comprimento_cm), largura_cm: Number(e.largura_cm), altura_cm: Number(e.altura_cm), peso_kg: Number(e.peso_kg) })));
        setFila(ids.map(id => { const o = pedidos.find(p => p.id === id), doPedido = paletes.filter(p => p.orcamento_id === id);
          return { id, cliente: o?.empresas?.nome_fantasia || o?.empresas?.nome || o?.customers?.nome || "Cliente não informado", ordemCompra: o?.ordem_compra_cliente ?? "", paletes: doPedido.length, fechados: doPedido.filter(p => p.fechado_em).length }; }));
        setErro("");
      } catch { if (ativo) { setErro("Não foi possível ler os pedidos separados. Verifique a internet e tente de novo."); setFila([]); } }
    })();
    return () => { ativo = false; };
  }, [estabelecimentoId, versao]);
  useEffect(() => {
    if (!pedidoId) { setPedido(null); return; }
    let ativo = true;
    carregarPedidoSeparado(pedidoId).then(dados => { if (ativo) { setPedido(dados); setErro(""); } }, () => { if (ativo) { setErro("Não foi possível ler o pedido. Verifique a internet e tente de novo."); setPedido(null); } });
    return () => { ativo = false; };
  }, [pedidoId, versao]);
  useEffect(() => { setPedido(null); setPaleteId(""); setDigitadas({}); setPeso(""); setPasso(null); setUltima(""); }, [pedidoId]);

  const atual = fila?.find(p => p.id === pedidoId);
  const itens = pedido?.itens ?? [], volumes = pedido?.volumes ?? [], paletes = pedido?.paletes ?? [];
  const bases = useMemo(() => embalagens.filter(e => e.tipo === "palete") as BasePalete[], [embalagens]);
  const ativas = bases.filter(b => b.ativo);
  const aberto = paletes.find(p => !p.fechadoEm);
  const palete = paletes.find(p => p.id === paleteId) ?? aberto ?? paletes[paletes.length - 1];
  const base = bases.find(b => b.id === palete?.baseId);
  const livres = useMemo(() => caixasLivres(volumes, paletes), [volumes, paletes]);
  const soltos = useMemo(() => soltoDisponivel(itens, volumes, paletes).filter(s => s.disponivel > 0), [itens, volumes, paletes]);
  const volumeDe = (id: string) => volumes.find(v => idCaixa(v.id) === id || v.id === id);
  const nomeDe = (id: string) => ehCaixa(id) ? `Volume ${volumeDe(id)?.numero ?? ""}${volumeDe(id)?.embalagemNome ? ` (${volumeDe(id)!.embalagemNome})` : ""}` : itens.find(i => i.produtoId === id)?.nome ?? "item";
  const corDoProduto = useCallback((id: string) => Math.max(0, itens.findIndex(i => i.produtoId === id)), [itens]);
  const detalhe = useCallback((id: string) => ehCaixa(id) ? { caixa: true, rotulo: `V${volumes.find(v => idCaixa(v.id) === id)?.numero ?? ""}` } : {}, [volumes]);
  const estimado = palete ? pesoDoPalete(palete, volumes, itens, bases) : 0;
  useEffect(() => { setPeso(palete?.pesoKg == null || !palete.pesoMedido ? "" : numero(palete.pesoKg)); setPasso(null); }, [palete?.id, palete?.pesoKg, palete?.pesoMedido]);

  // The simulation is keyed on the content, so reloading after each change does not run it again.
  const chave = palete && base ? JSON.stringify([[base.comprimento_cm, base.largura_cm, base.altura_cm], itensDoPalete(palete, volumes, v => embalagens.find(e => e.id === v.embalagemId) ?? null, itens)]) : "";
  const arranjo = useMemo(() => {
    if (!chave) return null;
    const [[comprimento_cm, largura_cm, altura_cm], lista] = JSON.parse(chave) as [number[], ItemArranjo[]];
    return arranjarNaCaixa({ comprimento_cm, largura_cm, altura_cm }, lista);
  }, [chave]);
  const montagem = useMemo(() => ordemDeMontagem(arranjo?.colocadas ?? []), [arranjo]);
  const camadas = useMemo(() => camadasDoPalete(montagem), [montagem]);
  const mostradas = useMemo(() => passo == null ? montagem : montagem.slice(0, passo), [montagem, passo]);
  const daVez = passo ? montagem[passo - 1] : undefined;
  /** Where the simulation puts the piece just read: the last unit of it in the assembly order. */
  const indiceDaUltima = !passo && ultima && !palete?.fechadoEm ? montagem.map(u => u.produtoId).lastIndexOf(ultima) : -1;
  const conferidos = palete?.itens.filter(i => i.lido).length ?? 0;
  const digitado = peso.trim() === "" ? NaN : ler(peso), diferenca = palete && !palete.fechadoEm ? diferencaDePeso(digitado, estimado) : null;
  const fora = arranjo ? Object.entries(arranjo.fora) : [];
  const fechados = paletes.filter(p => p.fechadoEm && p.itens.length > 0).sort((a, b) => a.numero - b.numero);
  const nadaFora = !livres.length && !soltos.length;
  const exigeLeitura = (produtoId: string) => !!itens.find(i => i.produtoId === produtoId)?.exigeLeitura;
  /** What may enter without a reading: boxes and the loose products that do not demand their code. */
  const semLeitura = [...livres.map(v => ({ volumeId: v.id })), ...soltos.filter(s => !exigeLeitura(s.produtoId)).map(s => ({ produtoId: s.produtoId, quantidade: s.disponivel }))];

  async function executar(acao: () => Promise<{ error: unknown } | void>, falha: string) {
    setSalvando(true);
    try { const r = await acao(); if (r && r.error) throw r.error; recarregar(); return true; }
    catch (e) { toast.error(`${falha} ${mensagem(e)}`); return false; }
    finally { setSalvando(false); }
  }
  async function novoPalete(): Promise<string | null> {
    if (paletes.length >= MAX_PALETES_PEDIDO) { toast.error(`O pedido já tem ${MAX_PALETES_PEDIDO} paletes.`); return null; }
    const b = bases.find(x => x.id === paletes[paletes.length - 1]?.baseId && x.ativo) ?? ativas[0];
    if (!b) { setTipos(true); toast.error("Cadastre um tipo de palete (base e altura máxima da carga) para começar."); return null; }
    const { data, error } = await sb.from("estoque_separacao_paletes").insert({ estabelecimento_id: estabelecimentoId, orcamento_id: pedidoId, numero: proximoPalete(paletes), base_id: b.id, base_nome: b.nome }).select("id").single();
    if (error) { toast.error(`Não foi possível abrir o palete. ${mensagem(error)}`); return null; }
    setPaleteId(data.id); setPeso("");
    return data.id;
  }
  /** A weight measured before the content changed no longer describes the pallet. */
  async function invalidarPeso(p?: PaletePedido) {
    if (p?.pesoKg != null) { await sb.from("estoque_separacao_paletes").update({ peso_kg: null, peso_medido: false }).eq("id", p.id); toast.info("Conteúdo alterado: confira novamente o peso do palete."); }
    setPeso("");
  }
  /** Puts boxes and/or loose quantities on the open pallet, opening one when there is none. */
  async function colocar(entradas: { volumeId?: string; produtoId?: string; quantidade?: number; codigo?: string }[]): Promise<string | void> {
    if (!entradas.length) return;
    setSalvando(true);
    try {
      const destino = aberto?.id ?? await novoPalete();
      if (!destino) return "Abra um palete para colocar o material.";
      let falha: string | undefined;
      for (const e of entradas) {
        // The increment and the code read go to the database, which checks them against what was picked.
        const r = await sb.rpc("estoque_palete_adicionar_lido", { p_palete: destino, p_volume: e.volumeId ?? null, p_produto: e.produtoId ?? null, p_quantidade: e.quantidade ?? null, p_codigo: e.codigo ?? null });
        if (r.error) { falha = `Não foi possível colocar no palete. ${mensagem(r.error)}`; break; }
        if (e.produtoId) setDigitadas(d => { const novo = { ...d }; delete novo[e.produtoId!]; return novo; });
      }
      await invalidarPeso(aberto); setPaleteId(destino); setPasso(null); recarregar();
      return falha;
    } finally { setSalvando(false); }
  }
  const colocarAvisando = (entradas: Parameters<typeof colocar>[0]) => void colocar(entradas).then(falha => { if (falha) toast.error(falha); });
  /** A code read at the pallet: the label of a closed box or the barcode of a loose product; it enters the open pallet as conferred. */
  async function lerCodigo(texto: string): Promise<string | void> {
    const leitura = interpretarLeituraPalete(texto, pedidoId, itens, volumes, paletes);
    if ("erro" in leitura) return leitura.erro;
    if (leitura.tipo === "caixa") {
      const falha = await colocar([{ volumeId: leitura.volume.id, codigo: texto }]);
      if (!falha) { setUltima(idCaixa(leitura.volume.id)); toast.success(`Conferido: volume ${leitura.volume.numero}`); }
      return falha;
    }
    const quantidade = ler(porLeitura), problema = avaliarSoltoPalete(leitura.disponivel, quantidade);
    if (problema) return problema;
    const falha = await colocar([{ produtoId: leitura.produtoId, quantidade, codigo: texto }]);
    if (!falha) { setUltima(leitura.produtoId); toast.success(`Conferido: ${numero(quantidade)} × ${nomeDe(leitura.produtoId)}`); }
    return falha;
  }
  function colocarSolto(produtoId: string, disponivel: number) {
    const digitada = digitadas[produtoId] === undefined ? disponivel : ler(digitadas[produtoId]), problema = avaliarSoltoPalete(disponivel, digitada);
    if (problema) { toast.error(problema); return; }
    colocarAvisando([{ produtoId, quantidade: digitada }]);
  }
  async function fechar() {
    if (!palete || palete.fechadoEm) return;
    const medido = peso.trim() !== "", informado = medido ? ler(peso) : pesoParaFechar(palete.pesoKg, estimado);
    if (!Number.isFinite(informado) || informado < 0) { toast.error("Informe o peso do palete em kg."); return; }
    if (await executar(() => sb.from("estoque_separacao_paletes").update({ fechado_em: new Date().toISOString(), peso_kg: informado, peso_medido: medido, base_nome: base?.nome ?? palete.baseNome }).eq("id", palete.id), "Não foi possível fechar o palete.")) {
      await sb.from("estoque_separacao_etapas").insert({ estabelecimento_id: estabelecimentoId, orcamento_id: pedidoId, etapa: "paletizacao", usuario_id: usuarioId, detalhes: { numero: palete.numero, peso_kg: informado, peso_medido: medido, conferidos, pecas: palete.itens.length, palete: base?.nome ?? palete.baseNome ?? null } });
      setPeso(""); setPaleteId(palete.id); setPasso(null); toast.success(`Palete ${palete.numero} fechado.`);
    }
  }
  const reabrir = (p: PaletePedido) => { setPaleteId(p.id); return executar(() => sb.from("estoque_separacao_paletes").update({ fechado_em: null }).eq("id", p.id), "Não foi possível reabrir o palete."); };
  async function trocarBase(p: PaletePedido, id: string) {
    const b = bases.find(x => x.id === id);
    if (await executar(() => sb.from("estoque_separacao_paletes").update({ base_id: b?.id ?? null, base_nome: b?.nome ?? null, peso_kg: null, peso_medido: false }).eq("id", p.id), "Não foi possível trocar o tipo de palete.")) setPeso("");
  }
  async function confirmarExclusao() {
    if (!excluir) return;
    const feito = excluir.tipo === "item" ? await executar(() => { const q = sb.from("estoque_separacao_palete_itens").delete().eq("palete_id", excluir.palete.id); return excluir.item.volumeId ? q.eq("volume_id", excluir.item.volumeId) : q.eq("produto_id", excluir.item.produtoId); }, "Não foi possível tirar do palete.")
      : excluir.tipo === "palete" ? await executar(() => sb.from("estoque_separacao_paletes").delete().eq("id", excluir.palete.id), "Não foi possível excluir o palete.")
      : await executar(() => sb.from("estoque_embalagens").delete().eq("id", excluir.base.id), "Não foi possível excluir o tipo de palete.");
    if (feito) { if (excluir.tipo === "palete") setPaleteId(""); if (excluir.tipo === "item") await invalidarPeso(excluir.palete); setPasso(null); setExcluir(null); }
  }
  async function criarBase(pronta?: { nome: string; medidas: number[]; tara: number }) {
    const nome = pronta?.nome ?? nova.nome.trim(), medidas = pronta?.medidas ?? [ler(nova.comprimento), ler(nova.largura), ler(nova.altura)], tara = pronta?.tara ?? (nova.peso.trim() === "" ? 0 : ler(nova.peso));
    if (!nome || medidas.some(m => !(m > 0 && m <= 1000)) || !(tara >= 0 && tara <= 1000)) { toast.error("Informe o nome, o comprimento e a largura da base, a altura máxima da carga (em centímetros) e o peso do palete vazio."); return; }
    if (await executar(() => sb.from("estoque_embalagens").insert({ estabelecimento_id: estabelecimentoId, tipo: "palete", nome: nome.slice(0, 60), comprimento_cm: medidas[0], largura_cm: medidas[1], altura_cm: medidas[2], peso_kg: tara }), "Não foi possível criar o tipo de palete."))
      setNova({ nome: "", comprimento: "", largura: "", altura: "", peso: "" });
  }
  async function emitirEtiquetas() {
    if (!atual || !fechados.length) return;
    try {
      const base = etiquetasDosVolumes({ pedido: numeroPedido(pedidoId), cliente: atual.cliente, ordemCompra: atual.ordemCompra, nfe: pedido?.nfe },
        fechados.map(p => ({ pesoKg: p.pesoKg, embalagem: `Palete ${p.baseNome ?? ""}${p.pesoMedido ? " · pesado" : " · peso estimado"}`.trim(), itens: p.itens.length, qr: `${origemEtiqueta()}/separacao?tela=palete&pedido=${pedidoId}&palete=${p.numero}` })), `${origemEtiqueta()}/separacao?tela=palete&pedido=${pedidoId}`);
      const { etiquetas, faltas } = await aplicarModeloDoCliente(pedidoId, base, { ordemCompra: atual.ordemCompra, nfe: pedido?.nfe });
      if (faltas.length) toast.warning(avisoDoModelo(faltas));
      gerarPdfEtiquetasSeparacao(etiquetas, formato).save(`etiquetas-paletes-${pedidoId.slice(0, 8)}.pdf`);
      toast.success(etiquetas.length === 1 ? "1 etiqueta de palete gerada." : `${etiquetas.length} etiquetas de palete geradas.`);
    } catch { toast.error("Não foi possível gerar as etiquetas."); }
  }

  const visiveis = (fila ?? []).filter(p => p.id !== pedidoId && (!busca.trim() || `${p.cliente} ${p.id} ${p.ordemCompra}`.toLowerCase().includes(busca.trim().toLowerCase())));
  const situacao = (p: PedidoFila) => !p.paletes ? { tom: "pronto" as const, texto: "Sem palete" } : p.fechados < p.paletes ? { tom: "aviso" as const, texto: "Montando" } : { tom: "ok" as const, texto: `${p.paletes} ${p.paletes === 1 ? "palete" : "paletes"}` };
  const listaPedidos = <PainelEstacao icone={ClipboardList} titulo={pedidoId ? "Outros pedidos separados" : "Escolha o pedido para montar o palete"} data-testid="fila-palete" lateral={<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">{visiveis.length}</span>}>
    {!pedidoId && <p className="mb-2 text-xs text-muted-foreground">Obrigatória quando o cliente exige paletes; opcional nos demais pedidos. Entram caixas já fechadas na embalagem, produtos soltos ou os dois juntos. Para liberar a carga, coloque todo o pedido e feche todos os paletes.</p>}
    <div className="relative mb-2"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="h-9 pl-9 text-sm" aria-label="Buscar pedido separado" placeholder="Cliente, número do pedido ou ordem de compra" value={busca} onChange={e => setBusca(e.target.value)} /></div>
    {!fila && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Buscando pedidos separados...</p>}
    {fila && !visiveis.length && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{fila.length > (pedidoId ? 1 : 0) ? "Nenhum pedido com essa busca." : "Não há pedido com material separado. Separe um pedido primeiro."}</p>}
    <ul className="divide-y divide-border">{visiveis.slice(0, 40).map(p => { const s = situacao(p); return <li key={p.id}>
      <button type="button" onClick={() => abrirPedido(p.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left hover:bg-muted/40">
        <span className="font-mono text-xs text-muted-foreground">{numeroPedido(p.id)}</span>
        <span className="min-w-0 flex-1 break-words text-sm font-medium">{p.cliente}</span>
        <SeloEstado tom={s.tom}>{s.texto}</SeloEstado><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button></li>; })}</ul>
  </PainelEstacao>;

  if (!pedidoId) return <div className="mx-auto w-full max-w-3xl space-y-3" data-testid="montar-palete">
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
    {listaPedidos}
  </div>;

  const descricaoPasso = (u: (typeof montagem)[number]) => { const camada = camadas.find(c => Math.abs(c.base - u.z) < 0.06);
    return `${u.z < 0.06 ? "direto no palete" : `apoiado a ${numero(u.z)} cm de altura`}${camada ? ` (camada ${camada.numero})` : ""} · ocupa ${numero(u.cx)} × ${numero(u.cy)} cm, com ${numero(u.cz)} cm de altura`; };
  return <div className="mx-auto w-full max-w-6xl space-y-3" data-testid="montar-palete">
    {erro && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{erro}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-lg border border-border bg-card px-2 py-1 font-mono text-xs">{numeroPedido(pedidoId)}</span>
      <p className="min-w-0 flex-1 basis-[calc(100%-7rem)] truncate text-sm font-semibold lg:basis-0" title={atual?.cliente ?? undefined}>{atual?.cliente ?? ""}{atual?.ordemCompra ? <span className="font-normal text-muted-foreground"> · OC {atual.ordemCompra}</span> : null}</p>
      <Button type="button" variant="outline" size="sm" onClick={() => setParametros({ tela: "embalar", pedido: pedidoId })}>Voltar à embalagem</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => abrirPedido("")}>Trocar pedido</Button>
      {pedido && itens.length > 0 && <BotaoCancelarPreparacao pedidoId={pedidoId} cliente={atual?.cliente} onFeito={() => { abrirPedido(''); recarregar(); }} />}
    </div>
    {!pedido && !erro && <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Abrindo o pedido...</p>}
    {pedido && itens.length > 0 && <SituacaoPreparacaoCarga pedidoId={pedidoId} revisao={versao} />}
    {pedido && !itens.length && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">Este pedido não tem material separado. Separe o pedido antes de montar o palete.</p>}
    {pedido && itens.length > 0 && <div className="grid gap-3 min-[600px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <PainelEstacao icone={Layers} titulo="Montagem no palete" data-testid="bancada-palete" lateral={palete ? <SeloEstado tom={palete.fechadoEm ? "ok" : palete.itens.length ? "aviso" : "pronto"}>{palete.fechadoEm ? "Fechado" : palete.itens.length ? "Montando" : "Vazio"}</SeloEstado> : undefined}>
        <div className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Paletes do pedido">
          {paletes.map(p => <button key={p.id} type="button" aria-pressed={p.id === palete?.id} onClick={() => { setPaleteId(p.id); setUltima(""); }} className={cn("inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium", p.id === palete?.id ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground hover:text-foreground")}>
            {p.fechadoEm && <Check className="h-3.5 w-3.5 text-success" />}Palete {p.numero}</button>)}
          <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={salvando || !!aberto} title={aberto ? "Feche o palete aberto antes de abrir outro" : undefined} onClick={() => void novoPalete().then(id => { if (id) recarregar(); })}><Plus className="mr-1 h-3.5 w-3.5" />Novo palete</Button>
        </div>
        <div className="rounded-xl bg-muted/40 p-3 sm:p-5">
          {!palete && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum palete aberto. Toque em <strong>Colocar</strong> em uma caixa ou produto ao lado, ou em <strong>Novo palete</strong>.</p>}
          {palete && !base && <p className="rounded-lg bg-background/70 p-3 text-center text-sm text-muted-foreground">Escolha o tipo de palete para ver a simulação do empilhamento.</p>}
          {palete && base && arranjo && <Caixa3D tipo="palete" identidade={palete.id} caixa={base} unidades={mostradas} corDoProduto={corDoProduto} detalhe={detalhe} destaque={passo ? passo - 1 : indiceDaUltima >= 0 ? indiceDaUltima : undefined} fechado={!!palete.fechadoEm}
            rotulo={{ titulo: atual?.cliente ?? "", subtitulo: `Pedido ${numeroPedido(pedidoId)}`, numero: fechados.includes(palete) ? `${fechados.indexOf(palete) + 1}/${fechados.length}` : `P${palete.numero}` }}
            descricao={`Palete ${palete.numero} ${palete.fechadoEm ? "fechado com filme" : "em montagem"}: ${base.nome}, ${medidasDaBase(base)}, com ${montagem.length} ${montagem.length === 1 ? "peça empilhada" : "peças empilhadas"} e ${numero(alturaDaCarga(montagem))} cm de altura`} />}
          {palete && arranjo && palete.itens.length > 0 && <div className="mt-2 space-y-2 text-xs" data-testid="simulacao-palete">
            <p className="flex items-center gap-2 text-muted-foreground"><span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-background"><span className={cn("block h-full rounded-full", fora.length ? "bg-warning" : "bg-success")} style={{ width: `${Math.round(arranjo.ocupacao * 100)}%` }} /></span>
              <span className="shrink-0 tabular-nums">{Math.round(arranjo.ocupacao * 100)}% do espaço · carga com {numero(alturaDaCarga(montagem))} de {numero(base!.altura_cm)} cm</span></p>
            {fora.length > 0 && <p role="status" className="flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 font-medium text-warning"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Pela simulação não {fora.length === 1 && fora[0][1] === 1 ? "cabe" : "cabem"} neste palete: {fora.map(([id, n]) => `${n} × ${nomeDe(id)}`).join(", ")}. Passe para outro palete ou use um tipo com mais altura.</span></p>}
            {arranjo.limite && <p className="text-muted-foreground">São muitas peças neste palete: a simulação mostra só as primeiras {arranjo.colocadas.length}.</p>}
            {arranjo.semMedida.length > 0 && <p className="text-muted-foreground">Fora da simulação (sem medidas no cadastro, caixa sem tipo de embalagem ou vendido por peso): {arranjo.semMedida.map(nomeDe).join(", ")}.</p>}
            {montagem.length > 0 && <div className="rounded-lg bg-background/70 p-2" data-testid="passo-a-passo">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 font-semibold text-foreground"><Lightbulb className="h-3.5 w-3.5 text-primary" />Como empilhar</span>
                <span className="ml-auto inline-flex items-center gap-1">
                  <Button type="button" variant="outline" size="sm" className="h-7 w-7 p-0" aria-label="Passo anterior" disabled={passo === 1} onClick={() => setPasso(p => Math.max(1, (p ?? montagem.length + 1) - 1))}><ChevronLeft className="h-4 w-4" /></Button>
                  <span className="min-w-[5.5rem] text-center tabular-nums text-muted-foreground" aria-live="polite">{passo ? `Passo ${passo} de ${montagem.length}` : `${montagem.length} ${montagem.length === 1 ? "passo" : "passos"}`}</span>
                  <Button type="button" variant="outline" size="sm" className="h-7 w-7 p-0" aria-label="Próximo passo" disabled={passo == null || passo >= montagem.length} onClick={() => setPasso(p => Math.min(montagem.length, (p ?? 0) + 1))}><ChevronRight className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setPasso(passo == null ? 1 : null)}>{passo == null ? "Passo a passo" : "Ver tudo"}</Button>
                </span>
              </div>
              {indiceDaUltima >= 0 && <p className="mt-1 break-words rounded-md bg-primary/10 p-1.5 text-foreground" data-testid="onde-colocar"><strong>Última leitura · {nomeDe(ultima)}</strong>: pela simulação fica {descricaoPasso(montagem[indiceDaUltima])}. Está destacada no desenho.</p>}
              {daVez ? <p className="mt-1 break-words text-foreground" data-testid="passo-atual"><strong>{nomeDe(daVez.produtoId)}</strong>: {descricaoPasso(daVez)}.</p>
                : <ol className="mt-1 space-y-0.5 text-muted-foreground">{camadas.map(c => <li key={c.numero} className="break-words"><strong className="text-foreground">Camada {c.numero}</strong> ({c.base < 0.06 ? "sobre o palete" : `a ${numero(c.base)} cm`}): {c.itens.map(i => ehCaixa(i.id) ? nomeDe(i.id) : `${i.quantidade} × ${nomeDe(i.id)}`).join(", ")}</li>)}</ol>}
              <p className="mt-1 text-muted-foreground">A simulação põe as peças maiores embaixo, exige pelo menos 60% de apoio, respeita o peso máximo em cima de cada produto e deixa no topo o que não aceita empilhamento. É uma orientação: a montagem real é sua.</p>
            </div>}
          </div>}
          {palete && palete.itens.length > 0 && <p className="mt-2 text-xs text-muted-foreground" data-testid="conferidos-palete">{conferidos === palete.itens.length ? "Todo o conteúdo foi conferido por código." : `${conferidos} de ${palete.itens.length} ${palete.itens.length === 1 ? "item conferido" : "itens conferidos"} por código; o restante foi colocado sem leitura.`}</p>}
          {palete && <ul className="mt-1 flex flex-wrap gap-1.5" data-testid="conteudo-palete">{palete.itens.map(i => { const id = i.volumeId ? idCaixa(i.volumeId) : i.produtoId!, nome = nomeDe(id);
            return <li key={id} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-border bg-card py-1 pl-2 pr-1 text-xs">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-sm" style={{ background: `hsl(var(${i.volumeId ? "--caixa-papelao" : TOKENS_ITENS[corDoProduto(id) % TOKENS_ITENS.length]}))` }} />
              <span className="min-w-0 truncate" title={nome}>{nome}</span>{!i.volumeId && <strong className="tabular-nums">× {numero(i.quantidade)}</strong>}
              {i.lido && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-success" aria-label="Conferido por código" />}
              {!palete.fechadoEm && <button type="button" className="rounded-md p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Tirar ${nome} do palete`} disabled={salvando} onClick={() => setExcluir({ tipo: "item", palete, item: i, nome })}><X className="h-3.5 w-3.5" /></button>}
            </li>; })}</ul>}
        </div>
        {palete && <div className="mt-3 flex flex-wrap items-end gap-2 sm:gap-3">
          <div className="min-w-0 flex-1 basis-64"><Label className="text-xs text-muted-foreground">Tipo de palete</Label>
            <Select value={palete.baseId ?? ""} disabled={!!palete.fechadoEm || salvando || !ativas.length} onValueChange={id => void trocarBase(palete, id)}>
              <SelectTrigger className="h-9 text-sm" aria-label="Tipo de palete"><SelectValue placeholder={ativas.length ? "Escolha o palete" : palete.baseNome ?? "Nenhum tipo cadastrado"} /></SelectTrigger>
              <SelectContent>{ativas.map(b => <SelectItem key={b.id} value={b.id}>{b.nome} · {medidasDaBase(b)}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="w-24 sm:w-32"><Label htmlFor="peso-palete" className="flex items-center gap-1 text-xs text-muted-foreground"><Scale className="h-3.5 w-3.5" />Peso (kg)</Label>
            <Input id="peso-palete" inputMode="decimal" autoComplete="off" className="h-9 text-right text-sm font-bold tabular-nums" disabled={!!palete.fechadoEm} value={palete.fechadoEm ? numero(palete.pesoKg ?? 0) : peso} placeholder={numero(pesoParaFechar(palete.pesoKg, estimado))} onChange={e => setPeso(e.target.value.replace(/[^\d.,]/g, ""))} /></div>
          {palete.fechadoEm ? <Button type="button" variant="outline" className="h-9 text-sm" disabled={salvando || !!aberto} title={aberto ? "Feche o palete aberto antes de reabrir outro" : undefined} onClick={() => void reabrir(palete)}><LockOpen className="mr-1.5 h-4 w-4" />Reabrir</Button>
            : <><Button type="button" className="h-9 text-sm" disabled={salvando || !palete.itens.length} onClick={() => void fechar()} data-testid="fechar-palete">{salvando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <PackageCheck className="mr-1.5 h-4 w-4" />}Fechar palete</Button>
              <Button type="button" variant="ghost" className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive" aria-label={`Excluir o palete ${palete.numero}`} title="Excluir este palete" disabled={salvando} onClick={() => setExcluir({ tipo: "palete", palete })}><Trash2 className="h-4 w-4" /></Button></>}
        </div>}
        {palete && !palete.fechadoEm && palete.itens.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Peso estimado: {numero(estimado)} kg (palete vazio, peso das caixas fechadas e produtos soltos). Pese o palete na balança e digite o peso para ficar registrado como medido.</p>}
        {diferenca != null && Math.abs(diferenca) > TOLERANCIA_PESO_PALETE && <p role="status" className="mt-1 flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 text-xs font-medium text-warning" data-testid="aviso-peso"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">A balança marcou {numero(Math.abs(Math.round(diferenca * 1000) / 10))}% {diferenca > 0 ? "a mais" : "a menos"} que o estimado ({numero(estimado)} kg). Confira se o conteúdo lido é o que está no palete; se estiver certo, pode fechar.</span></p>}
        {palete?.fechadoEm && <p className="mt-1 text-xs text-muted-foreground" data-testid="origem-peso">{palete.pesoMedido ? "Peso medido na balança." : "Peso estimado pelo sistema (não foi pesado)."}</p>}
        <div className="mt-3 border-t border-border pt-2">
          <button type="button" aria-expanded={tipos} onClick={() => setTipos(v => !v)} className="flex w-full items-center justify-between gap-2 text-xs font-medium text-muted-foreground hover:text-foreground">Tipos de palete ({bases.length})<ChevronDown className={cn("h-4 w-4 transition-transform", tipos && "rotate-180")} /></button>
          {tipos && <div className="mt-2 space-y-2" data-testid="tipos-palete">
            {!bases.length && <p className="flex flex-wrap items-center gap-2 rounded-lg bg-primary/5 p-2 text-xs"><span className="min-w-0 flex-1">Nenhum tipo cadastrado. Quer começar pelo palete padrão brasileiro (PBR), de 120 × 100 cm?</span>
              <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={salvando} onClick={() => void criarBase({ nome: "PBR 120 × 100", medidas: [120, 100, 150], tara: 25 })}>Adicionar PBR</Button></p>}
            {bases.length > 0 && <ul className="divide-y divide-border">{bases.map(b => <li key={b.id} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="min-w-0 flex-1 break-words"><strong>{b.nome}</strong> <span className="text-muted-foreground">· {medidasDaBase(b)} · {numero(b.peso_kg)} kg vazio</span></span>
              <Button type="button" variant="ghost" className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-destructive" aria-label={`Excluir o tipo de palete ${b.nome}`} disabled={salvando} onClick={() => setExcluir({ tipo: "base", base: b })}><Trash2 className="h-4 w-4" /></Button>
            </li>)}</ul>}
            <form className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]" onSubmit={e => { e.preventDefault(); void criarBase(); }}>
              <Input className="col-span-2 h-9 text-sm sm:col-span-1" aria-label="Nome do tipo de palete" placeholder="Nome (ex.: PBR)" maxLength={60} value={nova.nome} onChange={e => setNova(n => ({ ...n, nome: e.target.value }))} />
              {([["comprimento", "Compr. cm"], ["largura", "Larg. cm"], ["altura", "Carga até cm"], ["peso", "Vazio kg"]] as const).map(([campo, rotulo]) =>
                <Input key={campo} inputMode="decimal" className="h-9 text-sm" aria-label={rotulo} placeholder={rotulo} value={nova[campo]} onChange={e => setNova(n => ({ ...n, [campo]: e.target.value.replace(/[^\d.,]/g, "") }))} />)}
              <Button type="submit" variant="outline" className="col-span-2 h-9 text-sm sm:col-span-1" disabled={salvando}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
            </form>
          </div>}
        </div>
      </PainelEstacao>

      <PainelEstacao icone={Package} titulo="O que vai no palete" data-testid="disponivel-palete" lateral={<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">{livres.length + soltos.length} fora</span>}>
        {nadaFora && <p className="rounded-lg bg-success/10 p-2 text-sm font-medium text-success">{paletes.some(p => p.itens.length) ? "Todas as caixas fechadas e todos os produtos soltos já estão em palete." : "Não há caixa fechada nem produto solto para colocar. Feche os volumes na embalagem ou deixe produtos fora das caixas."}</p>}
        {!nadaFora && <div className="mb-3 space-y-2 border-b border-border pb-3">
          <LeitorCodigo rotulo="Código lido da caixa ou do produto" desabilitado={salvando} onLer={lerCodigo} ajuda="Bipe a etiqueta da caixa (ou digite V e o número do volume) ou o código de barras do produto solto: a peça é conferida e entra no palete aberto." />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Label htmlFor="por-leitura" className="text-xs">Unidades de produto solto por leitura</Label>
            <Input id="por-leitura" inputMode="decimal" autoComplete="off" className="h-8 w-16 text-center text-sm font-bold tabular-nums" value={porLeitura} onFocus={e => e.target.select()} onChange={e => setPorLeitura(e.target.value.replace(/[^\d.,]/g, ""))} /></div>
          <Button type="button" variant="ghost" size="sm" className="h-8 w-full text-xs" disabled={salvando || !semLeitura.length} data-testid="colocar-tudo-palete" onClick={() => colocarAvisando(semLeitura)}><Layers className="mr-1.5 h-3.5 w-3.5" />Colocar sem leitura tudo o que não exige código</Button>
        </div>}
        {livres.length > 0 && <><p className="mb-1 text-xs font-semibold text-muted-foreground">Caixas fechadas</p>
          <ul className="mb-3 space-y-1.5">{livres.map(v => { const caixa = embalagens.find(e => e.id === v.embalagemId); return <li key={v.id} className="flex items-center gap-2 rounded-xl border border-border bg-background p-2" data-testid="caixa-livre">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: "hsl(var(--caixa-papelao) / 0.35)" }}><Package className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-tight">Volume {v.numero}</span>
              <span className="block break-words text-xs text-muted-foreground">{v.embalagemNome ?? "Sem embalagem"}{caixa ? ` · ${caixa.comprimento_cm} × ${caixa.largura_cm} × ${caixa.altura_cm} cm` : " · sem medidas"}{v.pesoKg ? ` · ${numero(v.pesoKg)} kg` : ""}</span></span>
            <Button type="button" size="sm" variant="outline" className="h-8" disabled={salvando} onClick={() => colocarAvisando([{ volumeId: v.id }])}>Colocar</Button>
          </li>; })}</ul></>}
        {soltos.length > 0 && <><p className="mb-1 text-xs font-semibold text-muted-foreground">Produtos soltos (fora de caixa)</p>
          <ul className="space-y-1.5">{soltos.map(s => { const i = itens.find(x => x.produtoId === s.produtoId)!, texto = digitadas[s.produtoId] ?? String(s.disponivel).replace(".", ","), problema = avaliarSoltoPalete(s.disponivel, ler(texto));
            return <li key={s.produtoId} className="rounded-xl border border-border bg-background p-2" data-testid="produto-solto">
              <div className="flex items-center gap-2"><FotoProduto src={i.foto} nome={i.nome} />
                <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium leading-tight">{i.nome}</span>
                  <span className="block text-xs text-muted-foreground">{i.codigo ? `${i.codigo} · ` : ""}{numero(s.disponivel)} {i.unidade ?? ""} fora de caixa{i.medidas ? "" : " · sem medidas para simular"}</span></span></div>
              <div className="mt-2 flex items-center justify-end gap-2">
                {!i.exigeLeitura && <Input inputMode="decimal" autoComplete="off" className="h-8 w-20 text-center text-sm font-bold tabular-nums" aria-label={`Quantidade de ${i.nome} neste palete`} value={texto} onFocus={e => e.target.select()} onChange={e => setDigitadas(d => ({ ...d, [s.produtoId]: e.target.value.replace(/[^\d.,]/g, "") }))} />}
                {i.exigeLeitura ? <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning">Só entra pela leitura do código</span>
                  : <Button type="button" size="sm" variant="outline" className="h-8" disabled={salvando || !!problema} title={problema ?? undefined} onClick={() => colocarSolto(s.produtoId, s.disponivel)}>Colocar</Button>}
              </div>
            </li>; })}</ul></>}
        {fechados.length > 0 && <div className="mt-3 space-y-2 border-t border-border pt-3" data-testid="etiquetas-paletes">
          <p className="text-xs text-muted-foreground">Uma etiqueta por palete fechado, numeradas {fechados.length > 1 ? `de 1/${fechados.length} a ${fechados.length}/${fechados.length}` : "como palete único"}.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={formato} onValueChange={v => setFormato(v as FormatoEtiquetaSeparacao)}><SelectTrigger className="h-9 min-w-0 flex-1 basis-40 text-sm" aria-label="Formato da etiqueta"><SelectValue /></SelectTrigger><SelectContent>{FORMATOS.map(f => <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>)}</SelectContent></Select>
            <Button type="button" className="h-9 text-sm" onClick={() => void emitirEtiquetas()}><Printer className="mr-1.5 h-4 w-4" />{fechados.length === 1 ? "Etiqueta do palete" : `${fechados.length} etiquetas de palete`}</Button>
          </div>
        </div>}
      </PainelEstacao>
    </div>}
    {listaPedidos}
    <DeleteConfirmDialog open={!!excluir} onOpenChange={v => { if (!v) setExcluir(null); }} onConfirm={() => void confirmarExclusao()} isLoading={salvando}
      title={excluir?.tipo === "item" ? "Tirar do palete?" : excluir?.tipo === "palete" ? "Excluir o palete?" : "Excluir o tipo de palete?"}
      description={excluir?.tipo === "item" ? `"${excluir.nome}" sai do palete ${excluir.palete.numero} e volta a aparecer como disponível.` : excluir?.tipo === "palete" ? `O palete ${excluir.palete.numero} será excluído; as caixas e os produtos dele voltam a aparecer como disponíveis.` : excluir ? `O tipo "${excluir.base.nome}" deixa de aparecer para novos paletes. Paletes já montados continuam com o nome registrado.` : undefined} />
  </div>;
}

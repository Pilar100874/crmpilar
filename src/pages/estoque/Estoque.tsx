import { useEffect, useMemo, useRef, useState } from "react";
import { useEtapasPendentes } from "@/contexts/UnsavedChangesContext";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Boxes, Upload, Plus, Split, PackagePlus, X, Trash2, CheckCircle2, Inbox, Building2, Search, FileText, DollarSign } from "lucide-react";
import { toast } from "sonner";
import { AuditoriaEntradaNfe } from "@/components/estoque/AuditoriaEntradaNfe";
import { SaldosEstoque } from "@/components/estoque/SaldosEstoque";
import { MovimentacoesEstoque } from "@/components/estoque/MovimentacoesEstoque";
import { PaginacaoEstoque } from "@/components/estoque/PaginacaoEstoque";
import { SeletorProdutoBusca } from "@/components/estoque/SeletorProdutoBusca";
import { errosDesmembramento, expandirPartes, percentuaisIguais, type ParteEntrada } from "@/lib/compras/entradaNfe";
import { lerNfeXml } from "@/lib/fiscal/nfeXml";
import { brl, carregarTodosPaginado, dataBr, nomeEmpresa, qtd, useContextoInterno } from "@/lib/estoque/contexto";
import { paginarLista } from "@/lib/estoque/listagemEstoque";
import { useFilialPadrao } from "@/lib/unidade/unidadeSelecionada";

const sb = supabase as any;
const ORIGENS: Record<string, string> = { ajuste: "Ajuste", saldo_inicial: "Saldo inicial", compra_nfe: "Compra (NF-e)", venda: "Venda faturada", producao_entrada: "Produção (entrada)", producao_consumo: "Consumo na produção", perda: "Perda/avaria", devolucao: "Devolução", inventario: "Inventário" };
const soDig = (s?: string | null) => (s ?? "").replace(/\D/g, "");

export default function Estoque({ secao }: { secao?: "saldos" | "movimentacoes" | "entrada" }) {
  const loc = useLocation(); const nav = useNavigate();
  const aba = secao ?? (loc.pathname.includes("entrada") ? "entrada" : loc.pathname.includes("movimentacoes") ? "movimentacoes" : "saldos");
  const ctx = useContextoInterno();
  const [produtos, setProdutos] = useState<any[]>([]);
  const carregarProdutos = async () => {
    if (!ctx.estabelecimentoId) return;
    const todos = await carregarTodosPaginado((ini, fim) =>
      sb
        .from("produtos")
        .select("id, nome, codigo, sku_secundario, unidade, estoque:estoque_saldo, estoque_minimo, ean_13, gtin, ncm, cest, origem, tipo_item_fiscal, preco_tabela")
        .eq("estabelecimento_id", ctx.estabelecimentoId)
        .eq("ativo", true)
        .order("nome")
        .range(ini, fim),
    );
    setProdutos(todos);
  };
  useEffect(() => { carregarProdutos(); }, [ctx.estabelecimentoId]);
  if (secao) {
    if (secao === "movimentacoes") return <MovimentacoesEstoque produtos={produtos} ctx={ctx} />;
    if (secao === "entrada") return <EntradaNfe produtos={produtos} ctx={ctx} onMudou={carregarProdutos} />;
    return <SaldosEstoque produtos={produtos} ctx={ctx} onMudou={carregarProdutos} />;
  }
  return (
    <div className="space-y-4 p-3 sm:p-6">
      <div className="flex items-center gap-2"><Boxes className="h-6 w-6 text-primary" /><h1 className="text-xl font-semibold sm:text-2xl">Estoque</h1></div>
      <Tabs value={aba} onValueChange={(v) => nav(`/estoque/${v}`)}>
        <TabsList className="flex-wrap h-auto"><TabsTrigger value="saldos">Saldos</TabsTrigger><TabsTrigger value="movimentacoes">Movimentações</TabsTrigger><TabsTrigger value="entrada">Entrada de NF-e</TabsTrigger></TabsList>
        <TabsContent value="saldos"><SaldosEstoque produtos={produtos} ctx={ctx} onMudou={carregarProdutos} /></TabsContent>
        <TabsContent value="movimentacoes"><MovimentacoesEstoque produtos={produtos} ctx={ctx} /></TabsContent>
        <TabsContent value="entrada"><EntradaNfe produtos={produtos} ctx={ctx} onMudou={carregarProdutos} /></TabsContent>
      </Tabs>
    </div>
  );
}

type ItemEdit = { codigo: string; descricao: string; ean?: string; ncm?: string; cfop?: string; cst?: string; unidade?: string; quantidade: number; valorUnitario: number; valorTotal: number; produto_id: string; fator: number; aliqIcms?: number; valorIcms?: number; aliqIpi?: number; valorIpi?: number; aliqPis?: number; valorPis?: number; aliqCofins?: number; valorCofins?: number; valorIcmsSt?: number; partes?: ParteEntrada[] };

function EntradaNfe({ produtos, ctx, onMudou }: any) {
  const navigate=useNavigate(); const location=useLocation();
  const [unidades,setUnidades]=useState<any[]>([]); const [unidadeId,setUnidadeId]=useState("");
  const [filialFiltro,setFilialFiltro]=useState("todas"); const [buscaNota,setBuscaNota]=useState("");
  useFilialPadrao(unidades,u=>{setFilialFiltro(u);setUnidadeId(v=>v||u);});
  const [pagina, setPagina] = useState(1); const [porPagina, setPorPagina] = useState(25);
  useEffect(()=>{if(!ctx.estabelecimentoId)return;sb.from("unidades").select("id,nome,cnpj,cidade,uf").eq("estabelecimento_id",ctx.estabelecimentoId).order("nome").then(({data}:any)=>setUnidades(data??[]));},[ctx.estabelecimentoId]);
  const [notas, setNotas] = useState<any[]>([]);
  const [fornecedores, setFornecedores] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [excluir, setExcluir] = useState<any | null>(null);
  const [novoProd, setNovoProd] = useState<any | null>(null);
  const arq = useRef<HTMLInputElement>(null);
  useEtapasPendentes("estoque-entrada-nfe", !!edit && edit.status !== "lancada", "Entrada de NF-e", () => { setEdit(null); setNovoProd(null); });
  const carregar = async () => {
    if (!ctx.estabelecimentoId) return;
    const [n, f] = await Promise.all([
      sb.from("notas_fiscais").select("*, empresas(nome_fantasia, nome), unidades(nome)").eq("estabelecimento_id", ctx.estabelecimentoId).eq("tipo", "entrada").order("created_at", { ascending: false }).limit(200),
      sb.from("empresas").select("id, nome_fantasia, nome, cnpj, estado").eq("estabelecimento_id", ctx.estabelecimentoId).eq("eh_fornecedor", true).order("nome_fantasia"),
    ]);
    setNotas(n.data ?? []); setFornecedores(f.data ?? []);
  };
  useEffect(() => { carregar(); }, [ctx.estabelecimentoId]);

  /** De-para: SKU do fornecedor → código/EAN do produto → vazio para o usuário escolher. */
  const dePara = async (empresaId: string | null, itens: any[]): Promise<ItemEdit[]> => {
    const { data: vinc } = empresaId ? await sb.from("produto_fornecedores").select("produto_id, sku_fornecedor, fator_conversao").eq("empresa_id", empresaId) : { data: [] };
    return itens.map((i) => {
      const v = (vinc ?? []).find((x: any) => x.sku_fornecedor && x.sku_fornecedor.trim().toLowerCase() === i.codigo.trim().toLowerCase());
      const p = v ? null : produtos.find((x: any) => (i.ean && (x.ean_13 === i.ean || x.gtin === i.ean)) || (x.codigo && x.codigo === i.codigo));
      return { ...i, produto_id: v?.produto_id ?? p?.id ?? "", fator: Number(v?.fator_conversao) || 1 };
    });
  };

  const importarXml = async (file: File) => importarTexto(await file.text());
  const importarTexto = async (xmlTxt: string) => {
    try {
      const nfe = lerNfeXml(xmlTxt);
      if (notas.some((n) => n.chave === nfe.chave && n.status !== "cancelada")) return toast.error("Esta NF-e já foi importada");
      const un=unidades.find(u=>soDig(u.cnpj)===soDig(nfe.destinatarioCnpj)); if(un)setUnidadeId(un.id);
      const forn = fornecedores.find((f) => soDig(f.cnpj) === soDig(nfe.emitente.cnpj));
      setEdit({ origem: "xml", xml: xmlTxt, chave: nfe.chave, numero: nfe.numero, serie: nfe.serie, data_emissao: nfe.dataEmissao, natureza_operacao: nfe.naturezaOperacao,
        empresa_id: forn?.id ?? "", participante_nome: nfe.emitente.nome, participante_cnpj: nfe.emitente.cnpj, participante_uf: nfe.emitente.uf, destinatario_cnpj: nfe.destinatarioCnpj, totais: nfe.totais, duplicatas: nfe.duplicatas,
        itens: await dePara(forn?.id ?? null, nfe.itens) });
      if (!forn) toast.warning("Fornecedor do XML não está cadastrado como Fornecedor — escolha ou cadastre em Empresas");
    } catch (e: any) { toast.error(e.message); }
  };
  useEffect(()=>{const dfe=new URLSearchParams(location.search).get("dfe");if(!dfe||!ctx.estabelecimentoId||!unidades.length||!produtos.length)return;sb.from("fiscal_dfe_documentos").select("xml,unidade_id").eq("id",dfe).eq("estabelecimento_id",ctx.estabelecimentoId).single().then(({data,error}:any)=>{if(error||!data?.xml)return toast.error("XML completo indisponível");setUnidadeId(data.unidade_id);importarTexto(data.xml);navigate("/estoque/entrada",{replace:true});});},[location.search,ctx.estabelecimentoId,unidades.length,produtos.length,fornecedores.length]);
  const manual = () => setEdit({ origem: "manual", data_emissao: new Date().toISOString().slice(0, 10), empresa_id: "", numero: "", serie: "1", itens: [] });

  const total = (e: any) => e.itens.reduce((s: number, i: ItemEdit) => s + Number(i.valorTotal || i.quantidade * i.valorUnitario), 0);

  const salvar = async (lancar: boolean) => {
    if (edit.destinatario_cnpj && soDig(unidades.find(u=>u.id===unidadeId)?.cnpj)!==soDig(edit.destinatario_cnpj)) return toast.error("O destinatário do XML não corresponde ao CNPJ da unidade selecionada");
    if (!edit.empresa_id) return toast.error("Escolha o fornecedor");
    if (!edit.itens.length) return toast.error("Inclua ao menos um item");
    for (const [k, i] of (edit.itens as ItemEdit[]).entries()) { if (i.partes?.length) { const er = errosDesmembramento(i.partes); if (er.length) return toast.error(`Item ${k + 1}: ${er[0]}`); } }
    const linhas: ItemEdit[] = (edit.itens as ItemEdit[]).flatMap((i) => (i.partes?.length ? expandirPartes(i, i.partes).map((x) => ({ ...x, partes: undefined })) : [i]));
    if (lancar && linhas.some((i) => !i.produto_id)) return toast.error("Vincule todos os itens a um produto antes de dar entrada");
    const t = edit.totais ?? {};
    const vp = total(edit);
    const cab = { estabelecimento_id: ctx.estabelecimentoId, tipo: "entrada", status: lancar ? "lancada" : "rascunho", origem: edit.origem, empresa_id: edit.empresa_id,
      chave: edit.chave || null, numero: edit.numero, serie: edit.serie, data_emissao: edit.data_emissao, natureza_operacao: edit.natureza_operacao, participante_nome: edit.participante_nome,
      participante_cnpj: edit.participante_cnpj, participante_uf: edit.participante_uf, valor_produtos: t.produtos ?? vp, valor_frete: t.frete ?? 0, valor_desconto: t.desconto ?? 0,
      valor_icms: t.icms ?? 0, valor_icms_st: t.icmsSt ?? 0, valor_ipi: t.ipi ?? 0, valor_pis: t.pis ?? 0, valor_cofins: t.cofins ?? 0, valor_total: t.nota ?? vp, xml: edit.xml ?? null, usuario_id: ctx.usuarioId };
    if (!unidadeId) return toast.error("Escolha a unidade de entrada no filtro superior");
    const itens = linhas.map((i: ItemEdit) => ({ produto_id: i.produto_id || null, codigo_origem: i.codigo, descricao: i.descricao, ncm: i.ncm, cfop: i.cfop, cst: i.cst, unidade: i.unidade, quantidade: i.quantidade, fator_conversao: i.fator || 1, valor_unitario: i.valorUnitario, valor_total: i.valorTotal || i.quantidade * i.valorUnitario, aliq_icms: i.aliqIcms || 0, valor_icms: i.valorIcms || 0, aliq_ipi: i.aliqIpi || 0, valor_ipi: i.valorIpi || 0, aliq_pis: i.aliqPis || 0, valor_pis: i.valorPis || 0, aliq_cofins: i.aliqCofins || 0, valor_cofins: i.valorCofins || 0 }));
    const {data:notaId,error}=await sb.rpc("fiscal_salvar_entrada",{p_nota:edit.id??null,p_dados:{...cab,unidade_id:unidadeId,dados_emissao:{destinatario_cnpj:edit.destinatario_cnpj,duplicatas:edit.duplicatas??[]}},p_itens:itens});
    if(error)return toast.error(error.message);
    toast.success("Entrada salva; confira o recebimento antes de lançar o estoque");
    setEdit(null); carregar(); onMudou();
    if(lancar)navigate(`/entradas/conferencia/${notaId}`);
  };

  const abrir = async (n: any) => {
    setUnidadeId(n.unidade_id??"");
    const { data } = await sb.from("notas_fiscais_itens").select("*").eq("nota_id", n.id);
    setEdit({ ...n, totais: null, itens: (data ?? []).map((i: any) => ({ codigo: i.codigo_origem ?? "", descricao: i.descricao, ncm: i.ncm, cfop: i.cfop, cst: i.cst, unidade: i.unidade, quantidade: Number(i.quantidade), valorUnitario: Number(i.valor_unitario), valorTotal: Number(i.valor_total), produto_id: i.produto_id ?? "", fator: Number(i.fator_conversao) || 1 })) });
  };
  const setItem = (idx: number, campos: Partial<ItemEdit>) => setEdit((e: any) => ({ ...e, itens: e.itens.map((i: ItemEdit, k: number) => (k === idx ? { ...i, ...campos } : i)) }));
  const somenteLeitura = edit?.status === "lancada";
  const notasFiltradas = useMemo(() => {
    const termo = buscaNota.trim().toLowerCase();
    return notas.filter((n) => {
      const bateFilial = filialFiltro === "todas" || n.unidade_id === filialFiltro;
      const nomeForn = n.empresas ? nomeEmpresa(n.empresas) : (n.participante_nome ?? "");
      const bateBusca = !termo || `${n.numero ?? ""} ${nomeForn} ${n.unidades?.nome ?? ""}`.toLowerCase().includes(termo);
      return bateFilial && bateBusca;
    });
  }, [notas, filialFiltro, buscaNota]);
  const totalNotasValor = useMemo(() => notasFiltradas.reduce((s, n) => s + Number(n.valor_total ?? 0), 0), [notasFiltradas]);
  const totalLancadas = useMemo(() => notasFiltradas.filter((n) => n.status === "lancada").length, [notasFiltradas]);
  const totalRascunhos = useMemo(() => notasFiltradas.filter((n) => n.status !== "lancada" && n.status !== "cancelada").length, [notasFiltradas]);
  const paginacaoNotas = useMemo(() => paginarLista(notasFiltradas, pagina, porPagina), [notasFiltradas, pagina, porPagina]);
  useEffect(() => { setPagina(1); }, [filialFiltro, buscaNota, porPagina]);

  return (
    <div className="space-y-3 min-w-0">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Notas</span><FileText className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{notasFiltradas.length}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Lançadas</span><CheckCircle2 className="h-3.5 w-3.5 text-primary" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{totalLancadas}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Rascunhos</span><FileText className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{totalRascunhos}</p>
        </div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Valor total</span><DollarSign className="h-3.5 w-3.5" /></div>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground truncate">{brl(totalNotasValor)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input ref={arq} type="file" accept=".xml" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importarXml(f); e.target.value = ""; }} />
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="h-9 pl-8 text-sm" placeholder="Buscar fornecedor ou número da NF..." value={buscaNota} onChange={(e) => setBuscaNota(e.target.value)} />
        </div>
        <Select value={filialFiltro} onValueChange={setFilialFiltro}>
          <SelectTrigger className="h-9 w-full sm:w-52 text-sm">
            <div className="flex items-center gap-2 truncate"><Building2 className="h-4 w-4 shrink-0 text-muted-foreground" /><SelectValue placeholder="Todas as filiais" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as filiais</SelectItem>
            {unidades.map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.nome}{u.uf ? ` (${u.cidade ? `${u.cidade}/${u.uf}` : u.uf})` : ""}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" className="h-9" onClick={() => arq.current?.click()}><Upload className="mr-1 h-4 w-4" />Importar XML</Button>
        <Button size="sm" variant="outline" className="h-9" onClick={() => { if (filialFiltro !== "todas") setUnidadeId(filialFiltro); manual(); }}><Plus className="mr-1 h-4 w-4" />Entrada manual</Button>
        <Button size="sm" variant="outline" className="h-9" onClick={() => navigate("/entradas/documentos")}><Inbox className="mr-1 h-4 w-4" />Notas recebidas</Button>
      </div>
      {!paginacaoNotas.total ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhuma nota de entrada encontrada.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <th className="w-24 px-3 py-2">NF</th>
                <th className="px-3 py-2">Fornecedor</th>
                <th className="hidden w-36 px-3 py-2 md:table-cell">Filial</th>
                <th className="hidden w-24 px-3 py-2 sm:table-cell">Emissão</th>
                <th className="w-28 px-3 py-2 text-right">Valor</th>
                <th className="hidden w-24 px-3 py-2 text-right sm:table-cell">Situação</th>
                <th className="w-10 px-2 py-2" aria-label="Ações" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginacaoNotas.itensPagina.map((n) => (
                <tr key={n.id} className="cursor-pointer transition-colors hover:bg-muted/30" onClick={() => abrir(n)}>
                  <td className="px-3 py-2 font-medium tabular-nums text-foreground">
                    <span className="truncate block">{n.numero || "s/n"}</span>
                    <span className="text-[10px] font-normal text-muted-foreground">{n.origem === "xml" ? "XML" : "Manual"}</span>
                  </td>
                  <td className="px-3 py-2 min-w-0">
                    <p className="truncate font-medium text-foreground">{n.empresas ? nomeEmpresa(n.empresas) : n.participante_nome}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground md:hidden">
                      <span className="truncate">{n.unidades?.nome ?? "Sem filial"}</span>
                      <span className="sm:hidden">• {dataBr(n.data_emissao)}</span>
                    </div>
                  </td>
                  <td className="hidden px-3 py-2 text-xs text-muted-foreground md:table-cell">
                    <span className="truncate block">{n.unidades?.nome ?? "Sem filial"}</span>
                  </td>
                  <td className="hidden px-3 py-2 text-xs tabular-nums text-muted-foreground sm:table-cell">{dataBr(n.data_emissao)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground">{brl(n.valor_total)}</td>
                  <td className="hidden px-3 py-2 text-right sm:table-cell">
                    <Badge variant={n.status === "lancada" ? "default" : "outline"} className="text-[11px]">
                      {n.status === "lancada" ? "Lançada" : n.status === "cancelada" ? "Cancelada" : "Rascunho"}
                    </Badge>
                  </td>
                  <td className="px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {n.status !== "lancada" && (
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setExcluir(n)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PaginacaoEstoque
        paginaAtual={paginacaoNotas.paginaAtual}
        totalPaginas={paginacaoNotas.totalPaginas}
        inicioExibido={paginacaoNotas.inicioExibido}
        fimExibido={paginacaoNotas.fimExibido}
        total={paginacaoNotas.total}
        porPagina={porPagina}
        onMudarPagina={setPagina}
        onMudarPorPagina={setPorPagina}
        rotuloItem="notas"
      />

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader><DialogTitle>{somenteLeitura ? "Nota de entrada lançada" : "Entrada de NF-e"}</DialogTitle></DialogHeader>
          {edit && <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <div className="col-span-2"><Label>Unidade de entrada *</Label><Select disabled={somenteLeitura} value={unidadeId||undefined} onValueChange={setUnidadeId}><SelectTrigger><SelectValue placeholder="Escolha a unidade"/></SelectTrigger><SelectContent>{unidades.map(u=><SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent></Select></div>
              <div className="col-span-2"><Label>Fornecedor *</Label><Select disabled={somenteLeitura} value={edit.empresa_id} onValueChange={async (v) => setEdit({ ...edit, empresa_id: v, itens: edit.origem === "xml" ? await dePara(v, edit.itens) : edit.itens })}><SelectTrigger><SelectValue placeholder={edit.participante_nome || "Escolha"} /></SelectTrigger><SelectContent>{fornecedores.map((f) => <SelectItem key={f.id} value={f.id}>{nomeEmpresa(f)}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Número</Label><Input disabled={somenteLeitura || edit.origem === "xml"} value={edit.numero ?? ""} onChange={(e) => setEdit({ ...edit, numero: e.target.value })} /></div>
              <div><Label>Emissão</Label><Input type="date" disabled={somenteLeitura || edit.origem === "xml"} value={edit.data_emissao ?? ""} onChange={(e) => setEdit({ ...edit, data_emissao: e.target.value })} /></div>
            </div>
            {edit.chave && <p className="break-all text-xs text-muted-foreground">Chave {edit.chave}</p>}
            <div className="space-y-2">
              {edit.itens.map((i: ItemEdit, k: number) => (
                <Card key={k}><CardContent className="grid grid-cols-2 gap-2 p-2.5 md:grid-cols-6">
                  <div className="col-span-2 min-w-0 md:col-span-2">
                    {edit.origem === "manual" && !somenteLeitura ? <Input placeholder="Descrição" value={i.descricao} onChange={(e) => setItem(k, { descricao: e.target.value })} /> : <p className="text-sm font-medium">{i.descricao}<span className="block text-xs text-muted-foreground">{i.codigo} • NCM {i.ncm || "—"} • CFOP {i.cfop || "—"}</span></p>}
                  </div>
                  <div className="col-span-2 space-y-1">{i.partes?.length ? <p className="text-xs font-medium text-primary">Desmembrado em {i.partes.length} produtos</p> : <SeletorProdutoBusca produtos={produtos} disabled={somenteLeitura} value={i.produto_id} placeholder="Vincular produto" className={`w-full ${i.produto_id ? "" : "border-destructive"}`} onChange={(v) => setItem(k, { produto_id: v, ...(edit.origem === "manual" && !i.descricao ? { descricao: produtos.find((p: any) => p.id === v)?.nome } : {}) })} />}
                    {!somenteLeitura && <div className="flex flex-wrap gap-1">
                      {!i.partes?.length && <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setNovoProd({ idx: k, nome: i.descricao, codigo: i.codigo, unidade: i.unidade ?? "", ncm: i.ncm ?? "" })}><PackagePlus className="mr-1 h-3.5 w-3.5" />Criar produto</Button>}
                      {i.partes?.length ? <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setItem(k, { partes: undefined })}><X className="mr-1 h-3.5 w-3.5" />Desfazer desmembramento</Button>
                        : <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { const pc = percentuaisIguais(2); setItem(k, { partes: [{ produto_id: i.produto_id, quantidade: i.quantidade * (i.fator || 1), percentual: pc[0] }, { produto_id: "", quantidade: 1, percentual: pc[1] }] }); }}><Split className="mr-1 h-3.5 w-3.5" />Desmembrar</Button>}
                    </div>}</div>
                  <div><Label className="text-xs">Qtd {i.unidade}</Label><Input type="number" disabled={somenteLeitura || edit.origem === "xml"} value={i.quantidade} onChange={(e) => setItem(k, { quantidade: Number(e.target.value), valorTotal: Number(e.target.value) * i.valorUnitario })} /></div>
                  <div><Label className="text-xs">Converter: 1 {i.unidade || "un"} =</Label><Input type="number" disabled={somenteLeitura || !!i.partes?.length} value={i.fator} onChange={(e) => setItem(k, { fator: Number(e.target.value) || 1 })} /></div>
                  <div><Label className="text-xs">Valor unit.</Label><Input type="number" step="0.01" disabled={somenteLeitura || edit.origem === "xml"} value={i.valorUnitario} onChange={(e) => setItem(k, { valorUnitario: Number(e.target.value), valorTotal: Number(e.target.value) * i.quantidade })} /></div>
                  <div className="flex items-end justify-between gap-1 text-sm md:col-span-1"><span>{brl(i.valorTotal)}</span>{edit.origem === "manual" && !somenteLeitura && <Button size="icon" variant="ghost" onClick={() => setEdit({ ...edit, itens: edit.itens.filter((_: any, x: number) => x !== k) })}><Trash2 className="h-4 w-4" /></Button>}</div>
                  {i.partes?.length ? <div className="col-span-2 space-y-1.5 rounded-md border border-dashed p-2 md:col-span-6">
                    <p className="text-xs text-muted-foreground">Informe quanto entra de cada produto (na unidade do estoque) e quanto do custo do item ({brl(i.valorTotal)}) vai para cada um.</p>
                    {i.partes.map((pt, j) => { const upd = (c: Partial<ParteEntrada>) => setItem(k, { partes: i.partes!.map((x, y) => (y === j ? { ...x, ...c } : x)) }); return (
                      <div key={j} className="grid grid-cols-[1fr_auto] gap-1.5 sm:grid-cols-[1fr_7rem_6rem_auto] sm:items-end">
                        <SeletorProdutoBusca produtos={produtos} disabled={somenteLeitura} value={pt.produto_id} placeholder="Produto" className={`w-full ${pt.produto_id ? "" : "border-destructive"}`} onChange={(v) => upd({ produto_id: v })} />
                        <Button size="icon" variant="ghost" className="sm:order-last" disabled={somenteLeitura || i.partes!.length <= 2} onClick={() => setItem(k, { partes: i.partes!.filter((_, y) => y !== j) })}><Trash2 className="h-4 w-4" /></Button>
                        <div><Label className="text-xs">Qtd ({produtos.find((p: any) => p.id === pt.produto_id)?.unidade ?? "un"})</Label><Input type="number" disabled={somenteLeitura} value={pt.quantidade} onChange={(e) => upd({ quantidade: Number(e.target.value) })} /></div>
                        <div><Label className="text-xs">% do custo</Label><Input type="number" step="0.01" disabled={somenteLeitura} value={pt.percentual} onChange={(e) => upd({ percentual: Number(e.target.value) })} /></div>
                      </div>); })}
                    {!somenteLeitura && <div className="flex flex-wrap gap-1">
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setItem(k, { partes: [...i.partes!, { produto_id: "", quantidade: 1, percentual: 0 }] })}><Plus className="mr-1 h-3.5 w-3.5" />Produto</Button>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { const pc = percentuaisIguais(i.partes!.length); setItem(k, { partes: i.partes!.map((x, y) => ({ ...x, percentual: pc[y] })) }); }}>Ratear custo igual</Button>
                    </div>}
                    {errosDesmembramento(i.partes).map((er) => <p key={er} className="text-xs text-destructive">{er}</p>)}
                  </div>
                  : <p className="col-span-2 text-xs text-muted-foreground md:col-span-6">Conversão: 1 {i.unidade || "un"} da nota = {qtd(i.fator || 1)} {produtos.find((p: any) => p.id === i.produto_id)?.unidade ?? "un"} no estoque • Entra no estoque: {qtd(i.quantidade * (i.fator || 1))} {produtos.find((p: any) => p.id === i.produto_id)?.unidade ?? ""}</p>}
                </CardContent></Card>
              ))}
              {edit.origem === "manual" && !somenteLeitura && <Button size="sm" variant="outline" onClick={() => setEdit({ ...edit, itens: [...edit.itens, { codigo: "", descricao: "", quantidade: 1, valorUnitario: 0, valorTotal: 0, produto_id: "", fator: 1 }] })}><Plus className="mr-1 h-4 w-4" />Item</Button>}
            </div>
            <p className="text-right font-medium">Total: {brl(edit.totais?.nota ?? total(edit))}</p>
            {edit.origem === "xml" && <AuditoriaEntradaNfe edit={edit} produtos={produtos} estabelecimentoId={ctx.estabelecimentoId} />}
          </div>}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEdit(null)}>Fechar</Button>
            {!somenteLeitura && <><Button variant="outline" onClick={() => salvar(false)}>Salvar rascunho</Button><Button onClick={() => salvar(true)}><CheckCircle2 className="mr-1 h-4 w-4" />Conferir entrada</Button></>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!novoProd} onOpenChange={(o) => !o && setNovoProd(null)}>
        <DialogContent><DialogHeader><DialogTitle>Criar produto a partir da nota</DialogTitle></DialogHeader>
          {novoProd && <div className="grid gap-2 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Nome</Label><Input value={novoProd.nome} onChange={(e) => setNovoProd({ ...novoProd, nome: e.target.value })} /></div>
            <div><Label>Código (SKU)</Label><Input value={novoProd.codigo} onChange={(e) => setNovoProd({ ...novoProd, codigo: e.target.value })} /></div>
            <div><Label>Unidade do estoque</Label><Input value={novoProd.unidade} onChange={(e) => setNovoProd({ ...novoProd, unidade: e.target.value.toUpperCase() })} placeholder="UN, KG, PCT…" /></div>
            <div><Label>NCM</Label><Input value={novoProd.ncm} onChange={(e) => setNovoProd({ ...novoProd, ncm: e.target.value })} /></div>
            <p className="text-xs text-muted-foreground sm:col-span-2">O produto é criado como matéria-prima e já fica vinculado a este fornecedor ao dar entrada. Complete o restante (fiscal, preços) depois em Produtos.</p>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setNovoProd(null)}>Cancelar</Button><Button onClick={async () => {
            if (!novoProd.nome?.trim()) return toast.error("Informe o nome");
            if (!novoProd.unidade?.trim()) return toast.error("Informe a unidade");
            const r = await sb.from("produtos").insert({ estabelecimento_id: ctx.estabelecimentoId, nome: novoProd.nome.trim(), codigo: novoProd.codigo?.trim() || null, unidade: novoProd.unidade.trim(), ncm: soDig(novoProd.ncm) || null, ativo: true, materia_prima: true, comercializavel: false, produzido: false }).select("id").single();
            if (r.error) return toast.error(r.error.message);
            await onMudou(); setItem(novoProd.idx, { produto_id: r.data.id, fator: 1 }); setNovoProd(null); toast.success("Produto criado e vinculado ao item");
          }}>Criar e vincular</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <DeleteConfirmDialog open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} onConfirm={async () => { await sb.from("notas_fiscais").delete().eq("id", excluir.id); setExcluir(null); carregar(); }} title="Excluir nota" description="O rascunho da nota será excluído." />
    </div>
  );
}

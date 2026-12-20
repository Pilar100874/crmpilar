import { useMemo, useState, type ReactNode } from "react";
import {
  Box,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Layers,
  Lock,
  Minus,
  Package,
  Plus,
  RotateCw,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SeletorSentidoVisual, rotuloSentidoObrigatorio } from "@/components/cubagem/SeletorSentidoVisual";
import { TIPOS_MERCADORIA_3D, type TipoMercadoria3D } from "@/lib/cubagem/simuladorStore";
import { formatarCubagem, type DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import { volumeDoProduto, type VolumeCarga } from "@/lib/cubagem/planejamentoCarga";
import { corPorEntrega } from "@/lib/cubagem/coresModos";
import { SEPARACOES_CARGA, type SeparacaoCarga } from "@/lib/cubagem/separacaoCarga";
import { qtd } from "@/lib/estoque/contexto";
import { cn } from "@/lib/utils";

export type ProdutoWizard = DadosCubagemProduto & {
  id: string;
  nome: string;
  sku: string | null;
  sku_secundario: string | null;
};

export interface GrupoConsolidacao {
  nome: string;
  tipo: "caixa" | "palete";
  comprimento: number;
  largura: number;
  altura: number;
  peso: number;
}

interface Props {
  nomePlano: string;
  onChangeNomePlano: (nome: string) => void;
  produtosFiltrados: ProdutoWizard[];
  busca: string;
  onChangeBusca: (busca: string) => void;
  linhas: VolumeCarga[];
  selecionado: string;
  onSelecionar: (id: string) => void;
  selecoes: string[];
  onChangeSelecoes: (ids: string[]) => void;
  onAdicionar: (v: VolumeCarga) => void;
  onAdicionarAvulso: () => void;
  onAlterar: (id: string, d: Partial<VolumeCarga>) => void;
  onSolicitarExclusao: (v: VolumeCarga) => void;
  agrupando: boolean;
  onChangeAgrupando: (v: boolean) => void;
  grupo: GrupoConsolidacao;
  onChangeGrupo: (g: GrupoConsolidacao) => void;
  onConfirmarConsolidacao: () => void;
  onIniciarConsolidacao: () => void;
  /** Como a carga é organizada no veículo (por pedido é o padrão). */
  separacao: SeparacaoCarga;
  onChangeSeparacao: (s: SeparacaoCarga) => void;
  /** Seleção de pedidos exibida na primeira coluna. */
  painelPedidos: ReactNode;
}

export function EtapaVolumesWizard({
  nomePlano,
  onChangeNomePlano,
  produtosFiltrados,
  busca,
  onChangeBusca,
  linhas,
  selecionado,
  onSelecionar,
  selecoes,
  onChangeSelecoes,
  onAdicionar,
  onAdicionarAvulso,
  onAlterar,
  onSolicitarExclusao,
  agrupando,
  onChangeAgrupando,
  grupo,
  onChangeGrupo,
  onConfirmarConsolidacao,
  onIniciarConsolidacao,
  separacao,
  onChangeSeparacao,
  painelPedidos,
}: Props) {
  const [sentidoAbertoId, setSentidoAbertoId] = useState<string | null>(null);
  const [origem, setOrigem] = useState<"pedidos" | "produtos">("pedidos");

  // Lista separada por pedido (padrão) ou por produto, na mesma lógica usada dentro do veículo
  const gruposVolumes = useMemo(() => {
    const grupos = new Map<string, { chave: string; titulo: string; ordem: number | null; linhas: VolumeCarga[] }>();
    for (const l of linhas) {
      const ordem = Math.max(1, Math.round(l.ordemEntrega ?? 1));
      const chave = separacao === "produto"
        ? `produto:${l.produtoIds.length ? [...l.produtoIds].sort().join("+") : l.id}`
        : l.pedidoId ? `pedido:${l.pedidoId}` : `entrega:${ordem}`;
      const titulo = separacao === "produto"
        ? l.nome
        : l.pedidoId
          ? `${l.pedidoRotulo || "Pedido"}${l.cliente ? ` · ${l.cliente}` : ""}`
          : "Volumes sem pedido";
      const g = grupos.get(chave) ?? { chave, titulo, ordem: separacao === "produto" ? null : ordem, linhas: [] };
      g.linhas.push(l);
      grupos.set(chave, g);
    }
    const lista = [...grupos.values()];
    if (separacao === "pedido") lista.sort((a, b) => (a.ordem ?? 1) - (b.ordem ?? 1));
    return lista;
  }, [linhas, separacao]);

  const atual = linhas.find((l) => l.id === selecionado);
  const totalVolumes = linhas.reduce((n, l) => n + (Number(l.quantidade) || 0), 0);
  const pesoTotalKg = linhas.reduce((n, l) => n + (Number(l.peso) || 0) * (Number(l.quantidade) || 0), 0);
  const volumeTotalM3 = linhas.reduce(
    (n, l) => n + ((Number(l.comprimento) || 0) * (Number(l.largura) || 0) * (Number(l.altura) || 0) * (Number(l.quantidade) || 0)) / 1e6,
    0,
  );

  return (
    <div className="space-y-4 p-3 sm:p-5">
      {/* Identificação e resumo da carga */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <Label htmlFor="carga-nome" className="text-xs font-medium text-sim-muted">
            Nome do planejamento *
          </Label>
          <Input
            id="carga-nome"
            aria-label="Nome do planejamento"
            value={nomePlano}
            onChange={(e) => onChangeNomePlano(e.target.value)}
            placeholder="Ex.: Entrega Rota Sul — 04/12"
            className="mt-1 h-9 border-sim-border bg-sim-bg text-sm text-sim-text placeholder:text-sim-muted"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-sim-border bg-sim-panel px-3 py-1.5 text-center">
            <p className="text-[10px] font-semibold uppercase text-sim-muted">Volumes</p>
            <p className="text-sm font-bold text-sim-text">{totalVolumes}</p>
          </div>
          <div className="rounded-lg border border-sim-border bg-sim-panel px-3 py-1.5 text-center">
            <p className="text-[10px] font-semibold uppercase text-sim-muted">Peso total</p>
            <p className="text-sm font-bold text-sim-text">{qtd(pesoTotalKg)} kg</p>
          </div>
          <div className="rounded-lg border border-sim-border bg-sim-panel px-3 py-1.5 text-center">
            <p className="text-[10px] font-semibold uppercase text-sim-muted">Cubagem</p>
            <p className="text-sm font-bold text-sim-text">{formatarCubagem(volumeTotalM3)}</p>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)_300px]">
        {/* Coluna 1: Catálogo de produtos */}
        <section className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-sim-border bg-sim-panel p-3">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sim-text">
            <Package className="h-3.5 w-3.5 text-primary" />
            Adicionar à carga
          </h2>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-sim-bg p-0.5" role="group" aria-label="Adicionar por">
            {([["pedidos", "Pedidos", ClipboardList], ["produtos", "Produtos", Package]] as const).map(([id, rotulo, Icone]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={origem === id ? "default" : "ghost"}
                aria-pressed={origem === id}
                className={cn("h-8 text-xs", origem !== id && "text-sim-muted hover:bg-sim-border hover:text-sim-text")}
                onClick={() => setOrigem(id)}
              >
                <Icone className="mr-1.5 h-3.5 w-3.5" />
                {rotulo}
              </Button>
            ))}
          </div>
          {origem === "pedidos" ? painelPedidos : (<>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-sim-muted" />
            <Input
              aria-label="Buscar produtos para carga"
              placeholder="Buscar nome ou SKU"
              value={busca}
              onChange={(e) => onChangeBusca(e.target.value)}
              className="h-8 border-sim-border bg-sim-bg pl-8 text-xs text-sim-text placeholder:text-sim-muted"
            />
          </div>
          <div className="max-h-72 divide-y divide-sim-border/60 overflow-y-auto rounded-md border border-sim-border bg-sim-bg/70">
            {produtosFiltrados.map((p) => (
              <div key={p.id} className="flex min-w-0 items-center gap-2 p-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-sim-text" title={p.nome}>
                    {p.nome}
                  </p>
                  <p className="truncate text-[10px] text-sim-muted">{p.sku || p.sku_secundario || "Sem SKU"}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-sim-text hover:bg-sim-border"
                  title={`Adicionar ${p.nome}`}
                  onClick={() => onAdicionar(volumeDoProduto(p))}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            {!produtosFiltrados.length && <p className="p-3 text-xs text-sim-muted">Nenhum produto encontrado.</p>}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-full border-sim-border bg-sim-bg text-xs text-sim-text hover:bg-sim-border"
            onClick={onAdicionarAvulso}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Volume avulso / embalagem
          </Button>
          </>)}
        </section>

        {/* Coluna 2: Volumes adicionados na carga */}
        <section className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-sim-border bg-sim-panel p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-sim-text">
              Volumes na carga ({linhas.length} {linhas.length === 1 ? "item" : "itens"})
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selecoes.length}
              className="h-7 border-sim-border bg-sim-bg px-2 text-[11px] text-sim-text hover:bg-sim-border"
              onClick={onIniciarConsolidacao}
            >
              <Layers className="mr-1 h-3 w-3" />
              Consolidar selecionados
            </Button>
          </div>

          {/* Como a carga é separada dentro do veículo */}
          <div className="rounded-md border border-sim-border/70 bg-sim-bg/60 p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-sim-text">Separar a carga</span>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-sim-panel p-0.5" role="group" aria-label="Separar a carga">
                {SEPARACOES_CARGA.map((s) => (
                  <Button
                    key={s.valor}
                    type="button"
                    size="sm"
                    variant={separacao === s.valor ? "default" : "ghost"}
                    aria-pressed={separacao === s.valor}
                    className={cn("h-8 px-3 text-xs", separacao !== s.valor && "text-sim-muted hover:bg-sim-border hover:text-sim-text")}
                    onClick={() => onChangeSeparacao(s.valor)}
                  >
                    {s.rotulo}
                  </Button>
                ))}
              </div>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-sim-muted">
              {SEPARACOES_CARGA.find((s) => s.valor === separacao)?.descricao}
            </p>
          </div>

          {gruposVolumes.map((g) => (
          <div key={g.chave} className="space-y-2">
            <div className="flex min-w-0 items-center gap-2 border-b border-sim-border/70 pb-1">
              {g.ordem !== null && (
                <span
                  className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded px-1 text-[10px] font-bold text-black"
                  style={{ backgroundColor: corPorEntrega(g.ordem) }}
                  title={`${g.ordem}ª entrega`}
                >
                  {g.ordem}ª
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-sim-text" title={g.titulo}>{g.titulo}</span>
              <span className="shrink-0 text-[10px] text-sim-muted">
                {g.linhas.reduce((n, l) => n + (Number(l.quantidade) || 0), 0)} vol. · {qtd(g.linhas.reduce((n, l) => n + (Number(l.peso) || 0) * (Number(l.quantidade) || 0), 0))} kg
              </span>
            </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {g.linhas.map((l) => {
              const sentidoTravado = Boolean(l.sentidoObrigatorio && l.sentidoObrigatorio !== "livre");
              const sentidoExpandido = sentidoAbertoId === l.id;
              return (
                <div
                  key={l.id}
                  className={cn(
                    "space-y-2.5 rounded-lg border p-2.5 transition-colors",
                    l.id === selecionado ? "border-primary/60 bg-primary/5" : "border-sim-border bg-sim-bg/70",
                  )}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <Checkbox
                      aria-label={`Selecionar ${l.nome}`}
                      checked={selecoes.includes(l.id)}
                      onCheckedChange={(v) => onChangeSelecoes(v ? [...selecoes, l.id] : selecoes.filter((id) => id !== l.id))}
                      className="mt-0.5"
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        onSelecionar(l.id);
                        onChangeAgrupando(false);
                      }}
                    >
                      <span className="block break-words text-xs font-semibold leading-snug text-sim-text">{l.nome}</span>
                      <span className="mt-0.5 block text-[11px] text-sim-muted">
                        {qtd(l.comprimento)}×{qtd(l.largura)}×{qtd(l.altura)} cm · {qtd(l.peso * l.quantidade)} kg
                        {l.destino ? ` · ${l.destino}` : ""}
                        {separacao === "produto" && l.pedidoRotulo ? ` · ${l.pedidoRotulo}` : ""}
                      </span>
                    </button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0 text-destructive hover:bg-sim-border"
                      title={`Remover ${l.nome}`}
                      onClick={() => onSolicitarExclusao(l)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {/* Quantidade */}
                  <div className="flex items-center justify-between gap-2 rounded-md border border-sim-border/70 bg-sim-panel/70 px-2 py-1.5">
                    <Label htmlFor={`qtd-prod-${l.id}`} className="text-[11px] font-medium text-sim-muted">
                      Quantidade ({l.tipo === "individual" ? "un" : l.tipo})
                    </Label>
                    <div className="flex items-center gap-1">
                      <Button type="button" size="icon" variant="outline" aria-label={`Diminuir quantidade de ${l.nome}`} className="h-7 w-7 border-sim-border bg-sim-bg" disabled={l.quantidade <= 1} onClick={() => onAlterar(l.id, { quantidade: Math.max(1, l.quantidade - 1) })}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Input
                        id={`qtd-prod-${l.id}`}
                        aria-label={`Quantidade de ${l.nome}`}
                        type="number"
                        min="1"
                        step="1"
                        value={l.quantidade}
                        onChange={(e) => onAlterar(l.id, { quantidade: Number(e.target.value) })}
                        className="h-7 w-14 border-sim-border bg-sim-bg px-1.5 text-center text-xs font-medium text-sim-text"
                      />
                      <Button type="button" size="icon" variant="outline" aria-label={`Aumentar quantidade de ${l.nome}`} className="h-7 w-7 border-sim-border bg-sim-bg" onClick={() => onAlterar(l.id, { quantidade: l.quantidade + 1 })}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>

                  {/* Ordem de entrega */}
                  <div className="flex items-center justify-between gap-2 rounded-md border border-sim-border/70 bg-sim-panel/70 px-2 py-1.5">
                    <div className="min-w-0">
                      <Label htmlFor={`entrega-prod-${l.id}`} className="block text-[11px] font-medium text-sim-muted">
                        Ordem de entrega
                      </Label>
                      <span className="block text-[10px] text-sim-muted">
                        {(l.ordemEntrega ?? 1) === 1 ? "1ª a sair (porta)" : `${l.ordemEntrega}ª parada na rota`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button type="button" size="icon" variant="outline" aria-label={`Diminuir ordem de entrega de ${l.nome}`} className="h-7 w-7 border-sim-border bg-sim-bg" disabled={(l.ordemEntrega ?? 1) <= 1} onClick={() => onAlterar(l.id, { ordemEntrega: Math.max(1, (l.ordemEntrega ?? 1) - 1) })}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Input
                        id={`entrega-prod-${l.id}`}
                        aria-label={`Ordem de entrega de ${l.nome}`}
                        type="number"
                        min="1"
                        step="1"
                        value={l.ordemEntrega ?? 1}
                        onChange={(e) => onAlterar(l.id, { ordemEntrega: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                        className="h-7 w-14 border-sim-border bg-sim-bg px-1.5 text-center text-xs font-medium text-sim-text"
                      />
                      <Button type="button" size="icon" variant="outline" aria-label={`Aumentar ordem de entrega de ${l.nome}`} className="h-7 w-7 border-sim-border bg-sim-bg" onClick={() => onAlterar(l.id, { ordemEntrega: (l.ordemEntrega ?? 1) + 1 })}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>

                  {/* Manter agrupado */}
                  <div className="flex items-center justify-between gap-2 rounded-md border border-sim-border/70 bg-sim-panel/70 px-2 py-1.5">
                    <div className="min-w-0">
                      <Label htmlFor={`agrupar-prod-${l.id}`} className="block text-[11px] font-medium text-sim-muted">
                        Manter agrupado
                      </Label>
                      <span className="block text-[10px] text-sim-muted">
                        {l.manterAgrupado ? "Unidades juntas no baú" : "Pode intercalar na carga"}
                      </span>
                    </div>
                    <Switch
                      id={`agrupar-prod-${l.id}`}
                      aria-label={`Manter ${l.nome} agrupado`}
                      checked={Boolean(l.manterAgrupado)}
                      onCheckedChange={(manterAgrupado) => onAlterar(l.id, { manterAgrupado })}
                    />
                  </div>

                  {/* Orientação e sentido visual */}
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={!l.permiteQualquerAngulo ? "default" : "outline"}
                        className="h-8 px-2 text-xs"
                        onClick={() =>
                          onAlterar(l.id, {
                            permiteQualquerAngulo: false,
                            ...(l.sentidoObrigatorio === "deitado_longitudinal" || l.sentidoObrigatorio === "deitado_transversal"
                              ? { sentidoObrigatorio: "livre" }
                              : {}),
                          })
                        }
                      >
                        Lado para cima
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={l.permiteQualquerAngulo ? "default" : "outline"}
                        className="h-8 px-2 text-xs"
                        onClick={() => onAlterar(l.id, { permiteQualquerAngulo: true })}
                      >
                        Qualquer ângulo
                      </Button>
                    </div>

                    <button
                      type="button"
                      aria-expanded={sentidoExpandido}
                      onClick={() => setSentidoAbertoId((curr) => (curr === l.id ? null : l.id))}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                        sentidoTravado
                          ? "border-primary/50 bg-primary/15 text-primary"
                          : "border-sim-border bg-sim-panel/70 text-sim-muted hover:text-sim-text",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        {sentidoTravado ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <RotateCw className="h-3.5 w-3.5 shrink-0" />}
                        <span className="truncate">Sentido: {rotuloSentidoObrigatorio(l.sentidoObrigatorio, l.formato)}</span>
                      </span>
                      {sentidoExpandido ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                    </button>
                  </div>

                  {sentidoExpandido && (
                    <SeletorSentidoVisual volume={l} onChange={(sentidoObrigatorio) => onAlterar(l.id, { sentidoObrigatorio })} />
                  )}
                </div>
              );
            })}
          </div>
          </div>
          ))}

          {!linhas.length && (
            <div className="rounded-lg border border-dashed border-sim-border bg-sim-bg/50 py-10 text-center text-sim-muted">
              <Box className="mx-auto mb-2 h-7 w-7 opacity-60" />
              <p className="text-xs font-medium">Nenhum volume adicionado ainda.</p>
              <p className="mt-1 text-[11px]">Selecione pedidos ou produtos à esquerda, ou crie um volume avulso para continuar.</p>
            </div>
          )}
        </section>

        {/* Coluna 3: Propriedades do volume ou consolidação */}
        <section className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-sim-border bg-sim-panel p-3">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sim-text">
            <Box className="h-3.5 w-3.5 text-primary" />
            {agrupando ? `Consolidar ${selecoes.length} item(ns)` : "Propriedades do volume"}
          </h2>

          {agrupando ? (
            <div className="space-y-2.5">
              <div>
                <Label htmlFor="grupo-nome" className="text-[11px] text-sim-muted">Identificação *</Label>
                <Input id="grupo-nome" value={grupo.nome} onChange={(e) => onChangeGrupo({ ...grupo, nome: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
              </div>
              <div>
                <Label className="text-[11px] text-sim-muted">Tipo</Label>
                <Select value={grupo.tipo} onValueChange={(tipo) => onChangeGrupo({ ...grupo, tipo: tipo as "caixa" | "palete" })}>
                  <SelectTrigger className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="caixa">Caixa</SelectItem>
                    <SelectItem value="palete">Palete</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(["comprimento", "largura", "altura", "peso"] as const).map((c) => (
                  <div key={c}>
                    <Label htmlFor={`grupo-${c}`} className="text-[11px] text-sim-muted">
                      {c === "peso" ? "Peso bruto (kg)" : `${c[0]!.toUpperCase()}${c.slice(1)} (cm)`} *
                    </Label>
                    <Input
                      id={`grupo-${c}`}
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={grupo[c] || ""}
                      onChange={(e) => onChangeGrupo({ ...grupo, [c]: Number(e.target.value) })}
                      className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <Button type="button" size="sm" className="flex-1 text-xs" onClick={onConfirmarConsolidacao}>Confirmar</Button>
                <Button type="button" size="sm" variant="outline" className="border-sim-border bg-sim-bg text-xs text-sim-text" onClick={() => onChangeAgrupando(false)}>Cancelar</Button>
              </div>
            </div>
          ) : atual ? (
            <div className="space-y-2.5">
              <div>
                <Label htmlFor="volume-nome" className="text-[11px] text-sim-muted">Identificação *</Label>
                <Input id="volume-nome" value={atual.nome} onChange={(e) => onAlterar(atual.id, { nome: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
              </div>
              <div>
                <Label className="text-[11px] text-sim-muted">Representação 3D</Label>
                <Select
                  value={atual.embalagem ?? "caixa_papelao"}
                  onValueChange={(v) => {
                    const formato = v === "tambor" || v === "bobina" ? "cilindrico" : "retangular";
                    const diam = Math.max(atual.largura, atual.comprimento);
                    onAlterar(atual.id, {
                      embalagem: v as TipoMercadoria3D,
                      formato,
                      ...(formato === "cilindrico" ? { largura: diam, comprimento: diam } : {}),
                      ...(formato === "cilindrico" && atual.sentidoObrigatorio === "transversal" ? { sentidoObrigatorio: "longitudinal" } : {}),
                    });
                  }}
                >
                  <SelectTrigger className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" aria-label="Tipo visual 3D do volume">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_MERCADORIA_3D.map((t) => (
                      <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(["comprimento", "largura", "altura", "peso"] as const).map((c) => (
                  <div key={c}>
                    <Label htmlFor={`volume-${c}`} className="text-[11px] text-sim-muted">
                      {c === "peso" ? "Peso (kg)" : `${c[0]!.toUpperCase()}${c.slice(1)} (cm)`} *
                    </Label>
                    <Input
                      id={`volume-${c}`}
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={atual[c] || ""}
                      onChange={(e) => onAlterar(atual.id, { [c]: Number(e.target.value) })}
                      className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="volume-destino" className="text-[11px] text-sim-muted">Destino / rota</Label>
                  <Input id="volume-destino" value={atual.destino} onChange={(e) => onAlterar(atual.id, { destino: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
                </div>
                <div>
                  <Label htmlFor="volume-cliente" className="text-[11px] text-sim-muted">Cliente</Label>
                  <Input id="volume-cliente" value={atual.cliente ?? ""} onChange={(e) => onAlterar(atual.id, { cliente: e.target.value })} className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text" />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-md border border-sim-border bg-sim-bg/60 px-2.5 py-2">
                <Label htmlFor="volume-fragil" className="text-xs text-sim-text">Mercadoria frágil</Label>
                <Switch id="volume-fragil" checked={Boolean(atual.fragil)} onCheckedChange={(fragil) => onAlterar(atual.id, { fragil })} />
              </div>
              <div className="space-y-2 rounded-md border border-sim-border bg-sim-bg/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="volume-empilhar" className="text-xs text-sim-text">Permite empilhar em cima</Label>
                  <Switch
                    id="volume-empilhar"
                    checked={Boolean(atual.permiteEmpilharEmCima)}
                    onCheckedChange={(checked) => onAlterar(atual.id, {
                      permiteEmpilharEmCima: checked,
                      pesoMaximoEmCimaKg: checked ? (atual.pesoMaximoEmCimaKg ?? null) : null,
                    })}
                  />
                </div>
                {atual.permiteEmpilharEmCima && (
                  <div className="space-y-2 border-t border-sim-border/60 pt-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <Button type="button" size="sm" variant={atual.pesoMaximoEmCimaKg == null ? "default" : "outline"} className="h-7 text-[11px]" onClick={() => onAlterar(atual.id, { pesoMaximoEmCimaKg: null })}>
                        Sem limite
                      </Button>
                      <Button type="button" size="sm" variant={atual.pesoMaximoEmCimaKg != null ? "default" : "outline"} className="h-7 text-[11px]" onClick={() => onAlterar(atual.id, { pesoMaximoEmCimaKg: atual.pesoMaximoEmCimaKg ?? 50 })}>
                        Limite (kg)
                      </Button>
                    </div>
                    {atual.pesoMaximoEmCimaKg != null && (
                      <div>
                        <Label htmlFor="volume-peso-empilhamento" className="text-[11px] text-sim-muted">Peso máx. em cima (kg) *</Label>
                        <Input
                          id="volume-peso-empilhamento"
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={atual.pesoMaximoEmCimaKg || ""}
                          onChange={(e) => onAlterar(atual.id, { pesoMaximoEmCimaKg: Number(e.target.value) })}
                          className="mt-1 h-8 border-sim-border bg-sim-bg text-xs text-sim-text"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-sim-muted">Clique em um volume da lista para ajustar medidas, peso ou empilhamento.</p>
          )}
        </section>
      </div>
    </div>
  );
}
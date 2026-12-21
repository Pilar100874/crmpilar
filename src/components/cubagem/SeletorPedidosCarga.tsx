import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ClipboardList, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import type { DadosCubagemProduto } from "@/lib/cubagem/calculosCubagem";
import type { VolumeCarga } from "@/lib/cubagem/planejamentoCarga";
import { corPorEntrega } from "@/lib/cubagem/coresModos";
import {
  linhasDoPedido,
  pedidosNaCarga,
  proximaOrdemEntrega,
  type ResumoPedidoNaCarga,
} from "@/lib/cubagem/separacaoCarga";
import { qtd } from "@/lib/estoque/contexto";
import { validarPedidosParaCarga } from "@/lib/estoque/preparacaoCarga";

type ProdutoCarga = DadosCubagemProduto & { id: string; nome: string; sku?: string | null };
interface PedidoOpcao {
  id: string;
  etapa: string | null;
  created_at: string | null;
  cliente: string;
}

interface Props {
  estabelecimentoId: string | null | undefined;
  produtos: ProdutoCarga[];
  linhas: VolumeCarga[];
  onAdicionarPedido: (linhas: VolumeCarga[]) => void;
  onRemoverPedido: (pedidoId: string) => void;
  onMoverPedido: (pedidoId: string, direcao: -1 | 1) => void;
}

const numeroPedido = (id: string) => `#${id.slice(0, 8)}`;
const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Escolha dos pedidos que entram na carga; só lê os pedidos, nunca os altera. */
export function SeletorPedidosCarga({ estabelecimentoId, produtos, linhas, onAdicionarPedido, onRemoverPedido, onMoverPedido }: Props) {
  const [pedidos, setPedidos] = useState<PedidoOpcao[] | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [carregandoId, setCarregandoId] = useState("");
  const [remover, setRemover] = useState<ResumoPedidoNaCarga | null>(null);
  const linhasRef = useRef(linhas);
  linhasRef.current = linhas;

  const naCarga = useMemo(() => pedidosNaCarga(linhas), [linhas]);
  const idsNaCarga = useMemo(() => new Set(naCarga.map((p) => p.id)), [naCarga]);
  const produtosPorId = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos]);

  useEffect(() => {
    if (!estabelecimentoId) return;
    let ativo = true;
    (async () => {
      const { data, error } = await supabase
        .from("pedidos_prontos_carga")
        .select("id,etapa,created_at,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome)")
        .eq("estabelecimento_id", estabelecimentoId)
        .neq("etapa", "perdido")
        .order("created_at", { ascending: false })
        .limit(300);
      if (!ativo) return;
      if (error) {
        setErro("Não foi possível ler os pedidos.");
        setPedidos([]);
        return;
      }
      setErro("");
      setPedidos(
        ((data as unknown as { id: string; etapa: string | null; created_at: string | null; customers?: { nome?: string | null } | null; empresas?: { nome_fantasia?: string | null; nome?: string | null } | null }[]) ?? []).map((o) => ({
          id: o.id,
          etapa: o.etapa,
          created_at: o.created_at,
          cliente: o.empresas?.nome_fantasia || o.empresas?.nome || o.customers?.nome || "Cliente não informado",
        })),
      );
    })();
    return () => {
      ativo = false;
    };
  }, [estabelecimentoId]);

  const visiveis = useMemo(() => {
    const termo = normalizar(busca.trim());
    return (pedidos ?? [])
      .filter((p) => !termo || normalizar(`${numeroPedido(p.id)} ${p.id} ${p.cliente}`).includes(termo))
      .slice(0, 40);
  }, [pedidos, busca]);

  const incluir = async (p: PedidoOpcao) => {
    if (carregandoId) return;
    setCarregandoId(p.id);
    try {
      await validarPedidosParaCarga([{ pedidoId: p.id }]);
      const { data, error } = await supabase
        .from("orcamento_itens")
        .select("produto_id,quantidade,sentido_carga")
        .eq("orcamento_id", p.id)
        .order("created_at")
        .limit(1000);
      if (error) throw error;
      const { linhas: novas, ignorados } = linhasDoPedido(
        { id: p.id, rotulo: `Pedido ${numeroPedido(p.id)}`, cliente: p.cliente },
        (data ?? []).map((i) => ({ produtoId: i.produto_id, quantidade: Number(i.quantidade), sentidoCarga: i.sentido_carga })),
        produtosPorId,
        proximaOrdemEntrega(linhasRef.current),
      );
      if (!novas.length) {
        toast.error("Este pedido não tem produtos cadastrados para carregar.");
        return;
      }
      onAdicionarPedido(novas);
      const semMedida = novas.filter((l) => ![l.comprimento, l.largura, l.altura, l.peso].every((n) => Number.isFinite(n) && n > 0)).length;
      if (ignorados > 0) toast.warning(`${ignorados} item(ns) do pedido ficaram de fora por não terem produto cadastrado.`);
      if (semMedida > 0) toast.warning(`${semMedida} produto(s) do pedido estão sem medidas ou peso. Preencha antes de simular.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler os itens do pedido.");
    } finally {
      setCarregandoId("");
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {naCarga.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-sim-muted">
            Pedidos na carga · ordem de entrega
          </p>
          <ul className="space-y-1">
            {naCarga.map((p, i) => (
              <li key={p.id} className="flex min-w-0 items-center gap-1.5 rounded-md border border-sim-border bg-sim-bg/70 px-2 py-1.5">
                <span
                  className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded px-1 text-[10px] font-bold text-black"
                  style={{ backgroundColor: corPorEntrega(p.ordemEntrega) }}
                  title={`${p.ordemEntrega}ª entrega`}
                >
                  {p.ordemEntrega}ª
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-sim-text" title={`${p.rotulo} · ${p.cliente}`}>
                    {p.rotulo} · {p.cliente}
                  </span>
                  <span className="block truncate text-[10px] text-sim-muted">
                    {p.volumes} {p.volumes === 1 ? "volume" : "volumes"} · {qtd(p.pesoKg)} kg
                  </span>
                </span>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-sim-text hover:bg-sim-border" disabled={i === 0} aria-label={`Entregar ${p.rotulo} antes`} title="Entregar antes" onClick={() => onMoverPedido(p.id, -1)}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-sim-text hover:bg-sim-border" disabled={i === naCarga.length - 1} aria-label={`Entregar ${p.rotulo} depois`} title="Entregar depois" onClick={() => onMoverPedido(p.id, 1)}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-destructive hover:bg-sim-border" aria-label={`Remover ${p.rotulo} da carga`} title="Remover da carga" onClick={() => setRemover(p)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-sim-muted" />
        <Input
          aria-label="Buscar pedido por número ou cliente"
          placeholder="Número do pedido ou cliente"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="h-8 border-sim-border bg-sim-bg pl-8 text-xs text-sim-text placeholder:text-sim-muted"
        />
      </div>
      {erro && <p role="alert" className="text-[11px] text-destructive">{erro}</p>}
      <div className="max-h-72 divide-y divide-sim-border/60 overflow-y-auto rounded-md border border-sim-border bg-sim-bg/70">
        {pedidos === null ? (
          <p className="flex items-center gap-2 p-3 text-xs text-sim-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando pedidos…
          </p>
        ) : visiveis.length === 0 ? (
          <p className="flex items-center gap-2 p-3 text-xs text-sim-muted">
            <ClipboardList className="h-3.5 w-3.5" /> Nenhum pedido separado e liberado para carga encontrado.
          </p>
        ) : (
          visiveis.map((p) => {
            const marcado = idsNaCarga.has(p.id);
            const carregando = carregandoId === p.id;
            return (
              <label key={p.id} className="flex min-w-0 cursor-pointer items-center gap-2 p-2 hover:bg-sim-border/40">
                {carregando ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sim-muted" />
                ) : (
                  <Checkbox
                    aria-label={`${marcado ? "Remover" : "Incluir"} pedido ${numeroPedido(p.id)} de ${p.cliente}`}
                    checked={marcado}
                    disabled={Boolean(carregandoId)}
                    onCheckedChange={(v) => {
                      if (v) void incluir(p);
                      else setRemover(naCarga.find((n) => n.id === p.id) ?? null);
                    }}
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-sim-text" title={`${numeroPedido(p.id)} · ${p.cliente}`}>
                    {numeroPedido(p.id)} · {p.cliente}
                  </span>
                  <span className="block truncate text-[10px] text-sim-muted">
                    {p.created_at ? new Date(p.created_at).toLocaleDateString("pt-BR") : ""}
                    {p.etapa ? ` · ${p.etapa}` : ""}
                  </span>
                </span>
              </label>
            );
          })
        )}
      </div>
      <p className="text-[10px] leading-snug text-sim-muted">
        Somente pedidos separados. Quando o cliente exige paletes, a paletização deve estar concluída. O pedido não é alterado.
      </p>

      <DeleteConfirmDialog
        open={!!remover}
        onOpenChange={(v) => {
          if (!v) setRemover(null);
        }}
        onConfirm={() => {
          if (remover) onRemoverPedido(remover.id);
          setRemover(null);
        }}
        title="Remover pedido da carga?"
        description={remover ? `Os volumes de ${remover.rotulo} · ${remover.cliente} saem deste planejamento. O pedido em si não é alterado.` : undefined}
      />
    </div>
  );
}

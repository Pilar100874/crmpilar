import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, MapPin, Printer } from "lucide-react";
import { EtiquetaSeparacaoForm } from "./EtiquetaSeparacaoForm";
import { supabase } from "@/integrations/supabase/client";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { lerQuemSeparou } from "@/lib/estoque/quemSeparou";
import { POSICAO_CHAO_FIXA_INICIAL, codigoLocalizacao, ehChaoFixo, vagaDeSeparacao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { ROTULO_SITUACAO_VAGA, resumirVagas, type ItemDoPedido, type MaterialNaVaga, type ResumoVaga, type SeparacaoDaVaga, type SituacaoVaga } from "@/lib/estoque/vagasSeparacao";
import { rotuloEstagio } from "@/lib/orcamento/estagiosPedido";

interface Props {
  estabelecimentoId: string;
  setores: SetorEstoque[];
  /** Changes whenever stock links are saved or moved. */
  versao: unknown;
  selecionado?: string;
  onAbrir: (setorId: string, localizacaoId: string) => void;
  onTotal: (ocupadas: number) => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));
const COR: Record<SituacaoVaga, string> = {
  livre: "border-border bg-muted text-muted-foreground",
  em_separacao: "border-primary/40 bg-primary/10 text-primary",
  separado: "border-success/40 bg-success/10 text-success",
  sem_pedido: "border-destructive/40 bg-destructive/10 text-destructive",
};

/** Every picking slot with what it holds: order number, customer and the order items, read-only. */
export function VagasSeparacaoPainel({ estabelecimentoId, setores, versao, selecionado, onAbrir, onTotal }: Props) {
  const [vagas, setVagas] = useState<ResumoVaga[] | null>(null);
  const [erro, setErro] = useState("");
  const [abertas, setAbertas] = useState<string[]>([]);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const configs = useMemo(() => new Map(setores.map(s => [s.id, s])), [setores]);

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const fixas = (await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_localizacoes").select("id,setor_id,rua,modulo,nivel,posicao,temporaria")
          .eq("estabelecimento_id", estabelecimentoId).gte("posicao", POSICAO_CHAO_FIXA_INICIAL).order("id").range(a, b))).filter(ehChaoFixo);
        const lidas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_separacoes")
          .select("id,vaga_id,orcamento_id,status,created_at,criado_por,orcamentos(etapa,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome))")
          .eq("estabelecimento_id", estabelecimentoId).not("vaga_id", "is", null).order("id").range(a, b));
        const quem = await lerQuemSeparou(lidas);
        const separacoes: SeparacaoDaVaga[] = lidas.map(s => ({ separadoPor: quem.get(s.id) ?? [], vagaId: s.vaga_id, pedidoId: s.orcamento_id, status: s.status, criada: s.created_at, etapa: s.orcamentos?.etapa ?? null,
          cliente: s.orcamentos?.empresas?.nome_fantasia || s.orcamentos?.empresas?.nome || s.orcamentos?.customers?.nome || "Cliente não informado" }));
        // Marked slots, plus any slot an order was placed in before the mark was removed.
        const usadas = new Set(separacoes.map(s => s.vagaId));
        const daLista = fixas.filter(l => configs.has(l.setor_id) && (vagaDeSeparacao(configs.get(l.setor_id), l.posicao) || usadas.has(l.id)));
        const materiais: MaterialNaVaga[] = [];
        for (const lote of emLotes(daLista.map(l => l.id as string))) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_produto_localizacoes").select("id,localizacao_id,produto_id,quantidade,produtos(nome,codigo,unidade)").in("localizacao_id", lote).order("id").range(a, b));
          materiais.push(...linhas.map(l => ({ localizacaoId: l.localizacao_id, produtoId: l.produto_id, nome: l.produtos?.nome ?? "Produto", codigo: l.produtos?.codigo, unidade: l.produtos?.unidade, quantidade: Number(l.quantidade) || 0 })));
        }
        const itens: ItemDoPedido[] = [];
        for (const lote of emLotes([...new Set(separacoes.map(s => s.pedidoId))])) {
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("orcamento_itens").select("id,orcamento_id,quantidade,produtos(id,nome,codigo,unidade)").in("orcamento_id", lote).order("id").range(a, b));
          itens.push(...linhas.filter(i => i.produtos).map(i => ({ pedidoId: i.orcamento_id, produtoId: i.produtos.id, nome: i.produtos.nome, codigo: i.produtos.codigo, unidade: i.produtos.unidade, quantidade: Number(i.quantidade) || 0 })));
        }
        if (!ativo) return;
        const resumo = resumirVagas(daLista.map(l => ({ id: l.id, setorId: l.setor_id, setor: configs.get(l.setor_id)!.nome, codigo: codigoLocalizacao(l, configs.get(l.setor_id)) })), materiais, separacoes, itens);
        setErro(""); setVagas(resumo); onTotal(resumo.filter(v => v.situacao !== "livre").length);
      } catch { if (ativo) { setErro("Não foi possível ler as vagas de separação. Tente novamente."); setVagas([]); } }
    })();
    return () => { ativo = false; };
  }, [estabelecimentoId, versao, configs]);

  if (!vagas) return <p className="flex items-center gap-1.5 px-1 py-1 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Lendo as vagas...</p>;
  return <div className="space-y-1.5 py-1 pr-1" data-testid="vagas-separacao">
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {!erro && !vagas.length && <p className="px-1 text-[11px] text-muted-foreground">Nenhuma vaga de separação. Marque uma vaga fixa como "Vaga de separação" no Editar.</p>}
    {vagas.map(v => {
      const aberta = abertas.includes(v.id), temItens = v.itens.length > 0;
      return <div key={v.id} data-testid="vaga-separacao" className={`min-w-0 rounded-lg border bg-card ${selecionado === v.id ? "border-primary" : "border-border"}`}>
        <div className="flex items-start gap-1 p-1.5">
          <button type="button" disabled={!temItens} aria-expanded={temItens ? aberta : undefined} aria-label={`${aberta ? "Ocultar" : "Ver"} itens da vaga ${v.codigo}`}
            onClick={() => setAbertas(a => a.includes(v.id) ? a.filter(x => x !== v.id) : [...a, v.id])} className="min-w-0 flex-1 text-left disabled:cursor-default">
            <span className="flex flex-wrap items-center gap-1">
              <strong className="text-xs text-foreground">{v.codigo}</strong>
              <span className="text-[10px] text-muted-foreground">{v.setor}</span>
              <span className={`rounded-full border px-1.5 py-px text-[10px] font-medium ${COR[v.situacao]}`}>{ROTULO_SITUACAO_VAGA[v.situacao]}</span>
              {temItens && <ChevronDown className={`ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${aberta ? "rotate-180" : ""}`} />}
            </span>
            {v.pedidoId && <span className="mt-0.5 block break-words text-[11px] text-foreground">Pedido #{v.pedidoId.slice(0, 8)} · {v.cliente}</span>}
            {v.pedidoId && <span className="block text-[10px] text-muted-foreground">{rotuloEstagio(v.etapa)} · {(n => `${n} ${n === 1 ? "item" : "itens"}`)(v.itens.filter(i => i.pedido !== null).length)}</span>}
            {v.pedidoId && v.separadoPor.length > 0 && <span className="block break-words text-[10px] text-muted-foreground" data-testid="quem-separou">{v.situacao === "separado" ? "Separado por" : "Separando:"} {v.separadoPor.join(", ")}</span>}
            {v.situacao === "sem_pedido" && <span className="mt-0.5 block text-[10px] text-muted-foreground">Há material aqui sem pedido em separação.</span>}
          </button>
          {v.pedidoId && <button type="button" aria-pressed={etiqueta === v.id} aria-label={`Emitir etiquetas do pedido da vaga ${v.codigo}`} title="Emitir etiquetas" onClick={() => setEtiqueta(e => e === v.id ? null : v.id)} className={`shrink-0 rounded-md p-1 hover:bg-accent hover:text-foreground ${etiqueta === v.id ? "bg-accent text-foreground" : "text-muted-foreground"}`}><Printer className="h-3.5 w-3.5" /></button>}
          <button type="button" aria-label={`Ver a vaga ${v.codigo} no mapa`} title="Ver no mapa" onClick={() => onAbrir(v.setorId, v.id)} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><MapPin className="h-3.5 w-3.5" /></button>
        </div>
        {aberta && temItens && <ul className="space-y-1 border-t border-border p-1.5">
          {v.itens.map(i => <li key={i.produtoId} className="min-w-0 text-[11px]">
            <span className="block break-words text-foreground">{i.codigo ? `${i.codigo} · ` : ""}{i.nome}</span>
            <span className={`block tabular-nums ${i.pedido !== null && i.naVaga < i.pedido ? "text-destructive" : "text-muted-foreground"}`}>
              {i.pedido !== null ? `Pedido: ${numero(i.pedido)} ${i.unidade ?? ""} · na vaga: ${numero(i.naVaga)}` : `Na vaga: ${numero(i.naVaga)} ${i.unidade ?? ""} · não é deste pedido`}
            </span>
          </li>)}
        </ul>}
        {etiqueta === v.id && v.pedidoId && <EtiquetaSeparacaoForm key={v.pedidoId} pedidoId={v.pedidoId} cliente={v.cliente ?? ""} vaga={v.codigo.replace("CHÃO · ", "")} />}
      </div>;
    })}
  </div>;
}

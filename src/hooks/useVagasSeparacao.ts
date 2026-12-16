import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { carregarTodosPaginado } from "@/lib/estoque/contexto";
import { lerQuemSeparou } from "@/lib/estoque/quemSeparou";
import { POSICAO_CHAO_FIXA_INICIAL, codigoLocalizacao, ehChaoFixo, vagaDeSeparacao, type SetorEstoque } from "@/lib/estoque/localizacoes";
import { resumirVagas, type ItemDoPedido, type MaterialNaVaga, type ResumoVaga, type SeparacaoDaVaga } from "@/lib/estoque/vagasSeparacao";

const emLotes = <T,>(lista: T[], tamanho = 100) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

/** Every picking slot with the order, customer and items it holds. Read-only; shared by the 3D panel and the step-by-step screen. */
export function useVagasSeparacao(estabelecimentoId: string, setores: SetorEstoque[], versao?: unknown) {
  const [vagas, setVagas] = useState<ResumoVaga[] | null>(null);
  const [erro, setErro] = useState("");
  const [recarga, setRecarga] = useState(0);
  const recarregar = useCallback(() => setRecarga(v => v + 1), []);
  const configs = useMemo(() => new Map(setores.map(s => [s.id, s])), [setores]);

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const fixas = (await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_localizacoes").select("id,setor_id,rua,modulo,nivel,posicao,temporaria")
          .eq("estabelecimento_id", estabelecimentoId).gte("posicao", POSICAO_CHAO_FIXA_INICIAL).order("id").range(a, b))).filter(ehChaoFixo);
        const lidas = await carregarTodosPaginado<any>((a, b) => supabase.from("estoque_separacoes")
          .select("id,vaga_id,orcamento_id,status,created_at,criado_por,vagas:estoque_separacao_vagas(vaga_id),orcamentos(etapa,customers(nome),empresas!orcamentos_empresa_id_fkey(nome_fantasia,nome))")
          .eq("estabelecimento_id", estabelecimentoId).not("vaga_id", "is", null).order("id").range(a, b));
        const quem = await lerQuemSeparou(lidas);
        // An order holds one slot in each sector it was picked from.
        const separacoes: SeparacaoDaVaga[] = lidas.flatMap(s => [...new Set<string>([...(s.vagas ?? []).map((v: { vaga_id: string }) => v.vaga_id), s.vaga_id])].map(vagaId => ({ ...s, vaga_id: vagaId }))).map(s => ({ separadoPor: quem.get(s.id) ?? [], vagaId: s.vaga_id, pedidoId: s.orcamento_id, status: s.status, criada: s.created_at, etapa: s.orcamentos?.etapa ?? null,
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
          const linhas = await carregarTodosPaginado<any>((a, b) => supabase.from("orcamento_itens").select("id,orcamento_id,quantidade,quantidade_original,produtos(id,nome,codigo,unidade)").in("orcamento_id", lote).order("id").range(a, b));
          itens.push(...linhas.filter(i => i.produtos).map(i => ({ pedidoId: i.orcamento_id, produtoId: i.produtos.id, nome: i.produtos.nome, codigo: i.produtos.codigo, unidade: i.produtos.unidade, quantidade: Number(i.quantidade) || 0, original: i.quantidade_original == null ? null : Number(i.quantidade_original) })));
        }
        if (!ativo) return;
        const resumo = resumirVagas(daLista.map(l => ({ id: l.id, setorId: l.setor_id, setor: configs.get(l.setor_id)!.nome, codigo: codigoLocalizacao(l, configs.get(l.setor_id)) })), materiais, separacoes, itens);
        setErro(""); setVagas(resumo);
      } catch { if (ativo) { setErro("Não foi possível ler as vagas de separação. Tente novamente."); setVagas([]); } }
    })();
    return () => { ativo = false; };
  }, [estabelecimentoId, versao, configs, recarga]);
  return { vagas, erro, recarregar };
}

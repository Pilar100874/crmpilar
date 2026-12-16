/** What each picking slot holds: the order placed there, its customer and its items, next to the material physically in the slot. */
export interface VagaLida { id: string; codigo: string; setorId: string; setor: string }
export interface MaterialNaVaga { localizacaoId: string; produtoId: string; nome: string; codigo?: string | null; unidade?: string | null; quantidade: number }
export interface SeparacaoDaVaga { vagaId: string; pedidoId: string; cliente: string; etapa: string | null; status: string; criada: string }
export interface ItemDoPedido { pedidoId: string; produtoId: string; nome: string; codigo?: string | null; unidade?: string | null; quantidade: number }

export type SituacaoVaga = "livre" | "em_separacao" | "separado" | "sem_pedido";
export interface ItemNaVaga { produtoId: string; nome: string; codigo?: string | null; unidade?: string | null; /** Asked by the order; null for material that is not in the order. */ pedido: number | null; naVaga: number }
export interface ResumoVaga extends VagaLida { situacao: SituacaoVaga; pedidoId: string | null; cliente: string | null; etapa: string | null; itens: ItemNaVaga[] }

export const ROTULO_SITUACAO_VAGA: Record<SituacaoVaga, string> = { livre: "Livre", em_separacao: "Em separação", separado: "Separado", sem_pedido: "Material sem pedido" };
const ETAPAS_ABERTAS = ["pedido", "a_faturar"];

export function resumirVagas(vagas: VagaLida[], materiais: MaterialNaVaga[], separacoes: SeparacaoDaVaga[], itens: ItemDoPedido[]): ResumoVaga[] {
  return vagas.map(vaga => {
    const naVaga = new Map<string, MaterialNaVaga>();
    for (const m of materiais.filter(m => m.localizacaoId === vaga.id)) {
      const atual = naVaga.get(m.produtoId);
      naVaga.set(m.produtoId, atual ? { ...atual, quantidade: atual.quantidade + m.quantidade } : { ...m });
    }
    // The order still open wins; an order already finished only explains material left in the slot.
    const candidatas = separacoes.filter(s => s.vagaId === vaga.id).sort((a, b) =>
      Number(ETAPAS_ABERTAS.includes(b.etapa ?? "")) - Number(ETAPAS_ABERTAS.includes(a.etapa ?? "")) || b.criada.localeCompare(a.criada));
    const sep = candidatas.find(s => ETAPAS_ABERTAS.includes(s.etapa ?? "") || naVaga.size > 0) ?? null;
    const linhas: ItemNaVaga[] = [];
    if (sep) {
      const doPedido = new Map<string, ItemNaVaga>();
      for (const i of itens.filter(i => i.pedidoId === sep.pedidoId)) {
        const atual = doPedido.get(i.produtoId);
        if (atual) atual.pedido = (atual.pedido ?? 0) + i.quantidade;
        else doPedido.set(i.produtoId, { produtoId: i.produtoId, nome: i.nome, codigo: i.codigo, unidade: i.unidade, pedido: i.quantidade, naVaga: naVaga.get(i.produtoId)?.quantidade ?? 0 });
      }
      linhas.push(...doPedido.values());
    }
    for (const m of naVaga.values()) if (!linhas.some(l => l.produtoId === m.produtoId))
      linhas.push({ produtoId: m.produtoId, nome: m.nome, codigo: m.codigo, unidade: m.unidade, pedido: null, naVaga: m.quantidade });
    const situacao: SituacaoVaga = sep ? (sep.status === "concluida" ? "separado" : "em_separacao") : naVaga.size ? "sem_pedido" : "livre";
    return { ...vaga, situacao, pedidoId: sep?.pedidoId ?? null, cliente: sep?.cliente ?? null, etapa: sep?.etapa ?? null, itens: linhas };
  }).sort((a, b) => a.setor.localeCompare(b.setor, "pt-BR") || a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
}

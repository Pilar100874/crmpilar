/** Rules of the step-by-step picking screen that need no reading: item locks between operators, order filters and the step log wording. Pure. */

/** A lock nobody renewed for this long is a forgotten one (the database uses the same limit). */
export const TRAVA_MINUTOS = 15;
export const chaveItem = (pedidoId: string, produtoId: string) => `${pedidoId}:${produtoId}`;

export interface TravaItem { orcamento_id: string; produto_id: string; usuario_id: string; nome?: string | null; travado_em?: string | null }
/** Whether a lock still holds at `agora`; a lock without a time was just returned by the database and holds. */
export function travaAtiva(trava: Pick<TravaItem, "travado_em">, agora: Date) {
  if (!trava.travado_em) return true;
  return agora.getTime() - new Date(trava.travado_em).getTime() < TRAVA_MINUTOS * 60000;
}
/** Item key → name of the other operator who is picking it now. The operator's own locks never block him. */
export function travadosPorOutros(travas: TravaItem[], usuarioId: string | null, agora: Date): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const t of travas) if (t.usuario_id !== usuarioId && travaAtiva(t, agora)) mapa.set(chaveItem(t.orcamento_id, t.produto_id), t.nome || "outro operador");
  return mapa;
}

export interface PedidoFiltravel { id: string; cliente: string; created_at: string }
export interface FiltroPedidos { texto?: string; de?: string; ate?: string }
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
const diaLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** Orders by customer or number and by date range (both days included, in the device's day). */
export function filtrarPedidos<T extends PedidoFiltravel>(pedidos: T[], filtro: FiltroPedidos): T[] {
  const texto = semAcento(filtro.texto?.trim() ?? "");
  return pedidos.filter(p => {
    if (texto && !semAcento(`#${p.id.slice(0, 8)} ${p.cliente}`).includes(texto)) return false;
    const dia = diaLocal(p.created_at);
    if (filtro.de && dia < filtro.de) return false;
    if (filtro.ate && dia > filtro.ate) return false;
    return true;
  });
}

/** The parts of a rack address code (R01-L02-M03-N02-P01) in words; null for floor slots and unknown codes. */
export function partesEndereco(codigo: string): { rotulo: string; valor: string }[] | null {
  const m = /^R(\d+)-L(\d+)-M(\d+)-N(\d+)-P(\d+)$/.exec(codigo.trim());
  if (!m) return null;
  return ["Rua", "Linha", "Módulo", "Nível", "Posição"].map((rotulo, i) => ({ rotulo, valor: m[i + 1] }));
}

export type EtapaSeparacao = "pedido_escolhido" | "vaga_definida" | "coleta" | "conclusao" | "ajuste" | "leitura" | "pausa" | "faturamento_parcial";
export interface RegistroEtapa { etapa: string; usuario_id: string; created_at: string; detalhes?: Record<string, unknown> | null }
const numero = (valor: unknown) => Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
/** One line of the step log: what was done and by whom. */
export function descreverEtapa(registro: RegistroEtapa, nomes: Map<string, string>, produtos: Map<string, string> = new Map()): string {
  const quem = nomes.get(registro.usuario_id) ?? "usuário não identificado", d = registro.detalhes ?? {};
  switch (registro.etapa) {
    case "pedido_escolhido": return `${quem} escolheu o pedido para separar${d.modo === "varios" ? " junto com outros" : ""}`;
    case "vaga_definida": return `${quem} definiu a vaga${d.codigo ? ` ${d.codigo}` : ""}${d.sugerida === false ? " (trocou a sugerida)" : d.sugerida ? " (sugerida pelo sistema)" : ""}`;
    case "coleta": return `${quem} coletou ${numero(d.quantidade)} de ${produtos.get(String(d.produto_id)) ?? "um item"}`;
    case "ajuste": return `${quem} ajustou ${produtos.get(String(d.produto_id)) ?? "um item"} no pedido: de ${numero(d.de)} para ${numero(d.para)}`;
    case "leitura": return `${quem} leu o código de ${produtos.get(String(d.produto_id)) ?? "um item"}`;
    case "conclusao": return `${quem} concluiu a separação`;
    case "embalagem": return `${quem} fechou o volume ${d.numero ?? ""}${d.embalagem ? ` (${d.embalagem})` : ""}${Number(d.peso_kg) > 0 ? ` com ${numero(d.peso_kg)} kg` : ""}`;
    case "etiqueta": return `${quem} emitiu ${Number(d.volumes) === 1 ? "a etiqueta do volume" : `as etiquetas de ${numero(d.volumes)} volumes`}`;
    case "paletizacao": return `${quem} fechou o palete ${d.numero ?? ""}${d.palete ? ` (${d.palete})` : ""}${Number(d.peso_kg) > 0 ? ` com ${numero(d.peso_kg)} kg${d.peso_medido === true ? " na balança" : d.peso_medido === false ? " estimados" : ""}` : ""}${Number(d.pecas) > 0 ? `, ${numero(d.conferidos ?? 0)} de ${numero(d.pecas)} itens conferidos por código` : ""}`;
    case "cancelamento": return `${quem} cancelou a separação${d.local_material ? `, embalagens e paletes; local informado do material: ${d.local_material}` : "; o material ficou na vaga"}`;
    case "pausa": return `${quem} parou a separação para continuar depois`;
    case "faturamento_parcial": return `${quem} liberou para faturar só o que estava separado; o que faltou virou pedido de saldo`;
    default: return `${quem} registrou ${registro.etapa}`;
  }
}

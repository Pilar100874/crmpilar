import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Boxes, FlaskConical, Inbox, PackageCheck, ShoppingBag, Wrench } from "lucide-react";
import { exigenciaDoCliente } from "@/lib/orcamento/exigenciasCliente";
import { supabase } from "@/integrations/supabase/client";
import { rotuloMotivo } from "@/lib/producao/chaoDeFabrica";
import type { DadosProducao, OrdemProducao } from "@/lib/producao/dadosProducao";
import { cn } from "@/lib/utils";

import { setorDaMaquina } from "@/lib/producao/setoresProducao";
export const sb = supabase as any;
export const numero = (texto: string) => Number(String(texto).replace(/\./g, "").replace(",", "."));
export const curto = (id?: string | null) => (id ? id.slice(0, 8).toUpperCase() : "");
export const duracao = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}` : `${Math.round(min)} min`);
export const mensagemErro = (erro: any, padrao: string) => (typeof erro?.message === "string" && /^[A-ZÁÉÍÓÚÂÊÔÃÕ]/.test(erro.message) && !/[_{}]/.test(erro.message) ? erro.message : padrao);

/** Names of everything a production row points to. */
export function nomesDe(d: DadosProducao) {
  const mapa = (l: { id: string; nome: string }[]) => new Map(l.map(x => [x.id, x.nome]));
  const produtos = mapa([...d.produzidos, ...d.materias]), maquinas = mapa(d.maquinas), unidades = mapa(d.unidades), pessoas = mapa([...d.operadores, ...(d.ajudantes ?? [])]), pedidos = new Map(d.pedidos.map(p => [p.id, p]));
  return {
    produto: (id?: string | null) => produtos.get(id ?? "") ?? "Produto", maquina: (id?: string | null) => maquinas.get(id ?? "") ?? "Máquina",
    unidade: (id?: string | null) => unidades.get(id ?? "") ?? "",
    /** Sector of a machine, with its supervisor. */
    setor: (maquinaId?: string | null) => setorDaMaquina(d.setores ?? [], d.maquinas.find(m => m.id === maquinaId)),
    pessoa: (id?: string | null) => pessoas.get(id ?? "") ?? "Funcionário",
    /** What the customer of the order demands: pallets and the stacking pattern of this product. */
    exigencia: (o: Pick<OrdemProducao, "orcamento_id" | "produto_id">) => { const p = pedidos.get(o.orcamento_id ?? ""); return p ? exigenciaDoCliente(p.recebimentoPalete, (d.regrasEnvio ?? []).find(r => r.empresa_id === p.empresaId && r.produto_id === o.produto_id)) : null; },
    motivo: (o: Pick<OrdemProducao, "motivo" | "orcamento_id" | "reposicao_unidade_id">) => rotuloMotivo({ motivo: o.motivo, pedido: curto(o.orcamento_id), cliente: pedidos.get(o.orcamento_id ?? "")?.cliente, unidade: unidades.get(o.reposicao_unidade_id ?? "") }),
  };
}

const ICONE_MOTIVO = { pedido_cliente: ShoppingBag, reposicao_estoque: Boxes, amostra: FlaskConical, uso_interno: Wrench } as const;
const COR_MOTIVO: Record<string, string> = { pedido_cliente: "bg-primary/15 text-primary", reposicao_estoque: "bg-success/15 text-success", amostra: "bg-warning/15 text-warning" };
/** Why the order is being produced: customer order, stock replenishment of a unit, sample or internal use. */
export function SeloMotivo({ ordem, dados }: { ordem: OrdemProducao; dados: DadosProducao }) {
  const Icone = ICONE_MOTIVO[ordem.motivo as keyof typeof ICONE_MOTIVO] ?? Wrench, nomes = nomesDe(dados), texto = nomes.motivo(ordem), exigencia = nomes.exigencia(ordem);
  const selo = <span data-testid="motivo-producao" className={cn("inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", COR_MOTIVO[ordem.motivo ?? ""] ?? "bg-muted text-muted-foreground")}><Icone className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{texto}</span></span>;
  return <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-0.5">
    {ordem.motivo === "pedido_cliente" && ordem.orcamento_id ? <Link className="min-w-0 max-w-full" to={`/monitor-pedidos?aba=pedido&pedido=${ordem.orcamento_id}`}>{selo}</Link> : selo}
    {ordem.motivo_detalhe && <span className="text-xs text-muted-foreground">{ordem.motivo_detalhe}</span>}
    {exigencia && <span data-testid="exigencia-cliente" className="inline-flex max-w-full items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning"><PackageCheck className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">Cliente exige: {exigencia}</span></span>}
  </span>;
}

export const Chip = ({ tom = "neutro", children }: { tom?: "neutro" | "bom" | "aviso" | "ruim"; children: ReactNode }) =>
  <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", { neutro: "bg-muted text-muted-foreground", bom: "bg-success/15 text-success", aviso: "bg-warning/15 text-warning", ruim: "bg-destructive/15 text-destructive" }[tom])}>{children}</span>;
export const Vazio = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed bg-muted/20 px-3 py-5 text-center text-sm text-muted-foreground"><Inbox className="h-5 w-5" /><p>{children}</p></div>;
export const Titulo = ({ children, lado }: { children: ReactNode; lado?: ReactNode }) => <div className="flex flex-wrap items-center gap-2"><h2 className="min-w-0 flex-1 basis-40 text-sm font-semibold leading-snug sm:text-base">{children}</h2>{lado}</div>;

import type { ComPlanta } from "@/lib/estoque/localizacoes";
import { useMemo } from "react";
import { SquareDashedMousePointer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { resumoLeitura } from "@/lib/estoque/leituraEndereco";

interface Props {
  /** Loaded sector plan, so codes follow the sequence defined in the editor. */
  config?: ComPlanta;
  ativa: boolean;
  somar: boolean;
  /** Addresses inside the dragged areas; null while nothing was counted. */
  contados: string[] | null;
  locais: LocalizacaoEstoque[];
  vinculos: VinculoWMS[];
  onAtiva: (ativa: boolean) => void;
  onSomar: (somar: boolean) => void;
  onLimpar: () => void;
  onAbrir: (id: string) => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** Stock count by area: the user drags a rectangle over the 3D map and gets what is inside it, listed and summed. */
export function ContagemAreaPainel({ ativa, somar, contados, locais, vinculos, onAtiva, onSomar, onLimpar, onAbrir, config }: Props) {
  const enderecos = useMemo(() => { const ids = new Set(contados ?? []); return locais.filter(l => ids.has(l.id)); }, [contados, locais]);
  const resumo = useMemo(() => resumoLeitura(enderecos, vinculos, config), [enderecos, vinculos, config]);
  const unidades = [...new Set(resumo.produtos.map(p => p.unidade))];
  const totalGeral = resumo.produtos.reduce((soma, p) => soma + p.total, 0);

  return <div className="space-y-2 py-1 pr-1">
    <Button type="button" size="sm" className="h-8 w-full text-xs" variant={ativa ? "secondary" : "default"} aria-pressed={ativa} onClick={() => onAtiva(!ativa)}><SquareDashedMousePointer className="mr-1.5 h-4 w-4" />{ativa ? "Parar de marcar área" : "Marcar área no mapa"}</Button>
    {ativa && <>
      <p className="px-1 text-[11px] text-muted-foreground">Clique e arraste um retângulo sobre o mapa. Segure Ctrl ou ⌘ e clique em uma posição para incluí-la ou tirá-la da contagem. Para girar o mapa, pare de marcar.</p>
      <Button type="button" size="sm" variant={somar ? "secondary" : "ghost"} aria-pressed={somar} className="h-7 w-full text-[11px]" onClick={() => onSomar(!somar)}>{somar ? "Somando as áreas marcadas" : "Somar à contagem atual"}</Button>
    </>}
    {contados && <div className="min-w-0 space-y-2 rounded-lg bg-muted/50 p-2" aria-label="Contagem da área">
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0"><p className="text-xs font-semibold">{enderecos.length} {enderecos.length === 1 ? "endereço na área" : "endereços na área"}</p><p className="text-[10px] text-muted-foreground">{resumo.enderecos.length} com produtos · {resumo.vazios} {resumo.vazios === 1 ? "vazio" : "vazios"}</p></div>
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label="Limpar contagem" onClick={onLimpar}><X className="h-3 w-3" /></Button>
      </div>
      {!enderecos.length ? <p className="text-[11px] text-muted-foreground">Nenhum endereço dentro do retângulo.</p>
        : !resumo.produtos.length ? <p className="text-[11px] text-muted-foreground">Nenhum produto nesta área.</p>
        : <>
          <table className="w-full table-fixed text-[11px]" aria-label="Produtos contados na área">
            <thead><tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><th className="py-1 font-medium">Produto</th><th className="w-20 py-1 text-right font-medium">Total</th></tr></thead>
            <tbody>{resumo.produtos.map(p => <tr key={p.produto_id} className="border-b border-border/50 align-top">
              <td className="py-1.5 pr-1"><span className="block break-words">{p.nome}</span><span className="block truncate text-[10px] text-muted-foreground">{p.codigo || "Sem código"} · {p.enderecos} {p.enderecos === 1 ? "endereço" : "endereços"}</span></td>
              <td className="py-1.5 text-right tabular-nums">{p.total > 0 || !p.semQuantidade ? `${numero(p.total)}${p.unidade ? ` ${p.unidade}` : ""}` : ""}{p.semQuantidade > 0 && <span className="block text-[10px] text-muted-foreground">{p.semQuantidade} sem quantidade</span>}</td>
            </tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td className="py-1.5 pr-1">{resumo.produtos.length} {resumo.produtos.length === 1 ? "produto" : "produtos"}</td><td className="py-1.5 text-right tabular-nums">{unidades.length === 1 ? `${numero(totalGeral)}${unidades[0] ? ` ${unidades[0]}` : ""}` : ""}</td></tr></tfoot>
          </table>
          <div className="space-y-0.5">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Por endereço</p>
            {resumo.enderecos.map(e => <button key={e.id} type="button" title="Ver este endereço no mapa" className="block w-full rounded-md px-1.5 py-1 text-left text-[11px] hover:bg-accent" onClick={() => onAbrir(e.id)}>
              <span className="block font-medium">{e.codigo}</span>
              <span className="block break-words text-[10px] text-muted-foreground">{e.itens.map(i => `${i.nome} (${i.quantidade == null ? "sem quantidade" : numero(i.quantidade)})`).join(", ")}</span>
            </button>)}
          </div>
        </>}
    </div>}
  </div>;
}

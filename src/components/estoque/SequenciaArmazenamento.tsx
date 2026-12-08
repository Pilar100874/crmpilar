import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { modulosAtivos, numeroLinha, POSICAO_CHAO_FIXA_INICIAL, setorNoChao, type ConfigSetor } from "@/lib/estoque/localizacoes";
import { corredoresSetor, definirNumeroSequencia, linhasDoCorredor, linhasSetor, numeroSequencia, restaurarSequencia, temSequencia, vagasDoTipo, type TipoSequencia } from "@/lib/estoque/sequencia";
import type { ObjetoPlanta } from "@/lib/estoque/selecaoMultipla";

const dois = (n: number) => String(n).padStart(2, "0");

/** Picks the number shown for one line, street or floor slot; choosing a number in use swaps the two. */
export function NumeroSequencia({ config, tipo, chave, universo, rotulo, onChange }: { config: ConfigSetor; tipo: TipoSequencia; chave: number; universo: readonly number[]; rotulo: string; onChange: (c: ConfigSetor) => void }) {
  const atual = numeroSequencia(config, tipo, chave);
  const maximo = tipo === "vagas" ? Math.max(universo.length, ...universo.map(k => numeroSequencia(config, tipo, k))) : universo.length;
  return <select aria-label={rotulo} value={atual} onChange={e => onChange(definirNumeroSequencia(config, tipo, chave, Number(e.target.value), universo))}
    className="h-8 w-16 shrink-0 rounded-md border border-input bg-background px-2 text-xs tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
    {Array.from({ length: maximo }, (_, i) => <option key={i + 1} value={i + 1}>{dois(i + 1)}</option>)}
  </select>;
}

function Lista({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <div className="space-y-1"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</p><div className="max-h-48 space-y-1 overflow-y-auto pr-1">{children}</div></div>;
}
function Linha({ nome, detalhe, onMostrar, children }: { nome: string; detalhe?: string; onMostrar: () => void; children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-2">
    <button type="button" title="Mostrar na planta" onClick={onMostrar} className="min-w-0 flex-1 rounded-md px-1.5 py-1 text-left hover:bg-muted/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="block truncate text-xs font-medium text-foreground">{nome}</span>{detalhe && <span className="block truncate text-[10px] text-muted-foreground">{detalhe}</span>}
    </button>{children}</div>;
}

/** Library group of the storage editor: the numbering of lines, streets and floor slots, in the order the user wants. */
export function SequenciaPainel({ config, vagas, onChange, onSelecionar }: { config: ConfigSetor; vagas: number[]; onChange: (c: ConfigSetor) => void; onSelecionar: (lista: ObjetoPlanta[]) => void }) {
  const chao = setorNoChao(config), linhas = linhasSetor(config), corredores = corredoresSetor(config);
  const ativos = modulosAtivos(config);
  const mostrarLinhas = (ruas: number[]) => onSelecionar(ativos.filter(m => ruas.includes(m.rua)).map(m => ({ tipo: "modulo" as const, ...m })));
  const grupos = [["Vagas fixas", "F", vagas.filter(p => p >= POSICAO_CHAO_FIXA_INICIAL)], ["Vagas temporárias", "T", vagas.filter(p => p < POSICAO_CHAO_FIXA_INICIAL)]] as const;
  return <div className="space-y-3 py-1 pr-1">
    <p className="text-[11px] text-muted-foreground">Escolha o número de cada item. Ao escolher um número já usado, os dois trocam de lugar.</p>
    <Lista titulo={chao ? "Ruas" : "Linhas de porta-paletes"}>
      {linhas.map(rua => { const nome = `${chao ? "Rua" : "Linha"} ${dois(numeroLinha(config, rua))}`;
        return <Linha key={rua} nome={nome} onMostrar={() => mostrarLinhas([rua])}><NumeroSequencia config={config} tipo="linhas" chave={rua} universo={linhas} rotulo={`Número da ${nome.toLowerCase()}`} onChange={onChange}/></Linha>; })}
    </Lista>
    {corredores.length > 0 && <Lista titulo="Ruas (corredores)">
      {corredores.map(corredor => { const nome = `Rua ${dois(numeroSequencia(config, "ruas", corredor))}`, doCorredor = linhasDoCorredor(config, corredor);
        return <Linha key={corredor} nome={nome} detalhe={`${doCorredor.length > 1 ? "Linhas" : "Linha"} ${doCorredor.map(l => dois(numeroLinha(config, l))).join(" e ")}`} onMostrar={() => mostrarLinhas(doCorredor)}>
          <NumeroSequencia config={config} tipo="ruas" chave={corredor} universo={corredores} rotulo={`Número da ${nome.toLowerCase()}`} onChange={onChange}/></Linha>; })}
    </Lista>}
    {grupos.map(([titulo, letra, lista]) => lista.length > 0 && <Lista key={titulo} titulo={titulo}>
      {lista.map(posicao => { const nome = `${letra}${dois(numeroSequencia(config, "vagas", posicao))}`;
        return <Linha key={posicao} nome={nome} onMostrar={() => onSelecionar([{ tipo: "vaga", posicao }])}>
          <NumeroSequencia config={config} tipo="vagas" chave={posicao} universo={vagasDoTipo(vagas, posicao)} rotulo={`Número da vaga ${nome}`} onChange={onChange}/></Linha>; })}
    </Lista>)}
    <p className="text-[11px] text-muted-foreground">Muda só o número mostrado nas placas, no chão e no código do endereço. Produtos guardados e etiquetas QR já impressas continuam valendo.</p>
    {temSequencia(config) && <Button type="button" size="sm" variant="ghost" className="w-full" onClick={() => onChange(restaurarSequencia(config))}><RotateCcw className="mr-2 h-4 w-4"/>Voltar à sequência original</Button>}
  </div>;
}

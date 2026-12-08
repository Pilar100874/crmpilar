import { useEffect, useState } from "react";
import { ArrowUpDown, ListOrdered, RotateCcw, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enderecoExibido, numeroVaga, POSICAO_CHAO_FIXA_INICIAL, setorNoChao, type ConfigSetor } from "@/lib/estoque/localizacoes";
import { definirNumeroVaga, definirRuaDaLinha, formarLinha, inverterLinha, numerarAutomatico, LIMITE_LINHAS, linhasExibidas, renumerarLinha, restaurarSequencia, temSequencia, trocarNumeroLinha, vagasDoTipo, type RackPlanta } from "@/lib/estoque/sequencia";
import type { ObjetoPlanta } from "@/lib/estoque/selecaoMultipla";

const dois = (n: number) => String(n).padStart(2, "0");
const SELETOR = "h-8 w-16 shrink-0 rounded-md border border-input bg-background px-2 text-xs tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-ring";
function Numero({ rotulo, valor, maximo, onChange }: { rotulo: string; valor: number; maximo: number; onChange: (n: number) => void }) {
  return <select aria-label={rotulo} value={valor} onChange={e => onChange(Number(e.target.value))} className={SELETOR}>
    {Array.from({ length: Math.max(maximo, valor) }, (_, i) => <option key={i + 1} value={i + 1}>{dois(i + 1)}</option>)}
  </select>;
}
/** Number shown for a floor slot; choosing a number in use swaps the two slots. */
export function NumeroVaga({ config, posicao, vagas, rotulo, onChange }: { config: ConfigSetor; posicao: number; vagas: readonly number[]; rotulo: string; onChange: (c: ConfigSetor) => void }) {
  const universo = vagasDoTipo(vagas, posicao);
  return <Numero rotulo={rotulo} valor={numeroVaga(config, posicao)} maximo={Math.max(universo.length, ...universo.map(p => numeroVaga(config, p)))} onChange={n => onChange(definirNumeroVaga(config, posicao, n, universo))}/>;
}

/** Properties block for the selected racks: says which line they are; the positions along the line are numbered by the app. */
export function DefinirLinha({ config, racks, onChange }: { config: ConfigSetor; racks: RackPlanta[]; onChange: (c: ConfigSetor) => void }) {
  const chao = setorNoChao(config), nome = chao ? "rua" : "linha";
  const exibidas = [...new Set(racks.map(r => enderecoExibido(config, r.rua, r.modulo).linha))], atual = exibidas[0] ?? 1;
  const [linha, setLinha] = useState(String(atual));
  useEffect(() => { setLinha(String(atual)); }, [atual, racks.length]);
  const numero = Number(linha), valido = Number.isInteger(numero) && numero >= 1 && numero <= LIMITE_LINHAS;
  const dados = exibidas.length === 1 ? linhasExibidas(config).find(l => l.linha === atual) : undefined;
  const total = linhasExibidas(config).length;
  return <div className="space-y-2">
    <div className="flex items-end gap-2">
      <label className="min-w-0 flex-1 space-y-1"><span className="block text-xs text-muted-foreground">Número da {nome}</span>
        <Input type="number" min={1} max={LIMITE_LINHAS} className="h-9 px-2" value={linha} onChange={e => setLinha(e.target.value)} aria-label={`Número da ${nome}`}/></label>
      <Button type="button" size="sm" className="h-9 shrink-0" disabled={!valido} onClick={() => onChange(formarLinha(config, racks, numero))}><ListOrdered className="mr-1.5 h-4 w-4"/>Formar {nome}</Button>
    </div>
    <p className="text-[11px] text-muted-foreground">{racks.length > 1 ? `Os ${racks.length} selecionados passam` : "Este passa"} a fazer parte da {nome} e as posições dela são numeradas sozinhas, na ordem em que estão na planta.</p>
    {dados && <div className="space-y-2 border-t border-border/60 pt-2">
      <p className="text-xs font-medium">{chao ? "Rua" : "Linha"} {dois(dados.linha)} · {dados.racks.length} {dados.racks.length === 1 ? "posição" : "posições"}</p>
      {!chao && <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Rua (corredor) da linha</span><Numero rotulo="Rua da linha" valor={dados.rua} maximo={total} onChange={n => onChange(definirRuaDaLinha(config, dados.linha, n))}/></div>}
      <Button type="button" size="sm" variant="outline" className="w-full" disabled={dados.racks.length < 2} onClick={() => onChange(inverterLinha(config, dados.linha))}><ArrowUpDown className="mr-1.5 h-4 w-4"/>Começar pela outra ponta</Button>
    </div>}
  </div>;
}

function Lista({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <div className="space-y-1"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</p><div className="max-h-56 space-y-1 overflow-y-auto pr-1">{children}</div></div>;
}
const MOSTRAR = "min-w-0 flex-1 rounded-md px-1.5 py-1 text-left hover:bg-muted/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Library group of the storage editor: every line with its number, its street and the order of its positions, plus the floor-slot numbers. */
export function SequenciaPainel({ config, vagas, onChange, onSelecionar }: { config: ConfigSetor; vagas: number[]; onChange: (c: ConfigSetor) => void; onSelecionar: (lista: ObjetoPlanta[]) => void }) {
  const chao = setorNoChao(config), linhas = linhasExibidas(config), nome = chao ? "Rua" : "Linha";
  const maiorLinha = Math.max(linhas.length, ...linhas.map(l => l.linha));
  const grupos = [["Vagas fixas", "F", vagas.filter(p => p >= POSICAO_CHAO_FIXA_INICIAL)], ["Vagas temporárias", "T", vagas.filter(p => p < POSICAO_CHAO_FIXA_INICIAL)]] as const;
  return <div className="space-y-3 py-1 pr-1">
    <p className="text-[11px] text-muted-foreground">Para montar uma {nome.toLowerCase()}, selecione os {chao ? "espaços" : "porta-paletes"} na planta e use <strong>Formar {nome.toLowerCase()}</strong> nas propriedades. As posições são numeradas sozinhas.</p>
    {!chao && <div className="space-y-1 rounded-md border border-border/60 bg-background/60 p-2">
      <Button type="button" size="sm" className="w-full" onClick={() => onChange(numerarAutomatico(config))}><Wand2 className="mr-2 h-4 w-4"/>Numerar automaticamente</Button>
      <p className="text-[10px] text-muted-foreground">Cada corredor vira uma rua, com a linha ímpar à esquerda e a par à direita de quem entra; os módulos contam a partir da entrada.</p>
    </div>}
    <Lista titulo={chao ? "Ruas" : "Linhas e ruas"}>
      {linhas.map(l => { const rotulo = `${nome.toLowerCase()} ${dois(l.linha)}`;
        return <div key={l.linha} className="rounded-md border border-border/60 bg-background/60 p-1.5">
          <div className="flex items-center gap-1.5">
            <button type="button" title="Mostrar na planta" className={MOSTRAR} onClick={() => onSelecionar(l.racks.map(r => ({ tipo: "modulo" as const, rua: r.rua, modulo: r.modulo })))}>
              <span className="block truncate text-xs font-medium text-foreground">{nome} {dois(l.linha)}</span>
              <span className="block truncate text-[10px] text-muted-foreground">{l.racks.length} {l.racks.length === 1 ? "posição" : "posições"}{chao ? "" : ` · Rua ${dois(l.rua)}`}</span>
            </button>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" disabled={l.racks.length < 2} title="Começar a numeração pela outra ponta" aria-label={`Inverter posições da ${rotulo}`} onClick={() => onChange(inverterLinha(config, l.linha))}><ArrowUpDown className="h-4 w-4"/></Button>
            <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" title="Numerar as posições de novo, na ordem da planta" aria-label={`Numerar posições da ${rotulo}`} onClick={() => onChange(renumerarLinha(config, l.linha))}><ListOrdered className="h-4 w-4"/></Button>
          </div>
          <div className="mt-1 flex items-center justify-end gap-2 text-[10px] text-muted-foreground">
            <span>{nome}</span><Numero rotulo={`Número da ${rotulo}`} valor={l.linha} maximo={maiorLinha} onChange={n => onChange(trocarNumeroLinha(config, l.linha, n))}/>
            {!chao && <><span>Rua</span><Numero rotulo={`Rua da ${rotulo}`} valor={l.rua} maximo={linhas.length} onChange={n => onChange(definirRuaDaLinha(config, l.linha, n))}/></>}
          </div>
        </div>; })}
    </Lista>
    {grupos.map(([titulo, letra, lista]) => lista.length > 0 && <Lista key={titulo} titulo={titulo}>
      {lista.map(posicao => { const rotulo = `${letra}${dois(numeroVaga(config, posicao))}`;
        return <div key={posicao} className="flex items-center justify-between gap-2">
          <button type="button" title="Mostrar na planta" className={MOSTRAR} onClick={() => onSelecionar([{ tipo: "vaga", posicao }])}><span className="block truncate text-xs font-medium text-foreground">{rotulo}</span></button>
          <NumeroVaga config={config} posicao={posicao} vagas={vagas} rotulo={`Número da vaga ${rotulo}`} onChange={onChange}/></div>; })}
    </Lista>)}
    <p className="text-[11px] text-muted-foreground">Muda só o número mostrado nas placas, no chão e no código do endereço. Produtos guardados e etiquetas QR já impressas continuam valendo.</p>
    {temSequencia(config) && <Button type="button" size="sm" variant="ghost" className="w-full" onClick={() => onChange(restaurarSequencia(config))}><RotateCcw className="mr-2 h-4 w-4"/>Voltar à sequência original</Button>}
  </div>;
}

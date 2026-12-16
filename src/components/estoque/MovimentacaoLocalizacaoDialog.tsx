import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronsUpDown, Loader2, Move, TriangleAlert } from "lucide-react";
import { useAvisoSeparacao } from "@/hooks/useAvisoSeparacao";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { codigoLocalizacao, type ComPlanta, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { prepararMovimentacao, type EscopoMovimentacao, type ParametrosItens, type ParametrosMovimentacao } from "@/lib/estoque/movimentacaoLocalizacoes";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";

interface Props {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  locais: LocalizacaoEstoque[];
  vinculos: VinculoWMS[];
  origemInicial?: string;
  destinoInicial?: string;
  salvando: boolean;
  /** Sector plan, so codes follow the sequence defined in the editor. */
  config?: ComPlanta;
  onConfirmar: (parametros: ParametrosMovimentacao | ParametrosItens) => void;
}

function EnderecoDigitado({ rotulo, valor, locais, placeholder, onChange, config }: { config?: ComPlanta; rotulo: string; valor: string; locais: LocalizacaoEstoque[]; placeholder: string; onChange: (id: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const selecionado = locais.find(l => l.id === valor);
  return <Popover open={aberto} onOpenChange={setAberto}><PopoverTrigger asChild><Button type="button" variant="outline" role="combobox" aria-expanded={aberto} aria-label={rotulo} className="w-full min-w-0 justify-between font-normal"><span className="truncate">{selecionado ? codigoLocalizacao(selecionado, config) : placeholder}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50"/></Button></PopoverTrigger><PopoverContent className="w-72 max-w-[calc(100vw-3rem)] p-0" align="start"><Command><CommandInput placeholder="Digite o código do endereço..."/><CommandList><CommandEmpty>Nenhum endereço encontrado.</CommandEmpty><CommandGroup>{locais.map(l => <CommandItem key={l.id} value={codigoLocalizacao(l, config)} onSelect={() => { onChange(l.id); setAberto(false); }}>{codigoLocalizacao(l, config)}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>;
}

export function MovimentacaoLocalizacaoDialog({ aberto, onAbertoChange, locais, vinculos, origemInicial = "", destinoInicial = "", salvando, onConfirmar, config }: Props) {
  const [origem, setOrigem] = useState(origemInicial);
  const [destino, setDestino] = useState(destinoInicial);
  const [escopo, setEscopo] = useState<EscopoMovimentacao>("tudo");
  /** Products ticked to move and the quantity typed for each, by product id. */
  const [marcados, setMarcados] = useState<string[]>([]);
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const origens = useMemo(() => locais.filter(l => vinculos.some(v => v.localizacao_id === l.id)), [locais, vinculos]);
  const itens = useMemo(() => vinculos.filter(v => v.localizacao_id === origem), [vinculos, origem]);

  useEffect(() => {
    if (!aberto) return;
    const origemValida = origens.some(l => l.id === origemInicial) ? origemInicial : origens[0]?.id || "";
    setOrigem(origemValida);
    setDestino(destinoInicial && destinoInicial !== origemValida ? destinoInicial : "");
    setEscopo("tudo");
    setErro("");
  }, [aberto, origemInicial, destinoInicial, origens]);

  useEffect(() => {
    // Starts with the first product ticked and every quantity filled with what the address holds.
    setMarcados(itens[0] ? [itens[0].produto_id] : []);
    setQuantidades(Object.fromEntries(itens.map(v => [v.produto_id, v.quantidade == null ? "" : String(v.quantidade)])));
    setErro("");
  }, [origem, vinculos]);

  const preparado = prepararMovimentacao({ origem, destino, escopo, itens: itens.filter(v => marcados.includes(v.produto_id)).map(v => ({ produtoId: v.produto_id, quantidade: quantidades[v.produto_id] ?? "" })) }, vinculos);
  // Taking material out of a picking slot is allowed (it is how a picking is cancelled); the user is only told what it does.
  const avisoSeparacao = useAvisoSeparacao(origem ? [origem] : [], id => { const l = locais.find(x => x.id === id); return l ? codigoLocalizacao(l, config).replace("CHÃO · ", "") : "de origem"; }, aberto);
  const confirmar = () => {
    if (preparado.erro) { setErro(preparado.erro); return; }
    setErro("");
    onConfirmar(preparado.parametros);
  };

  return <Dialog open={aberto} onOpenChange={valor => { if (!salvando) onAbertoChange(valor); }}>
    <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-lg overflow-y-auto overflow-x-hidden rounded-xl p-4 sm:p-6">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Move className="h-5 w-5 text-primary"/>Mover produtos</DialogTitle>
        <DialogDescription>Escolha o que deseja mover. O estoque total não será alterado, apenas o endereço.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); confirmar(); }}>
        <div className="grid min-w-0 grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="min-w-0 space-y-1.5"><Label>Origem</Label><EnderecoDigitado rotulo="Endereço de origem" valor={origem} locais={origens} placeholder="Digite ou selecione" onChange={setOrigem} config={config}/></div>
          <ArrowRight className="mx-auto hidden h-4 w-4 text-muted-foreground sm:block"/>
          <div className="min-w-0 space-y-1.5"><Label>Destino</Label><EnderecoDigitado rotulo="Endereço de destino" valor={destino} locais={locais.filter(l => l.id !== origem)} placeholder="Digite ou selecione" onChange={setDestino} config={config}/></div>
        </div>
        {avisoSeparacao && <p role="status" data-testid="aviso-separacao" className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning"/><span className="min-w-0 break-words">{avisoSeparacao}</span></p>}
        <div className="space-y-2"><Label>O que deseja mover?</Label><RadioGroup value={escopo} onValueChange={v => { setEscopo(v as EscopoMovimentacao); setErro(""); }} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-normal"><RadioGroupItem value="tudo"/>Tudo deste endereço</Label>
          <Label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-normal"><RadioGroupItem value="produto"/>Produtos e quantidades</Label>
        </RadioGroup></div>
        {escopo === "produto" && <div className="space-y-2 rounded-lg bg-muted/35 p-3">
          <p className="text-xs text-muted-foreground">Marque os produtos e informe a quantidade de cada um. {marcados.length} de {itens.length} selecionados.</p>
          {itens.map(v => { const marcado = marcados.includes(v.produto_id), nome = v.produtos?.nome || "Produto indisponível"; return <div key={v.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 rounded-lg border bg-background p-2 sm:grid-cols-[auto_minmax(0,1fr)_120px]">
            <Checkbox id={`mover-${v.id}`} checked={marcado} aria-label={`Mover ${nome}`} onCheckedChange={c => { setMarcados(a => c ? [...a.filter(id => id !== v.produto_id), v.produto_id] : a.filter(id => id !== v.produto_id)); setErro(""); }}/>
            <Label htmlFor={`mover-${v.id}`} className="min-w-0 cursor-pointer font-normal"><span className="block break-words text-sm">{nome}</span><span className="block text-xs text-muted-foreground">{v.quantidade == null ? "Sem quantidade registrada: será movido inteiro." : `Disponível: ${v.quantidade.toLocaleString("pt-BR")}`}</span></Label>
            <Input className="col-span-2 sm:col-span-1" type="number" min={0} step="any" aria-label={`Quantidade de ${nome}`} disabled={!marcado || v.quantidade == null} value={quantidades[v.produto_id] ?? ""} onChange={e => { setQuantidades(q => ({ ...q, [v.produto_id]: e.target.value })); setErro(""); }} placeholder="0"/>
          </div>; })}
        </div>}
        {(erro || (origem && destino && preparado.erro)) && <p role="alert" className="text-sm text-destructive">{erro || preparado.erro}</p>}
        {!erro && origem && !destino && <p className="text-sm text-muted-foreground">Escolha o endereço de destino para liberar a confirmação.</p>}
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex"><Button type="button" variant="outline" disabled={salvando} onClick={() => onAbertoChange(false)}>Cancelar</Button><Button type="submit" disabled={salvando || !!preparado.erro}>{salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}Confirmar movimentação</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

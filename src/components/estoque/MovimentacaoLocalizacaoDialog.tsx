import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronsUpDown, Loader2, Move } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { codigoLocalizacao, type ComPlanta, type LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import { prepararMovimentacao, type EscopoMovimentacao, type ParametrosMovimentacao } from "@/lib/estoque/movimentacaoLocalizacoes";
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
  onConfirmar: (parametros: ParametrosMovimentacao) => void;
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
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [erro, setErro] = useState("");
  const origens = useMemo(() => locais.filter(l => vinculos.some(v => v.localizacao_id === l.id)), [locais, vinculos]);
  const itens = useMemo(() => vinculos.filter(v => v.localizacao_id === origem), [vinculos, origem]);
  const item = itens.find(v => v.produto_id === produtoId);

  useEffect(() => {
    if (!aberto) return;
    const origemValida = origens.some(l => l.id === origemInicial) ? origemInicial : origens[0]?.id || "";
    setOrigem(origemValida);
    setDestino(destinoInicial && destinoInicial !== origemValida ? destinoInicial : "");
    setEscopo("tudo");
    setErro("");
  }, [aberto, origemInicial, destinoInicial, origens]);

  useEffect(() => {
    const primeiro = itens[0];
    setProdutoId(primeiro?.produto_id || "");
    setQuantidade(primeiro?.quantidade == null ? "" : String(primeiro.quantidade));
    setErro("");
  }, [origem, vinculos]);

  const preparado = prepararMovimentacao({ origem, destino, escopo, produtoId, quantidade }, vinculos);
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
        <div className="space-y-2"><Label>O que deseja mover?</Label><RadioGroup value={escopo} onValueChange={v => { setEscopo(v as EscopoMovimentacao); setErro(""); }} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-normal"><RadioGroupItem value="tudo"/>Tudo deste endereço</Label>
          <Label className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-normal"><RadioGroupItem value="produto"/>Um produto e quantidade</Label>
        </RadioGroup></div>
        {escopo === "produto" && <div className="grid grid-cols-1 gap-3 rounded-lg bg-muted/35 p-3 sm:grid-cols-[minmax(0,1fr)_130px]">
          <div className="min-w-0 space-y-1.5"><Label>Produto</Label><Select value={produtoId} onValueChange={id => { setProdutoId(id); const novo = itens.find(v => v.produto_id === id); setQuantidade(novo?.quantidade == null ? "" : String(novo.quantidade)); }}><SelectTrigger aria-label="Produto para mover" className="min-w-0"><SelectValue placeholder="Selecione o produto"/></SelectTrigger><SelectContent>{itens.map(v => <SelectItem key={v.id} value={v.produto_id}>{v.produtos?.nome || "Produto indisponível"}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label htmlFor="quantidade-mover">Quantidade</Label><Input id="quantidade-mover" type="number" min={0} step="any" required={item?.quantidade != null} disabled={!!item && item.quantidade == null} value={quantidade} onChange={e => setQuantidade(e.target.value)} placeholder="0"/><p className="text-xs text-muted-foreground">{item?.quantidade == null ? "Sem quantidade registrada: será movido inteiro." : `Disponível: ${item.quantidade.toLocaleString("pt-BR")}`}</p></div>
        </div>}
        {(erro || (origem && destino && preparado.erro)) && <p role="alert" className="text-sm text-destructive">{erro || preparado.erro}</p>}
        {!erro && origem && !destino && <p className="text-sm text-muted-foreground">Escolha o endereço de destino para liberar a confirmação.</p>}
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex"><Button type="button" variant="outline" disabled={salvando} onClick={() => onAbertoChange(false)}>Cancelar</Button><Button type="submit" disabled={salvando || !!preparado.erro}>{salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}Confirmar movimentação</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

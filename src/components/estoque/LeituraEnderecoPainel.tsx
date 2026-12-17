import type { ComPlanta } from "@/lib/estoque/localizacoes";
import { useMemo, useState } from "react";
import { QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QRScanner } from "@/components/ferramentas/QRScanner";
import type { LocalizacaoEstoque } from "@/lib/estoque/localizacoes";
import type { VinculoWMS } from "@/lib/estoque/referenciasProdutos";
import { ESCOPOS_LEITURA, ampliarAlvo, enderecosDoAlvo, escopoDoAlvo, escoposDisponiveis, resumoLeitura, rotuloAlvo, type AlvoLeitura, type EscopoLeitura } from "@/lib/estoque/leituraEndereco";

interface Props {
  /** Loaded sector plan, so codes follow the sequence defined in the editor. */
  config?: ComPlanta;
  /** What the label holds; null when nothing was read. */
  alvo: AlvoLeitura | null;
  escopo: EscopoLeitura | null;
  setorCarregado: boolean;
  nomeSetor: string;
  locais: LocalizacaoEstoque[];
  vinculos: VinculoWMS[];
  camera: boolean;
  onCamera: (aberta: boolean) => void;
  /** Receives the raw text read by the camera or typed; returns false when it is not an address label. */
  onLer: (texto: string) => boolean;
  onEscopo: (escopo: EscopoLeitura) => void;
  onLimpar: () => void;
  onAbrir: (id: string) => void;
  onIniciar: () => void;
}
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/** Reads an address label and lists what the position, column, street or sector holds. */
export function LeituraEnderecoPainel({ alvo, escopo, setorCarregado, nomeSetor, locais, vinculos, camera, onCamera, onLer, onEscopo, onLimpar, onAbrir, onIniciar, config }: Props) {
  const [digitado, setDigitado] = useState("");
  const [erro, setErro] = useState("");
  const ativo = alvo ? ampliarAlvo(alvo, escopo ?? escopoDoAlvo(alvo), config) : null;
  const enderecos = useMemo(() => ativo && setorCarregado ? enderecosDoAlvo(ativo, locais, config) : [], [ativo && JSON.stringify(ativo), setorCarregado, locais, config]);
  const resumo = useMemo(() => resumoLeitura(enderecos, vinculos, config), [enderecos, vinculos, config]);
  const ler = (texto: string) => { const ok = onLer(texto); setErro(ok ? "" : "Este código não é uma etiqueta de endereço do estoque."); if (ok) setDigitado(""); };

  return <div className="space-y-2 py-1 pr-1">
    {camera && <QRScanner onScan={ler} onClose={() => onCamera(false)} />}
    <Button type="button" size="sm" className="h-8 w-full text-xs" onClick={() => onCamera(true)}><QrCode className="mr-1.5 h-4 w-4" />Ler etiqueta com a câmera</Button>
    <form className="flex gap-1" onSubmit={e => { e.preventDefault(); if (digitado.trim()) ler(digitado); }}>
      <Input className="h-8 min-w-0 border-0 bg-muted/60 text-xs shadow-sm" aria-label="Código da etiqueta" placeholder="ou use um leitor / cole o código" value={digitado} onFocus={onIniciar} onChange={e => {onIniciar();setDigitado(e.target.value);}} />
      <Button type="submit" size="sm" variant="outline" className="h-8 shrink-0 text-xs" disabled={!digitado.trim()}>Ler</Button>
    </form>
    {erro && <p role="alert" className="px-1 text-[11px] text-destructive">{erro}</p>}
    {alvo && !setorCarregado && <p className="px-1 text-[11px] text-muted-foreground">Abrindo o depósito da etiqueta...</p>}
    {alvo && ativo && setorCarregado && <div className="min-w-0 space-y-2 rounded-lg bg-muted/50 p-2" aria-label="Conteúdo lido">
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0"><p className="break-words text-xs font-semibold">{rotuloAlvo(ativo, nomeSetor, config)}</p><p className="text-[10px] text-muted-foreground">{enderecos.length} {enderecos.length === 1 ? "endereço" : "endereços"} · {resumo.enderecos.length} com produtos</p></div>
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label="Encerrar leitura" onClick={onLimpar}><X className="h-3 w-3" /></Button>
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Ler por">
        {ESCOPOS_LEITURA.filter(e => escoposDisponiveis(alvo).includes(e.id)).map(e => <Button key={e.id} type="button" size="sm" className="h-6 px-2 text-[10px]" variant={(escopo ?? escopoDoAlvo(alvo)) === e.id ? "secondary" : "ghost"} aria-pressed={(escopo ?? escopoDoAlvo(alvo)) === e.id} onClick={() => onEscopo(e.id)}>{e.nome}</Button>)}
      </div>
      {!enderecos.length ? <p className="text-[11px] text-destructive">Este endereço não existe mais neste depósito.</p>
        : !resumo.produtos.length ? <p className="text-[11px] text-muted-foreground">Nenhum produto {enderecos.length === 1 ? "nesta posição" : "neste trecho"}.</p>
        : <>
          <table className="w-full table-fixed text-[11px]" aria-label="Produtos no trecho lido">
            <thead><tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><th className="py-1 font-medium">Produto</th><th className="w-20 py-1 text-right font-medium">Total</th></tr></thead>
            <tbody>{resumo.produtos.map(p => <tr key={p.produto_id} className="border-b border-border/50 align-top">
              <td className="py-1.5 pr-1"><span className="block break-words">{p.nome}</span><span className="block truncate text-[10px] text-muted-foreground">{p.codigo || "Sem código"} · {p.enderecos} {p.enderecos === 1 ? "endereço" : "endereços"}</span></td>
              <td className="py-1.5 text-right tabular-nums">{p.total > 0 || !p.semQuantidade ? `${numero(p.total)}${p.unidade ? ` ${p.unidade}` : ""}` : ""}{p.semQuantidade > 0 && <span className="block text-[10px] text-muted-foreground">{p.semQuantidade} sem quantidade</span>}</td>
            </tr>)}</tbody>
          </table>
          {enderecos.length > 1 && <div className="space-y-0.5">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Por endereço</p>
            {resumo.enderecos.map(e => <button key={e.id} type="button" title="Ver este endereço no mapa" className="block w-full rounded-md px-1.5 py-1 text-left text-[11px] hover:bg-accent" onClick={() => onAbrir(e.id)}>
              <span className="block font-medium">{e.codigo}</span>
              <span className="block break-words text-[10px] text-muted-foreground">{e.itens.map(i => `${i.nome} (${i.quantidade == null ? "sem quantidade" : numero(i.quantidade)})`).join(", ")}</span>
            </button>)}
          </div>}
        </>}
    </div>}
  </div>;
}

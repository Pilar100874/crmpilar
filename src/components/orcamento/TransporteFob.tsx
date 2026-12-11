import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UFS } from "@/lib/brAddress";
import { normalizarPlaca, type CampoTransporteFob } from "@/lib/orcamento/transporteFob";
import { ListaSuspensa } from "./ListaSuspensa";

export interface DadosTransporteFob { transportadoraId: string; placa: string; uf: string; especie: string }

interface Props {
  id: string;
  estabelecimentoId: string;
  dados: DadosTransporteFob;
  aoMudar: (campos: Partial<DadosTransporteFob>) => void;
  /** Campo que impede o pedido de seguir, com a mensagem a mostrar. */
  pendencia?: { campo: CampoTransporteFob; mensagem: string } | null;
  bloqueado?: boolean;
}

type Transportadora = { id: string; nome: string | null; nome_fantasia: string | null; cnpj: string | null; inscricao_estadual: string | null; endereco: string | null; cidade: string | null; estado: string | null };

const OPCOES_UF = UFS.map((u) => ({ id: u.sigla, rotulo: u.sigla }));

/** Dados da transportadora do frete FOB, na forma que a NF-e pede. */
export function TransporteFob({ id, estabelecimentoId, dados, aoMudar, pendencia, bloqueado }: Props) {
  const { data: transportadoras = [], isLoading } = useQuery({
    queryKey: ["orcamento-transportadoras", estabelecimentoId],
    enabled: !!estabelecimentoId,
    queryFn: async (): Promise<Transportadora[]> => {
      const { data, error } = await supabase.from("empresas")
        .select("id, nome, nome_fantasia, cnpj, inscricao_estadual, endereco, cidade, estado")
        .eq("estabelecimento_id", estabelecimentoId).eq("eh_transportadora", true).order("nome");
      if (error) throw error;
      return (data ?? []) as Transportadora[];
    },
  });
  const [placa, setPlaca] = useState(dados.placa);
  const [especie, setEspecie] = useState(dados.especie);
  useEffect(() => { setPlaca(dados.placa); }, [dados.placa]);
  useEffect(() => { setEspecie(dados.especie); }, [dados.especie]);

  const escolhida = transportadoras.find((t) => t.id === dados.transportadoraId);
  const faltaNoCadastro = escolhida
    ? [!escolhida.cnpj && "CNPJ", !escolhida.endereco && "endereço", !escolhida.cidade && "cidade", !escolhida.estado && "UF"].filter(Boolean) as string[]
    : [];
  const erro = (campo: CampoTransporteFob) => (pendencia?.campo === campo ? pendencia.mensagem : null);
  const rotulo = "text-[10px] text-muted-foreground";

  return (
    <div className="space-y-2" data-testid="transporte-fob">
      <div className="min-w-0">
        <Label htmlFor={`${id}-transportadora`} className={rotulo}>Transportadora <span className="text-destructive">*</span></Label>
        <ListaSuspensa id={`${id}-transportadora`} valor={dados.transportadoraId} desabilitado={bloqueado}
          aoEscolher={(v) => aoMudar({ transportadoraId: v })}
          vazio={isLoading ? "Carregando..." : transportadoras.length ? "Selecione a transportadora" : "Nenhuma transportadora cadastrada"}
          opcoes={transportadoras.map((t) => ({ id: t.id, rotulo: t.nome_fantasia || t.nome || "Sem nome" }))} />
        {erro("transportadora") && <p role="alert" className="mt-1 text-[10px] font-medium text-destructive">{erro("transportadora")}</p>}
        {!isLoading && transportadoras.length === 0 && (
          <p className="mt-1 text-[10px] text-muted-foreground">Cadastre a transportadora em Listas → Empresas, marcando o papel Transportadora.</p>
        )}
      </div>

      {escolhida && (
        <dl className="space-y-0.5 rounded-md bg-muted/60 p-2 text-[11px]">
          {[["CNPJ", escolhida.cnpj], ["Inscrição estadual", escolhida.inscricao_estadual], ["Endereço", escolhida.endereco], ["Município", [escolhida.cidade, escolhida.estado].filter(Boolean).join(" / ")]].map(([nome, valor]) => (
            <div key={nome as string} className="flex gap-2">
              <dt className="shrink-0 text-muted-foreground">{nome}</dt>
              <dd className="min-w-0 flex-1 break-words text-right font-medium text-foreground">{valor || "Não informado"}</dd>
            </div>
          ))}
        </dl>
      )}
      {faltaNoCadastro.length > 0 && (
        <p role="status" className="flex items-start gap-1 rounded border border-warning/40 bg-warning/10 px-1.5 py-1 text-[10px] text-warning">
          <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
          <span>Cadastro da transportadora sem {faltaNoCadastro.join(", ")}. Complete antes de emitir a nota fiscal.</span>
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-1.5">
        <div className="min-w-0">
          <Label htmlFor={`${id}-placa`} className={rotulo}>Placa do veículo</Label>
          <Input id={`${id}-placa`} className="h-7 text-xs uppercase" maxLength={8} placeholder="ABC1D23" value={placa} disabled={bloqueado}
            aria-invalid={!!erro("placa")}
            onChange={(e) => setPlaca(normalizarPlaca(e.target.value))}
            onBlur={() => placa !== dados.placa && aoMudar(placa ? { placa } : { placa: "", uf: "" })} />
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${id}-uf`} className={rotulo}>UF da placa{placa ? <span className="text-destructive"> *</span> : null}</Label>
          <ListaSuspensa id={`${id}-uf`} valor={dados.uf} opcoes={OPCOES_UF} vazio="UF" desabilitado={bloqueado || !placa}
            aoEscolher={(v) => aoMudar({ uf: v })} />
        </div>
      </div>
      {(erro("placa") || erro("uf")) && <p role="alert" className="text-[10px] font-medium text-destructive">{erro("placa") || erro("uf")}</p>}

      <div className="min-w-0">
        <Label htmlFor={`${id}-especie`} className={rotulo}>Espécie dos volumes</Label>
        <Input id={`${id}-especie`} className="h-7 text-xs" maxLength={60} placeholder="Ex.: Caixa, Volume, Palete" value={especie} disabled={bloqueado}
          onChange={(e) => setEspecie(e.target.value)}
          onBlur={() => especie.trim() !== dados.especie && aoMudar({ especie: especie.trim() })} />
      </div>
      <p className="text-[10px] text-muted-foreground">Estes dados seguem para o transporte da nota fiscal.</p>
    </div>
  );
}

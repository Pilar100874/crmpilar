import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/lib/toast-config";
import { Coins, Loader2, Save } from "lucide-react";
import { PROVIDER_VALOR_FIXO, lerConfigValorFixo, lerValorFixoDigitado } from "@/lib/orcamento/pedagioValorFixo";

interface Props {
  estabelecimentoId: string;
  /** Configuração salva do valor fixo (linha própria na lista de provedores). */
  configuracoes: unknown;
  /** Nome do provedor ativo, quando houver: o valor fixo fica sem uso enquanto ele estiver ativo. */
  provedorAtivo: string | null;
  aoSalvar: () => void;
}

const paraCampo = (valor: number | null) => (valor === null ? "" : valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export default function ValorFixoPedagioCard({ estabelecimentoId, configuracoes, provedorAtivo, aoSalvar }: Props) {
  const salvo = lerConfigValorFixo(configuracoes);
  const [usar, setUsar] = useState(salvo.usar);
  const [texto, setTexto] = useState(paraCampo(salvo.valor));
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setUsar(salvo.usar);
    setTexto(paraCampo(salvo.valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salvo.usar, salvo.valor]);

  const emUso = salvo.usar && salvo.valor !== null && !provedorAtivo;

  const salvar = async () => {
    const valor = lerValorFixoDigitado(texto);
    if (usar && valor === null) {
      toast.error("Informe o valor fixo do pedágio (zero ou mais)");
      return;
    }
    setSalvando(true);
    try {
      const { error } = await (supabase as any)
        .from("pedagio_api_config")
        .upsert(
          { estabelecimento_id: estabelecimentoId, provider: PROVIDER_VALOR_FIXO, api_key: "", ativo: false, configuracoes: { usar, valor } },
          { onConflict: "estabelecimento_id,provider" },
        );
      if (error) throw error;
      toast.success("Valor fixo de pedágio salvo");
      aoSalvar();
    } catch (erro: any) {
      console.error("Erro ao salvar valor fixo:", erro);
      toast.error(erro?.message || "Erro ao salvar o valor fixo");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card data-testid="valor-fixo-pedagio">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Coins className="h-5 w-5" />
          Valor fixo de pedágio
          <Badge variant={emUso ? "default" : "secondary"}>{emUso ? "Em uso" : "Sem uso"}</Badge>
        </CardTitle>
        <CardDescription>
          Usado no cálculo do frete quando nenhum provedor de pedágio está ativo. O mesmo valor vale para qualquer rota e caminhão, como total da viagem.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Switch id="usar-valor-fixo" checked={usar} onCheckedChange={setUsar} />
          <Label htmlFor="usar-valor-fixo">Usar valor fixo quando não houver provedor ativo</Label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="valor-fixo-pedagio">Valor do pedágio por viagem (R$)</Label>
          <Input
            id="valor-fixo-pedagio"
            inputMode="decimal"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="0,00"
            className="max-w-48"
          />
        </div>
        {provedorAtivo && (
          <p className="text-xs text-muted-foreground">
            O provedor {provedorAtivo} está ativo, então o cálculo usa ele. Desative-o na lista abaixo para o valor fixo passar a valer.
          </p>
        )}
        <Button type="button" onClick={salvar} disabled={salvando}>
          {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Salvar valor fixo
        </Button>
      </CardContent>
    </Card>
  );
}

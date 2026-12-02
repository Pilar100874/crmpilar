import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2, CheckCircle2, AlertTriangle, Loader2, Database } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { qtd } from "@/lib/estoque/contexto";
import type { FieldMappingConfig } from "@/components/config/ImportacaoApiTab";
import type { LinhaSaldoPreparada, UnidadeSaldoRef } from "@/lib/estoque/importacaoSaldos";

const sb = supabase as any;

export function SaldoImportStep4Unidade({
  unidades,
  unidadeModo,
  unidadeFixaId,
  onModoChange,
  onUnidadeFixaChange,
}: {
  unidades: UnidadeSaldoRef[];
  unidadeModo: "fixa" | "coluna";
  unidadeFixaId: string;
  onModoChange: (modo: "fixa" | "coluna") => void;
  onUnidadeFixaChange: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Filial (Unidade) do Estoque</h3>
        <p className="text-sm text-muted-foreground">
          Defina se os saldos importados pertencem a uma única filial ou se a filial virá em uma coluna dos dados.
        </p>
      </div>
      <Card>
        <CardContent className="space-y-4 pt-6">
          <RadioGroup value={unidadeModo} onValueChange={(v) => onModoChange(v as "fixa" | "coluna")} className="space-y-3">
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/40">
              <RadioGroupItem value="fixa" id="modo-fixa" className="mt-1" />
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm">Selecionar uma filial fixa</div>
                <p className="text-xs text-muted-foreground">Todos os saldos desta importação serão gravados na filial escolhida abaixo.</p>
              </div>
            </label>
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/40">
              <RadioGroupItem value="coluna" id="modo-coluna" className="mt-1" />
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm">Ler filial de uma coluna da planilha ou API</div>
                <p className="text-xs text-muted-foreground">Permite importar várias filiais de uma vez usando o nome ou CNPJ da unidade.</p>
              </div>
            </label>
          </RadioGroup>

          {unidadeModo === "fixa" && (
            <div className="space-y-2 pt-2">
              <Label>Filial de destino *</Label>
              <Select value={unidadeFixaId} onValueChange={onUnidadeFixaChange}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Selecione a filial..." /></SelectTrigger>
                <SelectContent>
                  {unidades.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-muted-foreground" /><span>{u.nome}{u.uf ? ` (${u.uf})` : ""}</span></div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!unidades.length && <p className="text-xs text-destructive">Nenhuma unidade cadastrada para esta empresa.</p>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function SaldoImportStep5Mapeamento({
  selectedFields,
  fieldMapping,
  unidadeModo,
  onMappingChange,
}: {
  selectedFields: string[];
  fieldMapping: Record<string, FieldMappingConfig>;
  unidadeModo: "fixa" | "coluna";
  onMappingChange: (m: Record<string, FieldMappingConfig>) => void;
}) {
  const campos = useMemo(() => [
    { key: "codigo", label: "SKU do produto", desc: "Código principal (obrigatório se não mapear SKU secundário)", required: false },
    { key: "sku_secundario", label: "SKU secundário", desc: "Código alternativo de importação", required: false },
    ...(unidadeModo === "coluna" ? [{ key: "filial", label: "Filial / Unidade *", desc: "Nome exato ou CNPJ da filial", required: true }] : []),
    { key: "saldo", label: "Saldo inicial *", desc: "Quantidade inicial em estoque (aceita decimais)", required: true },
    { key: "custo_unitario", label: "Custo unitário", desc: "Opcional — valor de custo por unidade", required: false },
    { key: "observacao", label: "Observação", desc: "Opcional — anotação para o histórico", required: false },
  ], [unidadeModo]);

  const atualizar = (key: string, patch: Partial<FieldMappingConfig>) => {
    const atual = fieldMapping[key] || { type: "field" as const, value: "" };
    onMappingChange({ ...fieldMapping, [key]: { ...atual, ...patch } });
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Mapeamento de Campos</h3>
        <p className="text-sm text-muted-foreground">Relacione as colunas da origem aos campos do saldo inicial. Mapeie SKU ou SKU secundário e o Saldo inicial.</p>
      </div>
      <div className="space-y-3">
        {campos.map((campo) => {
          const cfg = fieldMapping[campo.key] || { type: "field", value: "" };
          return (
            <Card key={campo.key}>
              <CardContent className="grid gap-3 p-4 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-4 min-w-0">
                  <div className="font-medium text-sm">{campo.label}</div>
                  <p className="text-xs text-muted-foreground">{campo.desc}</p>
                </div>
                <div className="sm:col-span-3">
                  <Select value={cfg.type} onValueChange={(v) => atualizar(campo.key, { type: v as "field" | "fixed", value: "" })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="field">Coluna da origem</SelectItem>
                      <SelectItem value="fixed">Valor fixo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-5">
                  {cfg.type === "field" ? (
                    <Select value={cfg.value || "__none__"} onValueChange={(v) => atualizar(campo.key, { value: v === "__none__" ? "" : v })}>
                      <SelectTrigger><SelectValue placeholder="Não mapeado" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Não mapeado</SelectItem>
                        {selectedFields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input placeholder="Digite o valor fixo" value={cfg.value} onChange={(e) => atualizar(campo.key, { value: e.target.value })} />
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function SaldoImportStep6Previa({
  linhas,
  validas,
  erros,
  duplicadas,
}: {
  linhas: LinhaSaldoPreparada[];
  validas: LinhaSaldoPreparada[];
  erros: LinhaSaldoPreparada[];
  duplicadas: LinhaSaldoPreparada[];
}) {
  const [filtro, setFiltro] = useState<"todos" | "pronto" | "erro">("todos");
  const exibidas = useMemo(() => {
    if (filtro === "pronto") return validas;
    if (filtro === "erro") return linhas.filter((l) => l.status !== "pronto");
    return linhas;
  }, [filtro, linhas, validas]);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Prévia e Validação</h3>
        <p className="text-sm text-muted-foreground">Confira os saldos por filial antes de gravar no estoque.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Total de linhas</div><div className="text-xl font-bold">{linhas.length}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Prontos</div><div className="text-xl font-bold text-primary">{validas.length}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Com erro</div><div className="text-xl font-bold text-destructive">{erros.length}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">Duplicados</div><div className="text-xl font-bold text-muted-foreground">{duplicadas.length}</div></CardContent></Card>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={filtro === "todos" ? "default" : "outline"} onClick={() => setFiltro("todos")}>Todos ({linhas.length})</Button>
        <Button size="sm" variant={filtro === "pronto" ? "default" : "outline"} onClick={() => setFiltro("pronto")}>Prontos ({validas.length})</Button>
        <Button size="sm" variant={filtro === "erro" ? "default" : "outline"} onClick={() => setFiltro("erro")}>Ignorados / Erros ({erros.length + duplicadas.length})</Button>
      </div>
      <Card>
        <div className="w-full overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Filial</TableHead>
                <TableHead className="text-right">Saldo atual</TableHead>
                <TableHead className="text-right">Saldo inicial</TableHead>
                <TableHead className="text-right">Diferença</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exibidas.slice(0, 100).map((l) => (
                <TableRow key={l.index}>
                  <TableCell className="text-xs font-mono">{l.codigoInformado || l.skuSecundarioInformado || "—"}</TableCell>
                  <TableCell className="text-sm">{l.produto?.nome || <span className="text-muted-foreground">Não encontrado</span>}</TableCell>
                  <TableCell className="text-sm">{l.unidade?.nome || l.filialInformada || "—"}</TableCell>
                  <TableCell className="text-right text-sm">{qtd(l.saldoAtual)}</TableCell>
                  <TableCell className="text-right text-sm font-medium">{l.saldoNovo !== null ? qtd(l.saldoNovo) : "—"}</TableCell>
                  <TableCell className="text-right text-sm">{l.status === "pronto" ? `${l.diferenca >= 0 ? "+" : ""}${qtd(l.diferenca)}` : "—"}</TableCell>
                  <TableCell>
                    {l.status === "pronto" ? (
                      <Badge variant="secondary">Pronto</Badge>
                    ) : (
                      <Badge variant={l.status === "erro" ? "destructive" : "outline"}>{l.mensagem}</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!exibidas.length && (
                <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">Nenhum registro nesta visualização.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
      {exibidas.length > 100 && <p className="text-xs text-muted-foreground">Exibindo os primeiros 100 registros de {exibidas.length}. Todos os registros válidos serão importados.</p>}
    </div>
  );
}

export function SaldoImportStep7Executar({
  estabelecimentoId,
  usuarioId,
  reportName,
  validas,
  ignoradasTotal,
  concluido,
  onConcluido,
}: {
  estabelecimentoId: string;
  usuarioId: string | null;
  reportName: string;
  validas: LinhaSaldoPreparada[];
  ignoradasTotal: number;
  concluido: boolean;
  onConcluido: (resumo: { importados: number; semAlteracao: number; falhas: number }) => Promise<void>;
}) {
  const [executando, setExecutando] = useState(false);
  const [resumo, setResumo] = useState<{ importados: number; semAlteracao: number; falhas: number } | null>(null);

  const executar = async () => {
    if (!validas.length) return toast.error("Não há registros válidos para importar");
    setExecutando(true);
    let importados = 0;
    let semAlteracao = 0;
    let falhas = 0;
    try {
      for (const linha of validas) {
        if (!linha.produto || !linha.unidade || linha.saldoNovo === null) continue;
        if (linha.diferenca === 0) {
          const { error } = await sb
            .from("estoque_saldos_unidade")
            .upsert(
              { estabelecimento_id: estabelecimentoId, produto_id: linha.produto.id, unidade_id: linha.unidade.id, saldo: linha.saldoNovo },
              { onConflict: "produto_id,unidade_id" },
            );
          if (error) falhas++;
          else semAlteracao++;
          continue;
        }
        const { error } = await sb.from("estoque_movimentos").insert({
          estabelecimento_id: estabelecimentoId,
          produto_id: linha.produto.id,
          unidade_id: linha.unidade.id,
          tipo: linha.diferenca > 0 ? "entrada" : "saida",
          origem: "saldo_inicial",
          quantidade: Math.abs(linha.diferenca),
          custo_unitario: linha.custoUnitario,
          documento: reportName.trim() || "Saldo inicial",
          observacao: linha.observacao || `Importação de saldo inicial (${linha.unidade.nome})`,
          usuario_id: usuarioId,
        });
        if (error) falhas++;
        else importados++;
      }
      const res = { importados, semAlteracao, falhas };
      setResumo(res);
      await onConcluido(res);
      toast.success(`Importação concluída: ${importados} atualizado(s)${semAlteracao ? `, ${semAlteracao} mantido(s)` : ""}${falhas ? `, ${falhas} falha(s)` : ""}.`);
    } finally {
      setExecutando(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 py-8 text-center">
        {concluido || resumo ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
            <h3 className="text-lg font-semibold">Saldos iniciais importados</h3>
            {resumo && (
              <p className="text-sm text-muted-foreground">
                {resumo.importados} movimentado(s) • {resumo.semAlteracao} sem alteração • {ignoradasTotal + resumo.falhas} ignorado(s)/erro(s)
              </p>
            )}
          </>
        ) : (
          <>
            <Database className="mx-auto h-12 w-12 text-primary" />
            <h3 className="text-lg font-semibold">Pronto para importar saldos iniciais</h3>
            <p className="text-sm text-muted-foreground">
              Serão processados <b>{validas.length}</b> registro(s) válido(s) por filial
              {ignoradasTotal > 0 ? ` (${ignoradasTotal} linha(s) com erro ou duplicadas serão ignoradas)` : ""}.
            </p>
            {!validas.length && (
              <div className="inline-flex items-center gap-2 rounded-md border border-destructive/40 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="h-4 w-4" /> Volte para corrigir o mapeamento ou a filial.
              </div>
            )}
            <div>
              <Button onClick={executar} disabled={executando || !validas.length}>
                {executando ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Importando...</> : "Importar saldos iniciais"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
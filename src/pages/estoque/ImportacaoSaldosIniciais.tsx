import { useEffect, useMemo, useState } from "react";
import { useEtapasPendentes } from "@/contexts/UnsavedChangesContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { ArrowLeft, ArrowRight, Boxes, CheckCircle2, Edit, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { carregarTodosPaginado, useContextoInterno } from "@/lib/estoque/contexto";
import { ApiImportWizardStep0 } from "@/components/importacao-api/ApiImportWizardStep0";
import { ApiImportWizardStep1, type TemplateColumnDef } from "@/components/importacao-api/ApiImportWizardStep1";
import { ApiImportWizardStep2 } from "@/components/importacao-api/ApiImportWizardStep2";
import { ApiImportWizardStep3 } from "@/components/importacao-api/ApiImportWizardStep3";
import type { FieldMappingConfig } from "@/components/config/ImportacaoApiTab";
import {
  SaldoImportStep4Unidade,
  SaldoImportStep5Mapeamento,
  SaldoImportStep6Previa,
  SaldoImportStep7Executar,
} from "@/components/estoque/SaldoImportSteps";
import {
  prepararLinhasSaldosIniciais,
  type FiltroImportacao,
  type ProdutoSaldoRef,
  type UnidadeSaldoRef,
} from "@/lib/estoque/importacaoSaldos";

const sb = supabase as any;

const TEMPLATE_SALDOS: TemplateColumnDef[] = [
  { header: "SKU", example: "PROD001", description: "Código SKU principal do produto" },
  { header: "SKU Secundário", example: "IMP001", description: "SKU secundário (opcional, usado se informado)" },
  { header: "Filial", example: "Matriz", description: "Nome ou CNPJ da unidade/filial (se não escolher filial fixa)" },
  { header: "Saldo Inicial", example: "100,5", description: "Quantidade inicial em estoque na filial" },
  { header: "Custo Unitário", example: "15,90", description: "Custo unitário opcional" },
  { header: "Observação", example: "Inventário inicial", description: "Observação opcional do lançamento" },
];

const STEP_LABELS = ["Configuração", "Origem", "Campos", "Filtros", "Filial", "Mapeamento", "Prévia", "Importar"];

export default function ImportacaoSaldosIniciais({ embedded = false }: { embedded?: boolean }) {
  const ctx = useContextoInterno();
  const [mode, setMode] = useState<"list" | "wizard">("list");
  const [relatorios, setRelatorios] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [excluirId, setExcluirId] = useState<string | null>(null);

  const [unidades, setUnidades] = useState<UnidadeSaldoRef[]>([]);
  const [produtos, setProdutos] = useState<ProdutoSaldoRef[]>([]);
  const [saldosAtuais, setSaldosAtuais] = useState<Map<string, number>>(new Map());

  const [relatorioId, setRelatorioId] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [reportName, setReportName] = useState("");
  const [reportDate, setReportDate] = useState(new Date().toISOString().split("T")[0]);
  const [selectedApiId, setSelectedApiId] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [apiData, setApiData] = useState<any[]>([]);
  const [apiHeaders, setApiHeaders] = useState<string[]>([]);
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [filters, setFilters] = useState<FiltroImportacao[]>([]);
  const [unidadeModo, setUnidadeModo] = useState<"fixa" | "coluna">("fixa");
  const [unidadeFixaId, setUnidadeFixaId] = useState("");
  const [fieldMapping, setFieldMapping] = useState<Record<string, FieldMappingConfig>>({});
  const [concluido, setConcluido] = useState(false);

  const resetWizard = () => {
    setRelatorioId(null);
    setCurrentStep(0);
    setReportName("");
    setReportDate(new Date().toISOString().split("T")[0]);
    setSelectedApiId("");
    setCustomUrl("");
    setApiData([]);
    setApiHeaders([]);
    setSelectedFields([]);
    setFilters([]);
    setUnidadeModo("fixa");
    setUnidadeFixaId("");
    setFieldMapping({});
    setConcluido(false);
  };

  useEtapasPendentes(
    "importar-saldos-iniciais",
    mode === "wizard" && !concluido && (currentStep > 0 || !!reportName || apiData.length > 0),
    "Importação de saldos iniciais",
    () => { resetWizard(); setMode("list"); },
  );

  const carregarBase = async () => {
    if (!ctx.estabelecimentoId) return;
    setLoading(true);
    try {
      const [relRes, uniRes, produtosBase, saldosBase] = await Promise.all([
        sb.from("relatorios_importacao").select("*").eq("estabelecimento_id", ctx.estabelecimentoId).order("created_at", { ascending: false }),
        sb.from("unidades").select("id, nome, cnpj, cidade, uf").eq("estabelecimento_id", ctx.estabelecimentoId).order("nome"),
        carregarTodosPaginado<ProdutoSaldoRef>((inicio, fim) =>
          sb.from("produtos")
            .select("id, nome, codigo, sku_secundario, unidade")
            .eq("estabelecimento_id", ctx.estabelecimentoId)
            .order("id")
            .range(inicio, fim)
        ),
        carregarTodosPaginado<{ produto_id: string; unidade_id: string; saldo: number }>((inicio, fim) =>
          sb.from("estoque_saldos_unidade")
            .select("produto_id, unidade_id, saldo")
            .eq("estabelecimento_id", ctx.estabelecimentoId)
            .order("produto_id")
            .order("unidade_id")
            .range(inicio, fim)
        ),
      ]);
      setRelatorios((relRes.data ?? []).filter((r: any) => r.configuracao?.tipo === "saldos_iniciais"));
      setUnidades(uniRes.data ?? []);
      setProdutos(produtosBase);
      const mapa = new Map<string, number>();
      for (const s of saldosBase) mapa.set(`${s.produto_id}:${s.unidade_id}`, Number(s.saldo ?? 0));
      setSaldosAtuais(mapa);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { carregarBase(); }, [ctx.estabelecimentoId]);

  const analise = useMemo(
    () =>
      prepararLinhasSaldosIniciais({
        rawData: apiData,
        filters,
        fieldMapping,
        unidadeModo,
        unidadeFixaId,
        produtos,
        unidades,
        saldosAtuais,
      }),
    [apiData, filters, fieldMapping, unidadeModo, unidadeFixaId, produtos, unidades, saldosAtuais],
  );

  const editarRelatorio = (rel: any) => {
    const cfg = rel.configuracao || {};
    setRelatorioId(rel.id);
    setReportName(rel.nome || "");
    setReportDate(rel.data_criacao || new Date().toISOString().split("T")[0]);
    setSelectedApiId(cfg.selectedApiId || "");
    setCustomUrl(cfg.customUrl || "");
    setApiData(cfg.apiData || []);
    setApiHeaders(cfg.apiHeaders || []);
    setSelectedFields(cfg.selectedFields || []);
    setFilters(cfg.filters || []);
    setUnidadeModo(cfg.unidadeModo || "fixa");
    setUnidadeFixaId(cfg.unidadeFixaId || "");
    setFieldMapping(cfg.fieldMapping || {});
    setConcluido(false);
    setCurrentStep(0);
    setMode("wizard");
  };

  const excluirRelatorio = async () => {
    if (!excluirId) return;
    const { error } = await sb.from("relatorios_importacao").delete().eq("id", excluirId);
    if (error) toast.error("Erro ao excluir importação");
    else { toast.success("Importação excluída"); carregarBase(); }
    setExcluirId(null);
  };

  const salvarRelatorio = async (resumo?: { importados: number; semAlteracao: number; falhas: number }) => {
    if (!ctx.estabelecimentoId) return;
    const configuracao = {
      tipo: "saldos_iniciais",
      selectedApiId,
      customUrl,
      apiHeaders,
      selectedFields,
      filters,
      unidadeModo,
      unidadeFixaId,
      fieldMapping,
      resumo,
    };
    if (relatorioId) {
      await sb.from("relatorios_importacao").update({ nome: reportName, data_criacao: reportDate, configuracao }).eq("id", relatorioId);
    } else {
      const { data } = await sb
        .from("relatorios_importacao")
        .insert([{ estabelecimento_id: ctx.estabelecimentoId, nome: reportName, data_criacao: reportDate, configuracao, ativo: true }])
        .select("id")
        .single();
      if (data?.id) setRelatorioId(data.id);
    }
    setConcluido(true);
    await carregarBase();
  };

  const podeAvancar = () => {
    switch (currentStep) {
      case 0: return reportName.trim() !== "" && reportDate !== "";
      case 1: return apiData.length > 0;
      case 2: return selectedFields.length > 0;
      case 3: return true;
      case 4: return unidadeModo === "coluna" || !!unidadeFixaId;
      case 5: {
        const temSku = !!fieldMapping.codigo?.value || !!fieldMapping.sku_secundario?.value;
        const temSaldo = !!fieldMapping.saldo?.value;
        const temFilial = unidadeModo === "fixa" || !!fieldMapping.filial?.value;
        return temSku && temSaldo && temFilial;
      }
      case 6: return analise.validas.length > 0;
      default: return false;
    }
  };

  if (mode === "list") {
    return (
      <div className={embedded ? "space-y-4" : "space-y-4 p-3 sm:p-6"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!embedded ? (
            <div className="flex items-center gap-2 min-w-0">
              <Upload className="h-6 w-6 shrink-0 text-primary" />
              <div className="min-w-0">
                <h1 className="text-xl font-semibold sm:text-2xl">Importar Saldos Iniciais</h1>
                <p className="text-xs sm:text-sm text-muted-foreground">Importe o saldo inicial dos produtos por filial via planilha ou API</p>
              </div>
            </div>
          ) : <div />}
          <Button onClick={() => { resetWizard(); setMode("wizard"); }}>
            <Plus className="mr-2 h-4 w-4" /> Nova Importação
          </Button>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Importações salvas</CardTitle>
            <CardDescription>Reaproveite configurações de mapeamento ou crie uma nova importação de saldo inicial.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Carregando...</p>
            ) : !relatorios.length ? (
              <div className="py-10 text-center space-y-3">
                <Boxes className="mx-auto h-10 w-10 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Nenhuma importação de saldo inicial realizada ainda.</p>
                <Button variant="outline" onClick={() => { resetWizard(); setMode("wizard"); }}>Iniciar primeira importação</Button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Modo de filial</TableHead>
                      <TableHead>Último resultado</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {relatorios.map((r) => {
                      const cfg = r.configuracao || {};
                      const nomeFilial = cfg.unidadeModo === "fixa" ? (unidades.find((u) => u.id === cfg.unidadeFixaId)?.nome ?? "Filial fixa") : "Por coluna";
                      return (
                        <TableRow key={r.id}>
                          <TableCell className="font-medium">{r.nome}</TableCell>
                          <TableCell className="text-sm">{r.data_criacao}</TableCell>
                          <TableCell><Badge variant="outline">{nomeFilial}</Badge></TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {cfg.resumo ? `${cfg.resumo.importados} atualizado(s), ${cfg.resumo.semAlteracao} mantido(s)` : "Configurado"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex gap-1">
                              <Button size="icon" variant="ghost" title="Editar / Reexecutar" onClick={() => editarRelatorio(r)}><Edit className="h-4 w-4" /></Button>
                              <Button size="icon" variant="ghost" title="Excluir" onClick={() => setExcluirId(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <DeleteConfirmDialog
          open={!!excluirId}
          onOpenChange={(o) => !o && setExcluirId(null)}
          onConfirm={excluirRelatorio}
          title="Excluir importação salva"
          description="Isso remove apenas a configuração salva da lista; os saldos já lançados no estoque permanecem intactos."
        />
      </div>
    );
  }

  const progress = ((currentStep + 1) / STEP_LABELS.length) * 100;

  return (
    <div className={embedded ? "space-y-4" : "space-y-4 p-3 sm:p-6"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="sm" onClick={() => { resetWizard(); setMode("list"); }}><ArrowLeft className="mr-1 h-4 w-4" /> Voltar</Button>
          {!embedded && <h1 className="text-lg font-semibold sm:text-xl truncate">Importar Saldos Iniciais</h1>}
        </div>
        <Badge variant="secondary">Etapa {currentStep + 1} de {STEP_LABELS.length} — {STEP_LABELS[currentStep]}</Badge>
      </div>

      <Progress value={progress} className="h-2" />

      <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
        {STEP_LABELS.map((label, idx) => (
          <div key={label} className={`rounded px-2 py-1 text-center text-xs truncate ${idx === currentStep ? "bg-primary text-primary-foreground font-medium" : idx < currentStep ? "bg-muted text-foreground" : "text-muted-foreground"}`}>
            {idx + 1}. {label}
          </div>
        ))}
      </div>

      <div className="min-w-0">
        {currentStep === 0 && <ApiImportWizardStep0 reportName={reportName} reportDate={reportDate} onReportNameChange={setReportName} onReportDateChange={setReportDate} />}
        {currentStep === 1 && (
          <ApiImportWizardStep1
            selectedApiId={selectedApiId}
            customUrl={customUrl}
            onApiSelect={(apiId, url) => { setSelectedApiId(apiId); setCustomUrl(url); }}
            onDataFetch={(data, headers) => { setApiData(data); setApiHeaders(headers); setSelectedFields(headers); }}
            apiData={apiData}
            apiHeaders={apiHeaders}
            templateColumns={TEMPLATE_SALDOS}
            templateSheetName="SaldosIniciais"
            templateFileName="modelo_importacao_saldos_iniciais.xlsx"
          />
        )}
        {currentStep === 2 && <ApiImportWizardStep2 headers={apiHeaders} selectedFields={selectedFields} onSelectFields={setSelectedFields} data={apiData} />}
        {currentStep === 3 && <ApiImportWizardStep3 data={apiData} selectedFields={selectedFields} filters={filters} onFiltersChange={setFilters} />}
        {currentStep === 4 && <SaldoImportStep4Unidade unidades={unidades} unidadeModo={unidadeModo} unidadeFixaId={unidadeFixaId} onModoChange={setUnidadeModo} onUnidadeFixaChange={setUnidadeFixaId} />}
        {currentStep === 5 && <SaldoImportStep5Mapeamento selectedFields={selectedFields} fieldMapping={fieldMapping} unidadeModo={unidadeModo} onMappingChange={setFieldMapping} />}
        {currentStep === 6 && <SaldoImportStep6Previa linhas={analise.linhas} validas={analise.validas} erros={analise.erros} duplicadas={analise.duplicadas} />}
        {currentStep === 7 && ctx.estabelecimentoId && (
          <SaldoImportStep7Executar
            estabelecimentoId={ctx.estabelecimentoId}
            usuarioId={ctx.usuarioId}
            reportName={reportName}
            validas={analise.validas}
            ignoradasTotal={analise.erros.length + analise.duplicadas.length}
            concluido={concluido}
            onConcluido={salvarRelatorio}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <Button variant="outline" onClick={() => setCurrentStep((s) => Math.max(0, s - 1))} disabled={currentStep === 0}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Anterior
        </Button>
        {currentStep < STEP_LABELS.length - 1 ? (
          <Button onClick={() => setCurrentStep((s) => s + 1)} disabled={!podeAvancar()}>
            Próximo <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        ) : (
          <Button onClick={() => { resetWizard(); setMode("list"); }} disabled={!concluido}>
            <CheckCircle2 className="mr-2 h-4 w-4" /> Concluir
          </Button>
        )}
      </div>
    </div>
  );
}
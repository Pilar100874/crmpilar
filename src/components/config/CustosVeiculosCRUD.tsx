import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/lib/toast-config";
import { Fuel, Truck, Save, Plus, Pencil, Trash2, X, Calculator, Wrench, Download, Copy, RotateCcw } from "lucide-react";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CondicoesTempoFormula } from "./CondicoesTempoFormula";
import { FormulaBuilder, FormulaToken, SavedFormula, VARIAVEIS_DISPONIVEIS, createDefaultFormula } from "./FormulaBuilder";
import { avaliarFormulaComCondicoes, avaliarFormulaFrete, configDoCustoVeiculo, descreverCondicaoTempo, erroCondicoesTempo, normalizarCondicoesTempo, variaveisFormulaFrete, type CondicaoTempoFrete } from "@/lib/orcamento/formulaFrete";
import type { VeiculoConfig, ViagemInput } from "@/hooks/useFreteCalculation";
import { TIPOS_VEICULO_FROTA, custoCorresponde, descreverChaveCusto } from "@/lib/cubagem/eixosFrete";
import { buscarCombustiveis, codigoDoCombustivel, erroNomeCombustivel, opcoesCombustivel, precoDoCombustivel, type Combustivel } from "@/lib/cubagem/combustiveis";
import { chaveCombustiveis } from "@/hooks/useCombustiveis";
import { FONTE_PRECOS_COMBUSTIVEIS, aplicarPrecosDaFonte, buscarPrecosDaFonte } from "@/lib/cubagem/precosCombustiveisFonte";
import { useQueryClient } from "@tanstack/react-query";
import { OPCOES_NUMERO_EIXOS } from "@/lib/cubagem/bibliotecaVeiculos3D";
import { ID_FORMULA_PADRAO_FRETE, formulaParaGravarNoCusto, idFormulaDoCusto } from "@/lib/orcamento/formulaPadraoFrete";
import { bloqueioExclusaoCusto, bloqueioExclusaoFormula, nomeDaCopia } from "@/lib/orcamento/exclusaoCustosVeiculo";

const FORMULA_PADRAO_ID = ID_FORMULA_PADRAO_FRETE;
const ABAS = ["combustivel", "formulas", "simulacao", "veiculos"] as const;
const PARAMETRO_ABA = "custo";
const CAMPOS_FORMULA = "id,nome,tokens,condicoes,created_at,padrao";
const paraFormula = (linha: any): SavedFormula => ({
  id: linha.id,
  nome: linha.nome,
  tokens: (linha.tokens ?? []) as FormulaToken[],
  condicoes: normalizarCondicoesTempo(linha.condicoes),
  createdAt: linha.created_at,
});
// Valores só para conferir se a fórmula está completa (operadores e parênteses), sem depender dos custos digitados
const VARIAVEIS_CONFERENCIA: Record<string, number> = Object.fromEntries(
  VARIAVEIS_DISPONIVEIS.map((v, i) => [v.id, i + 2.37]),
);

interface FormulaEmEdicao {
  chave: number;
  id?: string;
  nome: string;
  tokens: FormulaToken[];
  condicoes: CondicaoTempoFrete[];
}

interface CustosVeiculosCRUDProps {
  estabelecimentoId: string;
}

interface VeiculoCusto {
  id?: string;
  categoria_veiculo: string;
  numero_eixos: number | null;
  tipo_combustivel: string;
  consumo_medio: number;
  custo_manutencao_mensal: number;
  custo_funcionario_mensal: number;
  valor_ajudante: number;
  valor_refeicao: number;
  extras: number;
  peso_maximo_kg: number;
  pernoite: number;
  adic_hora_extra_perc: number;
  jornada_base_dia: number;
  horas_mensais: number;
  observacoes?: string;
  formula_frete?: SavedFormula | null;
}

export function CustosVeiculosCRUD({ estabelecimentoId }: CustosVeiculosCRUDProps) {
  const queryClient = useQueryClient();
  // Cadastro de combustíveis da empresa: a lista é editada na tela e só vai ao banco em Salvar
  const [combustiveis, setCombustiveis] = useState<Combustivel[]>([]);
  const [combustiveisAlterados, setCombustiveisAlterados] = useState<Set<string>>(new Set());
  const [novoCombustivel, setNovoCombustivel] = useState({ nome: "", preco: "" });
  const [adicionandoCombustivel, setAdicionandoCombustivel] = useState(false);
  const [excluirCombustivel, setExcluirCombustivel] = useState<Combustivel | null>(null);
  const [buscandoPrecos, setBuscandoPrecos] = useState(false);
  const [precosBuscados, setPrecosBuscados] = useState<{ semana: string | null; quantidade: number } | null>(null);
  const [veiculos, setVeiculos] = useState<VeiculoCusto[]>([]);
  const [frota, setFrota] = useState<{ id: string; name: string; plate: string; vehicle_type: string; numero_eixos: number | null; tipo_combustivel: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCombustiveis, setSavingCombustiveis] = useState(false);
  const [editingVeiculo, setEditingVeiculo] = useState<VeiculoCusto | null>(null);
  const [isAddingVeiculo, setIsAddingVeiculo] = useState(false);
  const [deleteVeiculoId, setDeleteVeiculoId] = useState<string | null>(null);
  // Aba aberta fica no endereço, para voltar na mesma aba ao recarregar
  const [parametros, setParametros] = useSearchParams();
  const abaPedida = parametros.get(PARAMETRO_ABA);
  const aba = (ABAS as readonly string[]).includes(abaPedida ?? "") ? abaPedida! : "combustivel";
  const trocarAba = (valor: string) => setParametros(prev => {
    const novo = new URLSearchParams(prev);
    novo.set(PARAMETRO_ABA, valor);
    return novo;
  }, { replace: true });

  // Simulação do editor de fórmula: sempre com uma fórmula e um custo de veículo escolhidos
  const [simFormulaId, setSimFormulaId] = useState<string>(FORMULA_PADRAO_ID);
  const [simVeiculoId, setSimVeiculoId] = useState<string>("");
  const [viagem, setViagem] = useState<ViagemInput>({ tempoViagem: 3, kmViagem: 100, consideraIdaVolta: true, numAjudantes: 0, pedagioTotal: 0 });
  
  // Biblioteca de fórmulas do estabelecimento (várias fórmulas; cada custo de veículo usa uma)
  const [formulas, setFormulas] = useState<SavedFormula[]>([]);
  const [formulaEmEdicao, setFormulaEmEdicao] = useState<FormulaEmEdicao | null>(null);
  const [excluirFormula, setExcluirFormula] = useState<SavedFormula | null>(null);
  const [salvandoFormula, setSalvandoFormula] = useState(false);
  // Versão da empresa para a fórmula padrão (null = nunca editada, vale a original do sistema)
  const [padraoSalva, setPadraoSalva] = useState<SavedFormula | null>(null);
  const formulaOriginal = createDefaultFormula();
  const formulaPadrao: SavedFormula = padraoSalva ? { ...formulaOriginal, tokens: padraoSalva.tokens, condicoes: padraoSalva.condicoes ?? [] } : formulaOriginal;

  const emptyVeiculo: VeiculoCusto = {
    categoria_veiculo: "",
    numero_eixos: null,
    tipo_combustivel: "diesel",
    consumo_medio: 0,
    custo_manutencao_mensal: 0,
    custo_funcionario_mensal: 0,
    valor_ajudante: 0,
    valor_refeicao: 0,
    extras: 0,
    peso_maximo_kg: 0,
    pernoite: 0,
    adic_hora_extra_perc: 50,
    jornada_base_dia: 8,
    horas_mensais: 220,
    observacoes: "",
    formula_frete: null,
  };

  useEffect(() => {
    if (estabelecimentoId) {
      fetchData();
    }
  }, [estabelecimentoId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      await carregarCombustiveis();

      const { data: veicData } = await supabase
        .from("veiculos_custos")
        .select("*")
        .eq("estabelecimento_id", estabelecimentoId)
        .order("categoria_veiculo").order("numero_eixos");

      const { data: frotaData } = await supabase
        .from("cv_vehicles")
        .select("id,name,plate,vehicle_type,numero_eixos,tipo_combustivel")
        .eq("estabelecimento_id", estabelecimentoId)
        .eq("active", true)
        .order("name");
      setFrota((frotaData ?? []) as any);

      if (veicData) {
        const formattedVeiculos = veicData.map(v => ({
          id: v.id,
          categoria_veiculo: v.categoria_veiculo || "",
          numero_eixos: v.numero_eixos,
          tipo_combustivel: v.tipo_combustivel,
          consumo_medio: Number(v.consumo_cidade) || 0,
          custo_manutencao_mensal: Number(v.custo_manutencao_mensal) || 0,
          custo_funcionario_mensal: Number(v.custo_funcionario_mensal) || 0,
          valor_ajudante: Number(v.valor_ajudante) || 0,
          valor_refeicao: Number(v.valor_refeicao) || 0,
          extras: Number(v.extras) || 0,
          peso_maximo_kg: Number(v.peso_maximo_kg) || 0,
          pernoite: Number((v as any).pernoite) || 0,
          adic_hora_extra_perc: Number((v as any).adic_hora_extra_perc) ?? 50,
          jornada_base_dia: Number((v as any).jornada_base_dia) || 8,
          horas_mensais: Number((v as any).horas_mensais) || 220,
          observacoes: v.observacoes || "",
          formula_frete: (v as any).formula_frete as SavedFormula | null,
        }));
        setVeiculos(formattedVeiculos);
        
      }
      await carregarFormulas();
    } catch (error) {
      console.error("Erro ao carregar dados:", error);
    } finally {
      setLoading(false);
    }
  };

  const carregarCombustiveis = async () => {
    try {
      setCombustiveis(await buscarCombustiveis(estabelecimentoId));
      setCombustiveisAlterados(new Set());
      setPrecosBuscados(null);
      // Avisa as outras telas (cadastro de veículo, orçamento) que o cadastro mudou
      queryClient.invalidateQueries({ queryKey: chaveCombustiveis(estabelecimentoId) });
    } catch (error) {
      console.error("Erro ao carregar combustíveis:", error);
      toast.error("Erro ao carregar os combustíveis");
    }
  };

  const alterarCombustivel = (id: string, campos: Partial<Pick<Combustivel, "nome" | "preco">>) => {
    setCombustiveis(prev => prev.map(c => c.id === id ? { ...c, ...campos } : c));
    setCombustiveisAlterados(prev => new Set(prev).add(id));
  };

  const saveCombustiveis = async () => {
    const alterados = combustiveis.filter(c => combustiveisAlterados.has(c.id));
    for (const c of alterados) {
      const erro = erroNomeCombustivel(c.nome, combustiveis, c.id);
      if (erro) { toast.error(erro); return; }
    }
    setSavingCombustiveis(true);
    try {
      for (const c of alterados) {
        const { error } = await supabase
          .from("combustiveis")
          .update({ nome: c.nome.trim(), preco: c.preco, updated_at: new Date().toISOString() })
          .eq("id", c.id);
        if (error) throw error;
      }
      toast.success("Combustíveis salvos!");
      await carregarCombustiveis();
    } catch (error: any) {
      toast.error(error?.code === "23505" ? "Já existe um combustível com este nome" : "Erro ao salvar os combustíveis");
    } finally {
      setSavingCombustiveis(false);
    }
  };

  /** Preenche os preços com a média de São Paulo da fonte; nada é gravado até o usuário clicar em Salvar Preços. */
  const puxarPrecos = async () => {
    setBuscandoPrecos(true);
    try {
      const precos = await buscarPrecosDaFonte();
      const alteracoes = aplicarPrecosDaFonte(combustiveis, precos);
      if (!alteracoes.length) {
        toast.error("Nenhum combustível do cadastro tem preço na fonte");
        return;
      }
      setCombustiveis(prev => prev.map(c => {
        const nova = alteracoes.find(a => a.id === c.id);
        return nova ? { ...c, preco: nova.preco } : c;
      }));
      setCombustiveisAlterados(prev => { const n = new Set(prev); alteracoes.forEach(a => n.add(a.id)); return n; });
      setPrecosBuscados({ semana: precos[0]?.semana ?? null, quantidade: alteracoes.length });
      toast.success(`${alteracoes.length} preço(s) preenchido(s). Confira e clique em Salvar Preços.`);
    } catch (error: any) {
      console.error("Erro ao buscar preços de combustíveis:", error);
      toast.error(error?.message?.startsWith("O Painel") ? error.message : "Não foi possível buscar os preços no Painel Commodities");
    } finally {
      setBuscandoPrecos(false);
    }
  };

  const adicionarCombustivel = async () => {
    const erro = erroNomeCombustivel(novoCombustivel.nome, combustiveis);
    if (erro) { toast.error(erro); return; }
    const preco = Number(novoCombustivel.preco.replace(",", ".")) || 0;
    if (preco < 0) { toast.error("O preço não pode ser negativo"); return; }
    setAdicionandoCombustivel(true);
    const { error } = await supabase.from("combustiveis").insert({
      estabelecimento_id: estabelecimentoId,
      codigo: codigoDoCombustivel(novoCombustivel.nome, combustiveis.map(c => c.codigo)),
      nome: novoCombustivel.nome.trim(),
      preco,
    });
    setAdicionandoCombustivel(false);
    if (error) {
      toast.error(error.code === "23505" ? "Já existe um combustível com este nome" : "Erro ao adicionar o combustível");
      return;
    }
    toast.success("Combustível adicionado!");
    setNovoCombustivel({ nome: "", preco: "" });
    // Mantém o que já foi digitado nos outros combustíveis e ainda não foi salvo
    const pendentes = combustiveis.filter(c => combustiveisAlterados.has(c.id));
    const lista = await buscarCombustiveis(estabelecimentoId).catch(() => null);
    if (lista) setCombustiveis(lista.map(c => pendentes.find(p => p.id === c.id) ?? c));
    queryClient.invalidateQueries({ queryKey: chaveCombustiveis(estabelecimentoId) });
  };

  /** Só exclui combustível que nenhum veículo da frota nem custo de veículo usa. */
  const pedirExclusaoCombustivel = async (c: Combustivel) => {
    const custos = veiculos.filter(v => v.tipo_combustivel === c.codigo).length;
    const { count, error } = await supabase
      .from("cv_vehicles")
      .select("id", { count: "exact", head: true })
      .eq("estabelecimento_id", estabelecimentoId)
      .eq("tipo_combustivel", c.codigo);
    if (error) { toast.error("Não foi possível conferir se o combustível está em uso"); return; }
    if (custos || count) {
      toast.error(`${c.nome} está em uso (${count ?? 0} veículo(s) da frota e ${custos} custo(s) de veículo). Troque o combustível deles antes de excluir.`);
      return;
    }
    setExcluirCombustivel(c);
  };

  const removerCombustivel = async () => {
    const c = excluirCombustivel;
    if (!c) return;
    const { error } = await supabase.from("combustiveis").delete().eq("id", c.id);
    if (error) { toast.error("Erro ao excluir o combustível"); return; }
    setCombustiveis(prev => prev.filter(x => x.id !== c.id));
    setCombustiveisAlterados(prev => { const n = new Set(prev); n.delete(c.id); return n; });
    setExcluirCombustivel(null);
    queryClient.invalidateQueries({ queryKey: chaveCombustiveis(estabelecimentoId) });
    toast.success("Combustível excluído!");
  };

  const saveVeiculo = async () => {
    if (!editingVeiculo?.categoria_veiculo || !editingVeiculo.numero_eixos) {
      toast.error("Informe o tipo de veículo e o número de eixos");
      return;
    }
    const repetido = veiculos.some(v => v.id !== editingVeiculo.id
      && v.categoria_veiculo === editingVeiculo.categoria_veiculo
      && v.numero_eixos === editingVeiculo.numero_eixos
      && v.tipo_combustivel === editingVeiculo.tipo_combustivel);
    if (repetido) {
      toast.error("Já existe um custo para este tipo de veículo, eixos e combustível");
      return;
    }

    try {
      const veiculoData = {
        categoria_veiculo: editingVeiculo.categoria_veiculo,
        numero_eixos: editingVeiculo.numero_eixos,
        // Mantido para telas antigas: tipo no padrão da consulta de pedágio
        tipo_veiculo: `${editingVeiculo.numero_eixos}Axles${editingVeiculo.categoria_veiculo === "carro" ? "Auto" : "Truck"}`,
        tipo_combustivel: editingVeiculo.tipo_combustivel,
        consumo_cidade: editingVeiculo.consumo_medio,
        custo_manutencao_mensal: editingVeiculo.custo_manutencao_mensal,
        custo_funcionario_mensal: editingVeiculo.custo_funcionario_mensal,
        valor_ajudante: editingVeiculo.valor_ajudante,
        valor_refeicao: editingVeiculo.valor_refeicao,
        extras: editingVeiculo.extras,
        peso_maximo_kg: editingVeiculo.peso_maximo_kg,
        pernoite: editingVeiculo.pernoite,
        adic_hora_extra_perc: editingVeiculo.adic_hora_extra_perc,
        jornada_base_dia: editingVeiculo.jornada_base_dia,
        horas_mensais: editingVeiculo.horas_mensais,
        observacoes: editingVeiculo.observacoes,
        formula_frete: formulaParaGravarNoCusto(editingVeiculo.formula_frete, padraoSalva) as any,
      };

      if (editingVeiculo.id) {
        const { error } = await supabase
          .from("veiculos_custos")
          .update(veiculoData as any)
          .eq("id", editingVeiculo.id);
        if (error) throw error;
        toast.success("Veículo atualizado!");
      } else {
        const { error } = await supabase.from("veiculos_custos").insert({
          estabelecimento_id: estabelecimentoId,
          ...veiculoData,
        } as any);
        if (error) throw error;
        toast.success("Veículo adicionado!");
      }
      fecharEditor();
      fetchData();
    } catch (error: any) {
      if (error.code === "23505") {
        toast.error("Já existe um custo para este tipo de veículo, eixos e combustível");
      } else {
        toast.error("Erro ao salvar veículo");
      }
    }
  };

  /** Um custo amarrado a veículos da frota não pode ser excluído. */
  const pedirExclusaoCusto = (v: VeiculoCusto) => {
    const bloqueio = bloqueioExclusaoCusto(frotaDoCusto(v).map(f => f.plate));
    if (bloqueio) { toast.error(bloqueio); return; }
    setDeleteVeiculoId(v.id!);
  };

  const deleteVeiculo = async () => {
    const custo = veiculos.find(v => v.id === deleteVeiculoId);
    if (!custo) { setDeleteVeiculoId(null); return; }
    try {
      // Confere de novo no cadastro de veículos, caso alguém tenha vinculado um veículo enquanto a tela estava aberta
      const { data: frotaAtual, error: erroFrota } = await supabase
        .from("cv_vehicles")
        .select("id,name,plate,vehicle_type,numero_eixos,tipo_combustivel")
        .eq("estabelecimento_id", estabelecimentoId)
        .eq("active", true)
        .order("name");
      if (erroFrota) throw erroFrota;
      setFrota((frotaAtual ?? []) as any);
      const bloqueio = bloqueioExclusaoCusto(frotaDoCusto(custo, (frotaAtual ?? []) as any).map(f => f.plate));
      if (bloqueio) { toast.error(bloqueio); setDeleteVeiculoId(null); return; }
      const { error } = await supabase.from("veiculos_custos").delete().eq("id", custo.id!);
      if (error) throw error;
      toast.success("Veículo removido!");
      setDeleteVeiculoId(null);
      fetchData();
    } catch (error) {
      toast.error("Erro ao remover veículo");
    }
  };

  const carregarFormulas = async () => {
    const { data, error } = await (supabase as any)
      .from("veiculos_formulas_frete")
      .select(CAMPOS_FORMULA)
      .eq("estabelecimento_id", estabelecimentoId)
      .order("nome");
    if (error) { console.error("Erro ao carregar fórmulas:", error); return; }
    const linhas = (data ?? []) as any[];
    const linhaPadrao = linhas.find(l => l.padrao);
    setPadraoSalva(linhaPadrao ? paraFormula(linhaPadrao) : null);
    setFormulas(linhas.filter(l => !l.padrao).map(paraFormula));
  };

  /** Grava a versão da empresa para a fórmula padrão e a copia para os custos que usam a padrão. */
  const salvarFormulaPadrao = async (tokens: FormulaToken[], condicoesEditadas: CondicaoTempoFrete[]): Promise<boolean> => {
    if (!tokens.length) { toast.error("A fórmula está vazia"); return false; }
    const erroCondicoes = erroCondicoesTempo(condicoesEditadas);
    if (erroCondicoes) { toast.error(erroCondicoes); return false; }
    const condicoes = normalizarCondicoesTempo(condicoesEditadas);
    if (avaliarFormulaFrete(tokens, VARIAVEIS_CONFERENCIA) === null) {
      toast.error("A fórmula está incompleta. Confira os operadores e os parênteses.");
      return false;
    }
    const tabela = (supabase as any).from("veiculos_formulas_frete");
    const { data, error } = padraoSalva
      ? await tabela.update({ tokens, condicoes, updated_at: new Date().toISOString() }).eq("id", padraoSalva.id).select(CAMPOS_FORMULA).single()
      : await tabela.insert({ estabelecimento_id: estabelecimentoId, nome: formulaOriginal.nome, tokens, condicoes, padrao: true }).select(CAMPOS_FORMULA).single();
    if (error || !data) { toast.error("Erro ao salvar a fórmula padrão"); return false; }
    const salva = paraFormula(data);
    const custos = () => supabase.from("veiculos_custos").update({ formula_frete: salva as any } as any).eq("estabelecimento_id", estabelecimentoId);
    const [semFormula, comCopia] = await Promise.all([
      custos().is("formula_frete", null),
      custos().eq("formula_frete->>id", salva.id),
    ]);
    if (semFormula.error || comCopia.error) toast.error("Fórmula padrão salva, mas os veículos que a usam não foram atualizados. Salve cada veículo novamente.");
    setVeiculos(prev => prev.map(v => idFormulaDoCusto(v.formula_frete, salva) === FORMULA_PADRAO_ID ? { ...v, formula_frete: salva } : v));
    setEditingVeiculo(prev => prev && idFormulaDoCusto(prev.formula_frete, salva) === FORMULA_PADRAO_ID ? { ...prev, formula_frete: salva } : prev);
    await carregarFormulas();
    return true;
  };

  /** Cria ou atualiza uma fórmula da biblioteca; os custos que a usam guardam uma cópia e são atualizados junto. */
  const salvarFormula = async (dados: { id?: string; nome: string; tokens: FormulaToken[]; condicoes?: CondicaoTempoFrete[] }): Promise<SavedFormula | null> => {
    const nome = dados.nome.trim();
    const erroCondicoes = erroCondicoesTempo(dados.condicoes ?? []);
    if (erroCondicoes) { toast.error(erroCondicoes); return null; }
    const condicoes = normalizarCondicoesTempo(dados.condicoes);
    if (!nome) { toast.error("Informe o nome da fórmula"); return null; }
    if (!dados.tokens.length) { toast.error("A fórmula está vazia"); return null; }
    if (avaliarFormulaFrete(dados.tokens, VARIAVEIS_CONFERENCIA) === null) {
      toast.error("A fórmula está incompleta. Confira os operadores e os parênteses.");
      return null;
    }
    if (nome.toLowerCase() === formulaPadrao.nome.toLowerCase()
      || formulas.some(f => f.id !== dados.id && f.nome.trim().toLowerCase() === nome.toLowerCase())) {
      toast.error("Já existe uma fórmula com este nome");
      return null;
    }
    const tabela = (supabase as any).from("veiculos_formulas_frete");
    const { data, error } = dados.id
      ? await tabela.update({ nome, tokens: dados.tokens, condicoes, updated_at: new Date().toISOString() }).eq("id", dados.id).select(CAMPOS_FORMULA).single()
      : await tabela.insert({ estabelecimento_id: estabelecimentoId, nome, tokens: dados.tokens, condicoes }).select(CAMPOS_FORMULA).single();
    if (error || !data) {
      toast.error(error?.code === "23505" ? "Já existe uma fórmula com este nome" : "Erro ao salvar a fórmula");
      return null;
    }
    const salva = paraFormula(data);
    if (dados.id) {
      const { error: erroCustos } = await supabase
        .from("veiculos_custos")
        .update({ formula_frete: salva as any } as any)
        .eq("estabelecimento_id", estabelecimentoId)
        .eq("formula_frete->>id", salva.id);
      if (erroCustos) toast.error("Fórmula salva, mas os veículos que a usam não foram atualizados. Salve cada veículo novamente.");
      setVeiculos(prev => prev.map(v => v.formula_frete?.id === salva.id ? { ...v, formula_frete: salva } : v));
      setEditingVeiculo(prev => prev && prev.formula_frete?.id === salva.id ? { ...prev, formula_frete: salva } : prev);
    }
    await carregarFormulas();
    return salva;
  };

  const confirmarFormula = async () => {
    if (!formulaEmEdicao || salvandoFormula) return;
    if (formulaEmEdicao.id === FORMULA_PADRAO_ID) {
      setSalvandoFormula(true);
      const ok = await salvarFormulaPadrao(formulaEmEdicao.tokens, formulaEmEdicao.condicoes);
      setSalvandoFormula(false);
      if (!ok) return;
      setSimFormulaId(FORMULA_PADRAO_ID);
      toast.success("Fórmula padrão atualizada!");
      setFormulaEmEdicao(null);
      return;
    }
    const nova = !formulaEmEdicao.id;
    setSalvandoFormula(true);
    const salva = await salvarFormula(formulaEmEdicao);
    setSalvandoFormula(false);
    if (!salva) return;
    setSimFormulaId(salva.id);
    toast.success(nova ? "Fórmula criada!" : "Fórmula atualizada!");
    setFormulaEmEdicao(null);
  };

  const usosDaFormula = (id: string) => veiculos.filter(v => idFormulaDoCusto(v.formula_frete, padraoSalva) === id).length;

  /** Quantos custos de veículo usam a fórmula, lido do banco na hora. null quando a consulta falha. */
  const usosSalvosDaFormula = async (id: string): Promise<number | null> => {
    const { count, error } = await supabase
      .from("veiculos_custos")
      .select("id", { count: "exact", head: true })
      .eq("estabelecimento_id", estabelecimentoId)
      .eq("formula_frete->>id", id);
    return error ? null : (count ?? 0);
  };

  /** Uma fórmula vinculada a algum custo de veículo não pode ser excluída. */
  const pedirExclusaoFormula = (f: SavedFormula) => {
    const bloqueio = bloqueioExclusaoFormula(f.nome, usosDaFormula(f.id));
    if (bloqueio) { toast.error(bloqueio); return; }
    setExcluirFormula(f);
  };

  const removerFormula = async () => {
    const f = excluirFormula;
    if (!f) return;
    const usos = await usosSalvosDaFormula(f.id);
    if (usos === null) { toast.error("Não foi possível conferir se a fórmula está em uso. Tente novamente."); return; }
    const bloqueio = bloqueioExclusaoFormula(f.nome, usos);
    if (bloqueio) { toast.error(bloqueio); setExcluirFormula(null); fetchData(); return; }
    const { error } = await (supabase as any).from("veiculos_formulas_frete").delete().eq("id", f.id);
    if (error) { toast.error("Erro ao excluir a fórmula"); return; }
    setFormulaEmEdicao(prev => prev?.id === f.id ? null : prev);
    setSimFormulaId(prev => prev === f.id ? FORMULA_PADRAO_ID : prev);
    setExcluirFormula(null);
    toast.success("Fórmula excluída!");
    carregarFormulas();
  };

  /** Cria na hora uma cópia da fórmula, com um nome que ainda não existe. */
  const duplicarFormula = async (f: SavedFormula) => {
    if (salvandoFormula) return;
    setSalvandoFormula(true);
    const copia = await salvarFormula({ nome: nomeDaCopia(f.nome, todasFormulas.map(x => x.nome)), tokens: f.tokens, condicoes: f.condicoes });
    setSalvandoFormula(false);
    if (copia) toast.success(`Fórmula "${copia.nome}" criada!`);
  };

  const fecharEditor = () => {
    setEditingVeiculo(null);
    setIsAddingVeiculo(false);
    setFormulaEmEdicao(null);
  };

  const configDoCusto = (v: VeiculoCusto) => configDoCustoVeiculo(v, precoDoCombustivel(combustiveis, v.tipo_combustivel));

  const rotuloCusto = (v: VeiculoCusto) =>
    descreverChaveCusto({ tipo: v.categoria_veiculo, eixos: v.numero_eixos, combustivel: v.tipo_combustivel }, combustiveis);
  // Veículos da frota ligados a cada custo pela mesma combinação de tipo, eixos e combustível
  const frotaDoCusto = (v: VeiculoCusto, lista = frota) => lista.filter(f => custoCorresponde(
    { categoria_veiculo: v.categoria_veiculo, numero_eixos: v.numero_eixos, tipo_combustivel: v.tipo_combustivel },
    { tipo: f.vehicle_type, eixos: f.numero_eixos, combustivel: f.tipo_combustivel },
  ));
  const frotaSemCusto = frota.filter(f => !veiculos.some(v => frotaDoCusto(v).includes(f)));

  const formatCurrency = (value: number) => 
    value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const todasFormulas = [formulaPadrao, ...formulas];
  const simFormula = todasFormulas.find(f => f.id === simFormulaId) ?? formulaPadrao;
  const simVeiculo = veiculos.find(v => v.id === simVeiculoId) ?? veiculos[0] ?? null;
  const simVariaveis = simVeiculo ? variaveisFormulaFrete(configDoCusto(simVeiculo), viagem) : undefined;
  const simCompleto = simVariaveis ? avaliarFormulaComCondicoes(simFormula, simVariaveis) : null;
  const simResultado = simCompleto?.valor ?? null;
  const numeroViagem = (campo: keyof ViagemInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setViagem(prev => ({ ...prev, [campo]: Math.max(0, Number(e.target.value) || 0) }));

  if (loading) {
    return <div className="p-4 text-center text-muted-foreground">Carregando...</div>;
  }


  return (
    <div className="space-y-4">
      <Tabs value={aba} onValueChange={trocarAba} className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="combustivel" className="flex items-center gap-1.5">
            <Fuel className="h-4 w-4" />
            Preço do combustível
          </TabsTrigger>
          <TabsTrigger value="formulas" className="flex items-center gap-1.5">
            <Wrench className="h-4 w-4" />
            Fórmulas
          </TabsTrigger>
          <TabsTrigger value="simulacao" className="flex items-center gap-1.5">
            <Calculator className="h-4 w-4" />
            Simulação
          </TabsTrigger>
          <TabsTrigger value="veiculos" className="flex items-center gap-1.5">
            <Truck className="h-4 w-4" />
            Custo por tipo de veículo
          </TabsTrigger>
        </TabsList>

        {/* 1) Preço do combustível */}
        <TabsContent value="combustivel" className="mt-0">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Fuel className="h-4 w-4" />
                Preço do combustível
              </CardTitle>
              <CardDescription className="text-xs">
                Cadastre os combustíveis e o valor por litro (ou kWh). O cadastro de veículos e os custos usam esta lista.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {combustiveis.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {combustiveis.map(c => (
                    <div key={c.id} className="flex items-end gap-2 rounded-lg border border-border p-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <Label htmlFor={`combustivel-nome-${c.id}`} className="text-xs">Combustível</Label>
                        <Input
                          id={`combustivel-nome-${c.id}`}
                          value={c.nome}
                          maxLength={60}
                          onChange={e => alterarCombustivel(c.id, { nome: e.target.value })}
                          className="h-10"
                        />
                      </div>
                      <div className="w-24 shrink-0 space-y-1.5 sm:w-28">
                        <Label htmlFor={`combustivel-preco-${c.id}`} className="text-xs">Preço (R$)</Label>
                        <Input
                          id={`combustivel-preco-${c.id}`}
                          type="number"
                          min="0"
                          step="0.001"
                          value={c.preco}
                          onChange={e => alterarCombustivel(c.id, { preco: Math.max(0, Number(e.target.value) || 0) })}
                          className="h-10"
                        />
                      </div>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-10 w-10 shrink-0 text-destructive hover:bg-destructive/10"
                        title="Excluir combustível"
                        aria-label={`Excluir o combustível ${c.nome}`}
                        onClick={() => pedirExclusaoCombustivel(c)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  Nenhum combustível cadastrado. Adicione o primeiro abaixo.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={saveCombustiveis} disabled={savingCombustiveis || combustiveisAlterados.size === 0} size="sm">
                  <Save className="h-4 w-4 mr-2" />
                  Salvar Preços
                </Button>
                <Button onClick={puxarPrecos} disabled={buscandoPrecos || combustiveis.length === 0} size="sm" variant="outline">
                  <Download className="h-4 w-4 mr-2" />
                  {buscandoPrecos ? "Buscando..." : "Puxar preços de São Paulo"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {precosBuscados
                  ? `${precosBuscados.quantidade} preço(s) preenchido(s) com a média de São Paulo${precosBuscados.semana ? ` da semana de ${precosBuscados.semana.split("-").reverse().join("/")}` : ""}. Ainda não foram salvos. `
                  : "O botão preenche os preços com a média semanal de São Paulo, sem salvar. "}
                Fonte: {FONTE_PRECOS_COMBUSTIVEIS}. Diesel usa o Diesel S10; Flex e Híbrido usam a gasolina comum.
              </p>

              <Separator />

              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 basis-48 space-y-1.5">
                  <Label htmlFor="novo-combustivel-nome" className="text-xs font-medium">Novo combustível</Label>
                  <Input
                    id="novo-combustivel-nome"
                    value={novoCombustivel.nome}
                    maxLength={60}
                    onChange={e => setNovoCombustivel(prev => ({ ...prev, nome: e.target.value }))}
                    placeholder="Ex.: Diesel S10"
                    className="h-10"
                  />
                </div>
                <div className="w-28 space-y-1.5">
                  <Label htmlFor="novo-combustivel-preco" className="text-xs font-medium">Preço (R$)</Label>
                  <Input
                    id="novo-combustivel-preco"
                    type="number"
                    min="0"
                    step="0.01"
                    value={novoCombustivel.preco}
                    onChange={e => setNovoCombustivel(prev => ({ ...prev, preco: e.target.value }))}
                    placeholder="0,00"
                    className="h-10"
                  />
                </div>
                <Button size="sm" variant="outline" className="h-10" onClick={adicionarCombustivel} disabled={adicionandoCombustivel}>
                  <Plus className="h-4 w-4 mr-1" />
                  Adicionar combustível
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2) Fórmulas em cards: editar, duplicar e excluir */}
        <TabsContent value="formulas" className="mt-0 space-y-4">
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Wrench className="h-4 w-4" />
                    Fórmulas de cálculo do frete
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Crie quantas fórmulas precisar. A fórmula de cada veículo é escolhida na aba Custo por tipo de veículo.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={() => setFormulaEmEdicao({ chave: Date.now(), nome: "", tokens: formulaPadrao.tokens, condicoes: formulaPadrao.condicoes ?? [] })}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Nova fórmula
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {formulaEmEdicao && (
                <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3" data-testid="editor-formula-frete">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-0 flex-1 basis-56 space-y-1.5">
                      <Label htmlFor="nome-formula-frete" className="text-xs font-medium">
                        {formulaEmEdicao.id ? "Nome da fórmula *" : "Nome da nova fórmula *"}
                      </Label>
                      <Input
                        id="nome-formula-frete"
                        value={formulaEmEdicao.nome}
                        onChange={e => setFormulaEmEdicao(prev => prev ? { ...prev, nome: e.target.value } : null)}
                        placeholder="Ex.: Frete sem refeição"
                        className="h-10"
                        disabled={formulaEmEdicao.id === FORMULA_PADRAO_ID}
                      />
                    </div>
                    <Button size="sm" onClick={confirmarFormula} disabled={salvandoFormula}>
                      <Save className="h-4 w-4 mr-1" />
                      Salvar fórmula
                    </Button>
                    {formulaEmEdicao.id === FORMULA_PADRAO_ID && (
                      <Button
                        size="sm"
                        variant="outline"
                        title="Volta o editor para a fórmula original do sistema; só vale depois de salvar"
                        onClick={() => setFormulaEmEdicao(prev => prev ? { ...prev, chave: Date.now(), tokens: formulaOriginal.tokens, condicoes: formulaOriginal.condicoes ?? [] } : null)}
                      >
                        <RotateCcw className="h-4 w-4 mr-1" />
                        Restaurar original
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setFormulaEmEdicao(null)}>
                      Fechar
                    </Button>
                  </div>
                  {formulaEmEdicao.id === FORMULA_PADRAO_ID && (
                    <p className="text-xs text-muted-foreground">
                      A fórmula padrão vale para todo custo de veículo sem fórmula própria. O nome dela não muda.
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    O resultado mostrado usa o custo do veículo e a viagem escolhidos na aba Simulação.
                  </p>
                  <FormulaBuilder
                    key={formulaEmEdicao.chave}
                    formula={formulaEmEdicao.tokens}
                    onChange={tokens => setFormulaEmEdicao(prev => prev ? { ...prev, tokens } : null)}
                    valoresSimulacao={simVariaveis}
                    showDefaultFormula={false}
                    ocultarSalvar
                  />
                  <CondicoesTempoFormula
                    condicoes={formulaEmEdicao.condicoes}
                    aoMudar={condicoes => setFormulaEmEdicao(prev => prev ? { ...prev, condicoes } : null)}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {todasFormulas.map(f => {
                  const ehPadrao = f.id === FORMULA_PADRAO_ID;
                  const usos = usosDaFormula(f.id);
                  return (
                    <Card
                      key={f.id}
                      data-testid="card-formula-frete"
                      className={`min-w-0 transition-all hover:shadow-md ${formulaEmEdicao?.id === f.id ? "border-primary" : ""}`}
                    >
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="break-words text-sm font-semibold text-foreground">{f.nome}</h4>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <Badge variant={usos ? "default" : "outline"} className="text-xs">
                                {usos === 1 ? "1 veículo usa" : `${usos} veículos usam`}
                              </Badge>
                              {ehPadrao && <Badge variant="secondary" className="text-xs">{padraoSalva ? "Padrão editada" : "Padrão do sistema"}</Badge>}
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            {(
                              <Button
                                size="icon"
                                variant="outline"
                                className="h-8 w-8"
                                title="Editar fórmula"
                                aria-label={`Editar a fórmula ${f.nome}`}
                                onClick={() => setFormulaEmEdicao({ chave: Date.now(), id: f.id, nome: f.nome, tokens: f.tokens, condicoes: f.condicoes ?? [] })}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="outline"
                              className="h-8 w-8"
                              title="Duplicar fórmula"
                              aria-label={`Duplicar a fórmula ${f.nome}`}
                              disabled={salvandoFormula}
                              onClick={() => duplicarFormula(f)}
                            >
                              <Copy className="h-4 w-4" />
                            </Button>
                            {!ehPadrao && (
                              <Button
                                size="icon"
                                variant="outline"
                                className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                title={usos ? "Fórmula em uso por custo de veículo: não pode ser excluída" : "Excluir fórmula"}
                                aria-label={`Excluir a fórmula ${f.nome}`}
                                onClick={() => pedirExclusaoFormula(f)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <p className="break-words rounded bg-muted/50 p-2 text-xs text-muted-foreground">
                          {f.tokens.map(t => t.display).join(" ")}
                        </p>
                        {(f.condicoes ?? []).map((c, i) => (
                          <p key={i} className="break-words text-xs text-muted-foreground" data-testid="condicao-card-formula">
                            {descreverCondicaoTempo(c)}
                          </p>
                        ))}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3) Simulação: sempre com uma fórmula e um custo de veículo escolhidos */}
        <TabsContent value="simulacao" className="mt-0">
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Calculator className="h-4 w-4" />
                Simulação
              </CardTitle>
              <CardDescription className="text-xs">
                Escolha a fórmula e o custo de veículo para conferir o valor de uma viagem.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!simVeiculo ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  Cadastre um custo na aba Custo por tipo de veículo para simular.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">Fórmula a utilizar *</Label>
                      <Select value={simFormula.id} onValueChange={setSimFormulaId}>
                        <SelectTrigger className="h-10" aria-label="Fórmula a utilizar">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {todasFormulas.map(f => (
                            <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">Custo do veículo *</Label>
                      <Select value={simVeiculo.id} onValueChange={setSimVeiculoId}>
                        <SelectTrigger className="h-10" aria-label="Custo do veículo">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {veiculos.map(v => (
                            <SelectItem key={v.id} value={v.id!}>{rotuloCusto(v)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-km" className="text-xs">Km (só ida)</Label>
                      <Input id="sim-km" type="number" min="0" step="1" value={viagem.kmViagem} onChange={numeroViagem("kmViagem")} className="h-10" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-tempo" className="text-xs">Tempo (horas)</Label>
                      <Input id="sim-tempo" type="number" min="0" step="0.5" value={viagem.tempoViagem} onChange={numeroViagem("tempoViagem")} className="h-10" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-ajudantes" className="text-xs">Nº de ajudantes</Label>
                      <Input id="sim-ajudantes" type="number" min="0" step="1" value={viagem.numAjudantes} onChange={numeroViagem("numAjudantes")} className="h-10" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sim-pedagio" className="text-xs">Pedágio total (R$)</Label>
                      <Input id="sim-pedagio" type="number" min="0" step="0.01" value={viagem.pedagioTotal} onChange={numeroViagem("pedagioTotal")} className="h-10" />
                    </div>
                    <div className="flex items-center gap-2 pt-5">
                      <Switch
                        id="sim-ida-volta"
                        checked={viagem.consideraIdaVolta}
                        onCheckedChange={v => setViagem(prev => ({ ...prev, consideraIdaVolta: v }))}
                      />
                      <Label htmlFor="sim-ida-volta" className="text-xs">Ida e volta</Label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
                    {[
                      ["Combustível", "custoCombustivel"],
                      ["Custos fixos", "custoFixosViagem"],
                      ["Horas normais", "custoHorasNormais"],
                      ["Horas extras", "custoHorasExtras"],
                      ["Ajudantes", "custoAjudantes"],
                      ["Refeição", "custoRefeicao"],
                    ].map(([rotulo, chave]) => (
                      <div key={chave} className="rounded bg-muted/50 p-2">
                        <span className="block text-muted-foreground">{rotulo}</span>
                        <span className="font-medium">{formatCurrency(simVariaveis?.[chave] ?? 0)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-md border border-primary/20 bg-primary/10 p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <span className="block font-medium text-foreground">Custo do veículo pela fórmula</span>
                        <span className="block break-words text-xs text-muted-foreground">{simFormula.nome} · {rotuloCusto(simVeiculo)}</span>
                      </div>
                      <span className="font-semibold text-foreground" data-testid="resultado-simulacao-formula">
                        {simResultado === null ? "Fórmula inválida" : formatCurrency(simResultado)}
                      </span>
                    </div>
                    {(simCompleto?.aplicadas ?? []).map((c, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-xs text-muted-foreground" data-testid="condicao-aplicada-simulacao">
                        <span className="min-w-0 break-words">{descreverCondicaoTempo(c)} (já no custo do veículo)</span>
                        <span>{formatCurrency(c.valor)}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>Pedágio (somado à parte, como no orçamento)</span>
                      <span>+ {formatCurrency(viagem.pedagioTotal)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-primary/20 pt-1.5">
                      <span className="text-sm font-medium text-foreground">Custo do frete</span>
                      <span className="text-lg font-bold text-primary" data-testid="resultado-simulacao-frete">
                        {simResultado === null ? "—" : formatCurrency(simResultado + viagem.pedagioTotal)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4) Custo por tipo de veículo */}
        <TabsContent value="veiculos" className="mt-0">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="min-w-0">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Truck className="h-4 w-4" />
                    {editingVeiculo ? (editingVeiculo.id ? "Editar custo do veículo" : "Novo custo de veículo") : "Custo por tipo de veículo"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {editingVeiculo
                      ? (editingVeiculo.categoria_veiculo && editingVeiculo.numero_eixos ? rotuloCusto(editingVeiculo) : "Informe o tipo de veículo, os eixos e o combustível")
                      : `${veiculos.length} veículo(s) cadastrado(s)`}
                  </CardDescription>
                </div>
                {editingVeiculo ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={fecharEditor}>
                      <X className="h-4 w-4 mr-1" />
                      Cancelar
                    </Button>
                    <Button size="sm" onClick={saveVeiculo}>
                      <Save className="h-4 w-4 mr-1" />
                      Salvar Veículo
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" onClick={() => { setIsAddingVeiculo(true); setEditingVeiculo({ ...emptyVeiculo }); }}>
                    <Plus className="h-4 w-4 mr-1" />
                    Adicionar Veículo
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {editingVeiculo ? (
                <>
                {/* Linha 1: Tipo e Combustível */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Tipo de Veículo *</Label>
                    <Select
                      value={editingVeiculo?.categoria_veiculo || ""}
                      onValueChange={v => setEditingVeiculo(prev => prev ? { ...prev, categoria_veiculo: v } : null)}
                    >
                      <SelectTrigger className="h-10">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        {TIPOS_VEICULO_FROTA.map(t => (
                          <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Número de eixos *</Label>
                    <Select
                      value={editingVeiculo?.numero_eixos ? String(editingVeiculo.numero_eixos) : ""}
                      onValueChange={v => setEditingVeiculo(prev => prev ? { ...prev, numero_eixos: Number(v) } : null)}
                    >
                      <SelectTrigger className="h-10">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        {OPCOES_NUMERO_EIXOS.map(n => (
                          <SelectItem key={n} value={String(n)}>{n} eixos</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Combustível *</Label>
                    <Select
                      value={editingVeiculo?.tipo_combustivel || "diesel"}
                      onValueChange={v => setEditingVeiculo(prev => prev ? { ...prev, tipo_combustivel: v } : null)}
                    >
                      <SelectTrigger className="h-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {opcoesCombustivel(combustiveis, editingVeiculo?.tipo_combustivel || "diesel").map(t => (
                          <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Consumo médio (km/l)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={editingVeiculo?.consumo_medio || 0}
                      onChange={e => setEditingVeiculo(prev => prev ? { ...prev, consumo_medio: Number(e.target.value) } : null)}
                      className="h-10"
                    />
                    <p className="text-xs text-muted-foreground">Quilômetros percorridos com 1 litro de combustível.</p>
                  </div>
                </div>

                <Separator />

                {/* Linha 2: Custos Mensais */}
                <div>
                  <Label className="text-xs text-muted-foreground mb-2 block">Custos mensais e horas de trabalho</Label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Manutenção mensal (R$/mês)</Label>
                      <Input type="number" step="0.01" value={editingVeiculo?.custo_manutencao_mensal || 0}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, custo_manutencao_mensal: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Média mensal de manutenção deste veículo, não o gasto de uma viagem.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Motorista com encargos (R$/mês)</Label>
                      <Input type="number" step="0.01" value={editingVeiculo?.custo_funcionario_mensal || 0}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, custo_funcionario_mensal: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Salário mensal do motorista mais encargos. Não informe diária nem inclua ajudantes.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Outros custos fixos (R$/mês)</Label>
                      <Input type="number" step="0.01" value={editingVeiculo?.extras || 0}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, extras: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Total mensal de outros custos, como seguro e taxas, sem repetir manutenção ou motorista.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Horas de trabalho (h/mês)</Label>
                      <Input type="number" step="1" value={editingVeiculo?.horas_mensais || 220}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, horas_mensais: Number(e.target.value) || 220 } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Horas mensais usadas para converter os custos mensais em custo por hora. Ex.: 220 h.</p>
                    </div>
                  </div>
                </div>

                {/* Linha 3: Custos por Dia/Viagem */}
                <div>
                  <Label className="text-xs text-muted-foreground mb-2 block">Diária, alimentação, hospedagem e jornada</Label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Diária por ajudante (R$)</Label>
                      <Input type="number" step="0.01" value={editingVeiculo?.valor_ajudante || 0}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, valor_ajudante: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Valor de 1 diária de 1 ajudante. O cálculo multiplica pela quantidade de ajudantes, sem multiplicar pelos dias.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Refeição por pessoa (R$)</Label>
                      <Input type="number" step="0.01" value={editingVeiculo?.valor_refeicao || 0}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, valor_refeicao: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Preço de 1 refeição de 1 pessoa. Considera motorista e ajudantes, com 1 refeição a cada 8 h de viagem ou fração.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Pernoite por pessoa (R$)</Label>
                      <Input type="number" step="0.01" value={editingVeiculo?.pernoite || 0}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, pernoite: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Preço de 1 noite por pessoa, para motorista e ajudantes. A fórmula define quando entra; não multiplica pelas noites.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Jornada normal (h/dia)</Label>
                      <Input type="number" step="0.5" value={editingVeiculo?.jornada_base_dia || 8}
                        onChange={e => setEditingVeiculo(prev => prev ? { ...prev, jornada_base_dia: Number(e.target.value) } : null)} className="h-10" />
                      <p className="text-xs text-muted-foreground">Limite de horas normais do motorista. O tempo de viagem que ultrapassar esse limite conta como hora extra.</p>
                    </div>
                  </div>
                </div>

                {/* Linha 4: Hora Extra */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Adicional de hora extra (%)</Label>
                    <Input type="number" step="1" value={editingVeiculo?.adic_hora_extra_perc ?? 50}
                      onChange={e => setEditingVeiculo(prev => prev ? { ...prev, adic_hora_extra_perc: Number(e.target.value) } : null)} className="h-10" />
                    <p className="text-xs text-muted-foreground">Percentual acrescentado ao valor da hora do motorista. Ex.: 50 significa hora normal + 50%, não R$ 50.</p>
                  </div>
                  <div className="space-y-1.5 col-span-2 md:col-span-3">
                    <Label className="text-xs">Observações</Label>
                    <Input value={editingVeiculo?.observacoes || ""} 
                      onChange={e => setEditingVeiculo(prev => prev ? { ...prev, observacoes: e.target.value } : null)} 
                      placeholder="Observações adicionais" className="h-10" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Fórmula de cálculo do frete</Label>
                  <Select
                    value={idFormulaDoCusto(editingVeiculo.formula_frete, padraoSalva)}
                    onValueChange={id => setEditingVeiculo(prev => prev ? { ...prev, formula_frete: formulas.find(f => f.id === id) ?? null } : null)}
                  >
                    <SelectTrigger className="h-10" aria-label="Fórmula de cálculo do frete">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {todasFormulas.map(f => (
                        <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">As fórmulas são criadas na aba Fórmulas e conferidas na aba Simulação.</p>
                </div>
                </>
              ) : (
                <>
          {frotaSemCusto.length > 0 && (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <p className="font-medium text-foreground">
                {frotaSemCusto.length === 1 ? "1 veículo da frota está sem custo vinculado" : `${frotaSemCusto.length} veículos da frota estão sem custo vinculado`}
              </p>
              <p className="mt-1 text-muted-foreground break-words">
                O vínculo é feito pelo mesmo tipo de veículo, número de eixos e combustível do cadastro do veículo.{" "}
                {frotaSemCusto.slice(0, 8).map(f => `${f.plate} (${f.numero_eixos ? descreverChaveCusto({ tipo: f.vehicle_type, eixos: f.numero_eixos, combustivel: f.tipo_combustivel }, combustiveis) : "sem eixos cadastrados"})`).join("; ")}
                {frotaSemCusto.length > 8 ? `; e mais ${frotaSemCusto.length - 8}` : ""}
              </p>
            </div>
          )}

          {/* Lista de veículos em cards */}
          {veiculos.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {veiculos.map(v => (
                <Card 
                  key={v.id} 
                  className="transition-all hover:shadow-md"
                >
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h4 className="font-semibold text-sm">{rotuloCusto(v)}</h4>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <Badge variant={frotaDoCusto(v).length ? "default" : "outline"} className="text-xs" title={frotaDoCusto(v).map(f => `${f.plate} · ${f.name}`).join("\n")}>
                            {frotaDoCusto(v).length === 1 ? "1 veículo da frota" : `${frotaDoCusto(v).length} veículos da frota`}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            {v.consumo_medio} km/l
                          </Badge>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <Button size="icon" variant="outline" className="h-8 w-8"
                          title="Editar" aria-label={`Editar ${rotuloCusto(v)}`}
                          onClick={() => { setEditingVeiculo({ ...v }); setIsAddingVeiculo(false); setFormulaEmEdicao(null); }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="outline" className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          title={frotaDoCusto(v).length ? "Custo vinculado a veículo da frota: não pode ser excluído" : "Excluir"}
                          aria-label={`Excluir ${rotuloCusto(v)}`}
                          onClick={() => pedirExclusaoCusto(v)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="bg-muted/50 rounded p-2">
                        <span className="text-muted-foreground block">Manutenção</span>
                        <span className="font-medium">{formatCurrency(v.custo_manutencao_mensal)}</span>
                      </div>
                      <div className="bg-muted/50 rounded p-2">
                        <span className="text-muted-foreground block">Motorista</span>
                        <span className="font-medium">{formatCurrency(v.custo_funcionario_mensal)}</span>
                      </div>
                      <div className="bg-muted/50 rounded p-2">
                        <span className="text-muted-foreground block">Extras</span>
                        <span className="font-medium">{formatCurrency(v.extras)}</span>
                      </div>
                      <div className="bg-muted/50 rounded p-2">
                        <span className="text-muted-foreground block">Ajudante</span>
                        <span className="font-medium">{formatCurrency(v.valor_ajudante)}</span>
                      </div>
                      <div className="bg-muted/50 rounded p-2">
                        <span className="text-muted-foreground block">Pernoite</span>
                        <span className="font-medium">{formatCurrency(v.pernoite)}</span>
                      </div>
                      <div className="bg-muted/50 rounded p-2">
                        <span className="text-muted-foreground block">H.E.</span>
                        <span className="font-medium">{v.adic_hora_extra_perc}%</span>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t">
                      <span className="text-xs text-muted-foreground">Fórmula: </span>
                      <Badge variant="outline" className="text-xs">{v.formula_frete?.nome ?? formulaPadrao.nome}</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
              <Truck className="h-10 w-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">Nenhum veículo cadastrado</p>
              <p className="text-xs">Clique em "Adicionar Veículo" para começar</p>
            </div>
          )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>


      <DeleteConfirmDialog
        open={!!deleteVeiculoId}
        onOpenChange={open => !open && setDeleteVeiculoId(null)}
        onConfirm={deleteVeiculo}
        title="Remover Veículo"
        description="Tem certeza que deseja remover este veículo?"
      />

      <DeleteConfirmDialog
        open={!!excluirCombustivel}
        onOpenChange={open => !open && setExcluirCombustivel(null)}
        onConfirm={removerCombustivel}
        title="Excluir combustível"
        description={excluirCombustivel ? `Tem certeza que deseja excluir o combustível "${excluirCombustivel.nome}"?` : ""}
      />

      <DeleteConfirmDialog
        open={!!excluirFormula}
        onOpenChange={open => !open && setExcluirFormula(null)}
        onConfirm={removerFormula}
        title="Excluir fórmula"
        description={excluirFormula ? `Tem certeza que deseja excluir a fórmula "${excluirFormula.nome}"?` : ""}
      />
    </div>
  );
}
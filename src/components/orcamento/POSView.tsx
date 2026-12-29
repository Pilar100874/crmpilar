import { useQuery } from "@tanstack/react-query";
import { faltaOrdemCompra, lerRecebimentoPalete, type RecebimentoPalete } from "@/lib/orcamento/exigenciasRecebimento";
import { useState, useEffect, useMemo, useRef } from "react";
import { OrcamentoTelaCheia, BotaoTelaCheiaOrcamento } from "./OrcamentoTelaCheia";
import { ProdutoGridCard } from "./ProdutoGridCard";
import { ProdutoListaRow } from "./ProdutoListaRow";
import { SentidoCargaItem } from "./SentidoCargaItem";
import { lerSentidoCarga } from "@/lib/cubagem/sentidoCargaPedido";
import type { SentidoObrigatorioCarga } from "@/lib/cubagem/planejamentoCarga";
import { analisarEixosMinimosPedido, calcularVeiculoPadraoPedido, type SugestaoVeiculoPedido } from "@/lib/cubagem/veiculoPadraoOrcamento";
import { analiseSemVeiculo, chaveDoCusto, descreverChaveCusto, escolherCustoDoVeiculo, type ResultadoAnaliseEixos } from "@/lib/cubagem/eixosFrete";
import { buscarCombustiveis, precoDoCombustivel, rotuloCombustivel } from "@/lib/cubagem/combustiveis";
import { useCombustiveis } from "@/hooks/useCombustiveis";
import { somenteFornecedor } from "@/lib/empresas/papeis";
import { PainelFreteOrcamento } from "./PainelFreteOrcamento";
import { SeletorTipoFrete } from "./SeletorTipoFrete";
import { cubagemProdutoCompleta } from "@/lib/cubagem/calculosCubagem";
import { contatoDoOrcamento, empresaFixaDoOrcamento } from "@/lib/orcamento/empresaOrcamento";
import { avaliarFreteCif, calcularFreteNoPreco, etapaFreteCif, freteCifSugerido } from "@/lib/orcamento/freteNoPreco";
import { configDoCustoVeiculo, custoVeiculoPelaFormula, type FormulaFreteGravada } from "@/lib/orcamento/formulaFrete";
import { supabase } from "@/integrations/supabase/client";
import { CampoPrecoItem } from "./CampoPrecoItem";
import { DadosPedidoOrcamento } from "./DadosPedidoOrcamento";
import { TransporteFob, type DadosTransporteFob } from "./TransporteFob";
import { pendenciaTransporteFob, placaValida, resumoCarga } from "@/lib/orcamento/transporteFob";
import { assinaturaCarga as assinaturaCargaCotada, cotacaoVigente, FRETE_TERCEIROS_VAZIO, lerFreteTerceiros, prepararCargaCotacao, type FreteTerceiros } from "@/lib/orcamento/freteTerceiros";
import { FreteTerceirosOrcamento } from "./FreteTerceirosOrcamento";
import { useCondicoesPagamentoOrcamento } from "@/hooks/useCondicoesPagamentoOrcamento";
import { ajustarPreco, condicaoAVista, condicoesDoTipo, opcoesDeCondicao, pendenciaCondicao, trocarAjuste } from "@/lib/orcamento/condicoesPagamento";
import { descontoPercentual, precoInicialDoItem } from "@/lib/orcamento/alcadaDesconto";
import { podeEditarDocumento, tipoDoDocumento, type TipoDocumento } from "@/lib/orcamento/estagiosPedido";
import { lerPendencias, pendenciaFrete, pendenciasPrevistas, SINALIZADORES, type PendenciaAprovacao } from "@/lib/orcamento/pendenciasAprovacao";
import { resolveProductPricesBatch } from "@/hooks/useProductPrice";
import { useDadosProducao } from "@/hooks/useProducao";
import { hojeIso } from "@/lib/producao/dadosProducao";
import { avaliarEntregaOrcamento } from "@/lib/producao/previsaoEntregaPedido";
import { toast } from "@/lib/toast-config";
import { Produto, Orcamento, OrcamentoItem } from "@/types/orcamento";
import { aplicarRegrasAutomacao } from "@/services/automacaoFlowEngine";
import { usePedagioCalculation } from "@/hooks/usePedagioCalculation";
import { useRouteCalculation } from "@/hooks/useRouteCalculation";
import { useRouteAddresses } from "@/hooks/useRouteAddresses";
import { calculateFreteCost, VeiculoConfig, ViagemInput, FreteResult } from "@/hooks/useFreteCalculation";
import { useOrcamentoFreteRules } from "@/hooks/useOrcamentoFreteRules";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  ShoppingCart, 
  User,
  DollarSign,
  X,
  LockOpen,
  Share2,
  Camera,
  Lightbulb,
  History,
  Tag,
  Filter,
  Grid,
  List,
  Check,
  ChevronsUpDown,
  ChevronRight,
  ChevronLeft,
  UserRound,
  Package,
  Maximize2,
  Eye,
  Truck,
  Loader2,
  AlertCircle,
  PanelLeft,
  CreditCard,
  ListChecks
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import ImageItemExtractor from "./ImageItemExtractor";
import AIOrderAgent from "./AIOrderAgent";
import { ConjuntoSelectorDialog } from "./ConjuntoSelectorDialog";
import { PedagioDetailsDialog } from "./PedagioDetailsDialog";
import MobilePOSLayout from "./MobilePOSLayout";
import FreteDetailsPanel from "./FreteDetailsPanel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Info } from "lucide-react";
import { carregarCadastroOrcamento, pendenciasOrcamento } from "@/lib/atendimento/cadastroOrcamento";
import { ContatoFormSheetEdit } from "@/components/atendimento/ContatoFormSheetEdit";
import { EmpresaFormSheetEdit } from "@/components/atendimento/EmpresaFormSheetEdit";
import { EmpresaFormSheet } from "@/components/atendimento/EmpresaFormSheet";
import { ContatoFormSheet } from "@/components/atendimento/ContatoFormSheet";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { podeComercializar } from '@/lib/producao/regrasProduto';
import { SimulacaoCargaOrcamentoDialog } from "./SimulacaoCargaOrcamentoDialog";

interface POSViewProps {
  estabelecimentoId: string;
  orcamentoId?: string | null;
  onClose?: () => void;
  onDelete?: () => void;
  onSave?: () => void;
  showClientDetails?: boolean;
  onToggleClientDetails?: () => void;
  showPanelToggle?: boolean;
  onTogglePanel?: () => void;
  initialEmpresaId?: string | null;
  /** Empresa selecionada nos contatos do Atendimento: o orçamento novo usa sempre ela. */
  empresaDosContatosId?: string | null;
  /** Contato selecionado no Atendimento: sugerido como quem faz o pedido, se for da empresa. */
  contatoDosContatosId?: string | null;
  /** Confere o cadastro antes de criar orçamento novo; pode abrir o formulário para completar. */
  validarCadastro?: (contatoId: string, empresaId: string) => Promise<boolean>;
  permitirTelaCheia?: boolean;
}

export default function POSView({ 
  estabelecimentoId, 
  orcamentoId, 
  onClose,
  onDelete,
  onSave,
  showClientDetails = false,
  onToggleClientDetails,
  showPanelToggle = false,
  onTogglePanel,
  initialEmpresaId,
  empresaDosContatosId,
  contatoDosContatosId,
  validarCadastro,
  permitirTelaCheia = false,
}: POSViewProps) {
  const isMobile = useIsMobile();
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200);
  const isCompact = isMobile || windowWidth < 1024;
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [grupos, setGrupos] = useState<any[]>([]);
  const [empresas, setEmpresas] = useState<any[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [editarContatoCadastro, setEditarContatoCadastro] = useState<string | null>(null);
  const [editarEmpresaCadastro, setEditarEmpresaCadastro] = useState<string | null>(null);
  const [criarEmpresaCadastro, setCriarEmpresaCadastro] = useState(false);
  const [criarContatoCadastro, setCriarContatoCadastro] = useState(false);
  const cadastroVerificadoRef = useRef("");
  const [cadastroRevisao, setCadastroRevisao] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const empresaFixa = empresaFixaDoOrcamento(empresaDosContatosId, orcamentoId);
  const [selectedEmpresa, setSelectedEmpresaLivre] = useState<string>(empresaFixa || initialEmpresaId || "");
  // Com empresa selecionada nos contatos, o orçamento novo não aceita outra
  const setSelectedEmpresa = (id: string) => {
    if (empresaFixa) {
      if (id && id !== empresaFixa) toast.info("A empresa do orçamento é a selecionada nos contatos.");
      setSelectedEmpresaLivre(empresaFixa);
      return;
    }
    setSelectedEmpresaLivre(id);
  };
  useEffect(() => {
    if (empresaFixa) setSelectedEmpresaLivre(empresaFixa);
  }, [empresaFixa]);
  const [selectedCliente, setSelectedCliente] = useState<string>("");
  const [openClienteCombobox, setOpenClienteCombobox] = useState(false);
  const [cartItems, setCartItems] = useState<Map<string, { produto: Produto; quantity: number; preco: number; precoTabela?: number; sentidoCarga?: SentidoObrigatorioCarga }>>(new Map());
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("cart");
  const [currentOrcamentoId, setCurrentOrcamentoId] = useState<string | null>(null);
  const [shareLink, setShareLink] = useState<string>("");
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [regrasAplicadas, setRegrasAplicadas] = useState<Array<{ nome: string; detalhes: string; desconto?: number; percentual?: number }>>([]);
  const [valorComRegras, setValorComRegras] = useState<number>(0);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [usuarioResponsavel, setUsuarioResponsavel] = useState<{ id: string; nome: string } | null>(null);
  const [isClienteDeOutroUsuario, setIsClienteDeOutroUsuario] = useState(false);
  const [empresaSemVinculo, setEmpresaSemVinculo] = useState(false);
  const [detalhesRegras, setDetalhesRegras] = useState<string>("");
  const [expandedRegraIndex, setExpandedRegraIndex] = useState<number | null>(null);
  const [showSuggestionsModal, setShowSuggestionsModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showConjuntoDialog, setShowConjuntoDialog] = useState(false);
  const [showCarga3DDialog, setShowCarga3DDialog] = useState(false);
  const [veiculoCargaSugestao, setVeiculoCargaSugestao] = useState<SugestaoVeiculoPedido | null>(null);
  const [veiculoCargaPreferidoId, setVeiculoCargaPreferidoId] = useState<string | null>(null);
  const [conjuntoSelecionado, setConjuntoSelecionado] = useState<string | null>(null);
  const [conjuntoItens, setConjuntoItens] = useState<Array<{
    id: string;
    produto_id: string;
    quantidade_padrao: number;
    preco_padrao?: number;
    quantidade: number;
    preco: number;
    precoTabela?: number;
    produto?: { id: string; nome: string };
  }>>([]);
  
  // Filtros avançados - Dynamic custom fields
  const [selectedGrupo, setSelectedGrupo] = useState<string>("");
  const [showFilters, setShowFilters] = useState(false);
  const [camposCustomizados, setCamposCustomizados] = useState<Array<{
    id: string;
    campo_key: string;
    nome: string;
    tipo: string;
    unidade?: string;
    opcoes?: any;
    pesquisa_faixa?: boolean;
  }>>([]);
  const [customFieldFilters, setCustomFieldFilters] = useState<{
    range: Record<string, { min: string; max: string }>;
    text: Record<string, string>;
    select: Record<string, string>;
    checkbox: Record<string, boolean | null>;
    number: Record<string, string>;
  }>({
    range: {},
    text: {},
    select: {},
    checkbox: {},
    number: {}
  });
  
  const primeiroInputRef = useRef<HTMLInputElement>(null);
  const isLoadingOrcamentoRef = useRef(false);
  const [showCartDialog, setShowCartDialog] = useState(false);
  const [cartSearchQuery, setCartSearchQuery] = useState("");
  const [cartSortBy, setCartSortBy] = useState<"nome" | "quantidade" | "preco" | "subtotal">("nome");
  const [tempCartItems, setTempCartItems] = useState<Map<string, { produto: Produto; quantity: number; preco: number; precoTabela?: number; sentidoCarga?: SentidoObrigatorioCarga }>>(new Map());
  const [showRegrasDialog, setShowRegrasDialog] = useState(false);
  const [gruposQuantities, setGruposQuantities] = useState<Map<string, number>>(new Map());
  const [selectedProduto, setSelectedProduto] = useState<Produto | null>(null);
  const [showPedagioDetailsDialog, setShowPedagioDetailsDialog] = useState(false);
  const [pedagioDialogDefaultTab, setPedagioDialogDefaultTab] = useState("map");
  const [freteIdaEVolta, setFreteIdaEVolta] = useState(true);
  // CIF: frete por conta do vendedor; FOB: por conta do cliente. Vazio enquanto não definido.
  const [tipoFrete, setTipoFrete] = useState<"cif" | "fob" | null>(null);
  // CIF: frete que o vendedor decide cobrar do cliente, além do já embutido no preço dos itens
  const [freteCobrado, setFreteCobrado] = useState(0);
  // Transporte do frete FOB (transportadora, placa, UF e espécie dos volumes), usado na NF-e
  const [transporteFob, setTransporteFob] = useState<DadosTransporteFob>({ transportadoraId: "", placa: "", uf: "", especie: "" });
  const [conferiuTransporte, setConferiuTransporte] = useState(false);
  // Fretes de terceiros: cotações comparadas e a escolhida (CIF: vira o custo do frete; FOB: a transportadora usada)
  const [freteTerceiros, setFreteTerceiros] = useState<FreteTerceiros>(FRETE_TERCEIROS_VAZIO);
  // Pedido: tipo do documento, ordem de compra do cliente, entrega pedida e alçada de desconto
  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumento>("orcamento");
  const [etapaSalva, setEtapaSalva] = useState<string | null>(null);
  const [ordemCompra, setOrdemCompra] = useState("");
  const pedidoParaRetentarRef = useRef<string | null>(null);
  const [recebimentoPalete, setRecebimentoPalete] = useState<RecebimentoPalete>('sem_exigencia');
  const { data: exigenciasEmpresa } = useQuery({
    queryKey: ['exigencias-recebimento-empresa', selectedEmpresa],
    enabled: !!selectedEmpresa,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('empresas').select('recebimento_palete, exige_ordem_compra').eq('id', selectedEmpresa!).single();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!orcamentoId) setRecebimentoPalete(lerRecebimentoPalete(exigenciasEmpresa?.recebimento_palete));
  }, [selectedEmpresa, exigenciasEmpresa?.recebimento_palete, orcamentoId]);
  const [dataEntrega, setDataEntrega] = useState("");
  // Condição de pagamento: só as que atendem à regra, salvo quando o vendedor pede para ver todas
  const [condicaoPagamentoId, setCondicaoPagamentoId] = useState("");
  const [tipoPagamentoId, setTipoPagamentoId] = useState("");
  // Percentual da condição já embutido nos preços do carrinho (acréscimo positivo, desconto negativo)
  const [ajusteCondicao, setAjusteCondicao] = useState(0);
  const [mostrarTodasCondicoes, setMostrarTodasCondicoes] = useState(false);
  const [descontoMaximo, setDescontoMaximo] = useState(0);
  const [pendenciasSalvas, setPendenciasSalvas] = useState<PendenciaAprovacao[]>([]);
  const [financeiroCliente, setFinanceiroCliente] = useState<{ vencido: number; emAberto: number; limite: number | null; situacao?: string | null } | null>(null);
  const [precosTabela, setPrecosTabela] = useState<Map<string, number>>(new Map());
  const precoTabelaDe = (produto: Produto) => Number(precosTabela.get(produto.id) ?? (produto as any).preco_tabela) || 0;
  const novoItemCarrinho = (produto: Produto, quantity: number) => {
    const precoTabela = ajustarPreco(precoTabelaDe(produto), ajusteCondicao);
    return { produto, quantity, preco: precoInicialDoItem(precoTabela), precoTabela };
  };
  const documentoBloqueado = !!orcamentoId && !podeEditarDocumento(etapaSalva);
  const salvarCampoPedido = async (campos: Record<string, unknown>) => {
    if (!orcamentoId) return; // documento novo: grava junto ao salvar
    const { error } = await supabase.from('orcamentos').update(campos as any).eq('id', orcamentoId);
    if (error) toast.error('Não foi possível salvar os dados do pedido');
  };
  const mudarTransporteFob = (campos: Partial<DadosTransporteFob>) => {
    setTransporteFob((atual) => ({ ...atual, ...campos }));
    const colunas: Record<string, unknown> = {};
    if ("transportadoraId" in campos) colunas.transportadora_id = campos.transportadoraId || null;
    if ("placa" in campos) colunas.placa_veiculo = campos.placa || null;
    if ("uf" in campos) colunas.uf_veiculo = campos.uf || null;
    if ("especie" in campos) colunas.especie_volumes = campos.especie || null;
    // Placa incompleta fica só na tela até ser corrigida: o banco recusa placa fora do padrão
    if (colunas.placa_veiculo && !placaValida(String(colunas.placa_veiculo))) delete colunas.placa_veiculo;
    if (Object.keys(colunas).length) void salvarCampoPedido(colunas);
  };
  const mudarFreteTerceiros = (novo: FreteTerceiros) => {
    setFreteTerceiros(novo);
    void salvarCampoPedido({ frete_terceiros: novo });
  };
  const gravarFreteCobrado = async (valor: number) => {
    if (!orcamentoId) return; // orçamento novo: grava junto ao salvar
    const { error } = await supabase.from('orcamentos').update({ frete_cobrado: valor }).eq('id', orcamentoId);
    if (error) toast.error("Não foi possível salvar o frete cobrado");
  };
  const definirTipoFrete = async (tipo: "cif" | "fob") => {
    if (tipo === tipoFrete) return; // obrigatório: troca entre CIF e FOB, nunca volta a ficar vazio
    const anterior = tipoFrete;
    const novo = tipo;
    setTipoFrete(novo);
    if (!orcamentoId) return; // orçamento novo: grava junto ao salvar
    const { error } = await supabase.from('orcamentos').update({ tipo_frete: novo }).eq('id', orcamentoId);
    if (error) {
      setTipoFrete(anterior);
      toast.error("Não foi possível salvar o tipo de frete");
    }
  };
  const [showRegrasInDetails, setShowRegrasInDetails] = useState(false);
  const [showFreteInDetails, setShowFreteInDetails] = useState(false);
  const [freteResult, setFreteResult] = useState<FreteResult | null>(null);
  const [numAjudantes, setNumAjudantes] = useState(0);
  const [veiculoConfig, setVeiculoConfig] = useState<VeiculoConfig | null>(null);
  const [formulaCustoVeiculo, setFormulaCustoVeiculo] = useState<FormulaFreteGravada | null>(null);
  // Análise de carga feita antes do pedágio: menor número de eixos que leva o pedido inteiro
  const [analiseEixos, setAnaliseEixos] = useState<ResultadoAnaliseEixos | null>(null);
  const [analisandoCarga, setAnalisandoCarga] = useState(false);
  // Pedido para o qual o custo do frete CIF foi calculado; qualquer alteração invalida
  const [assinaturaFreteCalculado, setAssinaturaFreteCalculado] = useState<string | null>(null);
  const [custoFreteEixos, setCustoFreteEixos] = useState<{ rotulo: string; corresponde: boolean } | null>(null);
  const eixosMinimos = analiseEixos?.analise?.eixos ?? null;
  // Vínculo veículo → custo: tipo, eixos e combustível do veículo escolhido pela análise de carga
  const chaveCustoTexto = analiseEixos?.analise
    ? `${analiseEixos.analise.tipoVeiculo ?? ""}|${analiseEixos.analise.eixos}|${analiseEixos.analise.combustivel}`
    : "";
  const [showFreteDetailedInTab, setShowFreteDetailedInTab] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Função para excluir orçamento
  const handleDeleteOrcamento = async () => {
    if (!orcamentoId) return;
    
    setIsDeleting(true);
    try {
      // Primeiro excluir os itens do orçamento
      const { error: itemsError } = await supabase
        .from('orcamento_itens')
        .delete()
        .eq('orcamento_id', orcamentoId);

      if (itemsError) throw itemsError;

      // Depois excluir o orçamento
      const { error } = await supabase
        .from('orcamentos')
        .delete()
        .eq('id', orcamentoId);

      if (error) throw error;

      toast.success("Orçamento excluído com sucesso!");
      setShowDeleteDialog(false);
      onDelete?.();
      onClose?.();
    } catch (error: any) {
      console.error('Erro ao excluir orçamento:', error);
      toast.error("Erro ao excluir orçamento");
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    if (selectedGrupo && selectedGrupo !== "" && selectedGrupo !== "all") {
      loadCamposCustomizados(selectedGrupo);
    } else {
      setCamposCustomizados([]);
      setCustomFieldFilters({ range: {}, text: {}, select: {}, checkbox: {}, number: {} });
    }
  }, [selectedGrupo]);

  const loadCamposCustomizados = async (grupoId: string) => {
    try {
      const { data, error } = await supabase
        .from('produto_campos_customizados')
        .select('*')
        .eq('grupo_id', grupoId)
        .eq('ativo', true)
        .order('ordem');

      if (error) throw error;
      setCamposCustomizados(data || []);
      
      const newFilters: typeof customFieldFilters = { range: {}, text: {}, select: {}, checkbox: {}, number: {} };
      (data || []).forEach(campo => {
        if (campo.tipo === 'numero' && campo.pesquisa_faixa) {
          newFilters.range[campo.campo_key] = { min: "", max: "" };
        } else if (campo.tipo === 'numero') {
          newFilters.number[campo.campo_key] = "";
        } else if (campo.tipo === 'texto') {
          newFilters.text[campo.campo_key] = "";
        } else if (campo.tipo === 'selecao') {
          newFilters.select[campo.campo_key] = "";
        } else if (campo.tipo === 'checkbox') {
          newFilters.checkbox[campo.campo_key] = null;
        }
      });
      setCustomFieldFilters(newFilters);
    } catch (error) {
      console.error('Erro ao carregar campos customizados:', error);
      setCamposCustomizados([]);
    }
  };

  const updateCustomFilter = (type: keyof typeof customFieldFilters, campoKey: string, value: any) => {
    setCustomFieldFilters(prev => ({
      ...prev,
      [type]: { ...prev[type], [campoKey]: value }
    }));
  };

  const updateRangeFilter = (campoKey: string, field: "min" | "max", value: string) => {
    setCustomFieldFilters(prev => ({
      ...prev,
      range: {
        ...prev.range,
        [campoKey]: { ...prev.range[campoKey], [field]: value }
      }
    }));
  };

  const clearAllFilters = () => {
    setSelectedGrupo("");
    setCamposCustomizados([]);
    setCustomFieldFilters({ range: {}, text: {}, select: {}, checkbox: {}, number: {} });
  };

  // Filtros em uso, um por etiqueta, cada qual com a forma de removê-lo
  const filtrosAtivos: { chave: string; rotulo: string; remover: () => void }[] = [];
  if (selectedGrupo && selectedGrupo !== "all") {
    filtrosAtivos.push({ chave: "grupo", rotulo: `Grupo: ${grupos.find((g) => g.id === selectedGrupo)?.nome ?? "selecionado"}`, remover: () => setSelectedGrupo("") });
  }
  for (const campo of camposCustomizados) {
    const k = campo.campo_key;
    const faixa = customFieldFilters.range[k];
    if (faixa?.min || faixa?.max) filtrosAtivos.push({
      chave: `faixa-${k}`,
      rotulo: `${campo.nome}: ${faixa.min && faixa.max ? `${faixa.min} a ${faixa.max}` : faixa.min ? `a partir de ${faixa.min}` : `até ${faixa.max}`}`,
      remover: () => { updateRangeFilter(k, "min", ""); updateRangeFilter(k, "max", ""); },
    });
    if (customFieldFilters.number[k]) filtrosAtivos.push({ chave: `numero-${k}`, rotulo: `${campo.nome}: ${customFieldFilters.number[k]}`, remover: () => updateCustomFilter('number', k, "") });
    if (customFieldFilters.text[k]) filtrosAtivos.push({ chave: `texto-${k}`, rotulo: `${campo.nome}: ${customFieldFilters.text[k]}`, remover: () => updateCustomFilter('text', k, "") });
    if (customFieldFilters.select[k]) filtrosAtivos.push({ chave: `selecao-${k}`, rotulo: `${campo.nome}: ${customFieldFilters.select[k]}`, remover: () => updateCustomFilter('select', k, "") });
    if (customFieldFilters.checkbox[k] != null) filtrosAtivos.push({ chave: `marcado-${k}`, rotulo: `${campo.nome}: ${customFieldFilters.checkbox[k] ? "Sim" : "Não"}`, remover: () => updateCustomFilter('checkbox', k, null) });
  }

  const hasActiveFilters = selectedGrupo && selectedGrupo !== "all" || 
    Object.values(customFieldFilters.range).some(rf => rf?.min || rf?.max) ||
    Object.values(customFieldFilters.text).some(v => v) ||
    Object.values(customFieldFilters.select).some(v => v) ||
    Object.values(customFieldFilters.checkbox).some(v => v !== null) ||
    Object.values(customFieldFilters.number).some(v => v);

  // Resize handler for responsiveness
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Hook para buscar endereços automaticamente quando empresa muda
  const routeAddresses = useRouteAddresses(selectedEmpresa || null);
  
  // Hook para cálculo automático de rota (km/tempo) - executa imediatamente
  const { routeInfo: autoRouteInfo, loading: routeLoading } = useRouteCalculation(
    routeAddresses.origemEndereco,
    routeAddresses.destinoEndereco,
    routeAddresses.origemCep,
    routeAddresses.destinoCep,
    freteIdaEVolta
  );
  
  // Hook para cálculo de pedágio (manual - só quando clicar no botão)
  const pedagioResult = usePedagioCalculation(estabelecimentoId, selectedEmpresa);
  const { combustiveis: combustiveisCadastro } = useCombustiveis(estabelecimentoId);
  const { data: dadosProducao } = useDadosProducao({ enabled: cartItems.size > 0 });
  const itensProducao = useMemo(
    () => Array.from(cartItems.values()).map((i) => ({ produtoId: i.produto.id, quantidade: i.quantity })),
    [cartItems],
  );
  const itensProducaoChave = useMemo(
    () => itensProducao.map((i) => `${i.produtoId}:${i.quantidade}`).sort().join("|"),
    [itensProducao],
  );
  const previsaoEntrega = useMemo(
    () => (dadosProducao && itensProducao.length ? avaliarEntregaOrcamento(dadosProducao, hojeIso(), itensProducao, dataEntrega, { orcamentoId: currentOrcamentoId }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dadosProducao, itensProducaoChave, dataEntrega, currentOrcamentoId],
  );

  // Hook para regras promocionais de frete (mesmas regras do e-commerce)
  const fretePromoTotal = Array.from(cartItems.values()).reduce((s, i) => s + i.quantity * i.preco, 0);
  const fretePromoRules = useOrcamentoFreteRules(
    fretePromoTotal,
    routeAddresses.destinoCep,
    freteResult?.custoTotal || 0
  );

  // Parte do preço dos itens que já corresponde a frete, pelo percentual do grupo de cada produto
  const freteNoPreco = calcularFreteNoPreco(
    Array.from(cartItems.values()).map(i => ({ grupoId: i.produto.grupo_id, quantidade: i.quantity, preco: i.preco })),
    new Map(grupos.map(g => [g.id, Number(g.percentual_frete) || 0])),
  );

  // Frete CIF: o frete embutido no preço precisa cobrir pedágios + custo do veículo pela fórmula do cadastro
  const moeda = (valor: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
  // Custo do veículo pela fórmula do cadastro de custos (sem pedágio, somado à parte), com os ajudantes informados
  const custoVeiculo = veiculoConfig && autoRouteInfo
    ? custoVeiculoPelaFormula(formulaCustoVeiculo, veiculoConfig, {
        tempoViagem: autoRouteInfo.duration / 60,
        kmViagem: autoRouteInfo.distance / (freteIdaEVolta ? 2 : 1),
        consideraIdaVolta: freteIdaEVolta,
        numAjudantes,
        pedagioTotal: 0,
      })
    : null;
  const pedagioCalculado = pedagioResult.calculated && !pedagioResult.error;
  // Custo da nossa frota (veículo + pedágio); no CIF, uma cotação de terceiros escolhida e ainda válida passa a ser o custo do frete
  const freteProprio = avaliarFreteCif(freteNoPreco.valor, pedagioCalculado ? pedagioResult.total : 0, custoVeiculo?.valor ?? 0, freteCobrado);
  const cargaCotacao = cartItems.size
    ? prepararCargaCotacao(Array.from(cartItems.values()).map(({ produto, quantity, preco, sentidoCarga }) => ({ produto: produto as any, quantidade: quantity, preco, sentidoCarga })))
    : null;
  const terceiroCif = tipoFrete === "cif" && cargaCotacao
    ? cotacaoVigente(freteTerceiros, assinaturaCargaCotada(cargaCotacao, routeAddresses.origemCep, routeAddresses.destinoCep))
    : null;
  const freteCif = terceiroCif ? avaliarFreteCif(freteNoPreco.valor, 0, terceiroCif.valor, freteCobrado) : freteProprio;
  // Qualquer alteração do pedido (itens, quantidades, preços, cliente, ida e volta, ajudantes) exige novo cálculo
  const assinaturaPedido = [
    selectedEmpresa,
    freteIdaEVolta ? "iv" : "i",
    numAjudantes,
    ...Array.from(cartItems.values()).map(i => `${i.produto.id}:${i.quantity}:${i.preco}:${i.sentidoCarga ?? ""}`),
  ].join("|");
  const etapaPropria = etapaFreteCif({
    tipoFrete,
    temItens: cartItems.size > 0,
    assinaturaPedido,
    assinaturaCalculada: assinaturaFreteCalculado,
    custoCalculado: pedagioCalculado && !!custoVeiculo,
  });
  // Com frete de terceiros em uso o custo já é conhecido: não depende do cálculo da nossa frota
  const etapaCif = terceiroCif ? "calculado" as const : etapaPropria;
  // Valor sugerido para cobrar: o que falta do frete no preço para cobrir o custo do frete
  const freteSugerido = etapaCif === "calculado" ? freteCifSugerido(freteNoPreco.valor, freteCif.minimo) : null;
  // Nada é lançado sozinho: o vendedor confirma com Sim (grava o valor) ou Não (grava zero)
  const salvarFreteCobrado = (valor: number) => {
    setFreteCobrado(valor);
    gravarFreteCobrado(valor);
  };
  const bloqueioCif = etapaCif === "livre"
    ? (tipoFrete === null && cartItems.size > 0 ? "Escolha o tipo de frete (CIF ou FOB) para finalizar o orçamento." : null)
    : etapaCif === "calcular"
      ? "Frete CIF: calcule o custo do frete para liberar o orçamento."
      : !freteCif.cobre
        ? `Frete CIF: o custo do frete com pedágio (${moeda(freteCif.minimo)}) precisa ser igual ou menor que o frete no preço dos produtos (${moeda(freteNoPreco.valor)}). Faltam ${moeda(freteCif.falta)}.`
        : null;

  // Botão "Calcular custo do frete": reaproveita o pedágio já consultado quando a carga não mudou
  const calcularCustoFreteCif = async () => {
    // Calcular sempre leva à aba Frete, onde aparecem a rota, o pedágio e o custo.
    setActiveTab("frete");
    if (!autoRouteInfo) {
      toast.error("Selecione um cliente com endereço para calcular a rota e o custo do frete.");
      setActiveTab("frete");
      return;
    }
    if (!veiculoConfig) {
      toast.error("Não há custo de veículo cadastrado para calcular o frete.");
      setActiveTab("frete");
      return;
    }
    const assinatura = assinaturaPedido;
    if (!pedagioCalculado) await calcularPedagioPelaCarga();
    setAssinaturaFreteCalculado(assinatura);
  };
  // Refaz a análise da carga e a consulta de pedágio mesmo já calculados
  const recalcularCustoFrete = async () => {
    setActiveTab("frete");
    if (!autoRouteInfo) {
      toast.error("Selecione um cliente com endereço para calcular a rota e o custo do frete.");
      return;
    }
    const assinatura = assinaturaPedido;
    await calcularPedagioPelaCarga();
    setAssinaturaFreteCalculado(assinatura);
  };

  // Primeiro analisa a carga no planejamento 3D e só então consulta o pedágio com os eixos mínimos
  const calcularPedagioPelaCarga = async () => {
    setAnalisandoCarga(true);
    let analise: ResultadoAnaliseEixos;
    try {
      analise = await analisarEixosMinimosPedido(
        estabelecimentoId,
        Array.from(cartItems.values()).map(item => ({ produtoId: item.produto.id, quantidade: item.quantity, sentidoCarga: item.sentidoCarga })),
      );
    } catch (erro) {
      analise = analiseSemVeiculo(erro instanceof Error ? erro.message : "Não foi possível analisar a carga.");
    }
    setAnaliseEixos(analise);
    setAnalisandoCarga(false);
    await pedagioResult.calculate(analise.analise?.eixos ?? null, analise.analise?.combustivel ?? null, analise.analise?.possuiTag ?? false);
  };

  // Pedágio não calculado no CIF: o vendedor vê o motivo na hora, em vez de só continuar no botão de calcular
  useEffect(() => {
    if (tipoFrete !== "cif" || !pedagioResult.calculated || !pedagioResult.error) return;
    toast.error(`Custo do frete não calculado: ${pedagioResult.error}`);
  }, [tipoFrete, pedagioResult.calculated, pedagioResult.error]);

  // A carga define os eixos: mudou o pedido, o pedágio calculado deixa de valer
  const assinaturaCarga = Array.from(cartItems.values()).map(i => `${i.produto.id}:${i.quantity}:${i.sentidoCarga ?? ""}`).join("|");
  useEffect(() => {
    if (isLoadingOrcamentoRef.current) return;
    setAnaliseEixos(null);
    pedagioResult.reset();
  }, [assinaturaCarga]);

  // Reset pedágio e contato quando trocar empresa (exceto quando carregando orçamento)
  useEffect(() => {
    if (isLoadingOrcamentoRef.current) return;
    pedagioResult.reset();
    setAnaliseEixos(null);
    setSelectedCliente("");
    setClientes([]);
  }, [selectedEmpresa]);

  // Carregar contatos da empresa selecionada e verificar vínculos (exceto quando carregando orçamento)
  useEffect(() => {
    if (isLoadingOrcamentoRef.current) return;
    
    const loadClientesPorEmpresa = async () => {
      if (!selectedEmpresa) {
        setClientes([]);
        setEmpresaSemVinculo(false);
        return;
      }
      
      try {
        // Buscar contatos vinculados à empresa
        const { data, error } = await supabase
          .from('customer_empresas')
          .select(`
            customer_id,
            customers:customer_id (
              id,
              nome,
              email,
              telefone
            )
          `)
          .eq('empresa_id', selectedEmpresa);

        if (error) throw error;
        
        const clientesFormatados = (data || [])
          .map(item => item.customers)
          .filter(Boolean);
        
        setClientes(clientesFormatados);
        
        // Verificar se a empresa tem contatos vinculados
        if (clientesFormatados.length === 0) {
          setEmpresaSemVinculo(true);
          setSelectedCliente("");
          return;
        }
        
        // Verificar se algum contato tem usuário responsável vinculado
        const { data: vinculosData } = await supabase
          .from('customer_vinculos')
          .select('customer_id, usuario_id')
          .in('customer_id', clientesFormatados.map(c => c.id))
          .not('usuario_id', 'is', null);
        
        const contatosComResponsavel = vinculosData?.filter(v => v.usuario_id) || [];
        
        if (contatosComResponsavel.length === 0) {
          // Empresa tem contatos mas nenhum com usuário responsável
          setEmpresaSemVinculo(true);
        } else {
          setEmpresaSemVinculo(false);
        }
        
        // O contato é sempre um dos contatos da empresa: sugere o selecionado no Atendimento ou o único
        setSelectedCliente(atual => contatoDoOrcamento(atual, clientesFormatados as { id: string }[], contatoDosContatosId));
      } catch (error: any) {
        console.error('Erro ao carregar contatos da empresa:', error);
        setClientes([]);
      }
    };
    
    loadClientesPorEmpresa();
  }, [selectedEmpresa, cadastroRevisao]);

  // Verificar se o contato selecionado pertence ao usuário logado
  useEffect(() => {
    const verificarResponsavel = async () => {
      setIsClienteDeOutroUsuario(false);
      setUsuarioResponsavel(null);
      
      if (!selectedCliente || !currentUserId) return;
      
      try {
        // Buscar usuário responsável pelo contato
        const { data: vinculoData, error } = await supabase
          .from('customer_vinculos')
          .select(`
            usuario_id,
            usuario:usuarios!customer_vinculos_usuario_id_fkey(id, nome)
          `)
          .eq('customer_id', selectedCliente)
          .not('usuario_id', 'is', null)
          .limit(1)
          .maybeSingle();

        if (error) {
          console.error('Erro ao verificar responsável:', error);
          return;
        }

        if (vinculoData && vinculoData.usuario_id && vinculoData.usuario_id !== currentUserId) {
          setIsClienteDeOutroUsuario(true);
          setUsuarioResponsavel(vinculoData.usuario as any);
        }
      } catch (error) {
        console.error('Erro ao verificar responsável:', error);
      }
    };

    verificarResponsavel();
  }, [selectedCliente, currentUserId]);

  // Carregar configuração de veículo para cálculo de frete
  useEffect(() => {
    const loadVeiculoConfig = async () => {
      try {
        // Custo do veículo com os eixos mínimos da carga; sem análise, o primeiro configurado
        const { data: custos, error } = await supabase
          .from('veiculos_custos')
          .select('*')
          .eq('estabelecimento_id', estabelecimentoId)
          .order('created_at');

        const [tipo, eixos, combustivel] = chaveCustoTexto.split("|");
        const chave = chaveCustoTexto ? { tipo: tipo || null, eixos: Number(eixos), combustivel } : null;
        const escolha = error ? null : escolherCustoDoVeiculo(custos ?? [], chave);
        if (!escolha) {
          console.log('Nenhum veículo configurado para cálculo de frete');
          return;
        }
        const veiculoCusto = escolha.custo;
        // Nomes e preço vêm do cadastro de combustíveis da empresa
        const cadastroCombustiveis = await buscarCombustiveis(estabelecimentoId).catch(() => []);
        setCustoFreteEixos({ rotulo: descreverChaveCusto(chave ?? chaveDoCusto(veiculoCusto), cadastroCombustiveis), corresponde: escolha.corresponde });
        const rotuloUsado = descreverChaveCusto(chaveDoCusto(veiculoCusto), cadastroCombustiveis);
        if (!escolha.corresponde) setCustoFreteEixos({ rotulo: `${descreverChaveCusto(chave, cadastroCombustiveis)}|${rotuloUsado}`, corresponde: false });

        const valorCombustivel = precoDoCombustivel(cadastroCombustiveis, veiculoCusto.tipo_combustivel) || 6.0;

        const formulaGravada = veiculoCusto.formula_frete as unknown as FormulaFreteGravada | null;
        setFormulaCustoVeiculo(formulaGravada?.tokens?.length ? { tokens: formulaGravada.tokens, condicoes: formulaGravada.condicoes ?? [] } : null);
        // Mesmos dados da simulação de Custos de Veículos: valores como cadastrados e o consumo médio da tela
        setVeiculoConfig(configDoCustoVeiculo(veiculoCusto, valorCombustivel));
      } catch (error) {
        console.error('Erro ao carregar config de veículo:', error);
      }
    };

    loadVeiculoConfig();
  }, [estabelecimentoId, chaveCustoTexto]);

  // Calcular frete quando temos rota e veículo configurado
  useEffect(() => {
    if (!veiculoConfig || !autoRouteInfo) {
      setFreteResult(null);
      return;
    }

    const viagem: ViagemInput = {
      tempoViagem: autoRouteInfo.duration / 60, // Converter minutos para horas
      kmViagem: autoRouteInfo.distance / (freteIdaEVolta ? 2 : 1), // Km só ida
      consideraIdaVolta: freteIdaEVolta,
      numAjudantes: numAjudantes,
      pedagioTotal: pedagioResult.calculated ? pedagioResult.total : 0,
    };

    const result = calculateFreteCost(veiculoConfig, viagem);
    // O total segue a fórmula do cadastro (mais o pedágio), igual ao custo usado na regra do CIF
    const custoTotal = custoVeiculoPelaFormula(formulaCustoVeiculo, veiculoConfig, viagem).valor + viagem.pedagioTotal;
    setFreteResult({ ...result, custoTotal });
  }, [veiculoConfig, formulaCustoVeiculo, autoRouteInfo, freteIdaEVolta, numAjudantes, pedagioResult.total, pedagioResult.calculated]);

  // Carregar ID do usuário logado
  useEffect(() => {
    const loadCurrentUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: userData } = await supabase
          .from('usuarios')
          .select('id, desconto_maximo_percentual')
          .eq('auth_user_id', user.id)
          .single();
        if (userData) {
          setCurrentUserId(userData.id);
          setDescontoMaximo(Number((userData as any).desconto_maximo_percentual) || 0);
        }
      }
    };
    loadCurrentUser();
  }, []);

  useEffect(() => {
    loadProdutos();
    loadGrupos();
    loadEmpresas();
    if (orcamentoId) {
      loadOrcamento(orcamentoId);
    }
  }, [orcamentoId]);

  // Aplicar regras em tempo real
  useEffect(() => {
    const aplicarRegrasTempoReal = async () => {
      // Resetar se não houver itens ou empresa
      if (cartItems.size === 0 || !selectedEmpresa) {
        setRegrasAplicadas([]);
        setValorComRegras(getTotal());
        setDetalhesRegras("");
        return;
      }

      try {
        // Buscar empresa selecionada
        const { data: empresaData, error: empresaError } = await supabase
          .from('empresas')
          .select('*')
          .eq('id', selectedEmpresa)
          .single();

        if (empresaError || !empresaData) {
          console.error("Erro ao buscar empresa:", empresaError);
          setRegrasAplicadas([]);
          setValorComRegras(getTotal());
          setDetalhesRegras("");
          return;
        }

        // Buscar regras ativas
        // Buscar regras ativas de automação
        const { data: regras, error: regrasError } = await supabase
          .from('automacoes_vendas')
          .select('*')
          .eq('estabelecimento_id', estabelecimentoId)
          .eq('ativo', true)
          .order('prioridade', { ascending: false });

        // Buscar configuração de automação
        const { data: estabelecimentoConfig } = await supabase
          .from('estabelecimentos')
          .select('automacao_vendas_config')
          .eq('id', estabelecimentoId)
          .single();

        if (regrasError) {
          console.error("Erro ao buscar regras:", regrasError);
          setRegrasAplicadas([]);
          setValorComRegras(getTotal());
          setDetalhesRegras("");
          return;
        }

        if (!regras || regras.length === 0) {
          setRegrasAplicadas([]);
          setValorComRegras(getTotal());
          setDetalhesRegras("");
          return;
        }

        const valorInicial = getTotal();
        const customFields = empresaData?.custom_fields as any;
        const mesAniversario = customFields?.mes_aniversario;

        const resultado = await aplicarRegrasAutomacao(
          {
            valor_total: valorInicial,
            quantidade_produtos: cartItems.size,
            data_compra: new Date(),
            cliente: {
              id: empresaData?.id || '',
              mes_aniversario: mesAniversario
            },
            empresa_id: selectedEmpresa,
            vendedor_id: undefined
          },
          regras as any[],
          (estabelecimentoConfig?.automacao_vendas_config || { nao_acumular_descontos: false }) as { nao_acumular_descontos?: boolean }
        );

        setValorComRegras(resultado.valorFinal);
        
        // Converter para formato com detalhes
        const regrasComDetalhes = resultado.regrasAplicadas.map((nome, index) => {
          const desconto = resultado.descontos[index];
          const valorDesconto = desconto ? desconto.valor : 0;
          const percentualDesconto = desconto ? desconto.percentual : 0;
          const detalhe = resultado.detalhes[index] || '';
          
          return {
            nome,
            detalhes: detalhe || `Desconto: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valorDesconto)}${percentualDesconto ? ` (${percentualDesconto}%)` : ''}`,
            desconto: valorDesconto,
            percentual: percentualDesconto
          };
        });
        setRegrasAplicadas(regrasComDetalhes);
        
        // Criar texto descritivo das regras
        let detalhes = "";
        if (resultado.descontos.length > 0) {
          resultado.descontos.forEach((desconto: any) => {
            const valorDesconto = valorInicial - resultado.valorFinal;
            detalhes += `${desconto.regra}: -${new Intl.NumberFormat('pt-BR', {
              style: 'currency',
              currency: 'BRL'
            }).format(valorDesconto)}\n`;
          });
        }
        setDetalhesRegras(detalhes);
      } catch (error) {
        console.error("Erro ao aplicar regras:", error);
        // Em caso de erro, manter o valor sem regras
        setRegrasAplicadas([]);
        setValorComRegras(getTotal());
        setDetalhesRegras("");
      }
    };

    aplicarRegrasTempoReal();
  }, [cartItems, selectedEmpresa, estabelecimentoId]);

  const loadProdutos = async () => {
    try {
      const { data, error } = await supabase
        .from('produtos')
        .select(`
          *,
          estoque:estoque_saldo,
          grupo:produto_grupos(id, nome)
        `)
        .eq('estabelecimento_id', estabelecimentoId)
        .eq('ativo', true)
        .eq('comercializavel', true)
        .order('nome');

      if (error) throw error;
      // Só entram no orçamento produtos com cubagem e peso cadastrados
      const lista = ((data as any) || []).filter(cubagemProdutoCompleta);
      setProdutos(lista);
      // Preço de tabela de cada produto (do próprio produto ou da categoria), base da alçada de desconto
      try {
        const precos = await resolveProductPricesBatch(lista);
        setPrecosTabela(new Map(lista.map((p: any) => [p.id, Number(precos.get(p.id)?.precoTabela) || 0])));
      } catch { /* sem tabela: o desconto não é medido */ }
    } catch (error: any) {
      console.error('Erro ao carregar produtos:', error);
      toast.error('Erro ao carregar produtos');
    }
  };

  const loadGrupos = async () => {
    try {
      const { data, error } = await supabase
        .from('produto_grupos')
        .select('id, nome, percentual_frete')
        .eq('estabelecimento_id', estabelecimentoId)
        .order('nome');

      if (error) throw error;
      setGrupos(data || []);
    } catch (error: any) {
      console.error('Erro ao carregar grupos:', error);
    }
  };

  const loadEmpresas = async () => {
    try {
      const { data, error } = await supabase
        .from('empresas')
        .select('id, nome_fantasia, cnpj, eh_cliente, eh_fornecedor, eh_vendedor, eh_transportadora')
        .eq('estabelecimento_id', estabelecimentoId)
        .order('nome_fantasia');

      if (error) throw error;
      setEmpresas(((data || []) as any[]).filter((e) => !somenteFornecedor(e)));
    } catch (error: any) {
      console.error('Erro ao carregar empresas:', error);
    }
  };

  const loadOrcamento = async (id: string) => {
    try {
      setLoading(true);
      isLoadingOrcamentoRef.current = true;
      const { data, error } = await supabase
        .from('orcamentos')
        .select(`
          *,
          itens:orcamento_itens(
            *,
            produto:produtos(*, estoque:estoque_saldo)
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;

      if (data) {
        const sugestaoSalva = data.veiculo_carga_sugestao as unknown as SugestaoVeiculoPedido | null;
        setVeiculoCargaSugestao(sugestaoSalva);
        setTipoFrete(data.tipo_frete === 'cif' || data.tipo_frete === 'fob' ? data.tipo_frete : null);
        setFreteCobrado(Number(data.frete_cobrado) || 0);
        setFreteTerceiros(lerFreteTerceiros((data as any).frete_terceiros));
        setTransporteFob({
          transportadoraId: (data as any).transportadora_id ?? "", placa: (data as any).placa_veiculo ?? "",
          uf: (data as any).uf_veiculo ?? "", especie: (data as any).especie_volumes ?? "",
        });
        setEtapaSalva(data.etapa ?? null);
        setTipoDocumento(tipoDoDocumento(data.etapa));
        setOrdemCompra((data as any).ordem_compra_cliente ?? "");
        setRecebimentoPalete(lerRecebimentoPalete(data.recebimento_palete));
        setDataEntrega((data as any).data_entrega_cliente ?? "");
        setCondicaoPagamentoId(data.condicao_pagamento_id ?? "");
        setTipoPagamentoId((data as any).tipo_pagamento_id ?? "");
        setAjusteCondicao(Number((data as any).ajuste_condicao_percentual) || 0);
        setPendenciasSalvas(lerPendencias((data as any).pendencias_aprovacao));
        setVeiculoCargaPreferidoId(sugestaoSalva?.origem === "manual" ? sugestaoSalva.veiculoId : null);
        // Preencher empresa
        setSelectedEmpresa(data.empresa_id);
        
        // Carregar contatos da empresa antes de definir o cliente
        if (data.empresa_id) {
          try {
            const { data: clientesData } = await supabase
              .from('customer_empresas')
              .select(`
                customer_id,
                customers:customer_id (
                  id,
                  nome,
                  email,
                  telefone
                )
              `)
              .eq('empresa_id', data.empresa_id);
            
            const clientesFormatados = (clientesData || [])
              .map(item => item.customers)
              .filter(Boolean);
            
            setClientes(clientesFormatados);
            
            // Preencher cliente se existir
            // Contato salvo que não é mais da empresa não vale: obriga nova escolha
            setSelectedCliente(contatoDoOrcamento(data.cliente_id, clientesFormatados as { id: string }[]));
          } catch (err) {
            console.error('Erro ao carregar contatos:', err);
          }
        }
        
        // Preencher carrinho com itens
        const newCart = new Map<string, { produto: Produto; quantity: number; preco: number; precoTabela?: number; sentidoCarga?: SentidoObrigatorioCarga }>();
        data.itens?.forEach((item: any) => {
          if (item.produto) {
            newCart.set(item.produto.id, {
              produto: item.produto,
              quantity: item.quantidade,
              preco: item.preco_unitario || 10,
              precoTabela: Number(item.preco_original) || Number(item.produto.preco_tabela) || 0,
              sentidoCarga: lerSentidoCarga(item.sentido_carga)
            });
          }
        });
        setCartItems(newCart);
        
        // Definir ID e link de compartilhamento se existir
        setCurrentOrcamentoId(data.id);
        if (data.token_compartilhamento) {
          const link = `${window.location.origin}/orcamento/${data.token_compartilhamento}`;
          setShareLink(link);
        }
        // Sempre abrir na aba carrinho
        setActiveTab("cart");
      }
    } catch (error: any) {
      console.error('Erro ao carregar orçamento:', error);
      toast.error('Erro ao carregar orçamento');
    } finally {
      setLoading(false);
      isLoadingOrcamentoRef.current = false;
    }
  };

  const conjuntoAberto = !!conjuntoSelecionado && conjuntoItens.length > 0;
  const destravarConjunto = () => { setConjuntoSelecionado(null); setConjuntoItens([]); };
  const adicionarTodosDoConjunto = () => {
    const prontos = conjuntoItens.filter(item => item.quantidade > 0 && produtos.some(p => p.id === item.produto_id));
    if (prontos.length === 0) { toast.error("Nenhum item do conjunto pode ser adicionado"); return; }
    prontos.forEach(item => lancarItemDoConjunto({ ...item, preco: cartItems.get(item.produto_id)?.preco ?? item.preco }));
    toast.success(`${prontos.length} item(ns) adicionado(s) ao carrinho`);
    destravarConjunto();
  };
  const filteredProdutos = produtos.filter(p => {
    // Filtro por nome, EAN ou código
    if (searchQuery) {
      const term = searchQuery.toLowerCase();
      const matchNome = p.nome?.toLowerCase().includes(term);
      const matchEan = p.ean_13?.toLowerCase().includes(term);
      const matchCodigo = p.codigo?.toLowerCase().includes(term);
      if (!matchNome && !matchEan && !matchCodigo) {
        return false;
      }
    }
    
    // Filtro de grupo
    if (selectedGrupo && selectedGrupo !== 'all' && selectedGrupo !== '' && p.grupo_id !== selectedGrupo) {
      return false;
    }
    
    // Filtros de campos customizados
    const produtoCustomFields = (p as any).campos_customizados || {};
    
    // Range filters
    for (const [key, range] of Object.entries(customFieldFilters.range)) {
      if (range?.min || range?.max) {
        const value = produtoCustomFields[key];
        if (value !== undefined && value !== null) {
          if (range.min && Number(value) < Number(range.min)) return false;
          if (range.max && Number(value) > Number(range.max)) return false;
        }
      }
    }
    
    // Number filters
    for (const [key, filterValue] of Object.entries(customFieldFilters.number)) {
      if (filterValue) {
        const value = produtoCustomFields[key];
        if (value !== undefined && value !== null && Number(value) !== Number(filterValue)) {
          return false;
        }
      }
    }
    
    // Text filters
    for (const [key, filterValue] of Object.entries(customFieldFilters.text)) {
      if (filterValue) {
        const value = produtoCustomFields[key];
        if (!value || !String(value).toLowerCase().includes(filterValue.toLowerCase())) {
          return false;
        }
      }
    }
    
    // Select filters
    for (const [key, filterValue] of Object.entries(customFieldFilters.select)) {
      if (filterValue) {
        const value = produtoCustomFields[key];
        if (value !== filterValue) return false;
      }
    }
    
    // Checkbox filters
    for (const [key, filterValue] of Object.entries(customFieldFilters.checkbox)) {
      if (filterValue !== null) {
        const value = produtoCustomFields[key];
        if (Boolean(value) !== filterValue) return false;
      }
    }
    
    return true;
  });

  useEffect(() => {
    if (activeTab === "regras" && regrasAplicadas.length === 0) setActiveTab("cart");
  }, [activeTab, regrasAplicadas.length]);

  // Sempre que entra item (ou quantidade) no pedido, a barra lateral volta para o Carrinho.
  const quantidadeNoCarrinhoRef = useRef(0);
  useEffect(() => {
    const total = Array.from(cartItems.values()).reduce((soma, item) => soma + (Number(item.quantity) || 0), 0);
    if (total > quantidadeNoCarrinhoRef.current) setActiveTab("cart");
    quantidadeNoCarrinhoRef.current = total;
  }, [cartItems]);

  const addToCart = (produto: Produto) => {
    if (!podeComercializar(produto)) { toast.error('Produto não disponível para comercialização'); return; }
    setCartItems(prev => {
      const newCart = new Map(prev);
      const existing = newCart.get(produto.id);
      
      if (existing) {
        newCart.set(produto.id, {
          ...existing,
          produto,
          quantity: existing.quantity + 1,
          preco: existing.preco
        });
      } else {
        newCart.set(produto.id, novoItemCarrinho(produto, 1));
      }
      
      return newCart;
    });
  };

  const updateQuantity = (produtoId: string, delta: number) => {
    setCartItems(prev => {
      const newCart = new Map(prev);
      const item = newCart.get(produtoId);
      
      if (item) {
        const newQty = item.quantity + delta;
        if (newQty <= 0) {
          newCart.delete(produtoId);
        } else {
          newCart.set(produtoId, { ...item, quantity: newQty });
        }
      }
      
      return newCart;
    });
  };

  const removeFromCart = (produtoId: string) => {
    setCartItems(prev => {
      const newCart = new Map(prev);
      newCart.delete(produtoId);
      return newCart;
    });
  };

  const updatePrice = (produtoId: string, newPrice: number) => {
    setCartItems(prev => {
      const newCart = new Map(prev);
      const item = newCart.get(produtoId);
      
      if (item) {
        newCart.set(produtoId, { ...item, preco: newPrice });
      }
      
      return newCart;
    });
  };

  const getTotal = () => {
    return Array.from(cartItems.values()).reduce((sum, item) => {
      return sum + (item.quantity * item.preco);
    }, 0);
  };

  // Situação financeira do cliente, para mostrar antes de salvar o que mandará o pedido para aprovação
  useEffect(() => {
    if (!selectedEmpresa) { setFinanceiroCliente(null); return; }
    let ativo = true;
    (async () => {
      const [emp, tit] = await Promise.all([
        supabase.from('empresas').select('limite_credito, situacao_credito').eq('id', selectedEmpresa).maybeSingle(),
        supabase.from('fiscal_titulos').select('valor, vencimento').eq('empresa_id', selectedEmpresa).eq('tipo', 'receber').neq('situacao', 'cancelado').is('recebido_em' as any, null),
      ]);
      if (!ativo) return;
      if (emp.error || tit.error || !emp.data) { setFinanceiroCliente(null); return; }
      const hoje = new Date().toISOString().slice(0, 10);
      const titulos = (tit.data ?? []) as any[];
      setFinanceiroCliente({
        vencido: titulos.filter((t) => t.vencimento < hoje).reduce((soma, t) => soma + Number(t.valor), 0),
        emAberto: titulos.reduce((soma, t) => soma + Number(t.valor), 0),
        limite: (emp.data as any).limite_credito === null ? null : Number((emp.data as any).limite_credito),
        situacao: (emp.data as any).situacao_credito,
      });
    })();
    return () => { ativo = false; };
  }, [selectedEmpresa]);

  const valorDoPedido = valorComRegras || getTotal();
  const { condicoes: condicoesPagamento, tipos: tiposPagamento, primeiraCompra } = useCondicoesPagamentoOrcamento(estabelecimentoId, selectedEmpresa, orcamentoId);
  const condicaoEscolhida = condicoesPagamento.find((c) => c.id === condicaoPagamentoId) ?? null;
  const opcoesCondicao = opcoesDeCondicao(condicoesDoTipo(condicoesPagamento, tipoPagamentoId), valorDoPedido, primeiraCompra, mostrarTodasCondicoes, condicaoPagamentoId);
  // A condição muda o preço dos itens: troca o ajuste anterior pelo da nova condição, mantendo o que o vendedor digitou
  const escolherCondicao = (id: string) => {
    const novo = Number(condicoesPagamento.find((c) => c.id === id)?.ajuste_preco_percentual) || 0;
    if (novo !== ajusteCondicao) {
      setCartItems((prev) => new Map(Array.from(prev, ([chave, item]) => [chave, {
        ...item,
        preco: trocarAjuste(item.preco, ajusteCondicao, novo),
        precoTabela: item.precoTabela == null ? item.precoTabela : trocarAjuste(item.precoTabela, ajusteCondicao, novo),
      }])));
      setAjusteCondicao(novo);
    }
    setCondicaoPagamentoId(id);
  };
  // Trocar o tipo de pagamento desfaz a condição que não pertence a ele
  const escolherTipoPagamento = (id: string) => {
    setTipoPagamentoId(id);
    if (condicaoEscolhida?.tipo_pagamento_id && condicaoEscolhida.tipo_pagamento_id !== id) escolherCondicao("");
  };
  // Documento antigo com condição e sem tipo gravado: assume o tipo da própria condição
  useEffect(() => {
    if (!tipoPagamentoId && condicaoEscolhida?.tipo_pagamento_id) setTipoPagamentoId(condicaoEscolhida.tipo_pagamento_id);
  }, [tipoPagamentoId, condicaoEscolhida?.tipo_pagamento_id]);
  // Documento novo em primeira compra: escolhido o tipo, já começa com pagamento à vista
  useEffect(() => {
    if (orcamentoId || condicaoPagamentoId || !tipoPagamentoId || !primeiraCompra) return;
    const aVista = condicaoAVista(condicoesDoTipo(condicoesPagamento, tipoPagamentoId));
    if (aVista) escolherCondicao(aVista.id);
  }, [orcamentoId, condicaoPagamentoId, tipoPagamentoId, primeiraCompra, condicoesPagamento]);
  const dadosCondicao = {
    tipos: tiposPagamento,
    tipo: tipoPagamentoId,
    aoMudarTipo: escolherTipoPagamento,
    opcoes: opcoesCondicao,
    valor: condicaoPagamentoId,
    // A troca vale ao salvar, junto com os preços reajustados; no pedido o servidor refaz a conferência
    aoMudar: escolherCondicao,
    mostrarTodas: mostrarTodasCondicoes,
    aoMudarMostrarTodas: setMostrarTodasCondicoes,
    primeiraCompra,
    comparacao: {
      condicoes: condicoesPagamento, tipos: tiposPagamento, valorPedido: valorDoPedido, ajusteAtual: ajusteCondicao,
      primeiraCompra, escolhidaId: condicaoPagamentoId,
      // A condição comparada traz o próprio tipo de pagamento; sem tipo, mantém o que já estava escolhido
      aoUsar: (id: string) => {
        const tipo = condicoesPagamento.find((c) => c.id === id)?.tipo_pagamento_id;
        if (tipo) setTipoPagamentoId(tipo);
        escolherCondicao(id);
      },
    },
  };

  // Documento salvo e sem alterações pendentes mostra o que o servidor gravou; senão, a prévia das regras
  const pendenciasDoDocumento: PendenciaAprovacao[] = tipoDocumento !== "pedido" ? [] : orcamentoId && tipoDoDocumento(etapaSalva) === "pedido" ? pendenciasSalvas : pendenciasPrevistas({
    itens: Array.from(cartItems.values()).map((i) => ({ precoTabela: i.precoTabela ?? 0, preco: i.preco })),
    descontoMaximo,
    valorTotal: valorComRegras || getTotal(),
    frete: pendenciaFrete(tipoFrete, etapaCif === "calculado", freteCif.saldo),
    condicao: pendenciaCondicao(condicaoEscolhida, valorDoPedido, primeiraCompra),
    financeiro: financeiroCliente ?? undefined,
  });

  const conferirCadastro = async (contatoId: string, empresaId: string): Promise<boolean> => {
    if (validarCadastro) return validarCadastro(contatoId, empresaId);
    try {
      const cadastro = await carregarCadastroOrcamento(contatoId, empresaId);
      const faltas = pendenciasOrcamento(cadastro);
      if (!faltas.length) return true;
      toast.error("Complete o cadastro antes de criar o orçamento", { description: `Falta: ${faltas.join(", ")}.` });
      if (!empresaId) setCriarEmpresaCadastro(true);
      else if (!cadastro.contato) setCriarContatoCadastro(true);
      else if (cadastro.empresa && faltas.length === 1 && faltas[0] === "CNPJ/CPF da empresa") setEditarEmpresaCadastro(cadastro.empresa.id);
      else setEditarContatoCadastro(cadastro.contato.id);
      return false;
    } catch {
      toast.error("Não foi possível conferir o cadastro do cliente");
      return false;
    }
  };

  useEffect(() => {
    if (orcamentoId || !selectedCliente || !selectedEmpresa) return;
    const chave = `${selectedCliente}:${selectedEmpresa}`;
    if (cadastroVerificadoRef.current === chave) return;
    cadastroVerificadoRef.current = chave;
    void conferirCadastro(selectedCliente, selectedEmpresa);
  }, [selectedCliente, selectedEmpresa, orcamentoId]);

  const handleFinalize = async () => {
    if (documentoBloqueado) {
      toast.error("Este pedido já foi liberado para faturamento e não pode ser alterado.");
      return;
    }
    if (bloqueioCif) {
      toast.error(bloqueioCif);
      return;
    }
    if (!selectedEmpresa) {
      await conferirCadastro(selectedCliente, "");
      return;
    }

    if (empresaSemVinculo) {
      await conferirCadastro(selectedCliente, selectedEmpresa);
      return;
    }

    if (!selectedCliente || !clientes.some(c => c.id === selectedCliente)) {
      if (selectedCliente) setSelectedCliente("");
      toast.error("Escolha o contato da empresa que está fazendo o pedido.");
      if (clientes.length > 0) setOpenClienteCombobox(true);
      else await conferirCadastro("", selectedEmpresa);
      return;
    }

    if (cartItems.size === 0) {
      toast.error('Adicione itens ao carrinho');
      return;
    }

    if (tipoDocumento === 'pedido' && !condicaoPagamentoId) {
      toast.error(tipoPagamentoId ? 'Escolha a condição de pagamento do pedido.' : 'Escolha o tipo de pagamento e depois a condição de pagamento do pedido.');
      setActiveTab("pagamento");
      return;
    }

    if (tipoDocumento === 'pedido' && pendenciaFob) {
      setConferiuTransporte(true);
      toast.error(pendenciaFob.mensagem);
      setActiveTab("frete");
      return;
    }

    if (!(await conferirCadastro(selectedCliente, selectedEmpresa))) return;

    const idParaSalvar = orcamentoId || pedidoParaRetentarRef.current;
    setLoading(true);
    try {
      // Buscar empresa selecionada para obter dados do cliente
      const idsProdutos = Array.from(cartItems.keys());
      const elegiveis = await supabase.from('produtos').select('id,ativo,comercializavel').eq('estabelecimento_id', estabelecimentoId).in('id', idsProdutos);
      if (elegiveis.error || elegiveis.data?.length !== idsProdutos.length || elegiveis.data.some(p => !podeComercializar(p))) {
        toast.error('O carrinho contém produto não disponível para comercialização'); return;
      }
      const { data: empresaData, error: erroEmpresa } = await supabase
        .from('empresas')
        .select('*')
        .eq('id', selectedEmpresa)
        .single();
      if (erroEmpresa) throw erroEmpresa;
      if (tipoDocumento === 'pedido' && faltaOrdemCompra(!!empresaData?.exige_ordem_compra, ordemCompra)) {
        toast.error('Informe o número da ordem de compra do cliente antes de aprovar ou liberar o pedido.');
        setActiveTab('pagamento');
        return;
      }

      // Buscar regras ativas de automação
      const { data: regras } = await supabase
        .from('automacoes_vendas')
        .select('*')
        .eq('estabelecimento_id', estabelecimentoId)
        .eq('ativo', true)
        .order('prioridade', { ascending: false });

      // Buscar configuração de automação
      const { data: estabelecimentoConfig } = await supabase
        .from('estabelecimentos')
        .select('automacao_vendas_config')
        .eq('id', estabelecimentoId)
        .single();

      // Calcular valor total inicial
      const valorInicial = getTotal();

      // Aplicar regras de automação
      let valorFinal = valorInicial;
      let descontosAplicados: any[] = [];
      let regrasAplicadas: string[] = [];

      if (regras && regras.length > 0) {
        const customFields = empresaData?.custom_fields as any;
        const mesAniversario = customFields?.mes_aniversario;

        const resultado = await aplicarRegrasAutomacao(
          {
            valor_total: valorInicial,
            quantidade_produtos: cartItems.size,
            data_compra: new Date(),
            cliente: {
              id: empresaData?.id || '',
              mes_aniversario: mesAniversario
            },
            empresa_id: selectedEmpresa,
            vendedor_id: undefined // Pode ser adicionado futuramente
          },
          regras as any[],
          (estabelecimentoConfig?.automacao_vendas_config || { nao_acumular_descontos: false }) as { nao_acumular_descontos?: boolean }
        );

        valorFinal = resultado.valorFinal;
        descontosAplicados = resultado.descontos;
        regrasAplicadas = resultado.regrasAplicadas;

        if (regrasAplicadas.length > 0) {
          toast.success(`${regrasAplicadas.length} regra(s) de automação aplicada(s)!`);
          console.log('Detalhes das regras:', resultado.detalhes);
        }
      }

      // Gerar token de compartilhamento no cliente para evitar dependência de funções no banco
      let sugestaoTransporte: SugestaoVeiculoPedido | null = null;
      try {
        sugestaoTransporte = await calcularVeiculoPadraoPedido(
          estabelecimentoId,
          Array.from(cartItems.values()).map(item => ({ produtoId: item.produto.id, quantidade: item.quantity, sentidoCarga: item.sentidoCarga })),
          veiculoCargaPreferidoId,
        );
      } catch {
        toast.warning("O pedido será salvo sem sugestão de veículo; não foi possível concluir a análise da carga.");
      }
      const token = crypto.randomUUID().replace(/-/g, '');
      const cabecalho = {
        cliente_id: selectedCliente || null,
        valor_total: valorFinal,
        valor_desconto: valorInicial - valorFinal,
        veiculo_carga_sugestao: sugestaoTransporte ? { ...sugestaoTransporte } : null,
        tipo_frete: tipoFrete,
        frete_cobrado: tipoFrete === 'cif' ? freteCobrado : 0,
        transportadora_id: tipoFrete === 'fob' ? transporteFob.transportadoraId || null : null,
        placa_veiculo: tipoFrete === 'fob' && placaValida(transporteFob.placa) ? transporteFob.placa : null,
        uf_veiculo: tipoFrete === 'fob' && placaValida(transporteFob.placa) ? transporteFob.uf || null : null,
        especie_volumes: tipoFrete === 'fob' ? transporteFob.especie || null : null,
        frete_terceiros: tipoFrete ? (freteTerceiros as any) : null,
        recebimento_palete: recebimentoPalete,
        ordem_compra_cliente: ordemCompra.trim() || null,
        data_entrega_cliente: dataEntrega || null,
        condicao_pagamento_id: condicaoPagamentoId || null,
        tipo_pagamento_id: tipoPagamentoId || null,
        ajuste_condicao_percentual: ajusteCondicao,
      };
      let orcamento: any;
      if (idParaSalvar) {
        // Documento já salvo: volta a orçamento enquanto os itens são trocados, para a conferência valer de novo
        if (tipoDoDocumento(etapaSalva) === 'pedido') {
          const reabrir = await supabase.from('orcamentos').update({ etapa: 'orcamento' }).eq('id', idParaSalvar);
          if (reabrir.error) throw reabrir.error;
        }
        const atualizado = await supabase.from('orcamentos').update(cabecalho as any).eq('id', idParaSalvar).select().single();
        if (atualizado.error) throw atualizado.error;
        orcamento = atualizado.data;
        const limpar = await supabase.from('orcamento_itens').delete().eq('orcamento_id', idParaSalvar);
        if (limpar.error) throw limpar.error;
      } else {
        // Criar orçamento já com o token e valor final após regras; vira pedido só depois de gravar os itens
        const criado = await supabase
          .from('orcamentos')
          .insert({
            estabelecimento_id: estabelecimentoId,
            empresa_id: selectedEmpresa,
            etapa: 'orcamento',
            status: 'em_aberto',
            token_compartilhamento: token,
            ...cabecalho,
          } as any)
          .select()
          .single();
        if (criado.error) throw criado.error;
        orcamento = criado.data;
      }

      // Adicionar itens
      const items = Array.from(cartItems.values()).map(item => ({
        orcamento_id: orcamento.id,
        produto_id: item.produto.id,
        quantidade: item.quantity,
        preco_unitario: item.preco,
        preco_original: (item.precoTabela ?? 0) > 0 ? item.precoTabela : item.preco,
        desconto: descontoPercentual(item.precoTabela ?? 0, item.preco),
        subtotal: item.quantity * item.preco,
        sentido_carga: item.sentidoCarga ?? "livre",
      }));

      const { error: itensError } = await supabase
        .from('orcamento_itens')
        .insert(items);

      if (itensError) throw itensError;

      // Salvar log das regras aplicadas
      if (regrasAplicadas.length > 0 && descontosAplicados.length > 0) {
        const logsToInsert = descontosAplicados.map((desconto, idx) => ({
          automacao_id: regras![idx]?.id,
          orcamento_id: orcamento.id,
          regra_aplicada: desconto.regra,
          valor_desconto: desconto.valor,
          percentual_desconto: desconto.tipo === 'percentual' ? (desconto.valor / valorInicial) * 100 : null
        }));

        await supabase
          .from('automacoes_vendas_log')
          .insert(logsToInsert);
      }

      // Virar pedido: o servidor confere alçada, crédito e títulos; o frete não coberto vai junto
      let etapaFinal: string = 'orcamento';
      if (tipoDocumento === 'pedido') {
        const frete = pendenciaFrete(tipoFrete, etapaCif === "calculado", freteCif.saldo);
        const virou = await supabase.from('orcamentos')
          .update({ etapa: 'pedido', pendencias_aprovacao: frete ? [frete] : [] } as any)
          .eq('id', orcamento.id).select('etapa, pendencias_aprovacao').single();
        if (virou.error) { pedidoParaRetentarRef.current = orcamento.id; throw virou.error; }
        etapaFinal = (virou.data as any).etapa;
        const motivos = lerPendencias((virou.data as any).pendencias_aprovacao);
        if (etapaFinal === 'aguardando_aprovacao') {
          toast.warning('Pedido enviado para aprovação', { description: motivos.map((m) => SINALIZADORES[m.tipo].rotulo).join(' · ') });
        } else toast.success('Pedido registrado com sucesso!');
      } else toast.success(orcamentoId ? 'Orçamento atualizado!' : 'Orçamento criado com sucesso!');

      // Link de compartilhamento a partir do token do documento
      const link = `${window.location.origin}/orcamento/${orcamento.token_compartilhamento || token}`;
      setShareLink(link);

      pedidoParaRetentarRef.current = null;
      setCurrentOrcamentoId(orcamento.id);
      setVeiculoCargaSugestao(sugestaoTransporte);
      if (sugestaoTransporte) toast.success(`Veículo sugerido: ${sugestaoTransporte.placa} · ${sugestaoTransporte.nome}`);
      setEtapaSalva(etapaFinal);
      if (orcamentoId) {
        // Documento já aberto continua na tela com o que foi gravado
        await loadOrcamento(orcamentoId);
      } else {
        // Limpar carrinho
        setCartItems(new Map());
        setSelectedEmpresa("");
        setSelectedCliente("");
        setCondicaoPagamentoId("");
        setTipoPagamentoId("");
        setAjusteCondicao(0);
        setMostrarTodasCondicoes(false);
        setActiveTab("share");
      }
      // Notificar que orçamento foi salvo
      onSave?.();
    } catch (error: any) {
      console.error('Erro ao finalizar orçamento:', error);
      toast.error((error?.message?.includes('administrador ou gestor') || error?.message?.includes('ordem de compra')) ? error.message : 'Erro ao salvar o orçamento');
    } finally {
      setLoading(false);
    }
  };

  const cartArray = Array.from(cartItems.values());
  const cargaDoPedido = useMemo(
    () => (cartItems.size ? resumoCarga(Array.from(cartItems.values()).map(({ produto, quantity, sentidoCarga }) => ({ produto: produto as any, quantidade: quantity, sentidoCarga }))) : null),
    [cartItems],
  );
  const pendenciaFob = pendenciaTransporteFob({ tipoFrete, transportadoraId: transporteFob.transportadoraId, placa: transporteFob.placa, uf: transporteFob.uf });
  const camposTransporteFob = (id: string) => (
    <TransporteFob id={id} estabelecimentoId={estabelecimentoId} dados={transporteFob} aoMudar={mudarTransporteFob}
      pendencia={conferiuTransporte || tipoDocumento === 'pedido' ? pendenciaFob : null} bloqueado={documentoBloqueado} />
  );
  const camposFreteTerceiros = (id: string) => (tipoFrete && cartItems.size > 0 ? (
    <FreteTerceirosOrcamento id={id} tipoFrete={tipoFrete} estabelecimentoId={estabelecimentoId} carga={cargaCotacao}
      origem={{ cep: routeAddresses.origemCep, endereco: routeAddresses.origemEndereco }}
      destino={{ cep: routeAddresses.destinoCep, endereco: routeAddresses.destinoEndereco }}
      custoProprio={etapaPropria === "calculado" ? freteProprio.minimo : null}
      estado={freteTerceiros} aoMudar={mudarFreteTerceiros}
      aoUsarTransportadora={(transportadoraId) => mudarTransporteFob({ transportadoraId })} bloqueado={documentoBloqueado} />
  ) : null);
  const itensCarga3D = useMemo(
    () => cartArray.map(({ produto, quantity, sentidoCarga }) => ({ produtoId: produto.id, nome: produto.nome, quantidade: quantity, sentidoCarga })),
    [cartItems],
  );

  const handleCopyLink = () => {
    if (shareLink) {
      navigator.clipboard.writeText(shareLink);
      toast.success("Link copiado!");
    }
  };

  const handleItemsExtracted = async (items: any[]) => {
    let adicionados = 0;
    items.forEach(item => {
      const produto = produtos.find(p => podeComercializar(p) && p.nome.toLocaleLowerCase('pt-BR') === String(item.material).toLocaleLowerCase('pt-BR'));
      if (!produto) return;
      for (let i = 0; i < item.quantidade; i++) {
        addToCart(produto);
      }
      adicionados++;
    });
    
    if (adicionados) toast.success(`${adicionados} item(ns) adicionado(s)!`);
    if (adicionados < items.length) toast.warning('Itens sem correspondência no catálogo comercializável não foram adicionados');
    setActiveTab("cart");
  };

  /** Lança um item do conjunto no carrinho com a quantidade e o preço mostrados no quadro do conjunto. */
  const lancarItemDoConjunto = (item: { produto_id: string; quantidade: number; preco: number }) => {
    const produto = produtos.find(p => p.id === item.produto_id);
    if (!produto) return false;
    setCartItems(prev => {
      const newCart = new Map(prev);
      const existing = newCart.get(produto.id);
      if (existing) {
        newCart.set(produto.id, { ...existing, produto, quantity: existing.quantity + item.quantidade, preco: item.preco });
      } else {
        newCart.set(produto.id, { ...novoItemCarrinho(produto, item.quantidade), preco: item.preco });
      }
      return newCart;
    });
    return true;
  };

  const handleConjuntoConfirm = async (conjuntoId: string) => {
    try {
      const { data, error } = await supabase
        .from("orcamento_conjuntos_itens")
        .select(`
          *,
          produto:produtos(id, nome, ativo, comercializavel)
        `)
        .eq("conjunto_id", conjuntoId)
        .order("ordem");

      if (error) throw error;

      // Inicializar itens com valores padrão
      // O preço vem sempre da tabela, como no lançamento manual; o vendedor ainda pode alterá-lo.
      const itemsPreenchidos = data?.filter(item => podeComercializar(item.produto)).map(item => {
        const produto = produtos.find(p => p.id === item.produto_id);
        const base = produto ? novoItemCarrinho(produto, 1) : null;
        return {
          ...item,
          quantidade: item.quantidade_padrao || 0,
          preco: base?.preco ?? 0,
          precoTabela: base?.precoTabela,
        };
      }) || [];

      if (itemsPreenchidos.length === 0) {
        toast.error("Este conjunto não possui itens cadastrados.");
        setShowConjuntoDialog(false);
        return;
      }

      setConjuntoSelecionado(conjuntoId);
      setConjuntoItens(itemsPreenchidos);
      setShowConjuntoDialog(false);
      toast.success(`Conjunto carregado com ${itemsPreenchidos.length} itens!`);
      
      // Focar no primeiro input após um pequeno delay para garantir que o componente foi renderizado
      setTimeout(() => {
        primeiroInputRef.current?.focus();
      }, 100);
    } catch (error: any) {
      console.error("Erro ao carregar itens do conjunto:", error);
      toast.error("Erro ao carregar itens do conjunto");
    }
  };

  // Render mobile/tablet layout
  const aoSalvarCadastro = () => {
    setEditarContatoCadastro(null);
    setEditarEmpresaCadastro(null);
    setCriarContatoCadastro(false);
    setCriarEmpresaCadastro(false);
    setCadastroRevisao((v) => v + 1);
    void loadEmpresas();
  };
  const formulariosCadastro = <>
    <ContatoFormSheetEdit open={!!editarContatoCadastro} onOpenChange={(open) => { if (!open) setEditarContatoCadastro(null); }} customerId={editarContatoCadastro || ""} onSuccess={aoSalvarCadastro} />
    <EmpresaFormSheetEdit open={!!editarEmpresaCadastro} onOpenChange={(open) => { if (!open) setEditarEmpresaCadastro(null); }} empresaId={editarEmpresaCadastro || ""} onSuccess={aoSalvarCadastro} />
    <EmpresaFormSheet open={criarEmpresaCadastro} onOpenChange={setCriarEmpresaCadastro} onSuccess={(id) => { aoSalvarCadastro(); setSelectedEmpresa(id); }} />
    <ContatoFormSheet open={criarContatoCadastro} onOpenChange={setCriarContatoCadastro} onSuccess={aoSalvarCadastro} />
  </>;

  const apresentar = (conteudo: React.ReactNode) => permitirTelaCheia
    ? <OrcamentoTelaCheia>{conteudo}</OrcamentoTelaCheia>
    : conteudo;

  if (isCompact) {
    return apresentar(
      <>
        <>{formulariosCadastro}<MobilePOSLayout
          produtos={produtos}
          grupos={grupos}
          empresas={empresas}
          cartItems={cartItems}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedEmpresa={selectedEmpresa}
          setSelectedEmpresa={setSelectedEmpresa}
          clientes={clientes}
          selectedCliente={selectedCliente}
          setSelectedCliente={setSelectedCliente}
          selectedGrupo={selectedGrupo}
          setSelectedGrupo={setSelectedGrupo}
          viewMode={viewMode}
          setViewMode={setViewMode}
          showFilters={showFilters}
          setShowFilters={setShowFilters}
          addToCart={addToCart}
          removeFromCart={removeFromCart}
          updateQuantity={updateQuantity}
          setCartItems={setCartItems}
          getTotal={getTotal}
          valorComRegras={valorComRegras}
          regrasAplicadas={regrasAplicadas}
          selectedProduto={selectedProduto}
          setSelectedProduto={setSelectedProduto}
          handleSaveOrcamento={handleFinalize}
          transporteFob={camposTransporteFob("orcamento-transporte-fob-celular")}
          freteTerceiros={camposFreteTerceiros("orcamento-frete-terceiros-celular")}
          dadosPedido={{
            tipo: tipoDocumento, aoMudarTipo: setTipoDocumento, etapaSalva, ordemCompra, dataEntrega,
            previsaoEntrega,
            recebimentoPalete, exigeOrdemCompra: !!exigenciasEmpresa?.exige_ordem_compra,
            aoMudarRecebimentoPalete: (v) => { setRecebimentoPalete(v); void salvarCampoPedido({ recebimento_palete: v }); },
            aoSalvarOrdemCompra: (v: string) => { setOrdemCompra(v); void salvarCampoPedido({ ordem_compra_cliente: v || null }); },
            aoSalvarDataEntrega: (v: string) => { setDataEntrega(v); void salvarCampoPedido({ data_entrega_cliente: v || null }); },
            pendencias: pendenciasDoDocumento, bloqueado: documentoBloqueado, condicao: dadosCondicao,
          }}
          descontoMaximo={descontoMaximo}
          onPrecoItem={updatePrice}
          loading={loading}
          onClose={onClose}
          showPhotoModal={showPhotoModal}
          setShowPhotoModal={setShowPhotoModal}
          handleItemsExtracted={handleItemsExtracted}
          autoRouteInfo={autoRouteInfo}
          routeLoading={routeLoading}
          freteIdaEVolta={freteIdaEVolta}
          pedagioResult={pedagioResult}
          freteResult={freteResult}
          tipoFrete={tipoFrete}
          onTipoFrete={definirTipoFrete}
          freteCobrado={freteCobrado}
          onSalvarFreteCobrado={salvarFreteCobrado}
          freteSugerido={freteSugerido}
          etapaCif={etapaCif}
          bloqueioFrete={bloqueioCif}
          onCalcularFreteCif={calcularCustoFreteCif}
          calculandoFrete={analisandoCarga || pedagioResult.loading}
          setShowConjuntoDialog={setShowConjuntoDialog}
          gruposQuantities={gruposQuantities}
          setGruposQuantities={setGruposQuantities}
          shareLink={shareLink}
          onCopyLink={handleCopyLink}
          conjuntoSelecionado={conjuntoSelecionado}
          conjuntoItens={conjuntoItens}
          setConjuntoSelecionado={setConjuntoSelecionado}
          setConjuntoItens={setConjuntoItens}
          onAbrirSimulacaoCarga3D={() => setShowCarga3DDialog(true)}
        /></>
        
        {/* Dialogs também para mobile */}
        <SimulacaoCargaOrcamentoDialog
          open={showCarga3DDialog}
          onOpenChange={setShowCarga3DDialog}
          estabelecimentoId={estabelecimentoId}
          itens={itensCarga3D}
          onAjustarQuantidade={updateQuantity}
          veiculoPadraoId={veiculoCargaPreferidoId ?? veiculoCargaSugestao?.veiculoId}
          onSelecionarVeiculo={setVeiculoCargaPreferidoId}
        />
        <ConjuntoSelectorDialog
          open={showConjuntoDialog}
          onClose={() => setShowConjuntoDialog(false)}
          onConfirm={handleConjuntoConfirm}
        />
      </>
    );
  }

  return apresentar(
    <div className="flex flex-col h-full bg-muted dark:bg-background">
      {formulariosCadastro}
      {veiculoCargaSugestao && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 text-xs">
          <Truck className="h-4 w-4 text-primary" />
          <span>Veículo sugerido no pedido:</span>
          <strong>{veiculoCargaSugestao.placa} · {veiculoCargaSugestao.nome}</strong>
          <span className="text-muted-foreground">{veiculoCargaSugestao.volumes} volumes · {Math.round(veiculoCargaSugestao.pesoKg)} kg</span>
        </div>
      )}
      <div className="flex flex-1 overflow-hidden">
        {/* Grade de Produtos - Lado Esquerdo */}
        <div className="flex-1 flex flex-col bg-muted dark:bg-background min-w-0">
        {/* Header de Busca e Filtros - Responsivo */}
        <div className={`${isCompact ? 'p-2' : 'p-4'} border-b border-border bg-card/80 dark:bg-card/80`}>
          {/* Primeira linha: Busca + Botões principais */}
          <div className="flex flex-nowrap items-center gap-1.5">
            {showPanelToggle && onTogglePanel && (
              <Button
                size="icon"
                variant="ghost"
                onClick={onTogglePanel}
                className="h-9 w-9 p-0 rounded-full bg-card/90 dark:bg-card/90 shadow-md hover:bg-card dark:hover:bg-card border border-border/50 flex-shrink-0"
                title="Abrir painel"
              >
                <PanelLeft className="h-4 w-4" />
              </Button>
            )}
            <BotaoTelaCheiaOrcamento className="h-9 w-9 rounded-md" />
            <div className="relative min-w-0 flex-[1_1_160px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, EAN ou código..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 bg-background border-border placeholder:text-muted-foreground h-9 text-sm"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCarga3DDialog(true)}
              className="shrink-0 gap-1 bg-background border-border hover:bg-muted h-9 px-2.5 text-xs"
              title="Simular carga 3D, melhor veículo e sugestões de aproveitamento"
            >
              <Truck className="h-3.5 w-3.5 text-primary" />
              <span>Carga 3D</span>
            </Button>
            
            {/* Botões de ação - compactados em mobile */}
            <div className="flex shrink-0 gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 bg-background border-border hover:bg-muted"
                onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
                title={viewMode === 'grid' ? "Ver em lista" : "Ver em grade"}
                aria-label={viewMode === 'grid' ? "Ver em lista" : "Ver em grade"}
              >
                {viewMode === 'grid' ? <List className="h-3.5 w-3.5" /> : <Grid className="h-3.5 w-3.5" />}
              </Button>
              <Button
                variant="outline"
                size="icon"
                className={cn("relative h-9 w-9 border-border hover:bg-muted",
                  showFilters || filtrosAtivos.length > 0 ? "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15" : "bg-background")}
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
                title={filtrosAtivos.length ? `Filtros (${filtrosAtivos.length} em uso)` : "Filtros"}
                aria-label={filtrosAtivos.length ? `Filtros, ${filtrosAtivos.length} em uso` : "Filtros"}
              >
                <Filter className="h-3.5 w-3.5" />
                {filtrosAtivos.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
                    {filtrosAtivos.length}
                  </span>
                )}
              </Button>
              {conjuntoAberto ? (
                <>
                  <Button
                    size="sm"
                    className="h-9 gap-1.5 px-2.5"
                    onClick={destravarConjunto}
                    title="Destravar: sair do conjunto e voltar para todos os produtos"
                    aria-label="Destravar conjunto de produtos"
                  >
                    <LockOpen className="h-3.5 w-3.5" />
                    <span className="text-xs">Destravar</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 gap-1.5 px-2.5 bg-background border-border hover:bg-muted"
                    onClick={adicionarTodosDoConjunto}
                    title="Adicionar todos os itens do conjunto ao carrinho"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span className="text-xs">Adicionar todos</span>
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 bg-background border-border hover:bg-muted"
                  onClick={() => setShowConjuntoDialog(true)}
                  title="Conjuntos de produtos"
                  aria-label="Conjuntos de produtos"
                >
                  <Package className="h-3.5 w-3.5" />
                </Button>
              )}
              {orcamentoId && (
                <Button 
                  variant="outline" 
                  size="icon"
                  className="h-9 w-9 bg-background border-border hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30"
                  onClick={() => setShowDeleteDialog(true)}
                  title="Excluir orçamento"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
              {onClose && (
                <Button 
                  variant="outline" 
                  size="icon"
                  className="h-9 w-9 bg-background border-border hover:bg-muted"
                  onClick={onClose}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Etiquetas dos filtros em uso, visíveis com o painel fechado */}
          {!showFilters && filtrosAtivos.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="filtros-em-uso">
              {filtrosAtivos.map((f) => (
                <span key={f.chave} className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/30 bg-primary/10 py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-primary">
                  <span className="min-w-0 truncate">{f.rotulo}</span>
                  <button type="button" onClick={f.remover} aria-label={`Remover filtro ${f.rotulo}`} className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full hover:bg-primary/20">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <button type="button" onClick={clearAllFilters} className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">Limpar tudo</button>
            </div>
          )}

          {/* Filtros Avançados */}
          {showFilters && (
            <div className="mt-2 overflow-hidden rounded-lg border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/60 px-3 py-2">
                <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <Filter className="h-3.5 w-3.5 text-primary" />
                  Filtros
                  {filtrosAtivos.length > 0 && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground">{filtrosAtivos.length}</span>}
                </span>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowFilters(false)} aria-label="Fechar filtros" title="Fechar filtros">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="max-h-[45vh] space-y-3 overflow-y-auto p-3">

              {/* Grupo */}
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-muted-foreground">Grupo</span>
                <div role="radiogroup" aria-label="Grupo de produtos" className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {[{ id: "", nome: "Todos" }, ...grupos].map((grupo) => {
                    const ativo = (selectedGrupo || "") === grupo.id || (grupo.id === "" && selectedGrupo === "all");
                    return (
                      <button key={grupo.id || "todos"} type="button" role="radio" aria-checked={ativo} onClick={() => setSelectedGrupo(grupo.id)}
                        className={cn("max-w-full truncate rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                          ativo ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground")}>
                        {grupo.nome}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campos Customizados Dinâmicos */}
              {camposCustomizados.length > 0 && (
                <div className="space-y-2 border-t border-border pt-3">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Características do grupo
                  </span>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-x-3 gap-y-2.5">
                    {camposCustomizados.map(campo => {
                      const opcoes = Array.isArray(campo.opcoes) ? campo.opcoes : [];
                      
                      // Range filter for numeric fields with pesquisa_faixa
                      if (campo.tipo === 'numero' && campo.pesquisa_faixa) {
                        return (
                          <div key={campo.id} className="min-w-0">
                            <label className="mb-1 block truncate text-[11px] font-medium text-foreground">
                              {campo.nome} {campo.unidade && <span className="text-muted-foreground">({campo.unidade})</span>}
                            </label>
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                placeholder="De"
                                value={customFieldFilters.range[campo.campo_key]?.min || ""}
                                onChange={(e) => updateRangeFilter(campo.campo_key, "min", e.target.value)}
                                className="h-8 bg-background text-xs"
                              />
                              <span className="text-xs text-muted-foreground">até</span>
                              <Input
                                type="number"
                                placeholder="Até"
                                value={customFieldFilters.range[campo.campo_key]?.max || ""}
                                onChange={(e) => updateRangeFilter(campo.campo_key, "max", e.target.value)}
                                className="h-8 bg-background text-xs"
                              />
                            </div>
                          </div>
                        );
                      }
                      
                      // Simple number filter
                      if (campo.tipo === 'numero') {
                        return (
                          <div key={campo.id} className="min-w-0">
                            <label className="mb-1 block truncate text-[11px] font-medium text-foreground">
                              {campo.nome} {campo.unidade && <span className="text-muted-foreground">({campo.unidade})</span>}
                            </label>
                            <Input
                              type="number"
                              placeholder={`Filtrar ${campo.nome.toLowerCase()}...`}
                              value={customFieldFilters.number[campo.campo_key] || ""}
                              onChange={(e) => updateCustomFilter('number', campo.campo_key, e.target.value)}
                              className="h-8 bg-background text-xs"
                            />
                          </div>
                        );
                      }
                      
                      // Text filter
                      if (campo.tipo === 'texto') {
                        return (
                          <div key={campo.id} className="min-w-0">
                            <label className="mb-1 block truncate text-[11px] font-medium text-foreground">{campo.nome}</label>
                            <Input
                              type="text"
                              placeholder={`Filtrar ${campo.nome.toLowerCase()}...`}
                              value={customFieldFilters.text[campo.campo_key] || ""}
                              onChange={(e) => updateCustomFilter('text', campo.campo_key, e.target.value)}
                              className="h-8 bg-background text-xs"
                            />
                          </div>
                        );
                      }
                      
                      // Selection filter
                      if (campo.tipo === 'selecao' && opcoes.length > 0) {
                        return (
                          <div key={campo.id} className="min-w-0">
                            <label className="mb-1 block truncate text-[11px] font-medium text-foreground">{campo.nome}</label>
                            <Select 
                              value={customFieldFilters.select[campo.campo_key] || "all"} 
                              onValueChange={(val) => updateCustomFilter('select', campo.campo_key, val === "all" ? "" : val)}
                            >
                              <SelectTrigger className="h-8 bg-background text-xs">
                                <SelectValue placeholder={`Selecione ${campo.nome.toLowerCase()}`} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">Todos</SelectItem>
                                {opcoes.map((opcao: string, idx: number) => (
                                  <SelectItem key={idx} value={opcao}>{opcao}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      }
                      
                      // Checkbox filter
                      if (campo.tipo === 'checkbox') {
                        return (
                          <div key={campo.id} className="min-w-0">
                            <label className="mb-1 block truncate text-[11px] font-medium text-foreground">{campo.nome}</label>
                            <Select 
                              value={customFieldFilters.checkbox[campo.campo_key] === null ? "all" : customFieldFilters.checkbox[campo.campo_key] ? "true" : "false"} 
                              onValueChange={(val) => updateCustomFilter('checkbox', campo.campo_key, val === "all" ? null : val === "true")}
                            >
                              <SelectTrigger className="h-8 bg-background text-xs">
                                <SelectValue placeholder="Selecione" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">Todos</SelectItem>
                                <SelectItem value="true">Sim</SelectItem>
                                <SelectItem value="false">Não</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      }
                      
                      return null;
                    })}
                  </div>
                </div>
              )}
              
              </div>
              {/* Rodapé: resultado, limpar e concluir */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-3 py-2">
                <span className="text-[11px] text-muted-foreground" aria-live="polite">
                  {filteredProdutos.length} {filteredProdutos.length === 1 ? "produto encontrado" : "produtos encontrados"}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={clearAllFilters} disabled={!hasActiveFilters} className="h-7 px-2 text-xs">
                    Limpar filtros
                  </Button>
                  <Button variant="default" size="sm" onClick={() => setShowFilters(false)} className="h-7 px-3 text-xs">
                    <Check className="mr-1 h-3.5 w-3.5" />
                    OK
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Grade/Lista de Produtos; com um conjunto aberto, a mesma lista mostra só os itens dele */}
        {(
        <ScrollArea className="flex-1 p-4">
          {conjuntoAberto ? (
            <div className="space-y-2.5">
              {conjuntoItens.map((item) => {
                const produto = produtos.find(p => p.id === item.produto_id);
                if (!produto) {
                  return (
                    <div key={item.id} className="flex items-center gap-3 rounded-2xl border border-dashed border-border p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{item.produto?.nome ?? "Produto"}</p>
                        <p className="text-xs text-muted-foreground">Não pode entrar no orçamento: falta cubagem ou peso no cadastro do produto.</p>
                      </div>
                    </div>
                  );
                }
                const cartItem = cartItems.get(produto.id);
                const preco = cartItem?.preco ?? item.preco;
                return (
                  <ProdutoListaRow
                    key={item.id}
                    produto={produto}
                    quantity={item.quantidade}
                    inCart={cartItem !== undefined}
                    cartQty={cartItem?.quantity}
                    precoUnitario={preco}
                    onAdicionar={() => {
                      if (item.quantidade > 0 && lancarItemDoConjunto({ ...item, preco })) {
                        toast.success(`${produto.nome} adicionado ao carrinho`);
                      }
                    }}
                    onAlterarQuantidade={(novaQuantidade) =>
                      setConjuntoItens(conjuntoItens.map(i => (i.id === item.id ? { ...i, quantidade: novaQuantidade } : i)))}
                    onAbrirDetalhes={() => {
                      setShowRegrasInDetails(false);
                      setShowFreteInDetails(false);
                      setSelectedProduto(produto);
                      setActiveTab("details");
                    }}
                  />
                );
              })}
            </div>
          ) : viewMode === 'grid' ? (
            <div className={`grid gap-4 ${isCompact ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}`}>
              {filteredProdutos.map((produto) => {
                const quantity = gruposQuantities.get(produto.id) || 1;
                const cartItem = cartItems.get(produto.id);
                const inCart = cartItem !== undefined;
                return (
                  <ProdutoGridCard
                    key={produto.id}
                    produto={produto}
                    quantity={quantity}
                    inCart={inCart}
                    cartQty={cartItem?.quantity}
                    precoUnitario={cartItem?.preco ?? precoInicialDoItem(precoTabelaDe(produto))}
                    onAdicionar={() => {
                      for (let i = 0; i < quantity; i++) {
                        addToCart(produto);
                      }
                      setGruposQuantities(prev => {
                        const next = new Map(prev);
                        next.set(produto.id, 1);
                        return next;
                      });
                    }}
                    onAlterarQuantidade={(novaQuantidade) => {
                      setGruposQuantities(prev => {
                        const next = new Map(prev);
                        next.set(produto.id, novaQuantidade);
                        return next;
                      });
                    }}
                    onAbrirDetalhes={() => {
                      setShowRegrasInDetails(false);
                      setShowFreteInDetails(false);
                      setSelectedProduto(produto);
                      setActiveTab("details");
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredProdutos.map((produto) => {
                const quantity = gruposQuantities.get(produto.id) || 1;
                const cartItem = cartItems.get(produto.id);
                return (
                  <ProdutoListaRow
                    key={produto.id}
                    produto={produto}
                    quantity={quantity}
                    inCart={cartItem !== undefined}
                    cartQty={cartItem?.quantity}
                    precoUnitario={cartItem?.preco ?? precoInicialDoItem(precoTabelaDe(produto))}
                    onAdicionar={() => {
                      for (let i = 0; i < quantity; i++) {
                        addToCart(produto);
                      }
                      setGruposQuantities(prev => {
                        const next = new Map(prev);
                        next.set(produto.id, 1);
                        return next;
                      });
                    }}
                    onAlterarQuantidade={(novaQuantidade) => {
                      setGruposQuantities(prev => {
                        const next = new Map(prev);
                        next.set(produto.id, novaQuantidade);
                        return next;
                      });
                    }}
                    onAbrirDetalhes={() => {
                      setShowRegrasInDetails(false);
                      setShowFreteInDetails(false);
                      setSelectedProduto(produto);
                      setActiveTab("details");
                    }}
                  />
                );
              })}
            </div>
          )}

          {!conjuntoAberto && filteredProdutos.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <Search className="w-16 h-16 mb-4 opacity-20" />
              <p className="text-sm">Nenhum produto encontrado</p>
            </div>
          )}
        </ScrollArea>
        )}
        </div>

      {/* Painel Lateral - Lado Direito */}
      <div className="w-[300px] bg-card border-l border-border flex flex-col overflow-hidden">

        {/* Header com Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
          <div className="border-b border-border flex items-center justify-between px-2 py-1">
            <TabsList className="bg-transparent h-10 rounded-none flex-1">
              <TabsTrigger value="details" className="data-[state=active]:bg-muted flex-1 px-1.5" title="Detalhes" aria-label="Detalhes">
                <Tag className="w-4 h-4" />
              </TabsTrigger>
              {regrasAplicadas.length > 0 && (
                <TabsTrigger value="regras" className="data-[state=active]:bg-muted flex-1 px-1.5" title={`Regras: ${regrasAplicadas.length} aplicada(s)`} aria-label="Regras aplicadas">
                  <ListChecks className="w-4 h-4 text-orange-600" />
                </TabsTrigger>
              )}
              <TabsTrigger value="frete" className="data-[state=active]:bg-muted flex-1 px-1.5" title="Frete" aria-label="Frete">
                <Truck className="w-4 h-4" />
              </TabsTrigger>
              <TabsTrigger value="pagamento" className="data-[state=active]:bg-muted flex-1 px-1.5" title="Pagamento e tipo (orçamento ou pedido)" aria-label="Pagamento e tipo do documento">
                <CreditCard className="w-4 h-4" />
              </TabsTrigger>
              <TabsTrigger value="cart" className="data-[state=active]:bg-muted flex-1 px-1.5" title="Carrinho" aria-label="Carrinho">
                <ShoppingCart className="w-4 h-4" />
              </TabsTrigger>
            </TabsList>
            {onToggleClientDetails && (
              <Button
                size="sm"
                variant="ghost"
                data-toggle-detalhes-cliente
                onClick={onToggleClientDetails}
                className="h-8 w-8 p-0 ml-1"
                title={showClientDetails ? "Reduzir cadastro e vínculos" : "Ampliar cadastro e vínculos"}
                aria-label={showClientDetails ? "Reduzir cadastro e vínculos" : "Ampliar cadastro e vínculos"}
              >
                <UserRound className={cn("h-5 w-5", showClientDetails ? "text-orange-600" : "text-orange-600/70")} />
              </Button>
            )}
          </div>

          {/* Conteúdo das Tabs */}
          <TabsContent value="pagamento" className="flex-1 min-h-0 m-0 overflow-y-auto data-[state=inactive]:hidden">
            <div className="p-2">
              <DadosPedidoOrcamento
                id="orcamento-dados-pedido"
                amplo
                tipo={tipoDocumento}
                aoMudarTipo={setTipoDocumento}
                etapaSalva={etapaSalva}
                recebimentoPalete={recebimentoPalete}
                exigeOrdemCompra={!!exigenciasEmpresa?.exige_ordem_compra}
                aoMudarRecebimentoPalete={v => { setRecebimentoPalete(v); void salvarCampoPedido({ recebimento_palete: v }); }}
                ordemCompra={ordemCompra}
                aoSalvarOrdemCompra={(v) => { setOrdemCompra(v); void salvarCampoPedido({ ordem_compra_cliente: v || null }); }}
                dataEntrega={dataEntrega}
                aoSalvarDataEntrega={(v) => { setDataEntrega(v); void salvarCampoPedido({ data_entrega_cliente: v || null }); }}
                previsaoEntrega={previsaoEntrega}
                pendencias={pendenciasDoDocumento}
                bloqueado={documentoBloqueado}
                condicao={dadosCondicao}
              />
            </div>
          </TabsContent>

          <TabsContent value="cart" className="flex-1 m-0">
            <div className="px-2 py-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full mb-2"
                onClick={() => {
                  setTempCartItems(new Map(cartItems));
                  setShowCartDialog(true);
                }}
                disabled={cartArray.length === 0}
              >
                <Maximize2 className="w-4 h-4 mr-2" />
                Conferir Itens
              </Button>
            </div>
            <ScrollArea className="h-[calc(100vh-480px)] min-h-[140px] p-2">
              {cartArray.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <ShoppingCart className="w-10 h-10 mb-2 opacity-20" />
                  <p className="text-xs">Carrinho vazio</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {cartArray.map(({ produto, quantity, preco, precoTabela, sentidoCarga }) => (
                    <div key={produto.id} className="bg-muted/50 rounded p-2 border border-border/50">
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-10 h-10 bg-muted rounded flex items-center justify-center flex-shrink-0 cursor-pointer hover:ring-2 hover:ring-primary/50 transition-all"
                          onClick={() => {
                            setShowRegrasInDetails(false);
                            setShowFreteInDetails(false);
                            setSelectedProduto(produto);
                            setActiveTab("details");
                          }}
                          title="Ver detalhes do produto"
                        >
                          {produto.foto_url ? (
                            <img src={produto.foto_url} alt="" className="w-full h-full object-cover rounded" />
                          ) : (
                            <span className="text-muted-foreground text-xs">{produto.nome[0]}</span>
                          )}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <p className="text-foreground text-xs font-medium truncate">{produto.nome}</p>
                          <CampoPrecoItem
                            nomeProduto={produto.nome}
                            precoTabela={precoTabela ?? 0}
                            preco={preco}
                            descontoMaximo={descontoMaximo}
                            desabilitado={documentoBloqueado}
                            aoMudar={(novo) => updatePrice(produto.id, novo)}
                          />
                        </div>

                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-muted-foreground hover:text-primary hover:bg-primary/10"
                          onClick={() => {
                            setShowRegrasInDetails(false);
                            setShowFreteInDetails(false);
                            setSelectedProduto(produto);
                            setActiveTab("details");
                          }}
                          title="Ver detalhes"
                        >
                          <Eye className="w-3 h-3" />
                        </Button>

                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => removeFromCart(produto.id)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                      
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-6 w-6 bg-background border-border hover:bg-muted"
                            onClick={() => updateQuantity(produto.id, -1)}
                          >
                            <Minus className="w-3 h-3" />
                          </Button>
                          <Input
                            type="number"
                            min="1"
                            value={quantity}
                            onChange={(e) => {
                              const newQty = parseInt(e.target.value) || 1;
                              setCartItems(prev => {
                                const newCart = new Map(prev);
                                const item = newCart.get(produto.id);
                                if (item) {
                                  newCart.set(produto.id, { ...item, quantity: newQty });
                                }
                                return newCart;
                              });
                            }}
                            className="w-20 h-6 text-center text-xs p-1 bg-background border-border"
                          />
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-6 w-6 bg-background border-border hover:bg-muted"
                            onClick={() => updateQuantity(produto.id, 1)}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                        <span className="text-foreground text-xs font-bold">
                          {new Intl.NumberFormat('pt-BR', {
                            style: 'currency',
                            currency: 'BRL'
                          }).format(quantity * preco)}
                        </span>
                      </div>
                      <SentidoCargaItem produto={produto} value={sentidoCarga} onChange={sentido => {
                        setCartItems(prev => {
                          const proximo = new Map(prev);
                          const item = proximo.get(produto.id);
                          if (item) proximo.set(produto.id, { ...item, sentidoCarga: sentido });
                          return proximo;
                        });
                        setVeiculoCargaSugestao(null);
                      }} />
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="details" className="flex-1 min-h-0 m-0 flex flex-col overflow-hidden data-[state=inactive]:hidden">
            <div className="rolagem-fina flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2">
              {/* Navegação rápida quando há conteúdo selecionado */}
              {(showRegrasInDetails || selectedProduto) && (
                <div className="flex gap-1 mb-2 p-1 bg-muted/30 rounded-lg">
                  <Button
                    variant={showRegrasInDetails ? "default" : "ghost"}
                    size="sm"
                    className="h-6 text-[10px] px-2 flex-1"
                    onClick={() => {
                      if (regrasAplicadas.length > 0) setActiveTab("regras");
                    }}
                    disabled={regrasAplicadas.length === 0}
                  >
                    <Tag className="w-3 h-3 mr-1" />
                    Regras {regrasAplicadas.length > 0 && `(${regrasAplicadas.length})`}
                  </Button>
                  <Button
                    variant={selectedProduto ? "default" : "ghost"}
                    size="sm"
                    className="h-6 text-[10px] px-2 flex-1"
                    onClick={() => {
                      // Mantém o produto selecionado ou não faz nada
                    }}
                    disabled={!selectedProduto}
                  >
                    <Package className="w-3 h-3 mr-1" />
                    Produto
                  </Button>
                </div>
              )}

              {selectedProduto ? (
                <div className="space-y-2">
                  {/* Imagem do Produto */}
                  {selectedProduto.foto_url && (
                    <div className="aspect-square bg-muted rounded overflow-hidden border border-border">
                      <img 
                        src={selectedProduto.foto_url} 
                        alt={selectedProduto.nome}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  
                  {/* Nome */}
                  <div className="bg-muted/50 rounded p-2.5 border border-border/50">
                    <h4 className="text-xs font-medium text-muted-foreground mb-1">Nome</h4>
                    <p className="text-sm text-foreground font-semibold">{selectedProduto.nome}</p>
                  </div>
                  
                  {/* Categoria e Grupo */}
                  {(selectedProduto.categoria || selectedProduto.grupo) && (
                    <div className="bg-muted/50 rounded p-2.5 border border-border/50">
                      <h4 className="text-xs font-medium text-muted-foreground mb-2">Classificação</h4>
                      <div className="space-y-1.5 text-xs">
                        {selectedProduto.categoria && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Categoria:</span>
                            <span className="text-foreground font-medium">{selectedProduto.categoria.nome}</span>
                          </div>
                        )}
                        {selectedProduto.grupo && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Grupo:</span>
                            <span className="text-foreground font-medium">{selectedProduto.grupo.nome}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  
                  {/* Dimensões */}
                  {(selectedProduto.largura || selectedProduto.comprimento || selectedProduto.gramatura || selectedProduto.peso_unitario) && (
                    <div className="bg-muted/50 rounded p-2.5 border border-border/50">
                      <h4 className="text-xs font-medium text-muted-foreground mb-2">Especificações</h4>
                      <div className="space-y-1.5 text-xs">
                        {selectedProduto.largura && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Largura:</span>
                            <span className="text-foreground font-medium">{selectedProduto.largura} cm</span>
                          </div>
                        )}
                        {selectedProduto.comprimento && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Comprimento:</span>
                            <span className="text-foreground font-medium">{selectedProduto.comprimento} cm</span>
                          </div>
                        )}
                        {selectedProduto.gramatura && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Gramatura:</span>
                            <span className="text-foreground font-medium">{selectedProduto.gramatura} g/m²</span>
                          </div>
                        )}
                        {selectedProduto.peso_unitario && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Peso:</span>
                            <span className="text-foreground font-medium">{selectedProduto.peso_unitario} kg</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  
                  {/* Status */}
                  <div className="bg-muted/50 rounded p-2.5 border border-border/50">
                    <h4 className="text-xs font-medium text-muted-foreground mb-1">Status</h4>
                    <Badge variant={selectedProduto.ativo ? "default" : "secondary"}>
                      {selectedProduto.ativo ? "Ativo" : "Inativo"}
                    </Badge>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="bg-muted/50 rounded p-2.5 border border-border/50">
                    <h4 className="text-xs font-medium text-foreground mb-2">Status</h4>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-primary rounded-full"></div>
                        <span className="text-xs text-foreground">Em Orçamento</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground ml-4">
                        Aguardando finalização
                      </p>
                    </div>
                  </div>

                  <div className="bg-muted/50 rounded p-2.5 border border-border/50">
                    <h4 className="text-xs font-medium text-foreground mb-2">Informações</h4>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground text-[10px]">Produtos:</span>
                        <span className="text-foreground">{cartArray.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground text-[10px]">Qtd. Total:</span>
                        <span className="text-foreground">{cartArray.reduce((sum, item) => sum + item.quantity, 0)}</span>
                      </div>
                      {selectedEmpresa && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground text-[10px]">Empresa:</span>
                          <span className="text-foreground text-[10px] truncate max-w-[140px]">
                            {empresas.find(e => e.id === selectedEmpresa)?.nome_fantasia}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                    <Eye className="w-12 h-12 mb-3 opacity-20" />
                    <p className="text-xs text-center">Clique no ícone de olho em um produto</p>
                    <p className="text-xs text-center mt-1">para ver seus detalhes aqui</p>
                  </div>
                </div>
              )}
            </div>
          </TabsContent>

          {/* Aba Regras aplicadas */}
          <TabsContent value="regras" className="flex-1 min-h-0 m-0 flex flex-col overflow-hidden data-[state=inactive]:hidden">
            <div className="rolagem-fina flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2" data-testid="aba-regras-aplicadas">
                <div className="space-y-2">
                  {/* Header das Regras */}
                  <div className="bg-orange-50 dark:bg-orange-950/30 rounded p-2.5 border border-orange-200 dark:border-orange-800">
                    <h4 className="text-xs font-medium text-orange-700 dark:text-orange-300 mb-1 flex items-center gap-2">
                      <Tag className="w-3.5 h-3.5" />
                      Regras Aplicadas ({regrasAplicadas.length})
                    </h4>
                    <p className="text-[10px] text-orange-600 dark:text-orange-400">
                      Economia total: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(getTotal() - valorComRegras)}
                    </p>
                  </div>
                  
                  {/* Lista de Regras - Expandível */}
                  {regrasAplicadas.map((regra, index) => (
                    <div 
                      key={index} 
                      className="bg-muted/50 rounded border border-border/50 overflow-hidden cursor-pointer transition-colors hover:bg-muted/70"
                      onClick={() => setExpandedRegraIndex(expandedRegraIndex === index ? null : index)}
                    >
                      <div className="p-2.5 flex items-start gap-2">
                        <div className="p-1 rounded-full bg-orange-500/10 mt-0.5">
                          <Check className="w-3 h-3 text-orange-600" />
                        </div>
                        <div className="flex-1">
                          <p className="text-xs text-foreground font-medium">{regra.nome}</p>
                          {expandedRegraIndex === index && (
                            <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
                              <p className="text-xs text-muted-foreground">{regra.detalhes}</p>
                              {regra.desconto !== undefined && regra.desconto > 0 && (
                                <p className="text-xs text-orange-600 dark:text-orange-400">
                                  Desconto: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(regra.desconto)}
                                  {regra.percentual ? ` (${regra.percentual}%)` : ''}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                        <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${expandedRegraIndex === index ? 'rotate-90' : ''}`} />
                      </div>
                    </div>
                  ))}
                </div>
            </div>
          </TabsContent>

          {/* Aba Frete */}
          <TabsContent value="frete" className="flex-1 min-h-0 m-0 flex flex-col overflow-hidden data-[state=inactive]:hidden">
            <div className="rolagem-fina flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2">
              {showFreteDetailedInTab && freteResult ? (
                <div className="space-y-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs mb-2 -ml-1"
                    onClick={() => setShowFreteDetailedInTab(false)}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    Voltar
                  </Button>
                  <FreteDetailsPanel freteResult={freteResult} />
                </div>
              ) : selectedEmpresa ? (
                <div className="space-y-3">
                  <PainelFreteOrcamento
                    tipoFrete={tipoFrete}
                    aoEscolherTipo={definirTipoFrete}
                    temItens={cartItems.size > 0}
                    idaEVolta={freteIdaEVolta}
                    aoMudarIdaEVolta={setFreteIdaEVolta}
                    ajudantes={numAjudantes}
                    aoMudarAjudantes={setNumAjudantes}
                    rotaCarregando={routeAddresses.loading || routeLoading}
                    rota={autoRouteInfo}
                    veiculo={analiseEixos?.analise ? { ...analiseEixos.analise, combustivel: rotuloCombustivel(analiseEixos.analise.combustivel, combustiveisCadastro).toLowerCase() } : null}
                    motivoSemVeiculo={analiseEixos && !analiseEixos.analise ? analiseEixos.motivo : null}
                    pedagio={{ calculado: pedagioCalculado, total: pedagioResult.total, erro: pedagioResult.calculated ? pedagioResult.error ?? null : null, semEixos: pedagioResult.eixosAplicados === null && !pedagioResult.valorFixo, valorFixo: pedagioResult.valorFixo === true }}
                    custoVeiculo={custoVeiculo}
                    temCustoCadastrado={!!veiculoConfig}
                    avisoCusto={custoFreteEixos && !custoFreteEixos.corresponde
                      ? `Custo calculado com o cadastro de ${custoFreteEixos.rotulo.split('|')[1]}, pois não há custo para ${custoFreteEixos.rotulo.split('|')[0]}.`
                      : null}
                    freteNoPreco={freteNoPreco.valor}
                    freteCobrado={freteCobrado}
                    aoSalvarFreteCobrado={salvarFreteCobrado}
                    freteSugerido={freteSugerido}
                    custoTotal={freteCif.minimo}
                    falta={freteCif.falta}
                    cobre={freteCif.cobre}
                    etapaCif={etapaCif}
                    calculando={analisandoCarga || pedagioResult.loading}
                    aoCalcular={etapaPropria === "calcular" ? calcularCustoFreteCif : recalcularCustoFrete}
                    aoVerPedagio={() => {
                      setPedagioDialogDefaultTab("map");
                      setShowPedagioDetailsDialog(true);
                    }}
                    carga={cargaDoPedido}
                    transporteFob={camposTransporteFob("orcamento-transporte-fob")}
                    freteTerceiros={camposFreteTerceiros("orcamento-frete-terceiros")}
                    terceiroEmUso={terceiroCif ? terceiroCif.nome : null}
                    custoProprio={freteProprio.minimo}
                  />

                  {/* Custo do Frete */}
                  {freteResult && tipoFrete !== "fob" && (
                    <div className="rounded-lg border border-border bg-card p-3">
                      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Custo pela tabela de frete</h4>
                      {eixosMinimos !== null && custoFreteEixos && (
                        <p className={`text-[11px] mb-2 break-words ${custoFreteEixos.corresponde ? 'text-muted-foreground' : 'text-warning'}`}>
                          {custoFreteEixos.corresponde
                            ? `Custo cadastrado para ${custoFreteEixos.rotulo}${pedagioResult.calculated && !pedagioResult.error ? ', com pedágio incluído' : ''}.`
                            : `Não há custo cadastrado para ${custoFreteEixos.rotulo.split('|')[0]}; usando o de ${custoFreteEixos.rotulo.split('|')[1]}.`}
                        </p>
                      )}
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-muted-foreground">Total</span>
                        <span className="text-base font-bold text-foreground">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(freteResult.custoTotal)}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full h-7 text-xs text-primary"
                        onClick={() => setShowFreteDetailedInTab(true)}
                      >
                        Ver composição detalhada
                      </Button>
                    </div>
                  )}

                  {/* Regras Promocionais de Frete (E-commerce) */}
                  {fretePromoRules.hasRules && (
                    <div className="bg-gradient-to-br from-cyan-50 to-teal-50 dark:from-cyan-950/30 dark:to-teal-950/30 rounded-lg p-3 border border-cyan-200/50 dark:border-cyan-800/50">
                      <h4 className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 mb-2 flex items-center gap-2">
                        <Truck className="w-3.5 h-3.5" />
                        Regras Promocionais de Frete
                      </h4>
                      <div className="space-y-2">
                        {fretePromoRules.freteActions.map((action, idx) => {
                          const isActive = fretePromoRules.resultado.ruleId === action.ruleId;
                          return (
                            <div
                              key={idx}
                              className={`rounded-md p-2 text-xs border ${
                                isActive
                                  ? 'bg-cyan-100 dark:bg-cyan-900/40 border-cyan-300 dark:border-cyan-700'
                                  : 'bg-muted/50 border-border/50 opacity-60'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-medium">
                                  {action.type === 'acao_frete_gratis' && '🎉 Frete Grátis'}
                                  {action.type === 'acao_frete_fixo' && `📌 Frete Fixo: R$ ${(action.config.valor || 9.90).toFixed(2)}`}
                                  {action.type === 'acao_desconto_frete' && `💰 ${action.config.percentual || 50}% Desconto no Frete`}
                                </span>
                                {isActive && (
                                  <span className="text-[10px] bg-cyan-600 text-white dark:bg-cyan-700 px-1.5 py-0.5 rounded-full">
                                    Ativa
                                  </span>
                                )}
                              </div>
                              {action.type === 'acao_frete_gratis' && action.config.valorMinimo > 0 && (
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Pedido mínimo: R$ {action.config.valorMinimo.toFixed(2)}
                                  {fretePromoTotal < action.config.valorMinimo && (
                                    <span className="text-destructive ml-1">
                                      (faltam R$ {(action.config.valorMinimo - fretePromoTotal).toFixed(2)})
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                          );
                        })}

                        {fretePromoRules.resultado.tipo !== 'nenhuma' && (
                          <div className="mt-2 pt-2 border-t border-cyan-200/50 dark:border-cyan-700/50">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">Frete com promoção</span>
                              <span className="text-lg font-bold text-cyan-600 dark:text-cyan-400">
                                {fretePromoRules.resultado.tipo === 'gratis'
                                  ? 'GRÁTIS'
                                  : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fretePromoRules.resultado.valor)
                                }
                              </span>
                            </div>
                            <p className="text-[10px] text-cyan-600 dark:text-cyan-400 mt-0.5">
                              {fretePromoRules.resultado.descricao}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
                  <Truck className="w-12 h-12 mb-3 opacity-20" />
                  <p className="text-xs text-center">Selecione uma empresa</p>
                  <p className="text-xs text-center mt-1">para calcular o frete</p>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {/* Empresa e Botões de Ação */}
        <div className="border-t border-border bg-card mt-auto">
          {/* Empresa: sem campo de seleção; vem sempre do contato selecionado e aparece acima do total */}
          {!selectedEmpresa && (
            <p className="p-2 border-b border-border text-[10px] text-muted-foreground" role="status">
              Selecione um contato ou empresa no Atendimento para criar o orçamento.
            </p>
          )}

          {/* Aviso de empresa sem vínculo obrigatório */}
          {selectedEmpresa && empresaSemVinculo && (
            <div className="px-2 py-1.5">
              <div className="p-2 bg-destructive/10 border border-destructive/30 rounded-md">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                  <div className="text-[10px] text-destructive">
                    <p className="font-medium">Vínculo obrigatório</p>
                    <p className="mt-0.5">
                      Esta empresa precisa ter um contato com usuário responsável vinculado antes de criar orçamentos.
                    </p>
                    <p className="mt-1 font-medium">
                      Cadastre primeiro na tela de Atendimento.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Seletor de Contato */}
          {selectedEmpresa && clientes.length > 0 && !empresaSemVinculo && (
            <div className="px-2 py-1.5">
              <label className="text-[10px] font-medium text-muted-foreground mb-1 block">
                Contato · quem está fazendo o pedido <span className="text-destructive">*</span>
              </label>
              <Popover open={openClienteCombobox} onOpenChange={setOpenClienteCombobox}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={openClienteCombobox}
                    aria-required="true"
                    className={`w-full justify-between bg-background hover:bg-muted h-8 text-xs ${selectedCliente ? 'border-border' : 'border-destructive/60'}`}
                  >
                    {selectedCliente
                      ? clientes.find((cliente) => cliente.id === selectedCliente)?.nome
                      : "Escolha um contato da empresa..."}
                    <ChevronsUpDown className="ml-2 h-3 w-3 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0 bg-card border-border z-50">
                  <Command className="bg-card">
                    <CommandInput 
                      placeholder="Buscar contato..." 
                      className="bg-card border-border text-xs h-8"
                    />
                    <CommandList>
                      <CommandEmpty className="text-muted-foreground py-4 text-center text-xs">
                        Nenhum contato encontrado.
                      </CommandEmpty>
                      <CommandGroup>
                        {clientes.map((cliente) => (
                          <CommandItem
                            key={cliente.id}
                            value={`${cliente.nome} ${cliente.email || ''}`}
                            onSelect={() => {
                              setSelectedCliente(cliente.id);
                              setOpenClienteCombobox(false);
                            }}
                            className="hover:bg-muted cursor-pointer"
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                selectedCliente === cliente.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            <div className="flex flex-col">
                              <span>{cliente.nome}</span>
                              {cliente.telefone && (
                                <span className="text-xs text-muted-foreground">{cliente.telefone}</span>
                              )}
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              
              {/* Aviso de cliente de outro usuário */}
              {isClienteDeOutroUsuario && usuarioResponsavel && (
                <div className="mt-2 p-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-md">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                    <div className="text-[10px] text-amber-700 dark:text-amber-300">
                      <p className="font-medium">Contato de outro usuário</p>
                      <p className="mt-0.5">
                        Ao salvar, o orçamento será atribuído a <span className="font-semibold">{usuarioResponsavel.nome}</span>, responsável por este contato.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Botões de Ação */}
          <div className="p-2 grid grid-cols-5 gap-1">
            <Button
              variant="outline"
              size="sm"
              className="h-10 bg-muted/50 border-border/50 hover:bg-muted p-1"
              onClick={() => setShowPhotoModal(true)}
              title="Foto"
            >
              <Camera className="w-4 h-4" />
            </Button>
            <AIOrderAgent
              estabelecimentoId={estabelecimentoId}
              produtos={produtos}
              onItemsConfirmed={(items) => {
                items.forEach(({ produto, quantity }) => {
                  setCartItems(prev => {
                    const newCart = new Map(prev);
                    const existing = newCart.get(produto.id);
                    if (existing) {
                      newCart.set(produto.id, { ...existing, produto, quantity: existing.quantity + quantity, preco: existing.preco });
                    } else {
                      newCart.set(produto.id, novoItemCarrinho(produto, quantity));
                    }
                    return newCart;
                  });
                });
                setActiveTab("cart");
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="h-10 bg-muted/50 border-border/50 hover:bg-muted p-1"
              onClick={() => setShowSuggestionsModal(true)}
              title="Sugestões"
            >
              <Lightbulb className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-10 bg-muted/50 border-border/50 hover:bg-muted p-1"
              onClick={() => setShowShareModal(true)}
              disabled={!shareLink}
              title="Compartilhar"
            >
              <Share2 className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-10 bg-muted/50 border-border/50 hover:bg-muted p-1"
              onClick={() => setActiveTab("details")}
              title="Status"
            >
              <History className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Modal de Foto */}
        {showPhotoModal && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-card rounded-lg p-6 w-[90%] max-w-md max-h-[80vh] overflow-auto border border-border">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-foreground">Extrair Itens por Foto</h3>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setShowPhotoModal(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <ImageItemExtractor onItemsExtracted={(items) => {
                handleItemsExtracted(items);
                setShowPhotoModal(false);
              }} />
            </div>
          </div>
        )}

        {/* Modal de Sugestões */}
        {showSuggestionsModal && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-card rounded-lg p-6 w-[90%] max-w-md border border-border">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-foreground">Sugestões de Produtos</h3>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setShowSuggestionsModal(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <Lightbulb className="w-12 h-12 mb-3 opacity-20" />
                <p className="text-sm text-center">Sugestões de produtos</p>
                <p className="text-xs text-center mt-1">Baseadas no histórico do cliente</p>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Compartilhar */}
        {showShareModal && shareLink && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-card rounded-lg p-6 w-[90%] max-w-md border border-border">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-foreground">Compartilhar Orçamento</h3>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setShowShareModal(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <div className="space-y-4">
                <div className="flex flex-col items-center py-4">
                  <div className="w-16 h-16 bg-primary rounded-full flex items-center justify-center mb-3">
                    <Share2 className="w-8 h-8 text-primary-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground text-center">
                    Link de compartilhamento criado!
                  </p>
                </div>

                <div className="bg-muted rounded-lg p-4 border border-border">
                  <div className="flex gap-2">
                    <Input
                      value={shareLink}
                      readOnly
                      className="bg-background border-border text-sm"
                    />
                    <Button
                      onClick={() => {
                        handleCopyLink();
                        setShowShareModal(false);
                      }}
                      className="bg-primary hover:bg-primary/90"
                    >
                      Copiar
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Barra de Total Inferior - Simplificada */}
      <div className="bg-gradient-to-r from-card via-muted/80 to-card border-t border-border/50 px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 shadow-lg">
        {/* Total */}
        <div className="flex flex-col flex-1 basis-0 min-w-[10rem]">
          {selectedEmpresa && (
            <span className="text-[10px] leading-tight text-muted-foreground/80 truncate max-w-full" data-testid="orcamento-empresa-fixa">
              {empresas.find((empresa) => empresa.id === selectedEmpresa)?.nome_fantasia}
            </span>
          )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="text-muted-foreground text-xs uppercase tracking-wide font-medium">Total do Pedido</div>
          {regrasAplicadas.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground/60 font-medium text-base line-through">
                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(getTotal())}
              </span>
              <span className="text-orange-600 font-bold text-2xl flex items-center gap-1.5">
                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valorComRegras)}
                <span 
                  className="w-6 h-6 rounded-full bg-gradient-to-br from-orange-500 to-orange-600 text-white text-[11px] font-bold flex items-center justify-center cursor-pointer hover:scale-110 transition-transform"
                  onClick={() => setActiveTab("regras")}
                  title={`${regrasAplicadas.length} regra(s) aplicada(s) — clique para ver`}
                >
                  {regrasAplicadas.length}
                </span>
              </span>
            </div>
          ) : (
            <span className="text-foreground font-bold text-2xl">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(getTotal())}
            </span>
          )}
          {tipoFrete === "cif" && (
            <div className="flex flex-col gap-0.5 border-l border-border pl-3 text-[10px] leading-tight whitespace-nowrap">
              <div className="flex items-baseline justify-between gap-3" title="Soma do percentual de frete definido no grupo de cada produto">
                <span className="text-muted-foreground uppercase tracking-wide">Frete no preço</span>
                <span className="text-foreground font-semibold tabular-nums">
                  {moeda(freteNoPreco.valor)} <span className="text-muted-foreground font-normal">({freteNoPreco.percentualDoTotal.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)</span>
                </span>
              </div>
              {freteCobrado > 0 && (
                <div className="flex items-baseline justify-between gap-3" title="Frete digitado pelo vendedor para cobrar do cliente">
                  <span className="text-muted-foreground uppercase tracking-wide">Frete cobrado</span>
                  <span className="text-foreground font-semibold tabular-nums">+ {moeda(freteCobrado)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3" title="Pedágios + custo do veículo pela fórmula do cadastro">
                <span className="text-muted-foreground uppercase tracking-wide">Custo do frete</span>
                <span className="text-foreground font-semibold tabular-nums">{etapaCif === "calculado" ? `− ${moeda(freteCif.minimo)}` : "a calcular"}</span>
              </div>
              {etapaCif === "calculado" && (
                <div className="flex items-baseline justify-between gap-3 border-t border-border pt-0.5" title="Frete no preço mais frete cobrado, menos o custo do frete">
                  <span className="text-muted-foreground uppercase tracking-wide">Diferença</span>
                  <span className={`font-bold tabular-nums ${freteCif.saldo < 0 ? 'text-destructive' : 'text-foreground'}`}>{moeda(freteCif.saldo)}</span>
                </div>
              )}
            </div>
          )}
        </div>
        </div>
        {tipoFrete === null && cartItems.size > 0 && (
          <div className="w-44 shrink-0">
            <SeletorTipoFrete valor={tipoFrete} aoEscolher={definirTipoFrete} compacto />
          </div>
        )}
        {etapaCif !== "calcular" && (
        <Button 
          className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary h-11 px-6 text-sm font-semibold shadow-lg shadow-primary/25 rounded-lg"
          onClick={handleFinalize}
          disabled={loading || cartArray.length === 0 || !selectedEmpresa || !!bloqueioCif || documentoBloqueado}
          title={bloqueioCif ?? undefined}
        >
          {loading ? 'Processando...' : orcamentoId ? 'Salvar alterações' : tipoDocumento === 'pedido' ? 'Finalizar Pedido' : 'Finalizar Orçamento'}
          <span className="ml-2">→</span>
        </Button>
        )}
        {etapaCif === "calcular" && (
          <Button
            className="h-11 px-6 text-sm font-semibold rounded-lg"
            onClick={calcularCustoFreteCif}
            disabled={analisandoCarga || pedagioResult.loading || routeLoading}
          >
            {analisandoCarga || pedagioResult.loading ? (
              <><Loader2 className="w-4 h-4 animate-spin mr-2" />Calculando...</>
            ) : 'Calcular custo do frete'}
          </Button>
        )}
      </div>

      {/* Diálogo de Conjuntos de Itens */}
      <ConjuntoSelectorDialog
        open={showConjuntoDialog}
        onClose={() => setShowConjuntoDialog(false)}
        onConfirm={handleConjuntoConfirm}
      />

      {/* Diálogo de Conferência do Carrinho */}
      <Dialog open={showCartDialog} onOpenChange={(open) => {
        if (!open) {
          // Descartar alterações ao fechar sem salvar
          setTempCartItems(new Map());
          setCartSearchQuery("");
        }
        setShowCartDialog(open);
      }}>
        <DialogContent className="max-w-4xl h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Conferir Itens do Carrinho</DialogTitle>
          </DialogHeader>
          
          {/* Pesquisa e Ordenação */}
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar no carrinho..."
                value={cartSearchQuery}
                onChange={(e) => setCartSearchQuery(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
            <Select value={cartSortBy} onValueChange={(value: any) => setCartSortBy(value)}>
              <SelectTrigger className="w-[180px] h-9">
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nome">Nome</SelectItem>
                <SelectItem value="quantidade">Quantidade</SelectItem>
                <SelectItem value="preco">Preço</SelectItem>
                <SelectItem value="subtotal">Subtotal</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <ScrollArea className="flex-1 -mx-6 px-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[60px]">Foto</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-center w-[120px]">Quantidade</TableHead>
                  <TableHead className="text-right w-[120px]">Preço Unit.</TableHead>
                  <TableHead className="text-right w-[120px]">Subtotal</TableHead>
                  <TableHead className="text-center w-[80px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from(tempCartItems.values())
                  .filter(({ produto }) => 
                    produto.nome.toLowerCase().includes(cartSearchQuery.toLowerCase())
                  )
                  .sort((a, b) => {
                    switch (cartSortBy) {
                      case "nome":
                        return a.produto.nome.localeCompare(b.produto.nome);
                      case "quantidade":
                        return b.quantity - a.quantity;
                      case "preco":
                        return b.preco - a.preco;
                      case "subtotal":
                        return (b.quantity * b.preco) - (a.quantity * a.preco);
                      default:
                        return 0;
                    }
                  })
                  .map(({ produto, quantity, preco }) => (
                  <TableRow key={produto.id}>
                    <TableCell>
                      <div className="w-12 h-12 bg-muted rounded flex items-center justify-center overflow-hidden">
                        {produto.foto_url ? (
                          <img src={produto.foto_url} alt={produto.nome} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-muted-foreground text-lg">{produto.nome[0]}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{produto.nome}</TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="1"
                        value={quantity}
                        onChange={(e) => {
                          const newQty = parseInt(e.target.value) || 1;
                          setTempCartItems(prev => {
                            const newCart = new Map(prev);
                            const item = newCart.get(produto.id);
                            if (item) {
                              newCart.set(produto.id, { ...item, quantity: newQty });
                            }
                            return newCart;
                          });
                        }}
                        className="w-20 text-center"
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={preco}
                        onChange={(e) => {
                          const newPrice = parseFloat(e.target.value) || 0;
                          setTempCartItems(prev => {
                            const newCart = new Map(prev);
                            const item = newCart.get(produto.id);
                            if (item) {
                              newCart.set(produto.id, { ...item, preco: newPrice });
                            }
                            return newCart;
                          });
                        }}
                        className="w-28 text-right"
                      />
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL'
                      }).format(quantity * preco)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          setTempCartItems(prev => {
                            const newCart = new Map(prev);
                            newCart.delete(produto.id);
                            return newCart;
                          });
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {tempCartItems.size === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Carrinho vazio
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </ScrollArea>
          
          {/* Rodapé fixo com totais e botão */}
          <div className="border-t pt-4 flex items-center justify-between bg-background">
            <div className="text-sm text-muted-foreground">
              {Array.from(tempCartItems.values()).filter(({ produto }) => 
                produto.nome.toLowerCase().includes(cartSearchQuery.toLowerCase())
              ).length} item(ns) no carrinho
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-sm text-muted-foreground mb-1">Total</div>
                <div className="text-2xl font-bold text-foreground">
                  {new Intl.NumberFormat('pt-BR', {
                    style: 'currency',
                    currency: 'BRL'
                  }).format(Array.from(tempCartItems.values()).reduce((sum, item) => sum + (item.quantity * item.preco), 0))}
                </div>
              </div>
              <Button 
                onClick={() => {
                  setCartItems(new Map(tempCartItems));
                  setShowCartDialog(false);
                  setCartSearchQuery("");
                  toast.success("Alterações salvas no carrinho!");
                }}
                className="bg-primary hover:bg-primary/90"
                size="lg"
              >
                Salvar Alterações
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Regras Aplicadas */}
      <Dialog open={showRegrasDialog} onOpenChange={setShowRegrasDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tag className="w-5 h-5 text-orange-600" />
              Regras de Automação Aplicadas
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Resumo Financeiro */}
            <Card className="p-4 bg-muted/50 border-border">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Valor Original</p>
                  <p className="text-2xl font-bold text-foreground">
                    {new Intl.NumberFormat('pt-BR', {
                      style: 'currency',
                      currency: 'BRL'
                    }).format(getTotal())}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Valor com Desconto</p>
                  <p className="text-2xl font-bold text-orange-600">
                    {new Intl.NumberFormat('pt-BR', {
                      style: 'currency',
                      currency: 'BRL'
                    }).format(valorComRegras)}
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-muted-foreground">Desconto Total</span>
                  <div className="text-right">
                    <span className="text-lg font-bold text-orange-600">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL'
                      }).format(getTotal() - valorComRegras)}
                    </span>
                    <span className="text-sm text-muted-foreground ml-2">
                      ({((1 - valorComRegras / getTotal()) * 100).toFixed(2)}%)
                    </span>
                  </div>
                </div>
              </div>
            </Card>

            {/* Lista de Regras */}
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">
                Regras Aplicadas ({regrasAplicadas.length})
              </h3>
              <div className="space-y-2">
                {regrasAplicadas.map((regra, index) => (
                  <Card key={index} className="p-3 border-border hover:border-primary/50 transition-colors">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center flex-shrink-0">
                        <Check className="w-4 h-4 text-orange-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground mb-1">{regra.nome}</p>
                        <p className="text-sm text-muted-foreground">{regra.detalhes}</p>
                      </div>
                      <Badge variant="outline" className="bg-orange-500/5 text-orange-600 border-orange-500/20 flex-shrink-0">
                        Ativa
                      </Badge>
                    </div>
                  </Card>
                ))}
                {regrasAplicadas.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    <Tag className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="text-sm">Nenhuma regra foi aplicada a este orçamento</p>
                  </div>
                )}
              </div>
            </div>

            {/* Informações Adicionais */}
            {detalhesRegras && (
              <Card className="p-4 bg-blue-500/5 border-blue-500/20">
                <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-blue-600" />
                  Detalhes Completos
                </h4>
                <p className="text-sm text-muted-foreground whitespace-pre-line">
                  {detalhesRegras}
                </p>
              </Card>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Detalhes do Pedágio */}
      <PedagioDetailsDialog
        open={showPedagioDetailsDialog}
        onClose={() => {
          setShowPedagioDetailsDialog(false);
          setPedagioDialogDefaultTab("map");
        }}
        pedagioData={{
          ida: pedagioResult.ida,
          volta: pedagioResult.volta,
          total: pedagioResult.total,
          distanciaIdaKm: pedagioResult.distanciaIdaKm,
          distanciaVoltaKm: pedagioResult.distanciaVoltaKm,
          distanciaTotalKm: pedagioResult.distanciaTotalKm,
          tempoIdaMin: pedagioResult.tempoIdaMin,
          tempoVoltaMin: pedagioResult.tempoVoltaMin,
          tempoTotalMin: pedagioResult.tempoTotalMin,
          origemCep: pedagioResult.origemCep,
          destinoCep: pedagioResult.destinoCep,
          origemEndereco: pedagioResult.origemEndereco,
          destinoEndereco: pedagioResult.destinoEndereco,
          origemCoords: pedagioResult.origemCoords,
          destinoCoords: pedagioResult.destinoCoords,
          rawResponse: pedagioResult.rawResponse
        }}
        regrasAplicadas={regrasAplicadas}
        defaultTab={pedagioDialogDefaultTab}
      />

      {/* Dialog de confirmação de exclusão */}
      <DeleteConfirmDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onConfirm={handleDeleteOrcamento}
        title="Excluir Orçamento"
        description={`Tem certeza que deseja excluir este orçamento? Todos os itens serão removidos. Esta ação não pode ser desfeita.`}
        isLoading={isDeleting}
      />

      <SimulacaoCargaOrcamentoDialog
        open={showCarga3DDialog}
        onOpenChange={setShowCarga3DDialog}
        estabelecimentoId={estabelecimentoId}
        itens={itensCarga3D}
        onAjustarQuantidade={updateQuantity}
        veiculoPadraoId={veiculoCargaPreferidoId ?? veiculoCargaSugestao?.veiculoId}
        onSelecionarVeiculo={setVeiculoCargaPreferidoId}
      />

    </div>
  );
}

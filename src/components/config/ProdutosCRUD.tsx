import { EstoqueMinimoCampos } from './EstoqueMinimoCampos';
import { useState, useEffect, useMemo } from "react";
import { filtroNcm } from "@/lib/produtos/buscaNcm";
import { normalizarClassificacaoProduto } from "@/lib/produtos/classificacaoProduto";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/lib/toast-config";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Trash2, Pencil, Plus, Image as ImageIcon, Upload, Package, Truck, Barcode, Check, ChevronsUpDown, Search, DollarSign, ArrowUpDown, ArrowUp, ArrowDown, ArrowLeft, Filter, X, Store, Sparkles, Loader2, Camera, Factory, Cog, Copy, ClipboardPaste, Building2, Landmark, Boxes, AlertTriangle, Box } from "lucide-react";
import { Produto, ProdutoCategoria, ProdutoGrupo } from "@/types/orcamento";
import { EmbalagemTab } from "./EmbalagemTab";
import { ProductPhotoTab, type ProductImage } from "./ProductPhotoTab";
import { normalizeImageToSquare } from "@/lib/imageNormalize";
import { DynamicProductFields } from "./DynamicProductFields";
import { cn } from "@/lib/utils";
import { Checkbox } from '@/components/ui/checkbox';
import { ProdutoFornecedoresTab } from './ProdutoFornecedoresTab';
import { ProdutoSaldosUnidadeTab } from './ProdutoSaldosUnidadeTab';
import { ProdutoEstoqueMinimoFilialTab } from './ProdutoEstoqueMinimoFilialTab';
import { maquinasParaFicha, validarUnidadeProducao } from '@/lib/producao/unidadeProducao';
import { ProdutoCubagemTab } from './ProdutoCubagemTab';
import { ProdutoCargaVeiculosPanel } from './ProdutoCargaVeiculosPanel';
import { resumoCubagemProduto, validarCubagemProduto, type DadosCubagemProduto } from '@/lib/cubagem/calculosCubagem';
import { ProdutoProducaoCampos, type MaquinaOpcao } from './ProdutoProducaoTabs';
import { abasProducao } from '@/lib/producao/regrasProduto';
import { FichaProducaoEditor } from './FichaProducaoEditor';
import { fichaVazia, lerFicha, validarFicha, unidadesCadastro, type FichaProducao } from '@/lib/producao/fichaProducao';
import { gerarCopiaDeProduto } from '@/lib/produtos/duplicarProduto';
import { colarDadosProduto } from '@/lib/produtos/colarDadosProduto';
import { CHAVE_MINIMO_VENDA, lerMinimoVenda, minimoVendaValido, salvarMinimoVenda } from '@/lib/produtos/quantidadeMinimaVenda';
import { estadoAposSalvarProduto, type ImagemSalva } from '@/lib/produtos/saidaCadastroProduto';
import { validarMateriaisCadastro } from '@/lib/producao/validarMateriaisCadastro';
import type { Json } from '@/integrations/supabase/types';
import { TIPOS_ITEM_FISCAL } from '@/lib/fiscal/motorFiscal';

interface ProdutosCRUDProps {
  estabelecimentoId: string;
}

interface NcmCodigo {
  id: string;
  codigo: string;
  descricao: string;
}

interface CampoCustomizado {
  id: string;
  nome: string;
  campo_key: string;
  tipo: string;
  opcoes: any;
  obrigatorio: boolean;
  placeholder: string | null;
  unidade: string | null;
  ativo: boolean;
  pesquisa_faixa?: boolean;
}

interface RangeFilter {
  min: string;
  max: string;
}

interface CustomFieldFilters {
  range: Record<string, RangeFilter>;  // For numeric fields with pesquisa_faixa
  text: Record<string, string>;         // For text fields
  select: Record<string, string>;       // For selection fields
  checkbox: Record<string, boolean | null>; // For checkbox fields (null = any)
  number: Record<string, string>;       // For numeric fields without pesquisa_faixa
}

interface FormData {
  materia_prima: boolean;
  peca_manutencao: boolean;
  exige_leitura_separacao: boolean;
  produzido: boolean;
  comercializavel: boolean;
  producao_observacoes: string;
  producao_tempo_minutos: string;
  nome: string;
  codigo: string;
  sku_secundario: string;
  unidade: string;
  largura: string;
  altura: string;
  gramatura: string;
  comprimento: string;
  peso_unitario: string;
  formato_geometrico: string;
  diametro: string;
  tipo_agrupamento: string;
  quantidade_por_agrupamento: string;
  permite_empilhamento_acima: boolean;
  sem_limite_peso_empilhamento: boolean;
  peso_maximo_empilhamento_kg: string;
  permite_girar_qualquer_angulo: boolean;
  numero_folhas: string;
  foto_url: string;
  categoria_id: string;
  grupo_id: string;
  ativo: boolean;
  // Campos de frete
  embalagem_largura: string;
  embalagem_altura: string;
  embalagem_comprimento: string;
  embalagem_peso: string;
  ncm_id: string;
  ncm: string;
  cubagem: string;
  fragil: boolean;
  empilhamento_maximo: string;
  valor_seguro: string;
  observacoes_frete: string;
  peso_frete_tipo: string;
  // Campos de EAN/Embalagem
  ean_13: string;
  ean_14_1: string;
  ean_14_2: string;
  embalagem_img_ean13: string;
  embalagem_img_ean14_1: string;
  embalagem_img_ean14_2: string;
  // Campos customizados
  campos_customizados: Record<string, any>;
  // Campos de preço do produto
  tipo_preco: string;
  preco_minimo: string;
  preco_tabela: string;
  preco_ativo: boolean;
  // Campos para Marketplace
  descricao: string;
  marca: string;
  estoque: string;
  estoque_minimo: string;
  prazo_reposicao_dias: string;
  garantia: string;
  origem: string;
  cest: string;
  ex_tipi: string;
  tipo_item_fiscal: string;
  codigo_beneficio_fiscal: string;
  condicao: string;
  foto_url_2: string;
  foto_url_3: string;
  // Campos extras para Marketplace
  mpn: string;
  gtin: string;
  cor: string;
  tamanho: string;
  material: string;
  genero: string;
  faixa_etaria: string;
  categoria_google: string;
}

const initialFormData: FormData = {
  materia_prima: false,
  peca_manutencao: false,
  exige_leitura_separacao: false,
  produzido: false,
  comercializavel: true,
  producao_observacoes: '',
  producao_tempo_minutos: '',
  nome: "",
  codigo: "",
  sku_secundario: "",
  unidade: "",
  largura: "",
  altura: "",
  gramatura: "",
  comprimento: "",
  peso_unitario: "",
  formato_geometrico: "retangular",
  diametro: "",
  tipo_agrupamento: "individual",
  quantidade_por_agrupamento: "1",
  permite_empilhamento_acima: false,
  sem_limite_peso_empilhamento: true,
  peso_maximo_empilhamento_kg: "",
  permite_girar_qualquer_angulo: false,
  numero_folhas: "",
  foto_url: "",
  categoria_id: "",
  grupo_id: "",
  ativo: true,
  // Campos de frete
  embalagem_largura: "",
  embalagem_altura: "",
  embalagem_comprimento: "",
  embalagem_peso: "",
  ncm_id: "",
  ncm: "",
  cubagem: "",
  fragil: false,
  empilhamento_maximo: "1",
  valor_seguro: "",
  observacoes_frete: "",
  peso_frete_tipo: "fixo",
  // Campos de EAN/Embalagem
  ean_13: "",
  ean_14_1: "",
  ean_14_2: "",
  embalagem_img_ean13: "",
  embalagem_img_ean14_1: "",
  embalagem_img_ean14_2: "",
  // Campos customizados
  campos_customizados: {},
  // Campos de preço do produto
  tipo_preco: "categoria",
  preco_minimo: "",
  preco_tabela: "",
  preco_ativo: true,
  // Campos para Marketplace
  descricao: "",
  marca: "",
  estoque: "0",
  estoque_minimo: "0",
  prazo_reposicao_dias: "15",
  garantia: "",
  origem: "nacional",
  cest: "",
  ex_tipi: "",
  tipo_item_fiscal: "",
  codigo_beneficio_fiscal: "",
  condicao: "novo",
  foto_url_2: "",
  foto_url_3: "",
  // Campos extras para Marketplace
  mpn: "",
  gtin: "",
  cor: "",
  tamanho: "",
  material: "",
  genero: "",
  faixa_etaria: "",
  categoria_google: "",
};

export function ProdutosCRUD({ estabelecimentoId }: ProdutosCRUDProps) {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [categorias, setCategorias] = useState<ProdutoCategoria[]>([]);
  const [grupos, setGrupos] = useState<ProdutoGrupo[]>([]);
  const [ncmCodigos, setNcmCodigos] = useState<NcmCodigo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingProduto, setEditingProduto] = useState<Produto | null>(null);
  const [produtoCargaVisual, setProdutoCargaVisual] = useState<Produto | null>(null);
  const dadosCargaVisual = useMemo(() => {
    const pc = produtoCargaVisual as any;
    if (!pc) return null;
    return {
          formato_geometrico: pc.formato_geometrico || "retangular",
          comprimento: pc.comprimento,
          largura: pc.largura,
          altura: pc.altura,
          diametro: pc.diametro,
          peso_unitario: pc.peso_unitario,
          tipo_agrupamento: pc.tipo_agrupamento || "individual",
          quantidade_por_agrupamento: pc.quantidade_por_agrupamento,
          embalagem_comprimento: pc.embalagem_comprimento,
          embalagem_largura: pc.embalagem_largura,
          embalagem_altura: pc.embalagem_altura,
          embalagem_peso: pc.embalagem_peso,
          permite_empilhamento_acima: Boolean(pc.permite_empilhamento_acima),
          sem_limite_peso_empilhamento: pc.peso_maximo_empilhamento_kg === null || pc.peso_maximo_empilhamento_kg === undefined,
          peso_maximo_empilhamento_kg: pc.peso_maximo_empilhamento_kg,
          permite_girar_qualquer_angulo: Boolean(pc.permite_girar_qualquer_angulo),
    };
  }, [produtoCargaVisual]);

  const [produtoExcluir, setProdutoExcluir] = useState<Produto | null>(null);
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  /** Nome do produto que está sendo copiado; mostra o aviso no cabeçalho do cadastro. */
  const [duplicandoDe, setDuplicandoDe] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("basico");
  const [maquinas, setMaquinas] = useState<MaquinaOpcao[]>([]);
  const [unidadesEmpresa, setUnidadesEmpresa] = useState<{ id: string; nome: string }[]>([]);
  const [maquinasSelecionadas, setMaquinasSelecionadas] = useState<string[]>([]);
  const [ficha, setFicha] = useState<FichaProducao>(fichaVazia);
  const [dadosCopiados, setDadosCopiados] = useState<{ estabelecimentoId: string; form: FormData; ficha: FichaProducao; maquinas: string[]; fotos: ProductImage[] } | null>(null);
  const [copiandoDados, setCopiandoDados] = useState(false);
  useEffect(() => {
    supabase.from('producao_maquinas').select('id,nome,codigo,ativo,em_manutencao,unidade_id').eq('estabelecimento_id', estabelecimentoId).order('nome').then(r => {
      if (r.error) toast.error('Não foi possível carregar as máquinas'); else setMaquinas(r.data || []);
    });
    supabase.from('unidades').select('id,nome').eq('estabelecimento_id', estabelecimentoId).order('nome').then(r => {
      if (r.error) toast.error('Não foi possível carregar as unidades da empresa'); else setUnidadesEmpresa(r.data || []);
    });
  }, [estabelecimentoId, showDialog]);
  useEffect(() => {
    if (!formData.produzido && ['producao', 'maquinas'].includes(activeTab)) setActiveTab('basico');
  }, [formData.produzido, activeTab]);
  const [ncmOpen, setNcmOpen] = useState(false);
  const [ncmSearch, setNcmSearch] = useState("");
  const [productImages, setProductImages] = useState<ProductImage[]>([]);
  const [camposCustomizados, setCamposCustomizados] = useState<CampoCustomizado[]>([]);
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategoria, setFilterCategoria] = useState<string>("all");
  const [filterGrupo, setFilterGrupo] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterProduzido, setFilterProduzido] = useState<string>("all");
  const [filterMateriaPrima, setFilterMateriaPrima] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  
  // Custom field filter states
  const [filterCamposCustomizados, setFilterCamposCustomizados] = useState<CampoCustomizado[]>([]);
  const [customFieldFilters, setCustomFieldFilters] = useState<CustomFieldFilters>({
    range: {},
    text: {},
    select: {},
    checkbox: {},
    number: {}
  });
  
  // Sort states
  const [sortField, setSortField] = useState<string>("nome");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  // Load filter campos customizados when filterGrupo changes
  useEffect(() => {
    if (filterGrupo && filterGrupo !== "all") {
      loadFilterCamposCustomizados(filterGrupo);
    } else {
      setFilterCamposCustomizados([]);
      setCustomFieldFilters({ range: {}, text: {}, select: {}, checkbox: {}, number: {} });
    }
  }, [filterGrupo]);

  const loadFilterCamposCustomizados = async (grupoId: string) => {
    try {
      const { data, error } = await supabase
        .from('produto_campos_customizados')
        .select('*')
        .eq('grupo_id', grupoId)
        .eq('ativo', true)
        .order('ordem');

      if (error) throw error;
      setFilterCamposCustomizados(data || []);
      
      // Initialize filters for each campo based on type
      const newFilters: CustomFieldFilters = { range: {}, text: {}, select: {}, checkbox: {}, number: {} };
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
      console.error('Erro ao carregar campos para filtro:', error);
      setFilterCamposCustomizados([]);
    }
  };

  const updateCustomFilter = (type: keyof CustomFieldFilters, campoKey: string, value: any) => {
    setCustomFieldFilters(prev => ({
      ...prev,
      [type]: {
        ...prev[type],
        [campoKey]: value
      }
    }));
  };

  const updateRangeFilter = (campoKey: string, field: "min" | "max", value: string) => {
    setCustomFieldFilters(prev => ({
      ...prev,
      range: {
        ...prev.range,
        [campoKey]: {
          ...prev.range[campoKey],
          [field]: value
        }
      }
    }));
  };

  // Check if any custom filter has values
  const hasCustomFilters = 
    Object.values(customFieldFilters.range).some(rf => rf?.min || rf?.max) ||
    Object.values(customFieldFilters.text).some(v => v) ||
    Object.values(customFieldFilters.select).some(v => v) ||
    Object.values(customFieldFilters.checkbox).some(v => v !== null) ||
    Object.values(customFieldFilters.number).some(v => v);

  // Filtered and sorted products
  const filteredAndSortedProdutos = useMemo(() => {
    let result = [...produtos];
    
    // Apply filters
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(p => 
        p.nome.toLowerCase().includes(term) ||
        (p as any).codigo?.toLowerCase().includes(term) ||
        (p as any).sku_secundario?.toLowerCase().includes(term) ||
        (p as any).ncm?.toLowerCase().includes(term)
      );
    }
    
    if (filterCategoria !== "all") {
      result = result.filter(p => p.categoria_id === filterCategoria);
    }
    
    if (filterGrupo !== "all") {
      result = result.filter(p => p.grupo_id === filterGrupo);
    }
    
    if (filterStatus !== "all") {
      result = result.filter(p => filterStatus === "ativo" ? p.ativo : !p.ativo);
    }
    if (filterProduzido !== "all") result = result.filter(p => !!(p as any).produzido === (filterProduzido === "sim"));
    if (filterMateriaPrima !== "all") result = result.filter(p => !!(p as any).materia_prima === (filterMateriaPrima === "sim"));
    
    // Apply custom field filters
    filterCamposCustomizados.forEach(campo => {
      const camposCustom = (p: any) => (p as any).campos_customizados || {};
      
      // Range filter (numeric with pesquisa_faixa)
      if (campo.tipo === 'numero' && campo.pesquisa_faixa) {
        const range = customFieldFilters.range[campo.campo_key];
        if (range && (range.min || range.max)) {
          const minVal = range.min ? parseFloat(range.min) : 0;
          const maxVal = range.max ? parseFloat(range.max) : 99999;
          result = result.filter(p => {
            const fieldValue = parseFloat(camposCustom(p)[campo.campo_key]) || 0;
            return fieldValue >= minVal && fieldValue <= maxVal;
          });
        }
      }
      
      // Simple number filter
      else if (campo.tipo === 'numero') {
        const filterVal = customFieldFilters.number[campo.campo_key];
        if (filterVal) {
          result = result.filter(p => {
            const fieldValue = String(camposCustom(p)[campo.campo_key] || "");
            return fieldValue.includes(filterVal);
          });
        }
      }
      
      // Text filter
      else if (campo.tipo === 'texto') {
        const filterVal = customFieldFilters.text[campo.campo_key];
        if (filterVal) {
          const term = filterVal.toLowerCase();
          result = result.filter(p => {
            const fieldValue = String(camposCustom(p)[campo.campo_key] || "").toLowerCase();
            return fieldValue.includes(term);
          });
        }
      }
      
      // Selection filter
      else if (campo.tipo === 'selecao') {
        const filterVal = customFieldFilters.select[campo.campo_key];
        if (filterVal) {
          result = result.filter(p => {
            const fieldValue = camposCustom(p)[campo.campo_key];
            return fieldValue === filterVal;
          });
        }
      }
      
      // Checkbox filter
      else if (campo.tipo === 'checkbox') {
        const filterVal = customFieldFilters.checkbox[campo.campo_key];
        if (filterVal !== null) {
          result = result.filter(p => {
            const fieldValue = Boolean(camposCustom(p)[campo.campo_key]);
            return fieldValue === filterVal;
          });
        }
      }
    });
    
    // Apply sorting
    result.sort((a, b) => {
      let aVal: any, bVal: any;
      
      switch (sortField) {
        case "codigo":
          aVal = (a as any).codigo || "";
          bVal = (b as any).codigo || "";
          break;
        case "nome":
          aVal = a.nome;
          bVal = b.nome;
          break;
        case "categoria":
          aVal = a.categoria?.nome || "";
          bVal = b.categoria?.nome || "";
          break;
        case "grupo":
          aVal = a.grupo?.nome || "";
          bVal = b.grupo?.nome || "";
          break;
        default:
          aVal = a.nome;
          bVal = b.nome;
      }
      
      if (typeof aVal === "string") {
        const comparison = aVal.localeCompare(bVal, 'pt-BR', { sensitivity: 'base' });
        return sortDirection === "asc" ? comparison : -comparison;
      }
      
      return sortDirection === "asc" ? (aVal > bVal ? 1 : -1) : (aVal < bVal ? 1 : -1);
    });
    
    return result;
  }, [produtos, searchTerm, filterCategoria, filterGrupo, filterStatus, filterProduzido, filterMateriaPrima, sortField, sortDirection, customFieldFilters, filterCamposCustomizados]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return <ArrowUpDown className="w-3.5 h-3.5 ml-1 opacity-50" />;
    return sortDirection === "asc" 
      ? <ArrowUp className="w-3.5 h-3.5 ml-1" /> 
      : <ArrowDown className="w-3.5 h-3.5 ml-1" />;
  };

  const clearFilters = () => {
    setSearchTerm("");
    setFilterCategoria("all");
    setFilterGrupo("all");
    setFilterStatus("all");
    setFilterProduzido("all");
    setFilterMateriaPrima("all");
    setCustomFieldFilters({ range: {}, text: {}, select: {}, checkbox: {}, number: {} });
  };

  const hasActiveFilters = searchTerm || filterCategoria !== "all" || filterGrupo !== "all" || filterStatus !== "all" || filterProduzido !== "all" || filterMateriaPrima !== "all" || hasCustomFilters;

  useEffect(() => {
    if (estabelecimentoId) {
      loadData();
    }
  }, [estabelecimentoId]);

  // Load campos customizados when grupo changes
  useEffect(() => {
    if (formData.grupo_id) {
      loadCamposCustomizados(formData.grupo_id);
    } else {
      setCamposCustomizados([]);
    }
  }, [formData.grupo_id]);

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
    } catch (error) {
      console.error('Erro ao carregar campos customizados:', error);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      
      const [produtosRes, categoriasRes, gruposRes, ncmRes] = await Promise.all([
        supabase
          .from('produtos')
          .select('*, estoque:estoque_saldo, categoria:produto_categorias(id, nome), grupo:produto_grupos(id, nome), ncm_ref:ncm_codigos(id, codigo, descricao)')
          .eq('estabelecimento_id', estabelecimentoId)
          .order('nome'),
        supabase
          .from('produto_categorias')
          .select('*')
          .eq('estabelecimento_id', estabelecimentoId)
          .order('nome'),
        supabase
          .from('produto_grupos')
          .select('*')
          .eq('estabelecimento_id', estabelecimentoId)
          .order('nome'),
        supabase
          .from('ncm_codigos')
          .select('*')
          .order('codigo'),
      ]);

      if (produtosRes.error) throw produtosRes.error;
      if (categoriasRes.error) throw categoriasRes.error;
      if (gruposRes.error) throw gruposRes.error;
      if (ncmRes.error) throw ncmRes.error;

      setProdutos((produtosRes.data as any) || []);
      setCategorias(categoriasRes.data || []);
      setGrupos(gruposRes.data || []);
      setNcmCodigos(ncmRes.data || []);
    } catch (error: any) {
      console.error('Erro ao carregar dados:', error);
      toast.error("Erro ao carregar produtos");
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error("Por favor selecione um arquivo de imagem");
        return;
      }
      setSelectedFile(file);
      const previewUrl = URL.createObjectURL(file);
      setFormData({ ...formData, foto_url: previewUrl });
    }
  };

  const uploadFile = async (file: File): Promise<string | null> => {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${estabelecimentoId}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError, data } = await supabase.storage
        .from('produtos')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('produtos')
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (error) {
      console.error('Erro no upload:', error);
      toast.error("Erro ao fazer upload da foto");
      return null;
    }
  };

  // A cubagem acompanha o volume efetivamente separado: item, caixa ou palete.
  const atualizarCubagem = (alterado: Partial<FormData> | Partial<DadosCubagemProduto>) => {
    setFormData(anterior => {
      const seguinte = { ...anterior, ...alterado } as FormData;
      const volume = resumoCubagemProduto(seguinte).volumeSeparacaoM3;
      return { ...seguinte, cubagem: volume === null ? seguinte.cubagem : volume.toFixed(6) };
    });
  };

  const handleEmbalagemChange = (field: 'embalagem_largura' | 'embalagem_altura' | 'embalagem_comprimento', value: string) => {
    atualizarCubagem({ [field]: value });
  };

  // Valida unicidade de nome e código
  const validateUniqueness = async (): Promise<boolean> => {
    try {
      // Validar nome único
      const { data: existingByNome } = await supabase
        .from('produtos')
        .select('id')
        .eq('estabelecimento_id', estabelecimentoId)
        .eq('nome', formData.nome.trim())
        .maybeSingle();

      if (existingByNome && existingByNome.id !== editingProduto?.id) {
        toast.error("Já existe um produto com este nome");
        return false;
      }

      // Validar código único (se preenchido)
      if (formData.codigo.trim()) {
        const { data: existingByCodigo } = await supabase
          .from('produtos')
          .select('id')
          .eq('estabelecimento_id', estabelecimentoId)
          .eq('codigo', formData.codigo.trim())
          .maybeSingle();

        if (existingByCodigo && existingByCodigo.id !== editingProduto?.id) {
          toast.error("Já existe um produto com este SKU");
          return false;
        }
      }

      // Validar SKU secundário único (quando informado)
      if (formData.sku_secundario.trim()) {
        const { data: existingBySkuSecundario } = await supabase
          .from('produtos')
          .select('id')
          .eq('estabelecimento_id', estabelecimentoId)
          .eq('sku_secundario', formData.sku_secundario.trim())
          .maybeSingle();

        if (existingBySkuSecundario && existingBySkuSecundario.id !== editingProduto?.id) {
          toast.error("Já existe um produto com este SKU secundário");
          return false;
        }
      }

      return true;
    } catch (error) {
      console.error('Erro na validação:', error);
      return true; // Em caso de erro, continua o salvamento
    }
  };

  const handleSave = async () => {
    const falhaCubagem = validarCubagemProduto(formData);
    if (falhaCubagem) {
      setActiveTab('cubagem');
      toast.error(falhaCubagem.mensagem);
      requestAnimationFrame(() => document.getElementById(`produto-cubagem-${falhaCubagem.campo}`)?.focus());
      return;
    }
    if (!minimoVendaValido(lerMinimoVenda(formData.campos_customizados))) {
      setActiveTab('basico');
      toast.error('Informe uma quantidade mínima para venda maior que zero.');
      requestAnimationFrame(() => document.getElementById('produto-minimo-venda')?.focus());
      return;
    }
    const idsMateriais = [...new Set(ficha.materiais.flatMap(g => g.opcoes.map(o => o.produto_id)).filter(Boolean))];
    if (idsMateriais.length) {
      const { data, error } = await supabase.from('produtos').select('id,nome,estabelecimento_id,materia_prima').eq('estabelecimento_id', estabelecimentoId).in('id', idsMateriais);
      if (error) { toast.error('Não foi possível conferir as matérias-primas. Tente salvar novamente.'); return; }
      const erroMaterial = validarMateriaisCadastro(ficha, data || [], estabelecimentoId, editingProduto?.id);
      if (erroMaterial) {
        toast.error(erroMaterial);
        if (formData.produzido) setActiveTab('producao');
        return;
      }
    }
    if (formData.produzido) {
      const erroFicha = validarFicha(ficha, Object.fromEntries(produtos.map(p => [p.id, p.unidade])));
      if (erroFicha) { toast.error(erroFicha); setActiveTab('producao'); return; }
      const erroUnidade = validarUnidadeProducao(ficha, maquinas, unidadesEmpresa.length > 0);
      if (erroUnidade) { toast.error(erroUnidade); setActiveTab('producao'); return; }
    }
    // Validações obrigatórias
    if (!formData.nome.trim()) {
      toast.error("Nome do produto é obrigatório");
      return;
    }

    if (!formData.codigo.trim()) {
      toast.error("SKU do produto é obrigatório");
      return;
    }

    if (!formData.unidade.trim()) {
      toast.error("Unidade é obrigatória");
      return;
    }

    if (!formData.categoria_id) {
      toast.error("Categoria é obrigatória");
      return;
    }

    if (!formData.grupo_id) {
      toast.error("Grupo é obrigatório");
      return;
    }

    if (!formData.ncm_id) {
      toast.error("NCM é obrigatório (aba Inf. fiscal)"); setActiveTab('fiscal');
      return;
    }
    if (!formData.origem) { toast.error("Origem da mercadoria é obrigatória (aba Inf. fiscal)"); setActiveTab('fiscal'); return; }
    if (!formData.tipo_item_fiscal) { toast.error("Tipo do item fiscal é obrigatório (aba Inf. fiscal)"); setActiveTab('fiscal'); return; }
    if (formData.cest && formData.cest.replace(/\D/g, "").length !== 7) { toast.error("CEST deve ter 7 dígitos (aba Inf. fiscal)"); setActiveTab('fiscal'); return; }

    if (!formData.marca?.trim()) {
      toast.error("Marca é obrigatória (aba Dados básicos)");
      setActiveTab('basico');
      return;
    }

    // Validar unicidade
    const isUnique = await validateUniqueness();
    if (!isUnique) return;

    try {
      setUploading(true);

      // === Galeria: faz upload das imagens novas, mantém as existentes,
      //     calcula a principal e deduz a foto_url a salvar no produto.
      const uploadedImages: ProductImage[] = [];
      for (let i = 0; i < productImages.length; i++) {
        const img = productImages[i];
        if (img.file) {
          // garante quadrado 1024x1024
          const normalized = await normalizeImageToSquare(img.file, 1024);
          const fileName = `${estabelecimentoId}/${Date.now()}-${i}.jpg`;
          const { error: upErr } = await supabase.storage
            .from('produtos')
            .upload(fileName, normalized, { contentType: 'image/jpeg' });
          if (upErr) {
            console.error('Erro upload galeria:', upErr);
            toast.error("Erro ao enviar uma das fotos");
            return;
          }
          const { data: { publicUrl } } = supabase.storage.from('produtos').getPublicUrl(fileName);
          uploadedImages.push({ url: publicUrl, storage_path: fileName, is_principal: img.is_principal, ordem: i, id: undefined });
        } else {
          uploadedImages.push({ ...img, ordem: i });
        }
      }
      // garante que exista uma principal
      if (uploadedImages.length > 0 && !uploadedImages.some((i) => i.is_principal)) {
        uploadedImages[0].is_principal = true;
      }
      const principal = uploadedImages.find((i) => i.is_principal);
      const fotoUrl = principal?.url || null;


      // Buscar o código NCM selecionado para preencher o campo ncm (texto)
      const selectedNcm = ncmCodigos.find(n => n.id === formData.ncm_id);

      const produtoData = {
        ficha_producao: ficha as unknown as Json,
        ...normalizarClassificacaoProduto({
          materia_prima: formData.materia_prima,
          peca_manutencao: formData.peca_manutencao,
          produzido: formData.produzido,
          comercializavel: formData.comercializavel,
        }),
        exige_leitura_separacao: formData.exige_leitura_separacao,
        producao_observacoes: formData.producao_observacoes || null,
        producao_tempo_minutos: formData.producao_tempo_minutos ? Number(formData.producao_tempo_minutos) : null,
        estabelecimento_id: estabelecimentoId,
        nome: formData.nome.trim(),
        codigo: formData.codigo.trim(),
        sku_secundario: formData.sku_secundario.trim() || null,
        unidade: formData.unidade.trim() || null,
        largura: formData.largura ? parseFloat(formData.largura) : null,
        altura: formData.altura ? parseFloat(formData.altura) : null,
        gramatura: formData.gramatura ? parseFloat(formData.gramatura) : null,
        comprimento: formData.comprimento ? parseFloat(formData.comprimento) : null,
        peso_unitario: formData.peso_unitario ? parseFloat(formData.peso_unitario) : null,
        formato_geometrico: formData.formato_geometrico,
        diametro: formData.diametro ? parseFloat(formData.diametro) : null,
        tipo_agrupamento: formData.tipo_agrupamento,
        quantidade_por_agrupamento: formData.tipo_agrupamento === 'individual' ? 1 : parseInt(formData.quantidade_por_agrupamento),
        permite_empilhamento_acima: formData.permite_empilhamento_acima,
        peso_maximo_empilhamento_kg: formData.permite_empilhamento_acima && !formData.sem_limite_peso_empilhamento && formData.peso_maximo_empilhamento_kg
          ? parseFloat(formData.peso_maximo_empilhamento_kg)
          : null,
        permite_girar_qualquer_angulo: formData.permite_girar_qualquer_angulo,
        numero_folhas: formData.numero_folhas ? parseInt(formData.numero_folhas) : null,
        foto_url: fotoUrl || null,
        categoria_id: formData.categoria_id || null,
        grupo_id: formData.grupo_id || null,
        ativo: formData.ativo,
        // Campos de frete
        embalagem_largura: formData.embalagem_largura ? parseFloat(formData.embalagem_largura) : null,
        embalagem_altura: formData.embalagem_altura ? parseFloat(formData.embalagem_altura) : null,
        embalagem_comprimento: formData.embalagem_comprimento ? parseFloat(formData.embalagem_comprimento) : null,
        embalagem_peso: formData.embalagem_peso ? parseFloat(formData.embalagem_peso) : null,
        ncm_id: formData.ncm_id || null,
        ncm: selectedNcm?.codigo || formData.ncm || null,
        cubagem: resumoCubagemProduto(formData).volumeSeparacaoM3 ?? (formData.cubagem ? parseFloat(formData.cubagem) : null),
        fragil: formData.fragil,
        empilhamento_maximo: formData.empilhamento_maximo ? parseInt(formData.empilhamento_maximo) : 1,
        valor_seguro: formData.valor_seguro ? parseFloat(formData.valor_seguro) : null,
        observacoes_frete: formData.observacoes_frete || null,
        peso_frete_tipo: formData.peso_frete_tipo || "fixo",
        // Campos de EAN/Embalagem
        ean_13: formData.ean_13 || null,
        ean_14_1: formData.ean_14_1 || null,
        ean_14_2: formData.ean_14_2 || null,
        embalagem_img_ean13: formData.embalagem_img_ean13 || null,
        embalagem_img_ean14_1: formData.embalagem_img_ean14_1 || null,
        embalagem_img_ean14_2: formData.embalagem_img_ean14_2 || null,
        // Campos customizados do grupo
        campos_customizados: salvarMinimoVenda(formData.campos_customizados) as Record<string, any>,
        // Campos de preço do produto
        tipo_preco: formData.tipo_preco || "categoria",
        preco_minimo: formData.preco_minimo ? parseFloat(formData.preco_minimo) : null,
        preco_tabela: formData.preco_tabela ? parseFloat(formData.preco_tabela) : null,
        preco_ativo: formData.preco_ativo,
        // Campos para Marketplace
        descricao: formData.descricao || null,
        marca: formData.marca || null,
        ...(!editingProduto ? { estoque_saldo: Number(formData.estoque || 0) } : {}),
        estoque_minimo: formData.estoque_minimo ? Number(formData.estoque_minimo) : 0,
        prazo_reposicao_dias: formData.prazo_reposicao_dias ? parseInt(formData.prazo_reposicao_dias) : 15,
        garantia: formData.garantia || null,
        origem: formData.origem || "nacional",
        cest: formData.cest?.replace(/\D/g, "") || null,
        ex_tipi: formData.ex_tipi || null,
        tipo_item_fiscal: formData.tipo_item_fiscal || null,
        codigo_beneficio_fiscal: formData.codigo_beneficio_fiscal || null,
        condicao: formData.condicao || "novo",
        foto_url_2: formData.foto_url_2 || null,
        foto_url_3: formData.foto_url_3 || null,
        // Campos extras para Marketplace
        mpn: formData.mpn || null,
        gtin: formData.gtin || null,
        cor: formData.cor || null,
        tamanho: formData.tamanho || null,
        material: formData.material || null,
        genero: formData.genero || null,
        faixa_etaria: formData.faixa_etaria || null,
        categoria_google: formData.categoria_google || null,
      };

      let produtoId: string | null = editingProduto?.id || null;
      let produtoSalvo: Produto | null = editingProduto;

      if (editingProduto) {
        const { error } = await supabase
          .from('produtos')
          .update(produtoData)
          .eq('id', editingProduto.id);

        if (error) {
          console.error('Erro ao atualizar:', error);
          if (error.message.includes('idx_produtos_nome_estabelecimento')) {
            toast.error("Já existe um produto com este nome");
          } else if (error.message.includes('idx_produtos_codigo_estabelecimento')) {
            toast.error("Já existe um produto com este SKU");
          } else if (error.message.includes('idx_produtos_sku_secundario_estabelecimento')) {
            toast.error("Já existe um produto com este SKU secundário");
          } else {
            toast.error(`Erro: ${error.message}`);
          }
          return;
        }
        toast.success("Produto atualizado!");
      } else {
        const { data: inserted, error } = await supabase
          .from('produtos')
          .insert(produtoData)
          .select('*')
          .single();

        if (error) {
          console.error('Erro ao inserir:', error);
          if (error.message.includes('idx_produtos_nome_estabelecimento')) {
            toast.error("Já existe um produto com este nome");
          } else if (error.message.includes('idx_produtos_codigo_estabelecimento')) {
            toast.error("Já existe um produto com este SKU");
          } else if (error.message.includes('idx_produtos_sku_secundario_estabelecimento')) {
            toast.error("Já existe um produto com este SKU secundário");
          } else {
            toast.error(`Erro: ${error.message}`);
          }
          return;
        }
        produtoId = inserted?.id || null;
        produtoSalvo = (inserted as Produto) || null;
        toast.success("Produto criado!");
      }

      // === Sincroniza galeria produto_imagens ===
      if (produtoId && formData.produzido) {
        const maquinasDaFicha = ficha.etapas.flatMap(e => e.opcoes.map(o => o.maquina_id));
        const todasMaquinas = [...new Set([...maquinasSelecionadas, ...maquinasDaFicha])];
        const { error } = await supabase.rpc('salvar_maquinas_produto', { p_produto: produtoId, p_maquinas: todasMaquinas });
        if (error) { toast.error('Produto salvo, mas não foi possível salvar as máquinas'); return; }
      }
      if (produtoId) {
        // 1. Remove os ids que não estão mais na galeria
        const keepIds = uploadedImages.map((i) => i.id).filter(Boolean) as string[];
        const { data: existing } = await supabase
          .from('produto_imagens')
          .select('id, storage_path')
          .eq('produto_id', produtoId);
        const toDelete = (existing || []).filter((e: any) => !keepIds.includes(e.id));
        if (toDelete.length > 0) {
          await supabase.from('produto_imagens').delete().in('id', toDelete.map((d: any) => d.id));
          const paths = toDelete.map((d: any) => d.storage_path).filter(Boolean);
          if (paths.length > 0) {
            await supabase.storage.from('produtos').remove(paths);
          }
        }
        // 2. Limpa is_principal para evitar conflito de índice único, depois atualiza/insere
        await supabase
          .from('produto_imagens')
          .update({ is_principal: false })
          .eq('produto_id', produtoId);

        for (const img of uploadedImages) {
          if (img.id) {
            await supabase.from('produto_imagens').update({
              is_principal: img.is_principal,
              ordem: img.ordem,
            }).eq('id', img.id);
          } else {
            await supabase.from('produto_imagens').insert({
              produto_id: produtoId,
              estabelecimento_id: estabelecimentoId,
              url: img.url,
              storage_path: img.storage_path || null,
              is_principal: img.is_principal,
              ordem: img.ordem,
            });
          }
        }

      }

      // O cadastro continua na tela: sair somente pelo botão Voltar.
      if (produtoId && produtoSalvo) {
        const { data: imgs } = await supabase
          .from('produto_imagens')
          .select('*')
          .eq('produto_id', produtoId)
          .order('ordem', { ascending: true });
        const apos = estadoAposSalvarProduto(produtoSalvo, (imgs || []) as ImagemSalva[]);
        setShowDialog(apos.showDialog);
        setEditingProduto(apos.editingProduto);
        setProductImages(apos.productImages);
        setSelectedFile(apos.selectedFile);
        setDuplicandoDe(apos.duplicandoDe);
      }
      loadData();

    } catch (error: any) {
      console.error('Erro ao salvar produto:', error);
      toast.error("Erro ao salvar produto");
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = async (produto: Produto, tabInicial = 'basico') => {
    setFicha(lerFicha(produto.ficha_producao));
    setActiveTab(tabInicial);
    const vinculos = await supabase.from('produto_maquinas').select('maquina_id').eq('produto_id', produto.id);
    if (vinculos.error) { toast.error('Não foi possível carregar as máquinas do produto'); return false; }
    setMaquinasSelecionadas((vinculos.data || []).map(v => v.maquina_id));
    setEditingProduto(produto);
    setSelectedFile(null);
    // carrega galeria do produto
    try {
      const { data: imgs } = await supabase
        .from('produto_imagens')
        .select('*')
        .eq('produto_id', produto.id)
        .order('ordem', { ascending: true });
      if (imgs && imgs.length > 0) {
        setProductImages(imgs.map((i: any) => ({
          id: i.id,
          url: i.url,
          storage_path: i.storage_path,
          is_principal: i.is_principal,
          ordem: i.ordem,
        })));
      } else if (produto.foto_url) {
        // fallback: produto antigo sem registros em produto_imagens
        setProductImages([{ url: produto.foto_url, is_principal: true, ordem: 0 }]);
      } else {
        setProductImages([]);
      }
    } catch (err) {
      console.error('Erro ao carregar imagens:', err);
      setProductImages([]);
    }
    const p = produto as any;
    setFormData({
      nome: produto.nome,
      ...normalizarClassificacaoProduto({
        materia_prima: produto.materia_prima ?? false,
        peca_manutencao: (produto as any).peca_manutencao ?? false,
        produzido: produto.produzido ?? false,
        comercializavel: produto.comercializavel ?? true,
      }),
      exige_leitura_separacao: (produto as any).exige_leitura_separacao ?? false,
      producao_observacoes: produto.producao_observacoes || '',
      producao_tempo_minutos: produto.producao_tempo_minutos?.toString() || '',
      codigo: p.codigo || "",
      sku_secundario: p.sku_secundario || "",
      unidade: p.unidade || "",
      largura: produto.largura?.toString() || "",
      altura: p.altura?.toString() || "",
      gramatura: produto.gramatura?.toString() || "",
      comprimento: produto.comprimento?.toString() || "",
      peso_unitario: produto.peso_unitario?.toString() || "",
      formato_geometrico: p.formato_geometrico || "retangular",
      diametro: p.diametro?.toString() || "",
      tipo_agrupamento: p.tipo_agrupamento || "individual",
      quantidade_por_agrupamento: p.quantidade_por_agrupamento?.toString() || "1",
      permite_empilhamento_acima: Boolean(p.permite_empilhamento_acima),
      sem_limite_peso_empilhamento: p.peso_maximo_empilhamento_kg === null || p.peso_maximo_empilhamento_kg === undefined,
      peso_maximo_empilhamento_kg: p.peso_maximo_empilhamento_kg?.toString() || "",
      permite_girar_qualquer_angulo: Boolean(p.permite_girar_qualquer_angulo),
      numero_folhas: p.numero_folhas?.toString() || "",
      foto_url: produto.foto_url || "",
      categoria_id: produto.categoria_id || "",
      grupo_id: produto.grupo_id || "",
      ativo: produto.ativo,
      // Campos de frete
      embalagem_largura: p.embalagem_largura?.toString() || "",
      embalagem_altura: p.embalagem_altura?.toString() || "",
      embalagem_comprimento: p.embalagem_comprimento?.toString() || "",
      embalagem_peso: p.embalagem_peso?.toString() || "",
      ncm_id: p.ncm_id || "",
      ncm: p.ncm || "",
      cubagem: p.cubagem?.toString() || "",
      fragil: p.fragil || false,
      empilhamento_maximo: p.empilhamento_maximo?.toString() || "1",
      valor_seguro: p.valor_seguro?.toString() || "",
      observacoes_frete: p.observacoes_frete || "",
      peso_frete_tipo: p.peso_frete_tipo || "fixo",
      // Campos de EAN/Embalagem
      ean_13: p.ean_13 || "",
      ean_14_1: p.ean_14_1 || "",
      ean_14_2: p.ean_14_2 || "",
      embalagem_img_ean13: p.embalagem_img_ean13 || "",
      embalagem_img_ean14_1: p.embalagem_img_ean14_1 || "",
      embalagem_img_ean14_2: p.embalagem_img_ean14_2 || "",
      // Campos customizados
      campos_customizados: p.campos_customizados || {},
      // Campos de preço do produto
      tipo_preco: p.tipo_preco || "categoria",
      preco_minimo: p.preco_minimo?.toString() || "",
      preco_tabela: p.preco_tabela?.toString() || "",
      preco_ativo: p.preco_ativo ?? true,
      // Campos para Marketplace
      descricao: p.descricao || "",
      marca: p.marca || "",
      estoque: p.estoque?.toString() || "0",
      estoque_minimo: p.estoque_minimo?.toString() || "0",
      prazo_reposicao_dias: p.prazo_reposicao_dias?.toString() || "15",
      garantia: p.garantia || "",
      origem: p.origem || "nacional",
      cest: p.cest || "",
      ex_tipi: p.ex_tipi || "",
      tipo_item_fiscal: p.tipo_item_fiscal || "",
      codigo_beneficio_fiscal: p.codigo_beneficio_fiscal || "",
      condicao: p.condicao || "novo",
      foto_url_2: p.foto_url_2 || "",
      foto_url_3: p.foto_url_3 || "",
      // Campos extras para Marketplace
      mpn: p.mpn || "",
      gtin: p.gtin || "",
      cor: p.cor || "",
      tamanho: p.tamanho || "",
      material: p.material || "",
      genero: p.genero || "",
      faixa_etaria: p.faixa_etaria || "",
      categoria_google: p.categoria_google || "",
    });
    setActiveTab(tabInicial);
    setShowDialog(true);
    return true;
  };

  /** Gera nome e SKU que ainda não existam, para a cópia não colidir com o produto original. */
  const nomesParaCopia = async (nome: string, codigo: string) => {
    const { data } = await supabase
      .from('produtos')
      .select('nome, codigo')
      .eq('estabelecimento_id', estabelecimentoId);
    return gerarCopiaDeProduto(nome, codigo, data || []);
  };

  /**
   * Baixa as fotos do produto e devolve cada uma como arquivo novo, para que a cópia
   * tenha fotos próprias em vez de apontar para os arquivos do produto original.
   */
  const copiarFotos = async (produto: Produto): Promise<ProductImage[]> => {
    const { data: imgs } = await supabase
      .from('produto_imagens')
      .select('*')
      .eq('produto_id', produto.id)
      .order('ordem', { ascending: true });
    const fontes = (imgs && imgs.length > 0)
      ? imgs
      : (produto.foto_url ? [{ url: produto.foto_url, is_principal: true, ordem: 0 }] : []);
    const copiadas: ProductImage[] = [];
    for (const img of fontes) {
      if (!img.url) continue;
      try {
        const resp = await fetch(img.url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const arquivo = new File([blob], `copia-${Date.now()}-${copiadas.length}.jpg`, {
          type: blob.type || 'image/jpeg',
        });
        copiadas.push({
          url: img.url,
          file: arquivo,
          is_principal: !!img.is_principal,
          ordem: img.ordem ?? copiadas.length,
        });
      } catch (err) {
        console.error('Não foi possível copiar a foto do produto:', err);
      }
    }
    if (copiadas.length > 0 && !copiadas.some(i => i.is_principal)) copiadas[0].is_principal = true;
    return copiadas;
  };

  /**
   * Abre o cadastro preenchido com os dados de um produto já existente — inclusive a
   * ficha de produção e as máquinas — mas salvando como produto novo.
   */
  const handleDuplicate = async (produto: Produto) => {
    if (!(await handleEdit(produto))) return;
    const [{ nome, codigo }, fotos] = await Promise.all([
      nomesParaCopia(produto.nome, (produto as any).codigo || ""),
      copiarFotos(produto),
    ]);
    // Produto novo: o original continua intacto e a gravação faz INSERT, não UPDATE.
    setEditingProduto(null);
    setDuplicandoDe(produto.nome);
    setProductImages(fotos);
    // O estoque físico não é duplicado: a cópia começa sem saldo.
    setFormData(f => ({ ...f, nome, codigo, sku_secundario: "", estoque: "0" }));
    if (fotos.length === 0) {
      toast.warning("A cópia foi aberta sem as fotos do produto original.");
    }
  };

  const copiarDados = async () => {
    setCopiandoDados(true);
    try {
      const form = structuredClone(formData);
      const fichaCopiada = structuredClone(ficha);
      const maquinasCopiadas = [...maquinasSelecionadas];
      const fotos = await Promise.all(productImages.map(async img => {
        let file = img.file;
        if (!file) {
          const resposta = await fetch(img.url);
          if (!resposta.ok) throw new Error('Foto indisponível');
          const blob = await resposta.blob();
          file = new File([blob], 'foto-copiada.jpg', { type: blob.type });
        }
        return { url: img.url, file, ordem: img.ordem, is_principal: img.is_principal };
      }));
      setDadosCopiados({ estabelecimentoId, form, ficha: fichaCopiada, maquinas: maquinasCopiadas, fotos });
      toast.success('Dados copiados');
    } catch {
      toast.error('Não foi possível copiar os dados e fotos do produto');
    } finally { setCopiandoDados(false); }
  };

  const colarDados = async () => {
    if (!dadosCopiados || dadosCopiados.estabelecimentoId !== estabelecimentoId) return;
    const idsMateriais = [...new Set(dadosCopiados.ficha.materiais.flatMap(g => g.opcoes.map(o => o.produto_id)).filter(Boolean))];
    const { data, error } = idsMateriais.length
      ? await supabase.from('produtos').select('id,nome,estabelecimento_id,materia_prima').eq('estabelecimento_id', estabelecimentoId).in('id', idsMateriais)
      : { data: [], error: null };
    if (error) { toast.error('Não foi possível conferir as matérias-primas. Tente colar novamente.'); return; }
    const erroMaterial = validarMateriaisCadastro(dadosCopiados.ficha, data || [], estabelecimentoId, editingProduto?.id);
    if (erroMaterial) { toast.error(erroMaterial); return; }
    setFormData(atual => normalizarClassificacaoProduto(colarDadosProduto(atual, dadosCopiados.form)));
    setFicha(structuredClone(dadosCopiados.ficha));
    setMaquinasSelecionadas([...dadosCopiados.maquinas]);
    setProductImages(dadosCopiados.fotos.map(img => ({ ...img })));
    setSelectedFile(null);
    toast.success('Dados colados; nome, SKU, códigos de barras e estoque foram mantidos. Salve para confirmar.');
  };

  const handleDelete = async () => {
    if (!produtoExcluir) return;
    try {
      const { error } = await supabase
        .from('produtos')
        .delete()
        .eq('id', produtoExcluir.id);

      if (error) throw error;
      toast.success("Produto excluído!");
      setProdutoExcluir(null);
      loadData();
    } catch (error: any) {
      console.error('Erro ao excluir produto:', error);
      toast.error("Erro ao excluir produto");
    }
  };

  const openNewDialog = () => {
    setFicha(fichaVazia());
    setMaquinasSelecionadas([]);
    setEditingProduto(null);
    setDuplicandoDe(null);
    setSelectedFile(null);
    setFormData(initialFormData);
    setProductImages([]);
    setActiveTab("basico");
    setShowDialog(true);
  };

  // Busca de NCM direto no banco (por código ou por texto da descrição),
  // porque a tabela tem mais códigos do que cabe em uma única leitura.
  const [ncmResultados, setNcmResultados] = useState<NcmCodigo[] | null>(null);
  const [ncmBuscando, setNcmBuscando] = useState(false);
  useEffect(() => {
    if (!ncmOpen) return;
    const filtro = filtroNcm(ncmSearch);
    if (filtro.tipo === "todos") {
      setNcmResultados(null);
      setNcmBuscando(false);
      return;
    }
    let ativo = true;
    setNcmBuscando(true);
    const timer = setTimeout(async () => {
      let q = supabase.from('ncm_codigos').select('*').order('codigo').limit(50);
      if (filtro.tipo === "codigo") q = q.ilike('codigo', filtro.padrao);
      else filtro.padroes.forEach((p) => { q = q.ilike('descricao', p); });
      const { data, error } = await q;
      if (!ativo) return;
      setNcmBuscando(false);
      if (error) {
        toast.error("Não foi possível buscar os NCM");
        return;
      }
      const lista = (data || []) as NcmCodigo[];
      setNcmResultados(lista);
      setNcmCodigos((prev) => {
        const ids = new Set(prev.map((n) => n.id));
        const novos = lista.filter((n) => !ids.has(n.id));
        return novos.length ? [...prev, ...novos] : prev;
      });
    }, 250);
    return () => { ativo = false; clearTimeout(timer); };
  }, [ncmSearch, ncmOpen]);

  // NCM já gravado no produto que ficou fora da primeira leitura da lista
  useEffect(() => {
    const id = formData.ncm_id;
    if (!id || loading || ncmCodigos.some((n) => n.id === id)) return;
    let ativo = true;
    supabase.from('ncm_codigos').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (ativo && data) setNcmCodigos((prev) => prev.some((n) => n.id === data.id) ? prev : [...prev, data as NcmCodigo]);
    });
    return () => { ativo = false; };
  }, [formData.ncm_id, loading, ncmCodigos]);

  const filteredNcm = ncmResultados ?? ncmCodigos;

  const selectedNcmDisplay = ncmCodigos.find(n => n.id === formData.ncm_id);

  // Atualizar a lista não pode desmontar o cadastro e reiniciar seus assistentes.
  if (loading && !showDialog) {
    return <div className="text-sm text-muted-foreground">Carregando produtos...</div>;
  }

  if (produtoCargaVisual) {
    const pc = produtoCargaVisual as any;
    return (
      <ProdutoCargaVeiculosPanel
        produtoId={produtoCargaVisual.id}
        nomeProduto={produtoCargaVisual.nome}
        codigoProduto={pc.codigo}
        dados={dadosCargaVisual}
        estabelecimentoId={estabelecimentoId}
        unidade={pc.unidade}
        onFechar={() => setProdutoCargaVisual(null)}
      />
    );
  }

  const formularioProduto = (
            <Tabs value={activeTab} onValueChange={setActiveTab} orientation="vertical" className="w-full lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:items-start lg:gap-6">
              {(() => {
                const grupos = [
                  { titulo: 'Cadastro', abas: [
                    { value: 'basico', nome: 'Dados básicos', icone: Package },
                    { value: 'fiscal', nome: 'Inf. fiscal', icone: Landmark },
                    { value: 'foto', nome: 'Fotos', icone: Camera },
                  ] },
                  { titulo: 'Vendas', abas: [
                    { value: 'preco', nome: 'Preço', icone: DollarSign },
                    { value: 'marketplace', nome: 'Marketplace', icone: Store },
                  ] },
                  { titulo: 'Logística', abas: [
                    { value: 'frete', nome: 'Frete', icone: Truck },
                    { value: 'cubagem', nome: 'Cubagem 3D', icone: Box },
                    { value: 'embalagem', nome: 'Embalagem', icone: Barcode },
                  ] },
                  { titulo: 'Estoque e compras', abas: [
                    { value: 'fornecedores', nome: 'Fornecedores', icone: Building2 },
                    { value: 'saldos_unidade', nome: 'Saldo por unidade', icone: Boxes },
                    { value: 'minimo_filial', nome: 'Mínimo por filial', icone: AlertTriangle },
                  ] },
                  { titulo: 'Produção', abas: abasProducao(formData).map(aba => ({ value: aba as string, nome: aba === 'producao' ? 'Produção' : 'Máquinas', icone: aba === 'producao' ? Factory : Cog })) },
                ].filter(g => g.abas.length > 0);
                const atual = grupos.flatMap(g => g.abas).find(a => a.value === activeTab);
                const IconeAtual = atual?.icone ?? Package;
                return <>
                  <div className="lg:hidden">
                    <Select value={activeTab} onValueChange={setActiveTab}>
                      <SelectTrigger aria-label="Seção do produto" className="h-11 w-full border-primary/30 bg-card text-sm font-medium">
                        <span className="!flex min-w-0 items-center gap-2"><IconeAtual className="h-4 w-4 shrink-0 text-primary" /><span className="truncate">{atual?.nome ?? 'Dados básicos'}</span></span>
                      </SelectTrigger>
                      <SelectContent>
                        {grupos.map(g => <SelectGroup key={g.titulo}>
                          <SelectLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">{g.titulo}</SelectLabel>
                          {g.abas.map(a => <SelectItem key={a.value} value={a.value}>{a.nome}</SelectItem>)}
                        </SelectGroup>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <TabsList className="produto-editor-abas hidden h-auto w-full flex-col items-stretch justify-start gap-3 rounded-xl border border-border/60 bg-card p-2 lg:sticky lg:top-4 lg:flex">
                    {grupos.map(g => <div key={g.titulo} className="flex flex-col gap-0.5">
                      <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">{g.titulo}</p>
                      {g.abas.map(({ value, nome, icone: Icone }) => (
                        <TabsTrigger key={value} value={value} className="group relative min-w-0 justify-start gap-2.5 whitespace-normal rounded-lg px-2.5 py-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none">
                          <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary opacity-0 group-data-[state=active]:opacity-100" />
                          <Icone className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{nome}</span>
                        </TabsTrigger>
                      ))}
                    </div>)}
                  </TabsList>
                </>;
              })()}
              <div className="min-w-0">

              {formData.produzido && <>
                <TabsContent value="producao" className="mt-3 space-y-4">
                  <FichaProducaoEditor ficha={ficha} onChange={setFicha} materias={produtos.filter(p => p.estabelecimento_id === estabelecimentoId && p.materia_prima && p.id !== editingProduto?.id)} erroCadastro={validarMateriaisCadastro(ficha, produtos, estabelecimentoId, editingProduto?.id)} maquinas={unidadesEmpresa.length > 0 ? maquinasParaFicha(maquinas, ficha) : maquinas} unidadeDoProdutoAtual={formData.unidade} receitas={produtos.filter(p => p.estabelecimento_id === estabelecimentoId && p.produzido && p.id !== editingProduto?.id)} nomeProduto={formData.nome} produtoAtualId={editingProduto?.id} unidadeEmpresa={unidadesEmpresa.length > 0 && <div className="space-y-1 sm:max-w-sm">
                    <Label htmlFor="producao-unidade" className="text-xs sm:text-sm font-medium">Unidade da empresa *</Label>
                    <Select value={ficha.unidade_id || ''} onValueChange={v => setFicha(f => ({ ...f, unidade_id: v }))}>
                      <SelectTrigger id="producao-unidade" className="text-sm"><SelectValue placeholder="Selecione a unidade que produz" /></SelectTrigger>
                      <SelectContent>{unidadesEmpresa.map(u => <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">{ficha.unidade_id ? 'As etapas só oferecem as máquinas desta unidade.' : 'Escolha a unidade para liberar as máquinas dela nas etapas.'}</p>
                  </div>} camposProcesso={<ProdutoProducaoCampos tempo={formData.producao_tempo_minutos} observacoes={formData.producao_observacoes} onChange={(campo, valor) => setFormData(prev => ({ ...prev, [campo]: valor }))} />} /></TabsContent>
              </>}

              <TabsContent value="fornecedores" className="mt-3"><ProdutoFornecedoresTab produtoId={editingProduto?.id} estabelecimentoId={estabelecimentoId} unidadeProduto={formData.unidade} prazoPadrao={formData.prazo_reposicao_dias} /></TabsContent>
              <TabsContent value="saldos_unidade" className="mt-3"><ProdutoSaldosUnidadeTab produtoId={editingProduto?.id} estabelecimentoId={estabelecimentoId} unidadeMedida={formData.unidade} saldoGeral={(editingProduto as any)?.estoque_saldo ?? (editingProduto as any)?.estoque} /></TabsContent>
              <TabsContent value="minimo_filial" className="mt-3"><ProdutoEstoqueMinimoFilialTab pecaManutencao={formData.peca_manutencao} produtoId={editingProduto?.id} estabelecimentoId={estabelecimentoId} unidadeMedida={formData.unidade} onTotalAtualizado={(soma) => { setFormData(prev => ({ ...prev, estoque_minimo: String(soma) })); loadData(); }} /></TabsContent>

              <TabsContent value="basico" className="mt-4 sm:mt-6">
                <div className="mb-4 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={copiandoDados || uploading} onClick={copiarDados} title="Copiar dados, produção, máquinas e fotos deste produto"><Copy className="h-4 w-4 mr-2" />{copiandoDados ? 'Copiando…' : 'Copiar dados'}</Button>
                  <Button type="button" variant="outline" size="sm" disabled={copiandoDados || uploading || !dadosCopiados || dadosCopiados.estabelecimentoId !== estabelecimentoId} onClick={colarDados} title="Colar sem alterar nome, SKU, códigos de barras e estoque"><ClipboardPaste className="h-4 w-4 mr-2" />Colar dados</Button>
                </div>
                <div className="space-y-4 sm:space-y-6">
                  {/* Identificação */}
                  <div className="space-y-3 sm:space-y-4">
                    <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Identificação</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label className="text-xs sm:text-sm font-medium">SKU *</Label>
                        <Input
                          value={formData.codigo}
                          onChange={(e) => setFormData({ ...formData, codigo: e.target.value })}
                          placeholder="SKU do produto"
                          className="h-9 sm:h-10 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label htmlFor="produto-sku-secundario" className="text-xs sm:text-sm font-medium">SKU secundário</Label>
                        <Input
                          id="produto-sku-secundario"
                          value={formData.sku_secundario}
                          onChange={(e) => setFormData({ ...formData, sku_secundario: e.target.value })}
                          placeholder="SKU secundário (importação, opcional)"
                          className="h-9 sm:h-10 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label className="text-xs sm:text-sm font-medium">Nome *</Label>
                        <Input
                          value={formData.nome}
                          onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                          placeholder="Nome do produto"
                          className="h-9 sm:h-10 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label htmlFor="produto-marca" className="text-xs sm:text-sm font-medium">Marca *</Label>
                        <Input
                          id="produto-marca"
                          value={formData.marca}
                          onChange={(e) => setFormData({ ...formData, marca: e.target.value })}
                          placeholder="Ex: Samsung, Apple, Nike..."
                          className="h-9 sm:h-10 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label className="text-xs sm:text-sm font-medium">Unidade *</Label>
                        <Select
                          value={formData.unidade || "none"}
                          onValueChange={(value) => setFormData({ ...formData, unidade: value === "none" ? "" : value })}
                        >
                          <SelectTrigger aria-label="Unidade do produto" className="h-9 sm:h-10 text-sm">
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Selecione...</SelectItem>
                            {unidadesCadastro.map((u) => (
                              <SelectItem key={u} value={u}>{u}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">Usada como unidade desta matéria-prima na ficha de produção.</p>
                      </div>
                    </div>
                  </div>

                  {/* Classificação */}
                  <div className="space-y-3 sm:space-y-4">
                    <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Classificação</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label className="text-xs sm:text-sm font-medium">Categoria *</Label>
                        <Select
                          value={formData.categoria_id || "none"}
                          onValueChange={(value) => setFormData({ ...formData, categoria_id: value === "none" ? "" : value })}
                        >
                          <SelectTrigger className="h-9 sm:h-10 text-sm">
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Selecione...</SelectItem>
                            {categorias.map((cat) => (
                              <SelectItem key={cat.id} value={cat.id}>
                                {cat.nome}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        <Label className="text-xs sm:text-sm font-medium">Grupo *</Label>
                        <Select
                          value={formData.grupo_id || "none"}
                          onValueChange={(value) => setFormData({ ...formData, grupo_id: value === "none" ? "" : value })}
                        >
                          <SelectTrigger className="h-9 sm:h-10 text-sm">
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Selecione...</SelectItem>
                            {grupos.map((grupo) => (
                              <SelectItem key={grupo.id} value={grupo.id}>
                                {grupo.nome}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {/* NCM */}

                  {/* Campos Customizados do Grupo */}
                  {camposCustomizados.length > 0 && (
                    <div className="space-y-4">
                      <DynamicProductFields
                        campos={camposCustomizados}
                        values={formData.campos_customizados}
                        onChange={(key, value) => setFormData({
                          ...formData,
                          campos_customizados: {
                            ...formData.campos_customizados,
                            [key]: value,
                          },
                        })}
                      />
                    </div>
                  )}

                  {camposCustomizados.length === 0 && formData.grupo_id && (
                    <div className="text-sm text-muted-foreground p-4 border rounded-lg bg-muted/30">
                      Nenhum campo customizado configurado para este grupo. 
                      Configure os campos em "Campos Customizados por Grupo".
                    </div>
                  )}

                  <div className="space-y-3 sm:space-y-4">
                    <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Quantidade mínima para venda</h4>
                    <div className="flex items-center gap-2">
                      <Checkbox id="produto-exigir-minimo-venda" checked={lerMinimoVenda(formData.campos_customizados).exigir}
                        onCheckedChange={checked => setFormData(prev => ({ ...prev, campos_customizados: {
                          ...prev.campos_customizados,
                          [CHAVE_MINIMO_VENDA]: { ...lerMinimoVenda(prev.campos_customizados), exigir: checked === true },
                        } }))} />
                      <Label htmlFor="produto-exigir-minimo-venda" className="text-xs sm:text-sm cursor-pointer">Exigir quantidade mínima para venda</Label>
                    </div>
                    {lerMinimoVenda(formData.campos_customizados).exigir && (
                      <div className="space-y-2 sm:max-w-xs">
                        <Label htmlFor="produto-minimo-venda" className="text-xs sm:text-sm">Quantidade mínima{formData.unidade ? ` (${formData.unidade})` : ''} *</Label>
                        <Input id="produto-minimo-venda" type="number" inputMode="decimal" step="any" min="0" required
                          value={lerMinimoVenda(formData.campos_customizados).quantidade}
                          onChange={event => setFormData(prev => ({ ...prev, campos_customizados: {
                            ...prev.campos_customizados,
                            [CHAVE_MINIMO_VENDA]: { ...lerMinimoVenda(prev.campos_customizados), quantidade: event.target.value },
                          } }))} />
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 sm:space-y-4">
                    <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Estoque mínimo</h4>
                  <EstoqueMinimoCampos
                    produtoId={editingProduto?.id}
                    minimo={formData.estoque_minimo}
                    pecaManutencao={formData.peca_manutencao}
                    prazo={formData.prazo_reposicao_dias}
                    onChange={(campo, valor) => setFormData(prev => ({ ...prev, [campo]: valor }))}
                  />
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="fiscal" className="mt-4 sm:mt-6">
                <div className="space-y-4">
                  <div className="space-y-3 sm:space-y-4">
                    <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Classificação Fiscal</h4>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">NCM *</Label>
                      <Popover open={ncmOpen} onOpenChange={setNcmOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={ncmOpen}
                            className="w-full justify-between font-normal h-9 sm:h-10 text-xs sm:text-sm"
                          >
                            {selectedNcmDisplay 
                              ? `${selectedNcmDisplay.codigo} - ${selectedNcmDisplay.descricao}`
                              : "Selecione o NCM..."}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[calc(100vw-2rem)] sm:w-[500px] p-0" align="start">
                          <Command shouldFilter={false}>
                            <CommandInput 
                              placeholder="Buscar por código ou descrição..." 
                              value={ncmSearch}
                              onValueChange={setNcmSearch}
                            />
                            <CommandList>
                              <CommandEmpty>
                                {ncmBuscando
                                  ? "Buscando..."
                                  : ncmCodigos.length === 0 
                                  ? "Nenhum NCM cadastrado. Configure os códigos NCM em 'Códigos NCM'."
                                  : "Nenhum NCM encontrado."}
                              </CommandEmpty>
                              <CommandGroup className="max-h-[300px] overflow-y-auto">
                                {filteredNcm.slice(0, 50).map((ncm) => (
                                  <CommandItem
                                    key={ncm.id}
                                    value={ncm.id}
                                    onSelect={() => {
                                      setFormData({ ...formData, ncm_id: ncm.id, ncm: ncm.codigo });
                                      setNcmOpen(false);
                                      setNcmSearch("");
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        formData.ncm_id === ncm.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    <div className="flex flex-col">
                                      <span className="font-mono font-medium">{ncm.codigo}</span>
                                      <span className="text-xs text-muted-foreground">{ncm.descricao}</span>
                                    </div>
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Origem da mercadoria *</Label>
                      <Select
                        value={formData.origem || "nacional"}
                        onValueChange={(value) => setFormData(prev => ({ ...prev, origem: value }))}
                      >
                        <SelectTrigger className="h-9 sm:h-10 text-sm">
                          <SelectValue placeholder="Selecione a origem" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999]" sideOffset={4}>
                          <SelectItem value="nacional">0 - Nacional</SelectItem>
                          <SelectItem value="1">1 - Estrangeira, importação direta</SelectItem>
                          <SelectItem value="importado">2 - Estrangeira, adquirida no mercado interno</SelectItem>
                          <SelectItem value="3">3 - Nacional, conteúdo importado acima de 40% até 70%</SelectItem>
                          <SelectItem value="4">4 - Nacional, processo produtivo básico</SelectItem>
                          <SelectItem value="5">5 - Nacional, conteúdo importado até 40%</SelectItem>
                          <SelectItem value="6">6 - Estrangeira direta, sem similar (CAMEX)</SelectItem>
                          <SelectItem value="7">7 - Estrangeira interna, sem similar (CAMEX)</SelectItem>
                          <SelectItem value="8">8 - Nacional, conteúdo importado acima de 70%</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Tipo do item (fiscal) *</Label>
                      <Select value={formData.tipo_item_fiscal || "auto"} onValueChange={(v) => setFormData(prev => ({ ...prev, tipo_item_fiscal: v === "auto" ? "" : v }))}>
                        <SelectTrigger className="h-9 sm:h-10 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent position="popper" className="z-[9999]" sideOffset={4}>
                          <SelectItem value="auto" disabled>Selecione</SelectItem>
                          {TIPOS_ITEM_FISCAL.map((t) => <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">CEST (obrigatório se houver ST)</Label>
                      <Input value={formData.cest} onChange={(e) => setFormData({ ...formData, cest: e.target.value })} placeholder="7 dígitos (produtos com ST)" className="h-9 sm:h-10 text-sm" />
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Ex-TIPI</Label>
                      <Input value={formData.ex_tipi} onChange={(e) => setFormData({ ...formData, ex_tipi: e.target.value })} placeholder="Opcional" className="h-9 sm:h-10 text-sm" />
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Código de benefício fiscal</Label>
                      <Input value={formData.codigo_beneficio_fiscal} onChange={(e) => setFormData({ ...formData, codigo_beneficio_fiscal: e.target.value })} placeholder="cBenef, quando houver" className="h-9 sm:h-10 text-sm" />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Campos com * são obrigatórios para faturar. A unidade (Dados básicos) também é obrigatória.</p>
                </div>
              </TabsContent>

              <TabsContent value="foto" className="mt-4 sm:mt-6">
                <ProductPhotoTab
                  productName={formData.nome}
                  images={productImages}
                  onChange={setProductImages}
                />
              </TabsContent>




            <TabsContent value="preco" className="mt-4">
              <div className="space-y-4">
                <div>
                  <Label className="text-xs sm:text-sm font-medium mb-3 block">Tipo de Precificação</Label>
                  <RadioGroup
                    value={formData.tipo_preco}
                    onValueChange={(value) => setFormData({ ...formData, tipo_preco: value })}
                    className="flex flex-col sm:flex-row gap-3"
                  >
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="categoria" id="preco-categoria" />
                      <Label htmlFor="preco-categoria" className="text-xs sm:text-sm cursor-pointer">
                        Usar preço da categoria
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="produto" id="preco-produto" />
                      <Label htmlFor="preco-produto" className="text-xs sm:text-sm cursor-pointer">
                        Usar preço próprio do produto
                      </Label>
                    </div>
                  </RadioGroup>
                </div>

                {formData.tipo_preco === "produto" && (
                  <div className="border rounded-lg p-4 space-y-4 bg-muted/30">
                    <h4 className="font-medium text-xs sm:text-sm text-muted-foreground">Configuração de Preço do Produto</h4>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <Label className="text-xs sm:text-sm">Preço Mínimo (R$)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.preco_minimo}
                          onChange={(e) => setFormData({ ...formData, preco_minimo: e.target.value })}
                          placeholder="0.00"
                          className="text-sm"
                        />
                      </div>
                      <div>
                        <Label className="text-xs sm:text-sm">Preço de Tabela (R$)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={formData.preco_tabela}
                          onChange={(e) => setFormData({ ...formData, preco_tabela: e.target.value })}
                          placeholder="0.00"
                          className="text-sm"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <Switch
                        checked={formData.preco_ativo}
                        onCheckedChange={(checked) => setFormData({ ...formData, preco_ativo: checked })}
                      />
                      <Label className="text-xs sm:text-sm">Preço ativo</Label>
                    </div>
                  </div>
                )}

                {formData.tipo_preco === "categoria" && (
                  <div className="border rounded-lg p-4 bg-muted/30">
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      O preço deste produto será definido pela tabela de preço da categoria selecionada.
                      Configure os preços por categoria em "Preço por Categoria" no menu de configurações de vendas.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="cubagem" className="mt-4">
              <ProdutoCubagemTab dados={formData} onChange={atualizarCubagem} />
            </TabsContent>

            <TabsContent value="frete" className="mt-4">
              <div className="space-y-6">
                {/* Dimensões da Embalagem */}
                <div>
                  <h4 className="font-medium mb-3 text-xs sm:text-sm text-muted-foreground">Dimensões da Embalagem</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div>
                      <Label className="text-xs sm:text-sm">Largura (cm)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.embalagem_largura}
                        onChange={(e) => handleEmbalagemChange('embalagem_largura', e.target.value)}
                        placeholder="0.00"
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs sm:text-sm">Altura (cm)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.embalagem_altura}
                        onChange={(e) => handleEmbalagemChange('embalagem_altura', e.target.value)}
                        placeholder="0.00"
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs sm:text-sm">Comprimento (cm)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.embalagem_comprimento}
                        onChange={(e) => handleEmbalagemChange('embalagem_comprimento', e.target.value)}
                        placeholder="0.00"
                        className="text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Tipo de Cálculo de Peso */}
                <div>
                  <h4 className="font-medium mb-3 text-xs sm:text-sm text-muted-foreground">Cálculo do Peso para Frete</h4>
                  <div className="p-3 sm:p-4 border rounded-md bg-muted/30">
                    <RadioGroup
                      value={formData.peso_frete_tipo}
                      onValueChange={(value) => setFormData({ ...formData, peso_frete_tipo: value })}
                      className="space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <RadioGroupItem value="fixo" id="peso_fixo" className="mt-1" />
                        <div>
                          <Label htmlFor="peso_fixo" className="cursor-pointer font-medium text-xs sm:text-sm">
                            Peso Fixo (Embalagem)
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Usa o peso com embalagem informado abaixo
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <RadioGroupItem value="calculado" id="peso_calculado" className="mt-1" />
                        <div>
                          <Label htmlFor="peso_calculado" className="cursor-pointer font-medium text-xs sm:text-sm">
                            Peso Calculado (Qtd × Peso)
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Calcula o peso total multiplicando quantidade pelo peso unitário
                          </p>
                        </div>
                      </div>
                    </RadioGroup>
                  </div>
                </div>

                {/* Peso e Cubagem */}
                <div>
                  <h4 className="font-medium mb-3 text-xs sm:text-sm text-muted-foreground">Peso e Volume</h4>
                  <div className={`grid gap-3 sm:gap-4 ${formData.peso_frete_tipo === 'fixo' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                    {formData.peso_frete_tipo === 'fixo' && (
                      <div>
                        <Label className="text-xs sm:text-sm">Peso com Embalagem (kg)</Label>
                        <Input
                          type="number"
                          step="0.001"
                          value={formData.embalagem_peso}
                          onChange={(e) => setFormData({ ...formData, embalagem_peso: e.target.value })}
                          placeholder="0.000"
                          className="text-sm"
                        />
                      </div>
                    )}
                    <div>
                      <Label className="text-xs sm:text-sm">Cubagem (m³)</Label>
                      <Input
                        type="number"
                        step="0.000001"
                        value={resumoCubagemProduto(formData).volumeSeparacaoM3?.toFixed(6) ?? formData.cubagem}
                        readOnly
                        placeholder="Calculado automaticamente"
                        className="bg-muted/50 text-sm"
                      />
                      <p className="text-xs text-muted-foreground mt-1">Calculado na aba Cubagem 3D pelo volume usado na separação</p>
                    </div>
                  </div>
                </div>

                {/* Informações Fiscais */}
                <div>
                  <h4 className="font-medium mb-3 text-xs sm:text-sm text-muted-foreground">Informações Adicionais</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <Label className="text-xs sm:text-sm">Valor para Seguro (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.valor_seguro}
                        onChange={(e) => setFormData({ ...formData, valor_seguro: e.target.value })}
                        placeholder="0.00"
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs sm:text-sm">Empilhamento Máximo</Label>
                      <Input
                        type="number"
                        min="1"
                        value={formData.empilhamento_maximo}
                        onChange={(e) => setFormData({ ...formData, empilhamento_maximo: e.target.value })}
                        placeholder="1"
                        className="text-sm"
                      />
                      <p className="text-xs text-muted-foreground mt-1">Quantidade máxima de caixas empilhadas</p>
                    </div>
                  </div>
                </div>

                {/* Características de Transporte */}
                <div>
                  <h4 className="font-medium mb-3 text-xs sm:text-sm text-muted-foreground">Características de Transporte</h4>
                  <div className="flex items-center gap-3 p-3 border rounded-md">
                    <Switch
                      checked={formData.fragil}
                      onCheckedChange={(checked) => setFormData({ ...formData, fragil: checked })}
                    />
                    <div>
                      <Label className="cursor-pointer text-xs sm:text-sm">Produto Frágil</Label>
                      <p className="text-xs text-muted-foreground">Requer cuidados especiais no transporte</p>
                    </div>
                  </div>
                </div>

                {/* Observações */}
                <div>
                  <Label className="text-xs sm:text-sm">Observações para Transporte</Label>
                  <Textarea
                    value={formData.observacoes_frete}
                    onChange={(e) => setFormData({ ...formData, observacoes_frete: e.target.value })}
                    placeholder="Informações adicionais para a transportadora..."
                    rows={3}
                    className="text-sm"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="embalagem" className="mt-4">
              <EmbalagemTab
                ean13={formData.ean_13}
                ean14_1={formData.ean_14_1}
                ean14_2={formData.ean_14_2}
                imgEan13={formData.embalagem_img_ean13}
                imgEan14_1={formData.embalagem_img_ean14_1}
                imgEan14_2={formData.embalagem_img_ean14_2}
                estabelecimentoId={estabelecimentoId}
                productData={formData}
                onEan13Change={(value) => setFormData(prev => ({ ...prev, ean_13: value }))}
                onEan14_1Change={(value) => setFormData(prev => ({ ...prev, ean_14_1: value }))}
                onEan14_2Change={(value) => setFormData(prev => ({ ...prev, ean_14_2: value }))}
                onImgEan13Change={(url) => setFormData(prev => ({ ...prev, embalagem_img_ean13: url }))}
                onImgEan14_1Change={(url) => setFormData(prev => ({ ...prev, embalagem_img_ean14_1: url }))}
                onImgEan14_2Change={(url) => setFormData(prev => ({ ...prev, embalagem_img_ean14_2: url }))}
              />
            </TabsContent>

            <TabsContent value="marketplace" className="mt-4 sm:mt-6">
              <div className="space-y-4 sm:space-y-6">
                {/* Identificação Marketplace */}
                <div className="space-y-3 sm:space-y-4">
                  <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Informações para Marketplaces</h4>
                  
                  <div className="space-y-1.5 sm:space-y-2">
                    <Label className="text-xs sm:text-sm font-medium">Descrição do Produto</Label>
                    <Textarea
                      value={formData.descricao}
                      onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                      placeholder="Descrição detalhada do produto para anúncios em marketplaces"
                      className="min-h-[100px] text-sm"
                    />
                    <p className="text-xs text-muted-foreground">Descrição que aparecerá nos anúncios dos marketplaces</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Estoque</Label>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        disabled={!!editingProduto}
                        value={formData.estoque}
                        onChange={(e) => setFormData({ ...formData, estoque: e.target.value })}
                        placeholder="Quantidade em estoque"
                        className="h-9 sm:h-10 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Detalhes */}
                <div className="space-y-3 sm:space-y-4">
                  <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Detalhes do Produto</h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Condição</Label>
                      <Select
                        value={formData.condicao || "novo"}
                        onValueChange={(value) => setFormData(prev => ({ ...prev, condicao: value }))}
                      >
                        <SelectTrigger className="h-9 sm:h-10 text-sm">
                          <SelectValue placeholder="Selecione a condição" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999]" sideOffset={4}>
                          <SelectItem value="novo">Novo</SelectItem>
                          <SelectItem value="usado">Usado</SelectItem>
                          <SelectItem value="recondicionado">Recondicionado</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Garantia</Label>
                      <Input
                        value={formData.garantia}
                        onChange={(e) => setFormData({ ...formData, garantia: e.target.value })}
                        placeholder="Ex: 12 meses, 1 ano..."
                        className="h-9 sm:h-10 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Códigos de Identificação */}
                <div className="space-y-3 sm:space-y-4">
                  <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Códigos de Identificação</h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">MPN (Part Number do Fabricante)</Label>
                      <Input
                        value={formData.mpn}
                        onChange={(e) => setFormData({ ...formData, mpn: e.target.value })}
                        placeholder="Código do fabricante"
                        className="h-9 sm:h-10 text-sm"
                      />
                      <p className="text-xs text-muted-foreground">Código único atribuído pelo fabricante</p>
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">GTIN</Label>
                      <Input
                        value={formData.gtin}
                        onChange={(e) => setFormData({ ...formData, gtin: e.target.value })}
                        placeholder="Global Trade Item Number"
                        className="h-9 sm:h-10 text-sm"
                      />
                      <p className="text-xs text-muted-foreground">Código global (alternativo ao EAN)</p>
                    </div>
                  </div>
                </div>

                {/* Características do Produto */}
                <div className="space-y-3 sm:space-y-4">
                  <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Características do Produto</h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Cor</Label>
                      <Input
                        value={formData.cor}
                        onChange={(e) => setFormData({ ...formData, cor: e.target.value })}
                        placeholder="Ex: Azul, Preto, Vermelho..."
                        className="h-9 sm:h-10 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Tamanho</Label>
                      <Input
                        value={formData.tamanho}
                        onChange={(e) => setFormData({ ...formData, tamanho: e.target.value })}
                        placeholder="Ex: P, M, G, 42, 100ml..."
                        className="h-9 sm:h-10 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Material</Label>
                      <Input
                        value={formData.material}
                        onChange={(e) => setFormData({ ...formData, material: e.target.value })}
                        placeholder="Ex: Algodão, Couro, Plástico..."
                        className="h-9 sm:h-10 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Gênero</Label>
                      <Select
                        value={formData.genero || ""}
                        onValueChange={(value) => setFormData(prev => ({ ...prev, genero: value }))}
                      >
                        <SelectTrigger className="h-9 sm:h-10 text-sm">
                          <SelectValue placeholder="Selecione o gênero" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999]" sideOffset={4}>
                          <SelectItem value="unissex">Unissex</SelectItem>
                          <SelectItem value="masculino">Masculino</SelectItem>
                          <SelectItem value="feminino">Feminino</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Faixa Etária</Label>
                      <Select
                        value={formData.faixa_etaria || ""}
                        onValueChange={(value) => setFormData(prev => ({ ...prev, faixa_etaria: value }))}
                      >
                        <SelectTrigger className="h-9 sm:h-10 text-sm">
                          <SelectValue placeholder="Selecione a faixa etária" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[9999]" sideOffset={4}>
                          <SelectItem value="adulto">Adulto</SelectItem>
                          <SelectItem value="infantil">Infantil</SelectItem>
                          <SelectItem value="bebe">Bebê</SelectItem>
                          <SelectItem value="adolescente">Adolescente</SelectItem>
                          <SelectItem value="todas">Todas as Idades</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Categoria Google Shopping</Label>
                      <Input
                        value={formData.categoria_google}
                        onChange={(e) => setFormData({ ...formData, categoria_google: e.target.value })}
                        placeholder="ID da categoria Google"
                        className="h-9 sm:h-10 text-sm"
                      />
                      <p className="text-xs text-muted-foreground">ID numérico da taxonomia Google</p>
                    </div>
                  </div>
                </div>

                {/* Fotos Adicionais */}
                <div className="space-y-3 sm:space-y-4">
                  <h4 className="text-xs sm:text-sm font-medium text-muted-foreground border-b pb-2">Fotos Adicionais</h4>
                  <p className="text-xs text-muted-foreground">Adicione fotos extras do produto para exibição nos marketplaces (a foto principal está na aba Básicos)</p>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Foto 2</Label>
                      <Input
                        value={formData.foto_url_2}
                        onChange={(e) => setFormData({ ...formData, foto_url_2: e.target.value })}
                        placeholder="URL da segunda foto"
                        className="h-9 sm:h-10 text-sm"
                      />
                      {formData.foto_url_2 && (
                        <div className="mt-2 border rounded-md overflow-hidden w-20 h-20">
                          <img src={formData.foto_url_2} alt="Foto 2" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5 sm:space-y-2">
                      <Label className="text-xs sm:text-sm font-medium">Foto 3</Label>
                      <Input
                        value={formData.foto_url_3}
                        onChange={(e) => setFormData({ ...formData, foto_url_3: e.target.value })}
                        placeholder="URL da terceira foto"
                        className="h-9 sm:h-10 text-sm"
                      />
                      {formData.foto_url_3 && (
                        <div className="mt-2 border rounded-md overflow-hidden w-20 h-20">
                          <img src={formData.foto_url_3} alt="Foto 3" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Info */}
                <div className="bg-muted/50 rounded-lg p-3 sm:p-4 border">
                  <div className="flex items-start gap-2">
                    <Store className="w-4 h-4 text-primary mt-0.5" />
                    <div className="text-xs text-muted-foreground space-y-1">
                      <p className="font-medium text-foreground">Campos usados pelos Marketplaces</p>
                      <p>• <strong>SKU:</strong> Identificador único do produto (aba Básicos)</p>
                      <p>• <strong>EAN-13:</strong> Código de barras para identificação (aba Embalagem)</p>
                      <p>• <strong>Fotos:</strong> Imagens do produto e embalagens</p>
                      <p>• <strong>Dimensões/Peso:</strong> Para cubagem e separação (aba Cubagem 3D)</p>
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>
              </div>
          </Tabs>
  );

  // Cadastro aberto: ocupa a tela inteira no lugar da lista, como o cadastro de clientes.
  if (showDialog) {
    return (
      <div className="produto-editor flex w-full min-w-0 flex-col bg-background pb-16 lg:pb-0">
        <header className="border-b border-border/40 bg-card/80 px-3 py-3 sm:px-6 sm:py-5">
          <div className="flex items-start gap-2 sm:gap-3">
            <Button variant="ghost" className="h-9 shrink-0 gap-1.5 px-2.5" onClick={() => { setShowDialog(false); setDuplicandoDe(null); }} disabled={uploading} aria-label="Voltar para a lista de produtos">
              <ArrowLeft className="h-4 w-4" />
              <span className="text-sm">Voltar</span>
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 text-lg font-light sm:text-2xl"><Package className="h-5 w-5 shrink-0 text-primary" />{editingProduto ? 'Editar Produto' : duplicandoDe ? 'Duplicar Produto' : 'Novo Produto'}</h1>
              {formData.nome && <p className="mt-1 break-words text-sm font-medium sm:text-base">{formData.nome}</p>}
              {(formData.codigo || formData.sku_secundario) && (
                <p className="mt-1 break-all text-xs text-muted-foreground sm:text-sm">
                  {formData.codigo && <>SKU: <span className="font-mono">{formData.codigo}</span></>}
                  {formData.codigo && formData.sku_secundario && " · "}
                  {formData.sku_secundario && <>SKU secundário: <span className="font-mono">{formData.sku_secundario}</span></>}
                </p>
              )}
              {duplicandoDe && !editingProduto && <p className="mt-1 break-words text-xs text-muted-foreground">Cópia de {duplicandoDe}</p>}
            </div>
          </div>
          <div className="produto-editor-flags mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:flex-wrap">
            {([
              { campo: 'materia_prima', nome: 'Matéria-prima' },
              { campo: 'peca_manutencao', nome: 'Peça para manutenção' },
              { campo: 'comercializavel', nome: 'Comercializável' },
              { campo: 'produzido', nome: 'Produzido' },
              { campo: 'exige_leitura_separacao', nome: 'Exige leitura na separação', ajuda: 'Só pode ser separado depois de bipar o QR ou o código de barras do produto.' },
              { campo: 'ativo', nome: formData.ativo ? 'Ativo' : 'Inativo' },
            ] as const).map(flag => (
              <div key={flag.campo} className="flex min-w-0 items-center gap-2 rounded-xl border border-border/60 bg-background px-2.5 py-1.5">
                <Switch id={`produto-${flag.campo}`} checked={formData[flag.campo]} disabled={formData.peca_manutencao && ['comercializavel', 'materia_prima', 'produzido'].includes(flag.campo)} onCheckedChange={checked => setFormData(prev => normalizarClassificacaoProduto({ ...prev, [flag.campo]: checked }))} className="shrink-0" />
                <Label htmlFor={`produto-${flag.campo}`} title={'ajuda' in flag ? flag.ajuda : undefined} className="min-w-0 cursor-pointer break-words text-xs font-normal leading-tight sm:text-sm">{flag.nome}</Label>
              </div>
            ))}
          </div>
          {formData.peca_manutencao && <p className="mt-2 text-xs text-muted-foreground">Peça para manutenção não pode ser comercializável, matéria-prima nem produzido. Desmarque esta opção para liberar as outras classificações.</p>}
        </header>
        <div className="min-w-0 px-3 py-4 sm:px-6 sm:py-6">
          {formularioProduto}
        </div>
        <footer className="hidden justify-end gap-2 border-t border-border/40 bg-background px-6 py-4 lg:flex">
          <Button variant="outline" onClick={() => setShowDialog(false)} disabled={uploading}>Voltar</Button>
          <Button onClick={handleSave} disabled={uploading}>{uploading ? 'Salvando...' : 'Salvar'}</Button>
        </footer>
        {/* Celular e tablet: a página rola por inteiro, então a barra fica presa à base da tela. */}
        {createPortal(
          <div data-testid="produto-barra-salvar" className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-border/60 bg-background/95 px-3 py-2.5 shadow-[0_-4px_12px_-6px_hsl(var(--foreground)/0.15)] backdrop-blur lg:hidden">
            <Button variant="outline" className="flex-1" onClick={() => setShowDialog(false)} disabled={uploading}>Voltar</Button>
            <Button className="flex-1" onClick={handleSave} disabled={uploading}>{uploading ? 'Salvando...' : 'Salvar'}</Button>
          </div>,
          document.body,
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <p className="text-sm text-muted-foreground" data-testid="produtos-contagem">
          {hasActiveFilters
            ? `${filteredAndSortedProdutos.length} de ${produtos.length} produtos`
            : `${produtos.length} ${produtos.length === 1 ? 'produto' : 'produtos'}`}
        </p>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setShowFilters(!showFilters)}
            className={cn(hasActiveFilters && "border-primary text-primary")}
          >
            <Filter className="w-4 h-4 mr-2" />
            Filtros
            {hasActiveFilters && <span className="ml-1 text-xs">•</span>}
          </Button>
          <Button onClick={openNewDialog} size="sm" className="flex-1 sm:flex-none">
            <Plus className="w-4 h-4 mr-2" />
            Novo Produto
          </Button>
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="border rounded-lg p-4 bg-muted/30 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Filtros</span>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-7 text-xs">
                <X className="w-3 h-3 mr-1" />
                Limpar filtros
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, SKU ou NCM..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 text-sm"
              />
            </div>
            <Select value={filterCategoria} onValueChange={setFilterCategoria}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Categoria" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas categorias</SelectItem>
                {categorias.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>{cat.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterGrupo} onValueChange={setFilterGrupo}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Grupo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos grupos</SelectItem>
                {grupos.map((g) => (
                  <SelectItem key={g.id} value={g.id}>{g.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos status</SelectItem>
                <SelectItem value="ativo">Ativo</SelectItem>
                <SelectItem value="inativo">Inativo</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterProduzido} onValueChange={setFilterProduzido}>
              <SelectTrigger className="text-sm"><SelectValue placeholder="Produzido" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Produzido: todos</SelectItem>
                <SelectItem value="sim">Produzido: sim</SelectItem>
                <SelectItem value="nao">Produzido: não</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterMateriaPrima} onValueChange={setFilterMateriaPrima}>
              <SelectTrigger className="text-sm"><SelectValue placeholder="Matéria-prima" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Matéria-prima: todos</SelectItem>
                <SelectItem value="sim">Matéria-prima: sim</SelectItem>
                <SelectItem value="nao">Matéria-prima: não</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          {/* Custom field filters */}
          {filterCamposCustomizados.length > 0 && (
            <div className="border-t pt-3 mt-3">
              <span className="text-xs font-medium text-muted-foreground mb-2 block">
                Filtros de campos customizados
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filterCamposCustomizados.map(campo => {
                  // Range filter for numeric fields with pesquisa_faixa
                  if (campo.tipo === 'numero' && campo.pesquisa_faixa) {
                    return (
                      <div key={campo.id} className="bg-background rounded-md p-3 border">
                        <Label className="text-xs font-medium mb-2 block">
                          {campo.nome} {campo.unidade && <span className="text-muted-foreground">({campo.unidade})</span>}
                        </Label>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            placeholder="De"
                            value={customFieldFilters.range[campo.campo_key]?.min || ""}
                            onChange={(e) => updateRangeFilter(campo.campo_key, "min", e.target.value)}
                            className="text-sm h-8"
                          />
                          <span className="text-xs text-muted-foreground">até</span>
                          <Input
                            type="number"
                            placeholder="Até"
                            value={customFieldFilters.range[campo.campo_key]?.max || ""}
                            onChange={(e) => updateRangeFilter(campo.campo_key, "max", e.target.value)}
                            className="text-sm h-8"
                          />
                        </div>
                      </div>
                    );
                  }
                  
                  // Simple number filter
                  if (campo.tipo === 'numero') {
                    return (
                      <div key={campo.id} className="bg-background rounded-md p-3 border">
                        <Label className="text-xs font-medium mb-2 block">
                          {campo.nome} {campo.unidade && <span className="text-muted-foreground">({campo.unidade})</span>}
                        </Label>
                        <Input
                          type="number"
                          placeholder={`Filtrar ${campo.nome.toLowerCase()}...`}
                          value={customFieldFilters.number[campo.campo_key] || ""}
                          onChange={(e) => updateCustomFilter('number', campo.campo_key, e.target.value)}
                          className="text-sm h-8"
                        />
                      </div>
                    );
                  }
                  
                  // Text filter
                  if (campo.tipo === 'texto') {
                    return (
                      <div key={campo.id} className="bg-background rounded-md p-3 border">
                        <Label className="text-xs font-medium mb-2 block">{campo.nome}</Label>
                        <Input
                          type="text"
                          placeholder={`Filtrar ${campo.nome.toLowerCase()}...`}
                          value={customFieldFilters.text[campo.campo_key] || ""}
                          onChange={(e) => updateCustomFilter('text', campo.campo_key, e.target.value)}
                          className="text-sm h-8"
                        />
                      </div>
                    );
                  }
                  
                  // Selection filter
                  if (campo.tipo === 'selecao') {
                    const opcoes = Array.isArray(campo.opcoes) ? campo.opcoes : [];
                    return (
                      <div key={campo.id} className="bg-background rounded-md p-3 border">
                        <Label className="text-xs font-medium mb-2 block">{campo.nome}</Label>
                        <Select 
                          value={customFieldFilters.select[campo.campo_key] || ""} 
                          onValueChange={(val) => updateCustomFilter('select', campo.campo_key, val === "all" ? "" : val)}
                        >
                          <SelectTrigger className="text-sm h-8">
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
                      <div key={campo.id} className="bg-background rounded-md p-3 border">
                        <Label className="text-xs font-medium mb-2 block">{campo.nome}</Label>
                        <Select 
                          value={customFieldFilters.checkbox[campo.campo_key] === null ? "all" : customFieldFilters.checkbox[campo.campo_key] ? "true" : "false"} 
                          onValueChange={(val) => updateCustomFilter('checkbox', campo.campo_key, val === "all" ? null : val === "true")}
                        >
                          <SelectTrigger className="text-sm h-8">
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
      )}

      {/* Cartões em todas as larguras, no padrão de clientes/empresas */}
      {filteredAndSortedProdutos.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground text-sm border rounded-2xl">
          {hasActiveFilters ? "Nenhum produto encontrado com os filtros aplicados" : "Nenhum produto cadastrado"}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
          {filteredAndSortedProdutos.map((produto) => {
            const p = produto as any;
            const fichaCard = lerFicha(p.ficha_producao);
            const temFicha = fichaCard.materiais.length > 0 || fichaCard.etapas.length > 0;
            const fichaCompleta = temFicha && fichaCard.etapas.length > 0 && !validarFicha(fichaCard);
            const estoque = Number(p.estoque ?? 0);
            const minimo = Number(p.estoque_minimo ?? 0);
            const baixo = minimo > 0 && estoque < minimo;
            const preco = p.preco_tabela != null ? Number(p.preco_tabela).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "-";
            return (
              <div key={produto.id} role="button" tabIndex={0} onClick={() => handleEdit(produto)}
                onKeyDown={(ev) => { if (ev.key === "Enter") handleEdit(produto); }}
                className="rounded-2xl border border-border/50 bg-card shadow-sm p-3 flex flex-col gap-3 cursor-pointer hover:border-primary/50 hover:shadow-md transition-all min-w-0">
                <div className="flex items-start gap-3 min-w-0">
                  {produto.foto_url ? (
                    <img src={produto.foto_url} alt={produto.nome} className="w-14 h-14 object-cover rounded-lg shrink-0" />
                  ) : (
                    <div className="w-14 h-14 bg-muted rounded-lg flex items-center justify-center shrink-0">
                      <ImageIcon className="w-5 h-5 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-primary break-words leading-snug">{produto.nome}</div>
                    <div className="text-xs text-muted-foreground font-mono break-all mt-0.5">{p.codigo || "-"}</div>
                  </div>
                  <Badge variant={produto.ativo ? "default" : "secondary"} className="shrink-0 font-normal">{produto.ativo ? "Ativo" : "Inativo"}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/50 bg-muted/20 p-2">
                  <Badge variant={p.produzido ? "default" : "secondary"} className="gap-1 font-normal text-[11px]">
                    <Factory className="h-3 w-3 shrink-0" />{p.produzido ? "Produzido" : "Não produzido"}
                  </Badge>
                  <Badge variant={fichaCompleta ? "outline" : p.produzido ? "destructive" : "secondary"} className="gap-1 font-normal text-[11px] whitespace-normal">
                    {fichaCompleta ? <Check className="h-3 w-3 shrink-0" /> : <ClipboardPaste className="h-3 w-3 shrink-0" />}
                    {fichaCompleta ? "Regra de produção informada" : temFicha ? "Regra de produção incompleta" : "Regra de produção não informada"}
                  </Badge>
                </div>
                {(p.materia_prima || p.peca_manutencao || p.comercializavel) && (
                  <div className="flex flex-wrap gap-1">
                    {p.materia_prima && <Badge variant="outline" className="font-normal text-[10px]">Matéria-prima</Badge>}
                    {p.peca_manutencao && <Badge variant="outline" className="font-normal text-[10px]">Peça para manutenção</Badge>}
                    {p.comercializavel && <Badge variant="outline" className="font-normal text-[10px]">Comercializável</Badge>}
                  </div>
                )}
                <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
                  {[
                    ["Categoria", produto.categoria?.nome || "-"],
                    ["Grupo", produto.grupo?.nome || "-"],
                    ["Unidade", p.unidade || "-"],
                    ["Preço", preco],
                    ["NCM", p.ncm_ref?.codigo || p.ncm || "-"],
                  ].map(([label, valor]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground/70">{label}</dt>
                      <dd className="text-xs break-words text-foreground">{valor}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-border/40 mt-auto" onClick={(ev) => ev.stopPropagation()}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant={baixo ? "destructive" : "outline"}
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      title="Analisar saldo e cálculo de estoque por filial"
                      onClick={() => handleEdit(produto, "saldos_unidade")}
                    >
                      <Boxes className="w-3.5 h-3.5 shrink-0" />
                      <span>Saldo: {estoque}{p.unidade ? ` ${p.unidade}` : ""}</span>
                      {minimo > 0 && <span className="opacity-75">(mín. {minimo})</span>}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      title="Visualizar carga máxima em 3D e veículo ideal"
                      onClick={() => setProdutoCargaVisual(produto)}
                    >
                      <Truck className="w-3.5 h-3.5 shrink-0 text-primary" />
                      <span>Carga</span>
                    </Button>
                  </div>
                  <div className="flex shrink-0 justify-end">
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar" title="Editar" onClick={() => handleEdit(produto)}><Pencil className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Duplicar" title="Duplicar" onClick={() => handleDuplicate(produto)}><Copy className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" aria-label="Excluir" title="Excluir" onClick={() => setProdutoExcluir(produto)}><Trash2 className="w-4 h-4" /></Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DeleteConfirmDialog
        open={!!produtoExcluir}
        onOpenChange={aberto => { if (!aberto) setProdutoExcluir(null); }}
        onConfirm={handleDelete}
        title="Excluir produto"
        itemName={produtoExcluir?.nome}
      />
    </div>
  );
}

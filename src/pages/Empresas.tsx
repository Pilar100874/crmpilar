import { ExigenciasClienteProduto } from "@/components/empresas/ExigenciasClienteProduto";
import { ExigenciasRecebimento } from "@/components/empresas/ExigenciasRecebimento";
import { lerRecebimentoPalete } from "@/lib/orcamento/exigenciasRecebimento";
import { useAprovadorPedidos } from "@/hooks/useAprovadorPedidos";
import { lerPrecoDigitado } from "@/lib/orcamento/alcadaDesconto";
import { REGIMES_TRIBUTARIOS, normalizarRegime } from "@/lib/fiscal/regimeTributario";
import { CONTRIBUINTE_ICMS } from "@/lib/fiscal/motorFiscal";
import { carregarGerentesEAdministradores } from "@/lib/cadastros/gerentes";
import { useState, useEffect, useRef } from "react";
import { KeyRound } from "lucide-react";
import { VendedorAcessoTab } from "@/components/cadastros/VendedorAcessoTab";
import { geocodeAndSaveEmpresa } from "@/hooks/useGeocodingService";
import * as React from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DeleteWithDependenciesDialog } from "@/components/common/DeleteWithDependenciesDialog";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Badge } from "@/components/ui/badge";
import { Plus, MoreVertical, Trash2, Search, X, Loader2, Settings2, ArrowUpDown, ArrowUp, ArrowDown, Upload, Download, Pencil, Edit, GripVertical, Phone, Building2, Truck, UserCog, FileText, MapPin, ShieldCheck, Link2, ArrowLeft, AlertCircle, Eye, NotebookPen, Landmark } from "lucide-react";
import { NotasEntidadeDialog } from "@/components/notas/NotasEntidadeDialog";
import { VinculoViewDialog, type VinculoField } from "@/components/common/VinculoViewDialog";
import { FilteredCheckboxList } from "@/components/common/FilteredCheckboxList";
import { CadastroHeader } from "@/components/cadastros/CadastroHeader";
import { CadastroCardList } from "@/components/cadastros/CadastroCardList";

import { toast } from "@/lib/toast-config";
import { validateCPF, validateCNPJ, validateEmail, validateCEP, validateWhatsApp } from "@/lib/validators";
import { maskCPF, maskCNPJ, maskCEP, maskPhone, maskWhatsApp } from "@/lib/masks";
import { useAddressLookup } from "@/hooks/useAddressLookup";
import { useCNPJLookup } from "@/hooks/useCNPJLookup";
import { buscarCNPJ } from "@/lib/cadastros/cnpjService";
import { upperField, upperObject, isUppercaseExemptField } from "@/lib/cadastros/uppercase";
import { buscarCEP } from "@/lib/cadastros/cepService";
import { LookupStatusMessage, type LookupStatus } from "@/components/cadastros/LookupStatusMessage";
import { supabase } from "@/integrations/supabase/client";
import { exigirUsuarioCriador, vincularContatoAoCriador, vincularEmpresaAoCriador } from "@/lib/atendimento/vinculoCriador";
import { getEstabelecimentoId } from "@/lib/estabelecimentoUtils";
import { TableColumnsConfig, type TableColumn } from "@/components/config/TableColumnsConfig";
import { EmpresaFieldsCRUD } from "@/components/config/EmpresaFieldsCRUD";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { APIImportDialogEmpresas } from "@/components/config/APIImportDialogEmpresas";
import { SoftphoneDialog } from "@/components/softphone/SoftphoneDialog";
import { ConvertProspectDialog } from "@/components/empresas/ConvertProspectDialog";
import { EmpresaLocalizacaoTab } from "@/components/empresas/EmpresaLocalizacaoTab";
import { EmpresaAlertsBadge } from "@/components/empresas/EmpresaAlertsBadge";

import { UserCheck, Wallet, PackageCheck } from "lucide-react";
import { EmpresaFinanceiroTab } from "@/components/empresas/EmpresaFinanceiroTab";



interface CustomField {
  id: string;
  label: string;
  type: "text" | "email" | "phone" | "textarea" | "select" | "checkbox" | "date" | "number";
  category: "company" | "contact";
  options?: string[];
  required?: boolean;
  locked?: boolean;
}

interface Empresa {
  id: string;
  nome_fantasia: string;
  nome: string | null;
  cnpj: string | null;
  telefone: string | null;
  whatsapp: string | null;
  email: string | null;
  endereco: string | null;
  cidade: string | null;
  estado: string | null;
  cep: string | null;
  custom_fields: any;
  created_at?: string;
  emails_vinculados?: string[];
  whatsapps_vinculados?: string[];
}

interface Contato {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  custom_fields: any;
}

interface EmpresasProps {
  hideAdminButtons?: boolean;
  criarInicial?: boolean;
  variant?: "empresa" | "vendedor" | "transportadora";
  /** Modo embutido: abre direto o cadastro desta empresa na aba indicada */
  empresaIdInicial?: string;
  abaInicial?: string;
  onFecharEmbutido?: () => void;
  /** Filtro rápido por papel (cadastro unificado). */
  filtroPapel?: "todos" | "clientes" | "fornecedores";
}

export default function Empresas({ criarInicial = false, hideAdminButtons = false, variant = "empresa", empresaIdInicial, abaInicial, onFecharEmbutido, filtroPapel = "todos" }: EmpresasProps) {
  const podeDefinirCredito = useAprovadorPedidos();
  const entityConfig = {
    empresa: { singular: "Empresa", plural: "Empresas", tipo_cliente: "B2B", subtitle: "Gerencie sua carteira de clientes", showSegmento: true, showTipoCliente: true },
    vendedor: { singular: "Vendedor", plural: "Vendedores", tipo_cliente: "vendedor", subtitle: "Gerencie seus vendedores", showSegmento: true, showTipoCliente: false },
    transportadora: { singular: "Transportadora", plural: "Transportadoras", tipo_cliente: "transportadora", subtitle: "Gerencie suas transportadoras", showSegmento: false, showTipoCliente: false },
  }[variant];
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [showForm, setShowForm] = useState(criarInicial);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const pageSize = 20;
  const [empresasParaVincular, setEmpresasParaVincular] = useState<Array<{ id: string; nome_fantasia: string; nome: string; cnpj?: string }>>([]);
  const [editingEmpresa, setEditingEmpresa] = useState<Empresa | null>(null);
  const [notasEmpresa, setNotasEmpresa] = useState<Empresa | null>(null);
  const [estabelecimentoId, setEstabelecimentoId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("nao_prospect");
  const [filtroGerenteVendedor, setFiltroGerenteVendedor] = useState<string>("all");
  
  // Estados para confirmação de exclusão
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [empresaToDelete, setEmpresaToDelete] = useState<Empresa | null>(null);
  
  // Estados para CNPJ/CPF duplicado
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [duplicateEmpresa, setDuplicateEmpresa] = useState<Empresa | null>(null);
  const [duplicateSameVariant, setDuplicateSameVariant] = useState(false);


  const [usuarios, setUsuarios] = useState<Array<{ id: string; nome: string }>>([]);
  const [vendedoresLista, setVendedoresLista] = useState<Array<{ id: string; nome_fantasia: string; nome: string }>>([]);
  const [transportadorasLista, setTransportadorasLista] = useState<Array<{ id: string; nome_fantasia: string; nome: string }>>([]);
  const [vinculos, setVinculos] = useState<any[]>([]);
  const [segmentos, setSegmentos] = useState<Array<{ id: string; nome: string; is_prospect?: boolean }>>([]);
  
  // Estados para gerenciar vínculos na aba
  const [novosUsuariosVinculo, setNovosUsuariosVinculo] = useState<string[]>([]);
  const [novosVendedoresVinculo, setNovosVendedoresVinculo] = useState<string[]>([]);
  const [vendedorDoGerenteVinculo, setVendedorDoGerenteVinculo] = useState<string>("");
  const [novosSegmentosVinculo, setNovosSegmentosVinculo] = useState<string[]>([]);
  const [novasEmpresasVinculo, setNovasEmpresasVinculo] = useState<string[]>([]);
  const [novasTransportadorasVinculo, setNovasTransportadorasVinculo] = useState<string[]>([]);
  
  // Estado para dialog de importação via API
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  
  // Estado para softphone
  const [softphoneOpen, setSoftphoneOpen] = useState(false);
  const [convertProspect, setConvertProspect] = useState<Empresa | null>(null);
  const [softphoneNumber, setSoftphoneNumber] = useState("");
  
  // Estados para emails e WhatsApps vinculados
  const [emailsVinculados, setEmailsVinculados] = useState<string[]>([]);
  const [whatsappsVinculados, setWhatsappsVinculados] = useState<string[]>([]);

  // Gerenciamento de colunas da tabela
  const [tableColumns, setTableColumns] = useState<TableColumn[]>(() => {
    const saved = localStorage.getItem("empresasTableColumns");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return [
      { id: "actions", label: "Ações", visible: true, width: 120, locked: true },
      { id: "nome_fantasia", label: "Nome Fantasia", visible: true, width: 250, locked: true },
      { id: "nome", label: "Nome", visible: true, width: 250 },
      { id: "cnpj", label: "CNPJ", visible: true, width: 180 },
      { id: "telefone", label: "Telefone", visible: true, width: 150 },
      { id: "whatsapp", label: "WhatsApp", visible: false, width: 150 },
      { id: "email", label: "E-mail", visible: true, width: 250 },
      { id: "cidade", label: "Cidade", visible: false, width: 150 },
      { id: "estado", label: "UF", visible: false, width: 80 },
      { id: "endereco", label: "Endereço", visible: false, width: 220 },
      { id: "bairro", label: "Bairro", visible: false, width: 160 },
      { id: "cep", label: "CEP", visible: false, width: 120 },
      { id: "company_type", label: "Tipo", visible: false, width: 140 },
      { id: "tipo_cliente", label: "Tipo Cliente", visible: true, width: 100 },
      { id: "inscricao", label: "Inscrição", visible: false, width: 160 },
    ];
  });

  // Estado de ordenação
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

  useEffect(() => {
    localStorage.setItem("empresasTableColumns", JSON.stringify(tableColumns));
  }, [tableColumns]);

  // Estados do formulário
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formSnapshot, setFormSnapshot] = useState<string>("{}");
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("empresa");
  const [pendingTab, setPendingTab] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<null | (() => void)>(null);
  const isFormDirty = JSON.stringify(formData) !== formSnapshot;

  // Autosave de rascunho (localStorage)
  const draftKey = React.useMemo(
    () => `empresas_draft:${variant}:${editingEmpresa?.id ?? "new"}`,
    [variant, editingEmpresa?.id]
  );
  const [draftRestore, setDraftRestore] = useState<{ data: Record<string, any>; savedAt: number } | null>(null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<number | null>(null);

  const clearDraft = React.useCallback((key?: string) => {
    try { localStorage.removeItem(key ?? draftKey); } catch {}
    setLastDraftSavedAt(null);
  }, [draftKey]);

  // Salva rascunho automaticamente (debounced) enquanto o formulário está aberto e sujo
  useEffect(() => {
    if (!showForm || !isFormDirty) return;
    const t = setTimeout(() => {
      try {
        const payload = { data: formData, savedAt: Date.now(), snapshot: formSnapshot };
        localStorage.setItem(draftKey, JSON.stringify(payload));
        setLastDraftSavedAt(payload.savedAt);
      } catch {}
    }, 600);
    return () => clearTimeout(t);
  }, [formData, showForm, isFormDirty, draftKey, formSnapshot]);

  // Avisa ao fechar/recarregar a aba com alterações não salvas
  useEffect(() => {
    if (!showForm || !isFormDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [showForm, isFormDirty]);

  // Bloqueia navegação interna (mudança de rota) com alterações não salvas
  // useBlocker requer data router; app usa BrowserRouter. Stub no-op.
  const blocker: { state: string; reset: () => void; proceed: () => void } = {
    state: "unblocked",
    reset: () => {},
    proceed: () => {},
  };

  // Verifica se existe um rascunho salvo para a chave atual e oferece restauração
  const checkForDraft = React.useCallback((key: string, currentData: Record<string, any>) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const draftData = parsed?.data ?? {};
      if (JSON.stringify(draftData) === JSON.stringify(currentData)) {
        localStorage.removeItem(key);
        return;
      }
      setDraftRestore({ data: draftData, savedAt: parsed?.savedAt ?? Date.now() });
    } catch {
      try { localStorage.removeItem(key); } catch {}
    }
  }, [page, sortConfig, searchTerm, statusFilter, filtroGerenteVendedor, filtroPapel]);

  useEffect(() => { setPage(1); }, [searchTerm, statusFilter, variant, filtroGerenteVendedor]);

  // Campos obrigatórios fixos de empresa
  const [companyFields, setCompanyFields] = useState<CustomField[]>([
    { id: "company_type", label: "Tipo", type: "select", category: "company", options: ["Pessoa Física", "Pessoa Jurídica"], required: true, locked: false },
    { id: "tipo_cliente", label: "Tipo de Cliente", type: "select", category: "company", options: ["B2B", "B2C", "B2G"], required: true, locked: false },
    { id: "cpf_cnpj", label: "CPF/CNPJ", type: "text", category: "company", required: true, locked: false },
    { id: "company_name", label: "Nome", type: "text", category: "company", required: true, locked: true },
    { id: "company_fantasia", label: "Nome Fantasia", type: "text", category: "company", required: true, locked: true },
    { id: "pais", label: "País", type: "select", category: "company", options: ["Brasil", "Portugal", "Estados Unidos", "Argentina", "Chile", "Uruguai", "Paraguai", "Colômbia", "México", "Espanha", "Reino Unido", "Alemanha", "França", "Itália", "Japão", "China", "Canadá", "Outro"], required: true, locked: false },
    { id: "cep", label: "CEP / Código Postal", type: "text", category: "company", required: true, locked: false },
    { id: "address", label: "Endereço", type: "text", category: "company", required: true, locked: true },
    { id: "numero", label: "Número", type: "text", category: "company", required: false, locked: false },
    { id: "complemento", label: "Complemento", type: "text", category: "company", required: false, locked: false },
    { id: "neighborhood", label: "Bairro", type: "text", category: "company", required: true, locked: true },
    { id: "city", label: "Cidade", type: "text", category: "company", required: true, locked: true },
    { id: "state", label: "UF / Estado", type: "text", category: "company", required: true, locked: true },
    { id: "inscricao", label: "Inscrição", type: "text", category: "company", required: false, locked: true },
    { id: "telefone", label: "Telefone", type: "phone", category: "company", required: false, locked: true },
    { id: "whatsapp", label: "WhatsApp", type: "phone", category: "company", required: false, locked: true },
    { id: "email", label: "E-mail", type: "email", category: "company", required: false, locked: true },
    { id: "site", label: "Site", type: "text", category: "company", required: false, locked: true },
  ]);

  const [contactFields, setContactFields] = useState<CustomField[]>([
    { id: "name", label: "Nome", type: "text", category: "contact", required: true, locked: true },
    { id: "phone", label: "WhatsApp", type: "phone", category: "contact", required: true, locked: true },
    { id: "email", label: "E-mail", type: "email", category: "contact", required: true, locked: true },
    { id: "position", label: "Cargo", type: "text", category: "contact", required: false, locked: true },
  ]);

  // Estados para carregar/salvar configs no banco
const [fieldConfigsFromDB, setFieldConfigsFromDB] = useState<any[]>([]);

  // Lista final de campos para renderização (prioriza configurações do banco)
  const formFieldsToRender = React.useMemo(() => {
    if (fieldConfigsFromDB && fieldConfigsFromDB.length > 0) {
      // Regime tributário fica só na aba Inf. fiscal
      const mapped = fieldConfigsFromDB.filter((cfg: any) => cfg.field_id !== "tipo_de_tributacao").map((cfg: any): CustomField => {
        let optionsParsed: any = cfg.options;
        try {
          if (typeof optionsParsed === 'string') {
            optionsParsed = JSON.parse(optionsParsed);
          }
        } catch {}
        let opts: string[] | undefined;
        if (optionsParsed?.options && Array.isArray(optionsParsed.options)) {
          opts = optionsParsed.options;
        } else if (Array.isArray(optionsParsed)) {
          opts = optionsParsed;
        }
        if (cfg.field_id === 'company_type' && (!opts || opts.length === 0)) {
          opts = ['Pessoa Física', 'Pessoa Jurídica'];
        }
        return {
          id: cfg.field_id,
          label: cfg.field_label,
          type: cfg.field_type,
          category: 'company',
          options: opts,
          required: cfg.field_id === 'telefone' ? false : (cfg.field_id === 'company_fantasia' ? true : !!cfg.required),
          locked: !!cfg.locked,
        };
      });
      // Garante que campos padrão (ex.: whatsapp) apareçam mesmo em estabelecimentos
      // cujos form_field_configs foram criados antes do campo existir.
      const existingIds = new Set(mapped.map((f) => f.id));
      const missingStandard = companyFields.filter((f) => !existingIds.has(f.id));
      if (missingStandard.length === 0) return mapped;
      const result = [...mapped];
      const insertAfter = (afterId: string, f: CustomField) => {
        const idx = result.findIndex((x) => x.id === afterId);
        if (idx >= 0) result.splice(idx + 1, 0, f);
        else result.push(f);
      };
      for (const f of missingStandard) {
        if (f.id === 'whatsapp') insertAfter('telefone', f);
        else if (f.id === 'pais') {
          const idx = result.findIndex((x) => x.id === 'cep');
          if (idx >= 0) result.splice(idx, 0, f); else result.push(f);
        }
        else if (f.id === 'numero') insertAfter('address', f);
        else if (f.id === 'complemento') insertAfter('numero', f);
        else result.push(f);
      }
      return result;
    }
    return companyFields;
  }, [fieldConfigsFromDB, companyFields]);

  // Carregar configurações de campos de empresa do banco
  const loadFieldConfigs = async (estabId: string) => {
    console.log('🔄 Carregando configs do banco...');
    const { data, error } = await supabase
      .from('form_field_configs')
      .select('*')
      .eq('estabelecimento_id', estabId)
      .eq('form_type', 'empresa')
      .order('field_order');

    if (error) {
      console.error('❌ Erro ao carregar configs:', error);
      return;
    }

    if (data && data.length > 0) {
      console.log('✅ Configs carregadas:', data.map(d => ({ 
        id: d.field_id, 
        required: d.required,
        locked: d.locked 
      })));
      
      setFieldConfigsFromDB([...data]); // Force new array reference
      
      // Atualizar companyFields com os dados do banco
      setCompanyFields(prev => prev.map(field => {
        const dbConfig = data.find((c: any) => c.field_id === field.id);
        if (dbConfig) {
          return {
            ...field,
            required: field.id === 'telefone' ? false : dbConfig.required,
            locked: dbConfig.locked,
          };
        }
        return field;
      }));
      
      // Carregar também os campos de contato
      await loadContactFieldConfigs(estabId);

      // Atualizar colunas da tabela com campos customizados
      const customFieldColumns = data
        .map((cfg: any): TableColumn => ({
          id: cfg.field_id,
          label: cfg.field_label,
          visible: false,
          width: 150,
        }));

      // Mesclar com colunas existentes (sem perder customizações)
      setTableColumns(prev => {
        const existingIds = new Set(prev.map(c => c.id));
        const toAdd = customFieldColumns.filter(c => !existingIds.has(c.id));
        return [...prev, ...toAdd];
      });
    } else {
      // Se não tem configs no banco, criar padrão
      await createDefaultFieldConfigs(estabId);
    }
  };

  // Carregar configurações de campos de contato do banco
  const loadContactFieldConfigs = async (estabId: string) => {
    console.log('🔄 Carregando campos de contato do banco...');
    const { data, error } = await supabase
      .from('form_field_configs')
      .select('*')
      .eq('estabelecimento_id', estabId)
      .eq('form_type', 'contato')
      .order('field_order');

    if (error) {
      console.error('❌ Erro ao carregar campos de contato:', error);
      return;
    }

    if (data && data.length > 0) {
      console.log('✅ Campos de contato carregados:', data.length);
      const mappedFields: CustomField[] = data.map((campo) => {
        const options = campo.options as any;
        return {
          id: campo.field_id,
          label: campo.field_label,
          type: campo.field_type as CustomField["type"],
          category: "contact",
          options: options?.options || [],
          required: campo.required || false,
          locked: campo.locked || false,
        };
      });
      setContactFields(mappedFields);
    }
  };

  const createDefaultFieldConfigs = async (estabId: string) => {
    const defaultConfigs = companyFields.map((field, index) => ({
      estabelecimento_id: estabId,
      form_type: 'empresa',
      field_id: field.id,
      field_label: field.label,
      field_type: field.type,
      required: field.required || false,
      locked: field.locked || false,
      field_order: index,
      options: field.options ? JSON.stringify(field.options) : null,
    }));

    const { error } = await supabase
      .from('form_field_configs')
      .insert(defaultConfigs);

    if (error) {
      console.error('Erro ao criar configs padrão:', error);
    } else {
      loadFieldConfigs(estabId);
    }
  };

  const updateFieldConfig = async (fieldId: string, updates: { required?: boolean; locked?: boolean }) => {
    if (!estabelecimentoId) return;

    const { error } = await supabase
      .from('form_field_configs')
      .update(updates)
      .eq('estabelecimento_id', estabelecimentoId)
      .eq('form_type', 'empresa')
      .eq('field_id', fieldId);

    if (error) {
      console.error('Erro ao atualizar config:', error);
      toast.error('Erro ao salvar configuração');
      return;
    }

    // Atualizar estado local
    setCompanyFields(prev => prev.map(field => 
      field.id === fieldId ? { ...field, ...updates } : field
    ));
    
    toast.success('Configuração salva!');
  };

  // Estados para vincular contatos
  const [contatos, setContatos] = useState<Contato[]>([]);
  const [contatosVinculados, setContatosVinculados] = useState<any[]>([]);
  const [novosContatosVinculo, setNovosContatosVinculo] = useState<string[]>([]);
  const [viewingVinculo, setViewingVinculo] = useState<{ title: string; subtitle?: string; fields: VinculoField[] } | null>(null);
  const [buscaContato, setBuscaContato] = useState("");
  const [contatosFiltrados, setContatosFiltrados] = useState<Contato[]>([]);
  const [criarNovoContato, setCriarNovoContato] = useState(false);

  // Lookup hooks
  const { lookupCEP, loading: cepLoading } = useAddressLookup();
  const { lookupCNPJ, loading: cnpjLoading } = useCNPJLookup();
  const cnpjDebounceRef = React.useRef<number | null>(null);
  const cepDebounceRef = React.useRef<number | null>(null);
  const [cnpjStatus, setCnpjStatus] = useState<LookupStatus>("idle");
  const [cepStatus, setCepStatus] = useState<LookupStatus>("idle");

  // Carregar estabelecimento
  useEffect(() => {
    const fetchEstabelecimento = async () => {
      const estabId = await getEstabelecimentoId();
      setEstabelecimentoId(estabId);
      if (estabId) {
        fetchEmpresas(estabId);
        fetchContatos(estabId);
        loadFieldConfigs(estabId);
        fetchSegmentos(estabId);
      }
    };
    fetchEstabelecimento();
  }, [page, sortConfig, searchTerm, statusFilter, filtroGerenteVendedor, filtroPapel]);

  // Detectar se há um ID de empresa para editar vindo da navegação (via state ou URL params)
  useEffect(() => {
    const state = location.state as { editEmpresaId?: string };
    const idFromUrl = searchParams.get('id');
    const empresaIdToEdit = state?.editEmpresaId || idFromUrl;
    
    if (empresaIdToEdit && empresas.length > 0) {
      const empresaToEdit = empresas.find(e => e.id === empresaIdToEdit);
      if (empresaToEdit) {
        handleEditEmpresa(empresaToEdit);
        // Limpar o state após usar
        window.history.replaceState({}, document.title);
      }
    }
  }, [location.state, searchParams, empresas]);

    const fetchEmpresas = async (estabId: string) => {
    try {
      setLoading(true);
      let query: any = supabase
        .from('empresas')
        .select('*', { count: 'exact' })
        .eq('estabelecimento_id', estabId);

      if (variant === "empresa") {
        query = query.not('tipo_cliente', 'in', '("vendedor","transportadora")');
        if (filtroPapel === "clientes") query = query.eq('eh_cliente' as any, true);
        if (filtroPapel === "fornecedores") query = query.eq('eh_fornecedor' as any, true);
      } else {
        query = query.eq('tipo_cliente', entityConfig.tipo_cliente);
      }

      if (searchTerm) {
        const search = `%${searchTerm}%`;
        query = query.or(`nome_fantasia.ilike.${search},nome.ilike.${search},cnpj.ilike.${search}`);
      }

      if (variant === "vendedor" && filtroGerenteVendedor !== "all") {
        const { data: vincGer } = await supabase
          .from('empresa_vinculos')
          .select('empresa_id')
          .eq('estabelecimento_id', estabId)
          .eq('usuario_id', filtroGerenteVendedor)
          .is('auto_via_vendedor_id', null);
        const idsVend = Array.from(new Set((vincGer || []).map((v: any) => v.empresa_id).filter(Boolean)));
        query = query.in('id', idsVend.length ? idsVend : ['00000000-0000-0000-0000-000000000000']);
      }

      if (statusFilter !== "all" && variant === "empresa") {
        if (statusFilter === "nao_prospect") query = query.neq('status_comercial', 'prospect');
        else if (statusFilter === "somente_prospect") query = query.eq('status_comercial', 'prospect');
        else query = query.eq('status_comercial', statusFilter);
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      const { data, count, error } = await query
        .range(from, to)
        .order(sortConfig?.key || 'nome_fantasia', { ascending: sortConfig?.direction !== 'desc' });

      if (error) throw error;
      setEmpresas(data || []);
      setTotalCount(count || 0);

    // Carregar usuários
    try {
      setUsuarios((await carregarGerentesEAdministradores(estabId)) as any);
    } catch (e) { console.error(e); }

    // Carregar vendedores (empresas com tipo_cliente = vendedor)
    const { data: vendedoresData } = await supabase
      .from('empresas')
      .select('id, nome_fantasia, nome')
      .eq('estabelecimento_id', estabId)
      .eq('tipo_cliente', 'vendedor')
      .order('nome_fantasia');
    setVendedoresLista(vendedoresData || []);

    // Carregar transportadoras (empresas com tipo_cliente = transportadora)
    const { data: transportadorasData } = await supabase
      .from('empresas')
      .select('id, nome_fantasia, nome')
      .eq('estabelecimento_id', estabId)
      .eq('tipo_cliente', 'transportadora')
      .order('nome_fantasia');
    setTransportadorasLista(transportadorasData || []);

    // Carregar empresas reais (para uso na aba de vínculos em vendedor/transportadora)
    if (variant !== "empresa") {
      const { data: empresasReaisData } = await supabase
        .from('empresas')
        .select('id, nome_fantasia, nome, cnpj')
        .eq('estabelecimento_id', estabId)
        .not('tipo_cliente', 'in', '("vendedor","transportadora")')
        .order('nome_fantasia');
      setEmpresasParaVincular(empresasReaisData || []);
    } else {
      setEmpresasParaVincular([]);
    }

    // Carregar vínculos
    const { data: vinculosData, error: vinculosError } = await supabase
      .from('empresa_vinculos')
      .select('*')
      .eq('estabelecimento_id', estabId);

    if (!vinculosError) {
      setVinculos(vinculosData || []);
    }
    } catch (e) {
      console.error('Erro ao carregar empresas:', e);
      toast.error('Erro ao carregar empresas');
    } finally {
      setLoading(false);
    }
  };


  const fetchContatos = async (estabId: string) => {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .eq('estabelecimento_id', estabId)
      .order('nome');

    if (error) {
      console.error('Erro ao carregar contatos:', error);
      return;
    }

    setContatos(data || []);
  };
  
  const fetchSegmentos = async (estabId: string) => {
    const { data, error } = await supabase
      .from('segmentos')
      .select('id, nome, is_prospect')
      .eq('estabelecimento_id', estabId)
      .order('nome');

    if (error) {
      console.error('Erro ao carregar segmentos:', error);
      return;
    }

    setSegmentos((data as any) || []);
  };
  
  // Filtrar contatos na busca (lista todos quando busca vazia)
  useEffect(() => {
    const termo = buscaContato.trim().toLowerCase();
    const jaVinculadosIds = new Set(contatosVinculados.map((v: any) => v?.contato?.id).filter(Boolean));
    const base = contatos.filter(c => !jaVinculadosIds.has(c.id));
    if (!termo) {
      setContatosFiltrados(base);
    } else {
      const termoNumerico = termo.replace(/\D/g, '');
      const filtrados = base.filter(c => {
        const nomeMatch = c.nome?.toLowerCase().includes(termo);
        const emailMatch = c.email?.toLowerCase().includes(termo);
        const telefoneMatch = termoNumerico && c.telefone?.replace(/\D/g, '').includes(termoNumerico);
        return nomeMatch || emailMatch || telefoneMatch;
      });
      setContatosFiltrados(filtrados);
    }
  }, [buscaContato, contatos, contatosVinculados]);

  // Modo embutido: carrega a empresa direto pelo id e abre na aba solicitada
  const embutidoAbertoRef = useRef(false);
  useEffect(() => {
    if (!empresaIdInicial || embutidoAbertoRef.current) return;
    embutidoAbertoRef.current = true;
    (async () => {
      const { data } = await supabase.from("empresas").select("*").eq("id", empresaIdInicial).maybeSingle();
      if (!data) { toast.error("Empresa não encontrada"); onFecharEmbutido?.(); return; }
      await handleEditEmpresa(data as any);
      if (abaInicial) setActiveTab(abaInicial);
    })();
  }, [empresaIdInicial]);
  const showFormAnteriorRef = useRef(false);
  useEffect(() => {
    if ((empresaIdInicial || criarInicial) && showFormAnteriorRef.current && !showForm) onFecharEmbutido?.();
    showFormAnteriorRef.current = showForm;
  }, [showForm]);

  const handleEditEmpresa = async (empresa: Empresa) => {
    setEditingEmpresa(empresa);
    
    // Carregar dados da empresa no formulário
    const data: Record<string, any> = {
      company_type: empresa.custom_fields?.company_type || "Pessoa Jurídica",
      tipo_cliente: (empresa as any).tipo_cliente || "B2B",
      tipo_vendedor: (empresa as any).tipo_vendedor || "representante",
      cpf_cnpj: empresa.cnpj || "",
      company_name: empresa.nome || "",
      company_fantasia: empresa.nome_fantasia || "",
      telefone: empresa.telefone || "",
      whatsapp: (empresa as any).whatsapp || "",
      email: empresa.email || "",
      cep: empresa.cep || "",
      address: empresa.endereco || "",
      numero: (empresa as any).numero || empresa.custom_fields?.numero || "",
      complemento: (empresa as any).complemento || empresa.custom_fields?.complemento || "",
      pais: (empresa as any).pais || empresa.custom_fields?.pais || "Brasil",
      city: empresa.cidade || "",
      state: empresa.estado || "",
      neighborhood: (empresa as any).bairro || empresa.custom_fields?.neighborhood || "",
      inscricao: empresa.custom_fields?.inscricao || "",
      site: (empresa as any).site || empresa.custom_fields?.site || "",
      // Qualificação
      contato_nome: (empresa as any).contato_nome || "",
      contato_cargo: (empresa as any).contato_cargo || "",
      contato_email: (empresa as any).contato_email || "",
      contato_telefone: (empresa as any).contato_telefone || "",
      porte: (empresa as any).porte || "",
      faturamento_estimado: (empresa as any).faturamento_estimado || "",
      funcionarios_estimado: (empresa as any).funcionarios_estimado || "",
      data_fundacao: (empresa as any).data_fundacao || "",
      situacao_cadastral: (empresa as any).situacao_cadastral || "",
      score_prospect: (empresa as any).score_prospect ?? "",
      score_motivo: (empresa as any).score_motivo || "",
      prioridade: (empresa as any).prioridade || "",
      produtos_interesse: Array.isArray((empresa as any).produtos_interesse) ? (empresa as any).produtos_interesse.join(", ") : ((empresa as any).produtos_interesse || ""),
      tags: Array.isArray((empresa as any).tags) ? (empresa as any).tags.join(", ") : ((empresa as any).tags || ""),
      observacoes_internas: (empresa as any).observacoes_internas || "",
      eh_cliente: (empresa as any).eh_cliente ?? true,
      eh_fornecedor: (empresa as any).eh_fornecedor ?? false,
      eh_vendedor: (empresa as any).eh_vendedor ?? false,
      eh_transportadora: (empresa as any).eh_transportadora ?? false,
      regime_tributario: (empresa as any).regime_tributario || "",
      inscricao_estadual: (empresa as any).inscricao_estadual || "",
      recebimento_palete: lerRecebimentoPalete((empresa as any).recebimento_palete),
      exige_ordem_compra: !!(empresa as any).exige_ordem_compra,
      limite_credito: (empresa as any).limite_credito == null ? "" : Number((empresa as any).limite_credito).toLocaleString("pt-BR", { minimumFractionDigits: 2 }),
      contribuinte_icms: (empresa as any).contribuinte_icms || "",
      consumidor_final: (empresa as any).consumidor_final ?? false,
      inscricao_suframa: (empresa as any).inscricao_suframa || "",
      cnae_fiscal: (empresa as any).cnae_fiscal || "",
    };

    
    // Carregar campos customizados do custom_fields
    if (empresa.custom_fields) {
      Object.keys(empresa.custom_fields).forEach(key => {
        if (!data[key]) {
          data[key] = empresa.custom_fields[key];
        }
      });
    }
    
    // Qualquer valor que venha do banco é exibido em CAIXA ALTA
    Object.assign(data, upperObject(data));
    if (!String(data.company_fantasia || "").trim()) {
      data.company_fantasia = String(data.company_name || "");
    }
    // Vendedor: carregar gerente responsável vinculado
    if (variant === "vendedor") {
      const { data: vincGerente } = await supabase
        .from('empresa_vinculos')
        .select('usuario_id')
        .eq('empresa_id', empresa.id)
        .not('usuario_id', 'is', null)
        .is('auto_via_vendedor_id', null)
        .limit(1)
        .maybeSingle();
      data.gerente_usuario_id = vincGerente?.usuario_id || "";
    }

    setFormData(data);
    setFormSnapshot(JSON.stringify(data));

    // Carregar contatos vinculados
    const { data: vinculos } = await supabase
      .from('customer_empresas')
      .select(`
        id,
        cargo,
        departamento,
        is_primary,
        customers:customer_id (
          id,
          nome,
          telefone,
          email,
          custom_fields
        )
      `)
      .eq('empresa_id', empresa.id);

    if (vinculos) {
      setContatosVinculados(vinculos.map((v: any) => ({
        ...v,
        contato: v.customers
      })));
    }

    // Carregar emails e WhatsApps vinculados
    setEmailsVinculados(empresa.emails_vinculados || []);
    setWhatsappsVinculados(empresa.whatsapps_vinculados || []);

    setShowForm(true);
    setActiveTab("empresa");
    setPendingTab(null);
    // Verificar rascunho salvo para este cadastro
    setTimeout(() => {
      checkForDraft(`empresas_draft:${variant}:${empresa.id}`, data);
    }, 0);
  };

  const handleDeleteEmpresa = (id: string) => {
    const empresa = empresas.find(e => e.id === id);
    if (!empresa) return;
    
    setEmpresaToDelete(empresa);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteEmpresa = async () => {
    if (!empresaToDelete) return;

    try {
      // Verificar se há orçamentos vinculados
      const { data: orcamentos, error: orcamentosError } = await supabase
        .from('orcamentos')
        .select('id')
        .eq('empresa_id', empresaToDelete.id)
        .limit(1);

      if (orcamentosError) {
        console.error('Erro ao verificar orçamentos:', orcamentosError);
      }

      if (orcamentos && orcamentos.length > 0) {
        toast.error(`Não é possível excluir ${variant === 'vendedor' ? 'este vendedor' : variant === 'transportadora' ? 'esta transportadora' : 'esta empresa'} pois existem orçamentos vinculados`);
        setDeleteDialogOpen(false);
        setEmpresaToDelete(null);
        return;
      }

      // Deletar vínculos com contatos
      const { error: vinculosError } = await supabase
        .from('customer_empresas')
        .delete()
        .eq('empresa_id', empresaToDelete.id);

      if (vinculosError) {
        toast.error("Erro ao remover vínculos da empresa");
        console.error(vinculosError);
        return;
      }

      // Deletar a empresa
      const { error } = await supabase
        .from('empresas')
        .delete()
        .eq('id', empresaToDelete.id);

      if (error) {
        toast.error(`Erro ao excluir ${variant === 'vendedor' ? 'vendedor' : variant === 'transportadora' ? 'transportadora' : 'empresa'}`);
        console.error(error);
        return;
      }

      const tipoLabel = variant === 'vendedor' ? 'Vendedor excluído' : variant === 'transportadora' ? 'Transportadora excluída' : 'Empresa excluída';
      toast.success(`${tipoLabel}!`);
      setDeleteDialogOpen(false);
      setEmpresaToDelete(null);
      if (estabelecimentoId) fetchEmpresas(estabelecimentoId);
    } catch (err) {
      toast.error("Erro ao excluir empresa");
      console.error(err);
    }
  };

  const handleFieldChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setFieldErrors(prev => ({ ...prev, [field]: '' }));
  };

  const closeForm = () => {
    clearDraft();
    setShowForm(false);
    setFormSnapshot("{}");
    setActiveTab("empresa");
    setPendingTab(null);
  };

  const requestCloseForm = () => {
    if (isFormDirty) {
      setPendingTab(null);
      setPendingAction(null);
      setDiscardDialogOpen(true);
    } else {
      closeForm();
    }
  };

  // Executa uma ação (abrir novo/editar outro) confirmando descarte se houver alterações
  const runWithDirtyGuard = (action: () => void) => {
    if (showForm && isFormDirty) {
      setPendingTab(null);
      setPendingAction(() => action);
      setDiscardDialogOpen(true);
    } else {
      action();
    }
  };


  const handleTabChange = (value: string) => {
    if (isFormDirty && value !== activeTab) {
      setPendingTab(value);
      setDiscardDialogOpen(true);
    } else {
      setActiveTab(value);
      setPendingTab(null);
    }
  };


  
  const checkDuplicateCnpjCpf = async (cnpjCpf: string) => {
    if (!estabelecimentoId) return;
    
    // Limpar formatação
    const cleanValue = cnpjCpf.replace(/\D/g, '');
    if (cleanValue.length < 11) return; // Aguardar entrada completa
    
    // Verificar se é uma edição do mesmo registro
    if (editingEmpresa && editingEmpresa.cnpj?.replace(/\D/g, '') === cleanValue) {
      return;
    }
    
    // Busca em TODOS os cadastros (empresas, vendedores, transportadoras) para agilizar preenchimento
    const { data, error } = await supabase
      .from('empresas')
      .select('*')
      .eq('estabelecimento_id', estabelecimentoId);

    if (error) {
      console.error('Erro ao verificar CNPJ/CPF:', error);
      return;
    }

    const matches = (data || []).filter(emp => emp.cnpj?.replace(/\D/g, '') === cleanValue);
    if (matches.length === 0) return;

    const isSameVariant = (emp: any) => {
      const tc = emp.tipo_cliente;
      if (variant === 'vendedor') return tc === 'vendedor';
      if (variant === 'transportadora') return tc === 'transportadora';
      return tc !== 'vendedor' && tc !== 'transportadora';
    };

    // Se já existe no mesmo tipo → bloqueia. Caso contrário → oferece preenchimento a partir de outro tipo.
    const sameVariant = matches.find(isSameVariant);
    const duplicate = sameVariant || matches[0];
    setDuplicateEmpresa(duplicate);
    setDuplicateSameVariant(!!sameVariant);
    setDuplicateDialogOpen(true);

  };

  const handleCEPLookup = async (cep: string) => {
    const digits = (cep || "").replace(/\D/g, "");
    if (digits.length !== 8) {
      setCepStatus(digits.length === 0 ? "idle" : "invalid");
      return;
    }
    setCepStatus("loading");
    try {
      const result = await buscarCEP(cep);
      if (result) {
        setFormData(prev => ({
          ...prev,
          cep: maskCEP(result.cep),
          address: (result.logradouro || prev.address || "").toUpperCase(),
          neighborhood: (result.bairro || prev.neighborhood || "").toUpperCase(),
          city: (result.cidade || "").toUpperCase(),
          state: (result.uf || "").toUpperCase(),
        }));
        setCepStatus("ok");
        setTimeout(() => {
          const el = document.getElementById("numero") as HTMLInputElement | null;
          el?.focus();
        }, 60);
      } else {
        setCepStatus("notfound");
      }
    } catch {
      setCepStatus("error");
    }
  };

  const handleCNPJLookup = async (cnpj: string) => {
    const digits = (cnpj || "").replace(/\D/g, "");
    if (digits.length === 0) { setCnpjStatus("idle"); return; }
    if (digits.length !== 14) { setCnpjStatus("invalid"); return; }
    setCnpjStatus("loading");
    try {
      const result = await buscarCNPJ(cnpj);
      if (!result) { setCnpjStatus("notfound"); return; }
      const cepMasked = result.cep ? maskCEP(result.cep) : "";
      const up = (v: any) => (typeof v === "string" ? v.toUpperCase() : v);
      setFormData(prev => ({
        ...prev,
        company_name: up(result.razaoSocial || prev.company_name),
        company_fantasia: up(result.nomeFantasia || prev.company_fantasia || result.razaoSocial || ""),
        telefone: result.telefone ? maskWhatsApp(result.telefone) : prev.telefone,
        email: result.email || prev.email,
        cep: cepMasked || prev.cep,
        address: up(result.logradouro || prev.address),
        numero: up(result.numero || prev.numero),
        complemento: up(result.complemento || prev.complemento),
        neighborhood: up(result.bairro || prev.neighborhood),
        data_fundacao: result.dataAbertura || prev.data_fundacao,
        situacao_cadastral: up(result.situacaoCadastral || prev.situacao_cadastral),
        porte: result.porte || prev.porte,
        natureza_juridica: up(result.naturezaJuridica || prev.natureza_juridica),
        capital_social: result.capitalSocial ?? prev.capital_social,
        regime_tributario: (result.optanteMei ? "mei" : result.optanteSimples ? "simples_nacional" : normalizarRegime(result.regimeTributario)) || prev.regime_tributario,
        optante_mei: result.optanteMei ?? prev.optante_mei,
        optante_simples: result.optanteSimples ?? prev.optante_simples,
        pais: result.pais || prev.pais || "Brasil",
      }));
      setCnpjStatus("ok");
      if (cepMasked && cepMasked.replace(/\D/g, '').length === 8) {
        await handleCEPLookup(cepMasked);
      }
    } catch {
      setCnpjStatus("error");
    }
  };



  const handleAddContatoVinculado = async (contatoId: string) => {
    const contato = contatos.find(c => c.id === contatoId);
    if (!contato) return;

    const jaVinculado = contatosVinculados.some(v => v.contato?.id === contatoId);
    if (jaVinculado) {
      toast.error("Contato já vinculado!");
      return;
    }

    if (editingEmpresa) {
      const { error } = await supabase
        .from('customer_empresas')
        .insert([{
          customer_id: contatoId,
          empresa_id: editingEmpresa.id,
          is_primary: contatosVinculados.length === 0
        }]);

      if (error) {
        toast.error("Erro ao vincular contato");
        return;
      }

      await supabase
        .from('customers')
        .update({ tipo_operador: true })
        .eq('id', contatoId);
      
      // Recarregar empresas para atualizar contatos vinculados
      if (estabelecimentoId) {
        await fetchEmpresas(estabelecimentoId);
      }
    }

    setContatosVinculados(prev => [...prev, { contato, cargo: "", departamento: "", is_primary: prev.length === 0 }]);
    setBuscaContato("");
    toast.success("Contato vinculado! O vínculo também aparecerá no cadastro do contato.");
  };

  const handleAddContatosSelecionados = async () => {
    const ids = novosContatosVinculo.filter(id => !contatosVinculados.some(v => v.contato?.id === id));
    if (ids.length === 0) { toast.error("Selecione pelo menos um contato"); return; }
    const novos = ids.map(id => contatos.find(c => c.id === id)).filter(Boolean) as any[];
    if (editingEmpresa) {
      const base = contatosVinculados.length;
      const { error } = await supabase.from('customer_empresas').insert(
        novos.map((c, i) => ({ customer_id: c.id, empresa_id: editingEmpresa.id, is_primary: base === 0 && i === 0 }))
      );
      if (error) { toast.error("Erro ao vincular contatos"); return; }
      await supabase.from('customers').update({ tipo_operador: true }).in('id', novos.map(c => c.id));
      if (estabelecimentoId) await fetchEmpresas(estabelecimentoId);
    }
    setContatosVinculados(prev => [...prev, ...novos.map((contato, i) => ({ contato, cargo: "", departamento: "", is_primary: prev.length === 0 && i === 0 }))]);
    setNovosContatosVinculo([]);
    toast.success(`${novos.length} contato(s) vinculado(s)!`);
  };

  const handleRemoveContatoVinculado = async (index: number) => {
    const vinculo = contatosVinculados[index];
    
    if (vinculo.id && editingEmpresa) {
      await supabase
        .from('customer_empresas')
        .delete()
        .eq('id', vinculo.id);

      const { data: outrosVinculos } = await supabase
        .from('customer_empresas')
        .select('id')
        .eq('customer_id', vinculo.contato.id);

      if (!outrosVinculos || outrosVinculos.length === 0) {
        await supabase
          .from('customers')
          .update({ tipo_operador: false })
          .eq('id', vinculo.contato.id);
      }
    }

    setContatosVinculados(prev => prev.filter((_, i) => i !== index));
    toast.success("Contato desvinculado!");
  };

  const handleSaveEmpresa = async () => {
    // Sugestão automática: se não informado, "Como prefere ser chamado" recebe o Nome
    if (!String(formData.company_fantasia || "").trim() && String(formData.company_name || "").trim()) {
      formData.company_fantasia = String(formData.company_name).toUpperCase();
      setFormData(prev => ({ ...prev, company_fantasia: String(prev.company_name || "").toUpperCase() }));
    }
    const errors: Record<string, string> = {};

    const isBrasil = (formData.pais || "Brasil") === "Brasil";

    // Validar campos obrigatórios da empresa com base na configuração
    const requiredIds = formFieldsToRender.filter(f => f.required).map(f => f.id);
    requiredIds.forEach((fieldId) => {
      // Fora do Brasil, CEP não é obrigatório (país pode não ter código postal padronizado)
      if (!isBrasil && fieldId === "cep") return;
      if (!formData[fieldId]?.toString().trim()) {
        errors[fieldId] = "Campo obrigatório";
      }
    });

    if (formData.cpf_cnpj) {
      if (formData.company_type === "Pessoa Física" && !validateCPF(formData.cpf_cnpj)) {
        errors.cpf_cnpj = "CPF inválido";
      }
      if (formData.company_type === "Pessoa Jurídica" && !validateCNPJ(formData.cpf_cnpj)) {
        errors.cpf_cnpj = "CNPJ inválido";
      }
    }

    if (isBrasil && formData.cep && !validateCEP(formData.cep)) {
      errors.cep = "CEP inválido";
    }

    // Vendedor: vínculo com um gerente é obrigatório
    if (variant === "vendedor" && !String(formData.tipo_vendedor || "").trim()) {
      errors.tipo_vendedor = "Selecione o tipo de vendedor";
    }
    if (variant === "vendedor" && !String(formData.gerente_usuario_id || "").trim()) {
      errors.gerente_usuario_id = "Selecione o gerente responsável";
    }

    // Empresa nova: vínculo com gerente e vendedor é obrigatório
    if (variant === "empresa" && !editingEmpresa) {
      if (!String(formData.gerente_usuario_id || "").trim()) errors.gerente_usuario_id = "Selecione o gerente responsável";
    }

    if (formData.email && !validateEmail(formData.email)) {
      errors.email = "E-mail inválido";
    }

    // Se criar novo contato, validar seus campos
    if (criarNovoContato) {
      if (!formData.contact_name?.trim()) errors.contact_name = "Nome obrigatório";
      if (!formData.contact_phone?.trim()) errors.contact_phone = "Telefone obrigatório";
      if (!formData.contact_email?.trim()) errors.contact_email = "E-mail obrigatório";
      if (formData.contact_email && !validateEmail(formData.contact_email)) {
        errors.contact_email = "E-mail inválido";
      }
      if (formData.contact_phone && !validateWhatsApp(formData.contact_phone)) {
        errors.contact_phone = "WhatsApp inválido";
      }
    }

    // Dados fiscais obrigatórios para faturamento
    if (variant === "empresa") {
      const faltas: string[] = [];
      const vazio = (v: unknown) => !String(v ?? "").trim();
      if (vazio(formData.regime_tributario)) faltas.push("regime tributário");
      if (vazio(formData.contribuinte_icms)) faltas.push("contribuinte de ICMS");
      if (vazio(formData.inscricao_estadual) && formData.contribuinte_icms !== "9") faltas.push("inscrição estadual (ou ISENTO)");
      if (vazio(formData.cpf_cnpj)) faltas.push("CPF/CNPJ");
      if (isBrasil) for (const [c, n] of [["cep", "CEP"], ["address", "endereço"], ["numero", "número"], ["city", "cidade"], ["state", "UF"]] as const) if (vazio(formData[c])) { faltas.push(n); errors[c] = "Campo obrigatório"; }
      if (faltas.length) {
        setFieldErrors(errors);
        toast.error(`Dados fiscais obrigatórios: ${faltas.join(", ")}`);
        // A validação pode levar o usuário à aba fiscal sem acionar o aviso de descarte:
        // nenhum dado será perdido nessa navegação interna do formulário.
        if (["regime tributário", "contribuinte de ICMS", "inscrição estadual (ou ISENTO)"].some(f => faltas.includes(f))) {
          setActiveTab("fiscal");
          setPendingTab(null);
        }
        return;
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error("Preencha todos os campos obrigatórios corretamente");
      return;
    }

    try {
      const estabId = await getEstabelecimentoId();
      if (!estabId) {
        toast.error("Selecione um estabelecimento");
        return;
      }

      // Separar campos padrão de campos customizados
      const standardFields = ['company_type', 'tipo_cliente', 'tipo_vendedor', 'cpf_cnpj', 'company_name', 'company_fantasia', 'cep', 'address', 'numero', 'complemento', 'pais', 'city', 'neighborhood', 'state', 'inscricao', 'telefone', 'whatsapp', 'email', 'site'];
      const qualificationFields = ['contato_nome','contato_cargo','contato_email','contato_telefone','porte','faturamento_estimado','funcionarios_estimado','data_fundacao','situacao_cadastral','score_prospect','score_motivo','prioridade','produtos_interesse','tags','observacoes_internas'];
      const customFieldsData: any = {
        company_type: formData.company_type,
        neighborhood: formData.neighborhood,
        inscricao: formData.inscricao,
      };
      
      // Adicionar campos customizados do formulário
      Object.keys(formData).forEach(key => {
        if (!standardFields.includes(key) && !qualificationFields.includes(key) && !key.startsWith('contact_')) {
          customFieldsData[key] = formData[key];
        }
      });

      const toArr = (v: any): string[] => {
        if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
        if (typeof v === 'string') return v.split(',').map((s) => s.trim()).filter(Boolean);
        return [];
      };

      const empresaPayload: any = {
        estabelecimento_id: estabId,
        nome_fantasia: formData.company_fantasia,
        nome: formData.company_name,
        cnpj: formData.cpf_cnpj || null,
        telefone: formData.telefone || null,
        whatsapp: formData.whatsapp || null,
        email: formData.email || null,
        site: formData.site || null,
        endereco: formData.address,
        numero: formData.numero || null,
        complemento: formData.complemento || null,
        pais: formData.pais || "Brasil",
        cidade: formData.city,
        estado: formData.state,
        cep: formData.cep,
        bairro: formData.neighborhood || null,
        tipo_cliente: variant !== "empresa" ? entityConfig.tipo_cliente : (formData.tipo_cliente || "B2B"),
        eh_cliente: formData.eh_cliente ?? (variant === "empresa" && filtroPapel !== "fornecedores"),
        eh_fornecedor: formData.eh_fornecedor ?? filtroPapel === "fornecedores",
        eh_vendedor: variant === "vendedor" ? true : !!formData.eh_vendedor,
        eh_transportadora: variant === "transportadora" ? true : !!formData.eh_transportadora,
        regime_tributario: formData.regime_tributario || null,
        inscricao_estadual: formData.inscricao_estadual?.trim() || null,
        recebimento_palete: lerRecebimentoPalete(formData.recebimento_palete),
        exige_ordem_compra: !!formData.exige_ordem_compra,
        limite_credito: lerPrecoDigitado((formData as any).limite_credito),
        contribuinte_icms: formData.contribuinte_icms || null,
        consumidor_final: !!formData.consumidor_final,
        inscricao_suframa: formData.inscricao_suframa?.trim() || null,
        cnae_fiscal: formData.cnae_fiscal?.replace(/\D/g, "") || null,
        ...(variant === "vendedor" ? { tipo_vendedor: formData.tipo_vendedor || "representante" } : {}),
        custom_fields: customFieldsData,
        emails_vinculados: emailsVinculados,
        whatsapps_vinculados: whatsappsVinculados,
        // Qualificação
        contato_nome: formData.contato_nome || null,
        contato_cargo: formData.contato_cargo || null,
        contato_email: formData.contato_email || null,
        contato_telefone: formData.contato_telefone || null,
        porte: formData.porte || null,
        faturamento_estimado: formData.faturamento_estimado || null,
        funcionarios_estimado: formData.funcionarios_estimado || null,
        data_fundacao: formData.data_fundacao || null,
        situacao_cadastral: formData.situacao_cadastral || null,
        score_prospect: formData.score_prospect === "" || formData.score_prospect == null ? null : Number(formData.score_prospect),
        score_motivo: formData.score_motivo || null,
        prioridade: formData.prioridade || null,
        produtos_interesse: toArr(formData.produtos_interesse),
        tags: toArr(formData.tags),
        observacoes_internas: formData.observacoes_internas || null,
      };

      // Padroniza todos os textos do cadastro em CAIXA ALTA (exceto e-mail/site)
      Object.assign(empresaPayload, upperObject(empresaPayload));
      empresaPayload.recebimento_palete = lerRecebimentoPalete(formData.recebimento_palete);




      let empresaId: string;

      if (editingEmpresa) {
        empresaId = editingEmpresa.id;
        await supabase
          .from('empresas')
          .update(empresaPayload)
          .eq('id', empresaId);

        // Geocodificar e salvar coordenadas automaticamente
        geocodeAndSaveEmpresa(
          supabase,
          empresaId,
          formData.address,
          formData.city,
          formData.state,
          formData.cep
        );

        toast.success("Empresa atualizada!");
      } else {
        await exigirUsuarioCriador();
        const { data: inserted, error } = await supabase
          .from('empresas')
          .insert([empresaPayload])
          .select('id')
          .maybeSingle();

        if (error) throw error;
        if (!inserted) throw new Error("Empresa não retornada após o cadastro");
        empresaId = inserted.id;

        // Geocodificar e salvar coordenadas automaticamente
        geocodeAndSaveEmpresa(
          supabase,
          empresaId,
          formData.address,
          formData.city,
          formData.state,
          formData.cep
        );

        // Nota: empresa_vinculos agora só armazena segmentos, não usuários
        // O vínculo do usuário é feito no customer_vinculos do contato

        if (contatosVinculados.length > 0) {
          await supabase
            .from('customer_empresas')
            .insert(
              contatosVinculados.map(v => ({
                customer_id: v.contato.id,
                empresa_id: empresaId,
                cargo: v.cargo,
                departamento: v.departamento,
                is_primary: v.is_primary
              }))
            );

          await Promise.all(
            contatosVinculados.map(v =>
              supabase
                .from('customers')
                .update({ tipo_operador: true })
                .eq('id', v.contato.id)
            )
          );
        }

        if (variant === "empresa" && formData.gerente_usuario_id) {
          const rowsV: any[] = [{ empresa_id: empresaId, usuario_id: formData.gerente_usuario_id, vendedor_id: null, segmento_id: null, estabelecimento_id: estabId }];
          if (formData.vendedor_vinculo_id) rowsV.push({ empresa_id: empresaId, usuario_id: null, vendedor_id: formData.vendedor_vinculo_id, segmento_id: null, estabelecimento_id: estabId });
          const { error: vErr } = await supabase.from('empresa_vinculos').insert(rowsV);
          if (vErr) {
            console.error('Erro ao vincular gerente/vendedor:', vErr);
            toast.error('Empresa criada, mas não foi possível vincular gerente e vendedor');
          }
        }

        toast.success("Empresa criada!");
      }

      // Vendedor: sincronizar vínculo obrigatório com o gerente responsável
      if (variant === "vendedor" && formData.gerente_usuario_id) {
        await supabase
          .from('empresa_vinculos')
          .delete()
          .eq('empresa_id', empresaId)
          .not('usuario_id', 'is', null)
          .is('auto_via_vendedor_id', null);
        const { error: vincErr } = await supabase
          .from('empresa_vinculos')
          .insert([{
            empresa_id: empresaId,
            usuario_id: formData.gerente_usuario_id,
            estabelecimento_id: estabId,
          }]);
        if (vincErr) {
          console.error('Erro ao vincular gerente:', vincErr);
          toast.error('Vendedor salvo, mas não foi possível vincular o gerente');
        }
      }

      // Criar novo contato se necessário
      if (criarNovoContato) {
        // Preparar custom_fields com todos os campos de contato (exceto name, phone, email)
        const customFieldsData: Record<string, any> = {};
        contactFields.forEach(field => {
          if (!['name', 'phone', 'email'].includes(field.id) && formData[field.id]) {
            customFieldsData[field.id] = formData[field.id];
          }
        });

        const { data: novoContato, error: contatoErr } = await supabase
          .from('customers')
          .insert([{
            estabelecimento_id: estabId,
            nome: formData.name,
            telefone: formData.phone,
            email: formData.email,
            tipo_operador: true,
            custom_fields: customFieldsData
          }])
          .select('id')
          .maybeSingle();

        if (contatoErr) throw contatoErr;

        // Resolver o usuário interno antes de registrar o vínculo.
        if (!novoContato) throw new Error("Contato não retornado após o cadastro");
        await vincularContatoAoCriador(novoContato.id, estabId, await exigirUsuarioCriador());

        await supabase
          .from('customer_empresas')
          .insert([{
            customer_id: novoContato.id,
            empresa_id: empresaId,
            is_primary: contatosVinculados.length === 0
          }]);
      }

      if (!editingEmpresa && empresaId) {
        await vincularEmpresaAoCriador(empresaId, estabId, await exigirUsuarioCriador());
      }

      clearDraft();
      setShowForm(false);
      setFormData({});
      setFormSnapshot("{}");
      setActiveTab("empresa");
      setPendingTab(null);
      setContatosVinculados([]);
      setEditingEmpresa(null);
      setCriarNovoContato(false);
      setEmailsVinculados([]);
      setWhatsappsVinculados([]);
      if (estabId) fetchEmpresas(estabId);
      if (estabId) fetchContatos(estabId);
    } catch (error) {
      console.error('Erro ao salvar empresa:', error);
      toast.error("Erro ao salvar empresa");
    }
  };

  const handleColumnsChange = (newColumns: TableColumn[]) => {
    setTableColumns(newColumns);
  };

  const handleSort = (columnId: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    
    if (sortConfig && sortConfig.key === columnId) {
      if (sortConfig.direction === 'asc') {
        direction = 'desc';
      } else {
        setSortConfig(null);
        return;
      }
    }
    
    setSortConfig({ key: columnId, direction });
  };

  const getSortIcon = (columnId: string) => {
    if (!sortConfig || sortConfig.key !== columnId) {
      return <ArrowUpDown className="w-3 h-3 text-muted-foreground" />;
    }
    
    return sortConfig.direction === 'asc' 
      ? <ArrowUp className="w-3 h-3 text-primary" />
      : <ArrowDown className="w-3 h-3 text-primary" />;
  };

  const handleAdicionarVinculo = async () => {
    if (!estabelecimentoId || !editingEmpresa || novosSegmentosVinculo.length === 0) {
      toast.error("Selecione pelo menos um segmento");
      return;
    }

    try {
      const vinculos = [];
      
      // Criar vínculos independentes para segmentos
      for (const segmentoId of novosSegmentosVinculo) {
        vinculos.push({
          empresa_id: editingEmpresa.id,
          usuario_id: null,
          segmento_id: segmentoId,
          estabelecimento_id: estabelecimentoId,
        });
      }

      const { error } = await supabase
        .from("empresa_vinculos")
        .insert(vinculos);

      if (error) throw error;

      // Sincronizar segmentos com os contatos vinculados à empresa
      const { data: contatosEmpresa } = await supabase
        .from("customer_empresas")
        .select("customer_id")
        .eq("empresa_id", editingEmpresa.id);

      if (contatosEmpresa && contatosEmpresa.length > 0) {
        const customerIds = contatosEmpresa.map(c => c.customer_id);
        
        // Adicionar segmentos aos contatos que ainda não os têm
        for (const customerId of customerIds) {
          for (const segmentoId of novosSegmentosVinculo) {
            const { data: existing } = await supabase
              .from("customer_vinculos")
              .select("id")
              .eq("customer_id", customerId)
              .eq("segmento_id", segmentoId)
              .maybeSingle();
            
            if (!existing) {
              await supabase.from("customer_vinculos").insert({
                customer_id: customerId,
                usuario_id: null,
                segmento_id: segmentoId,
                estabelecimento_id: estabelecimentoId,
              });
            }
          }
        }
      }

      toast.success("Segmentos adicionados!");
      setNovosSegmentosVinculo([]);
      await fetchEmpresas(estabelecimentoId);
    } catch (error: any) {
      if (error.message.includes("duplicate")) {
        toast.error("Um ou mais vínculos já existem");
      } else {
        toast.error("Erro ao adicionar vínculos: " + error.message);
      }
    }
  };

  const [confirmVinculoOpen, setConfirmVinculoOpen] = useState(false);

  // Vendedores vinculados a um gerente (vínculo direto no cadastro do vendedor)
  const vendedoresDoGerente = (gerenteId: string) => {
    if (!gerenteId) return [] as any[];
    const ids = new Set(
      vinculos
        .filter((v: any) => v.usuario_id === gerenteId && !v.auto_via_vendedor_id)
        .map((v: any) => v.empresa_id)
    );
    return vendedoresLista.filter((v: any) => ids.has(v.id));
  };

  const handleAdicionarUsuariosVinculo = () => {
    if (!estabelecimentoId || !editingEmpresa || novosUsuariosVinculo.length === 0) {
      toast.error("Selecione pelo menos um gerente");
      return;
    }
    setConfirmVinculoOpen(true);
  };

  const executarVinculoUsuarios = async () => {
    if (!estabelecimentoId || !editingEmpresa || novosUsuariosVinculo.length === 0) {
      toast.error("Selecione pelo menos um gerente");
      return;
    }
    // Regra: vendedor só pode ter 1 gerente vinculado
    if (variant === "vendedor") {
      const jaVinculados = vinculos.filter(
        (v) => v.empresa_id === editingEmpresa.id && v.usuario_id !== null
      );
      if (jaVinculados.length > 0) {
        toast.error("Este vendedor já possui um gerente. Remova o atual antes de vincular outro.");
        return;
      }
      if (novosUsuariosVinculo.length > 1) {
        toast.error("Selecione apenas 1 gerente para este vendedor.");
        return;
      }
    }
    if (variant === "empresa") {
      try {
        const gerenteId = novosUsuariosVinculo[0];
        const jaTemGerente = vinculos.some((v: any) => v.empresa_id === editingEmpresa.id && v.usuario_id === gerenteId);
        const rows: any[] = [];
        if (!jaTemGerente) rows.push({ empresa_id: editingEmpresa.id, usuario_id: gerenteId, segmento_id: null, vendedor_id: null, transportadora_id: null, estabelecimento_id: estabelecimentoId });
        const jaTemVend = vendedorDoGerenteVinculo && vinculos.some((v: any) => v.empresa_id === editingEmpresa.id && v.vendedor_id === vendedorDoGerenteVinculo && !v.usuario_id);
        if (vendedorDoGerenteVinculo && !jaTemVend) rows.push({ empresa_id: editingEmpresa.id, usuario_id: null, segmento_id: null, vendedor_id: vendedorDoGerenteVinculo, transportadora_id: null, estabelecimento_id: estabelecimentoId });
        if (rows.length === 0) { toast.info("Esse gerente e vendedor já estão vinculados."); setConfirmVinculoOpen(false); return; }
        const { error } = await supabase.from("empresa_vinculos").insert(rows);
        if (error) throw error;
        toast.success(jaTemGerente ? "Vendedor vinculado!" : "Gerente vinculado! Uma tarefa foi criada na agenda de hoje dele.");
        setNovosUsuariosVinculo([]);
        setVendedorDoGerenteVinculo("");
        setConfirmVinculoOpen(false);
        await fetchEmpresas(estabelecimentoId);
      } catch (error: any) {
        toast.error("Erro ao vincular: " + error.message);
      }
      return;
    }
    try {
      const rows = novosUsuariosVinculo.map((uid) => ({
        empresa_id: editingEmpresa.id,
        usuario_id: uid,
        segmento_id: null,
        vendedor_id: variant === "vendedor" ? editingEmpresa.id : null,
        transportadora_id: variant === "transportadora" ? editingEmpresa.id : null,
        estabelecimento_id: estabelecimentoId,
      }));
      const { error } = await supabase.from("empresa_vinculos").insert(rows);
      if (error) throw error;
      toast.success("Gerentes vinculados! Uma tarefa foi criada na agenda de hoje de cada um.");
      setNovosUsuariosVinculo([]);
      setConfirmVinculoOpen(false);
      await fetchEmpresas(estabelecimentoId);
    } catch (error: any) {
      toast.error("Erro ao vincular gerentes: " + error.message);
    }
  };


  const handleAdicionarVendedoresVinculo = async () => {
    if (!estabelecimentoId || !editingEmpresa || novosVendedoresVinculo.length === 0) {
      toast.error("Selecione pelo menos um vendedor");
      return;
    }
    try {
      const rows = novosVendedoresVinculo.map((vid) => ({
        empresa_id: editingEmpresa.id,
        vendedor_id: vid,
        usuario_id: null,
        segmento_id: null,
        estabelecimento_id: estabelecimentoId,
      }));
      const { error } = await supabase.from("empresa_vinculos").insert(rows);
      if (error) throw error;
      toast.success("Vendedores vinculados!");
      setNovosVendedoresVinculo([]);
      await fetchEmpresas(estabelecimentoId);
    } catch (error: any) {
      toast.error("Erro ao vincular vendedores: " + error.message);
    }
  };

  const handleAdicionarTransportadorasVinculo = async () => {
    if (!estabelecimentoId || !editingEmpresa || novasTransportadorasVinculo.length === 0) {
      toast.error("Selecione pelo menos uma transportadora");
      return;
    }
    try {
      const rows = novasTransportadorasVinculo.map((tid) => ({
        empresa_id: editingEmpresa.id,
        transportadora_id: tid,
        usuario_id: null,
        vendedor_id: null,
        segmento_id: null,
        estabelecimento_id: estabelecimentoId,
      }));
      const { error } = await supabase.from("empresa_vinculos").insert(rows);
      if (error) throw error;
      toast.success("Transportadoras vinculadas!");
      setNovasTransportadorasVinculo([]);
      await fetchEmpresas(estabelecimentoId);
    } catch (error: any) {
      toast.error("Erro ao vincular transportadoras: " + error.message);
    }
  };

  const handleAdicionarEmpresasVinculo = async () => {
    if (!estabelecimentoId || !editingEmpresa || novasEmpresasVinculo.length === 0) {
      toast.error("Selecione pelo menos uma empresa");
      return;
    }
    try {
      const rows = novasEmpresasVinculo.map((eid) => ({
        empresa_id: eid,
        vendedor_id: variant === "vendedor" ? editingEmpresa.id : null,
        transportadora_id: variant === "transportadora" ? editingEmpresa.id : null,
        usuario_id: null,
        segmento_id: null,
        estabelecimento_id: estabelecimentoId,
      }));
      const { error } = await supabase.from("empresa_vinculos").insert(rows);
      if (error) throw error;
      toast.success("Empresas vinculadas!");
      setNovasEmpresasVinculo([]);
      await fetchEmpresas(estabelecimentoId);
    } catch (error: any) {
      toast.error("Erro ao vincular empresas: " + error.message);
    }
  };

  const handleRemoverVinculoSimples = async (vinculoId: string) => {
    try {
      const { error } = await supabase.from("empresa_vinculos").delete().eq("id", vinculoId);
      if (error) throw error;
      toast.success("Vínculo removido!");
      await fetchEmpresas(estabelecimentoId!);
    } catch (error: any) {
      toast.error("Erro ao remover: " + error.message);
    }
  };


  const handleRemoverVinculo = async (vinculoId: string) => {
    try {
      // Primeiro buscar os dados do vínculo para saber o segmento_id
      const { data: vinculoData } = await supabase
        .from("empresa_vinculos")
        .select("segmento_id")
        .eq("id", vinculoId)
        .maybeSingle();

      const segmentoId = vinculoData?.segmento_id;

      // Remover o vínculo da empresa
      const { error } = await supabase
        .from("empresa_vinculos")
        .delete()
        .eq("id", vinculoId);

      if (error) throw error;

      // Se for um segmento, remover também dos contatos vinculados à empresa
      if (editingEmpresa && segmentoId) {
        const { data: contatosEmpresa } = await supabase
          .from("customer_empresas")
          .select("customer_id")
          .eq("empresa_id", editingEmpresa.id);

        if (contatosEmpresa && contatosEmpresa.length > 0) {
          const customerIds = contatosEmpresa.map(c => c.customer_id);
          
          // Remover o segmento dos contatos vinculados
          await supabase
            .from("customer_vinculos")
            .delete()
            .in("customer_id", customerIds)
            .eq("segmento_id", segmentoId);
        }
      }

      toast.success("Segmento removido!");
      await fetchEmpresas(estabelecimentoId);
    } catch (error: any) {
      toast.error("Erro ao remover vínculo: " + error.message);
    }
  };

  const renderContactField = (field: CustomField) => {
    const displayValue = formData[field.id] || "";

    const handleContactFieldChange = (value: any) => {
      let maskedValue = value;
      
      if (field.type === "phone" || field.id === "phone") {
        maskedValue = maskWhatsApp(value);
      }
      
      if (field.type === "email" || field.id === "email") {
        maskedValue = value.toLowerCase().replace(/\s/g, '');
      }

      setFormData(prev => ({ ...prev, [field.id]: maskedValue }));
      setFieldErrors(prev => ({ ...prev, [field.id]: '' }));
    };

    const handleContactFieldBlur = async () => {
      const value = formData[field.id];
      if (!value || !estabelecimentoId) return;
      
      // Verificar duplicidade de WhatsApp
      if ((field.type === "phone" || field.id === "phone") && value) {
        const cleanPhone = value.replace(/\D/g, '');
        const { data } = await supabase
          .from('customers')
          .select('id, nome, telefone, email')
          .eq('estabelecimento_id', estabelecimentoId);
        
        const duplicate = data?.find(c => {
          const existingPhone = c.telefone?.replace(/\D/g, '') || '';
          return existingPhone === cleanPhone;
        });
        
        if (duplicate) {
          setFieldErrors(prev => ({ ...prev, [field.id]: 'WhatsApp já cadastrado' }));
          toast.error(`WhatsApp já cadastrado para ${duplicate.nome}`);
        }
      }
      
      // Verificar duplicidade de E-mail
      if ((field.type === "email" || field.id === "email") && value) {
        const { data } = await supabase
          .from('customers')
          .select('id, nome, telefone, email')
          .eq('estabelecimento_id', estabelecimentoId)
          .eq('email', value.toLowerCase());
        
        if (data && data.length > 0) {
          setFieldErrors(prev => ({ ...prev, [field.id]: 'E-mail já cadastrado' }));
          toast.error(`E-mail já cadastrado para ${data[0].nome}`);
        }
      }
    };

    switch (field.type) {
      case "select":
        return (
          <Select
            value={displayValue}
            onValueChange={(value) => handleContactFieldChange(value)}
          >
            <SelectTrigger className={fieldErrors[field.id] ? "border-red-500" : ""}>
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              {field.options?.map(opt => (
                <SelectItem key={opt} value={opt}>{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      case "textarea":
        return (
          <Textarea
            value={displayValue}
            onChange={(e) => handleContactFieldChange(e.target.value)}
            placeholder="..."
            className={fieldErrors[field.id] ? "border-red-500" : ""}
          />
        );
      case "checkbox":
        return (
          <div className="flex items-center gap-2">
            <Checkbox
              id={field.id}
              checked={!!displayValue}
              onCheckedChange={(checked) => handleContactFieldChange(checked)}
            />
            <label htmlFor={field.id} className="text-sm cursor-pointer">
              {field.label}
            </label>
          </div>
        );
      default:
        return (
          <div className="relative">
            <Input
              id={field.id}
              type={field.type === "email" ? "email" : field.type === "number" ? "number" : "text"}
              placeholder="..."
              value={displayValue}
              onChange={(e) => handleContactFieldChange(e.target.value)}
              onBlur={handleContactFieldBlur}
              required={field.required}
              className={fieldErrors[field.id] ? "border-red-500 focus-visible:ring-red-500" : ""}
            />
            {fieldErrors[field.id] && (
              <p className="text-sm text-red-500 mt-1">{fieldErrors[field.id]}</p>
            )}
          </div>
        );
    }
  };

  const renderField = (field: CustomField, isDisabled: boolean = false) => {
    const displayValue = formData[field.id] || "";

    const isBrasilBlur = (formData.pais || "Brasil") === "Brasil";
    const handleFieldBlur = () => {
      if (field.id === "cep" && isBrasilBlur && formData.cep?.length === 9) {
        handleCEPLookup(formData.cep);
      }
      if (field.id === "cpf_cnpj") {
        const cleanValue = formData.cpf_cnpj?.replace(/\D/g, '') || '';
        // Verifica duplicação se tiver pelo menos 11 dígitos (CPF ou CNPJ)
        if (cleanValue.length >= 11) {
          checkDuplicateCnpjCpf(formData.cpf_cnpj);
        }
        // Consulta CNPJ na API se for Pessoa Jurídica e tiver 14 dígitos
        if (formData.company_type === "Pessoa Jurídica" && formData.cpf_cnpj?.length === 18) {
          handleCNPJLookup(formData.cpf_cnpj);
        }
      }
    };

    const isBrasil = (formData.pais || "Brasil") === "Brasil";

    const handleFieldChange = (value: any) => {
      let maskedValue = value;

      if (field.id === "cpf_cnpj") {
        maskedValue = formData.company_type === "Pessoa Física" ? maskCPF(value) : maskCNPJ(value);
      } else if (field.id === "cep" && isBrasil) {
        maskedValue = maskCEP(value);
      } else if (field.type === "phone") {
        maskedValue = maskWhatsApp(value);
      } else if (field.id === "phone") {
        maskedValue = maskPhone(value);
      }

      // Todos os campos de texto do cadastro ficam em CAIXA ALTA (exceto e-mail/site e listas de seleção)
      if (field.type !== "select" && field.type !== "checkbox") {
        maskedValue = upperField(field.id, maskedValue, field.type);
      }

      setFormData(prev => {
        const next: any = { ...prev, [field.id]: maskedValue };
        // Sugestão: "Como prefere ser chamado" acompanha o Nome enquanto não for editado manualmente
        if (field.id === "company_name") {
          const anterior = String(prev.company_fantasia || "");
          if (!anterior || anterior === String(prev.company_name || "")) {
            next.company_fantasia = maskedValue;
          }
        }
        return next;
      });
      setFieldErrors(prev => ({ ...prev, [field.id]: '' }));

      // Auto-consulta com debounce (cache + cancel gerenciados nos services)
      const clean = String(maskedValue).replace(/\D/g, "");
      if (field.id === "cpf_cnpj" && formData.company_type === "Pessoa Jurídica" && clean.length === 14) {
        if (cnpjDebounceRef.current) window.clearTimeout(cnpjDebounceRef.current);
        cnpjDebounceRef.current = window.setTimeout(() => {
          checkDuplicateCnpjCpf(maskedValue);
          handleCNPJLookup(maskedValue);
        }, 400);
      }
      if (field.id === "cep" && isBrasil && clean.length === 8) {
        if (cepDebounceRef.current) window.clearTimeout(cepDebounceRef.current);
        cepDebounceRef.current = window.setTimeout(() => {
          handleCEPLookup(maskedValue);
        }, 400);
      }
    };


    switch (field.type) {
      case "select":
        return (
          <Select
            value={displayValue}
            onValueChange={(value) => handleFieldChange(value)}
            disabled={isDisabled}
          >
            <SelectTrigger className={`${fieldErrors[field.id] ? "border-red-500" : ""} ${isDisabled ? "bg-muted/50 cursor-not-allowed" : ""}`}>
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              {field.options?.map(opt => (
                <SelectItem key={opt} value={opt}>{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      case "textarea":
        return (
          <Textarea
            value={displayValue}
            onChange={(e) => handleFieldChange(e.target.value)}
            placeholder="..."
            disabled={isDisabled}
            className={`${fieldErrors[field.id] ? "border-red-500" : ""} ${isDisabled ? "bg-muted/50 cursor-not-allowed" : ""}`}
          />
        );
      case "checkbox":
        return (
          <div className="flex items-center gap-2">
            <Checkbox
              id={field.id}
              checked={!!displayValue}
              onCheckedChange={(checked) => handleFieldChange(checked)}
              disabled={isDisabled}
            />
            <label htmlFor={field.id} className="text-sm cursor-pointer">
              {field.label}
            </label>
          </div>
        );
      default:
        {
          const isCepDriven = (field.id === "city" || field.id === "state") && isBrasil;
          if (isCepDriven) {
            return (
              <div className="relative">
                <Input
                  id={field.id}
                  value={displayValue}
                  readOnly
                  disabled={isDisabled}
                  placeholder={formData.cep ? "Preenchido pelo CEP" : "Informe o CEP"}
                  className="bg-muted/40 cursor-not-allowed"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Campo preenchido automaticamente pelo CEP.
                </p>
              </div>
            );
          }
        }
        return (
          <div className="relative">
            <Input
              id={field.id}
              type={field.type === "email" ? "email" : field.type === "number" ? "number" : "text"}
              placeholder="..."
              value={displayValue}
              onChange={(e) => handleFieldChange(e.target.value)}
              onBlur={handleFieldBlur}
              required={field.required}
              disabled={isDisabled}
              className={`${fieldErrors[field.id] ? "border-red-500 focus-visible:ring-red-500" : ""} ${isDisabled ? "bg-muted/50 cursor-not-allowed" : ""} ${field.type === "phone" || field.id === "telefone" ? "pr-10" : ""}`}
            />
            {fieldErrors[field.id] && (
              <p className="text-sm text-red-500 mt-1">{fieldErrors[field.id]}</p>
            )}
            {(field.id === "cpf_cnpj" && (cnpjLoading || cnpjStatus === "loading")) || (field.id === "cep" && (cepLoading || cepStatus === "loading")) ? (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
            ) : null}
            {field.id === "cpf_cnpj" && !fieldErrors[field.id] && (
              <LookupStatusMessage
                kind="cnpj"
                status={cnpjStatus}
                onRetry={() => handleCNPJLookup(formData.cpf_cnpj)}
              />
            )}
            {field.id === "cep" && isBrasil && !fieldErrors[field.id] && (
              <LookupStatusMessage
                kind="cep"
                status={cepStatus}
                onRetry={() => handleCEPLookup(formData.cep)}
              />
            )}
            {(field.type === "phone" || field.id === "telefone") && displayValue && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 p-0 hover:bg-primary/10"
                onClick={() => {
                  setSoftphoneNumber(displayValue);
                  setSoftphoneOpen(true);
                }}
                disabled={isDisabled}
              >
                <Phone className="w-4 h-4 text-primary" />
              </Button>
            )}
          </div>
        );
    }
  };

  const filteredEmpresas = empresas;

  const sortedEmpresas = React.useMemo(() => {
    if (!sortConfig) return filteredEmpresas;

    return [...filteredEmpresas].sort((a, b) => {
      let aValue: any = '';
      let bValue: any = '';

      switch (sortConfig.key) {
        case 'nome_fantasia':
          aValue = a.nome_fantasia || '';
          bValue = b.nome_fantasia || '';
          break;
        case 'nome':
          aValue = a.nome || '';
          bValue = b.nome || '';
          break;
        case 'cnpj':
          aValue = a.cnpj || '';
          bValue = b.cnpj || '';
          break;
        case 'telefone':
          aValue = a.telefone || '';
          bValue = b.telefone || '';
          break;
        case 'email':
          aValue = a.email || '';
          bValue = b.email || '';
          break;
        case 'cidade':
          aValue = a.cidade || '';
          bValue = b.cidade || '';
          break;
        case 'estado':
          aValue = a.estado || '';
          bValue = b.estado || '';
          break;
        default:
          // Campos customizados vêm do custom_fields
          aValue = a.custom_fields?.[sortConfig.key] || '';
          bValue = b.custom_fields?.[sortConfig.key] || '';
      }

      aValue = String(aValue || '').toLowerCase();
      bValue = String(bValue || '').toLowerCase();

      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredEmpresas, sortConfig]);

  if (empresaIdInicial && !showForm) {
    return <div className="flex-1 flex items-center justify-center p-8 text-sm text-muted-foreground">Carregando empresa...</div>;
  }

  return (
    <>
      {!showForm ? (
        <div className="flex-1 flex flex-col h-full bg-gradient-to-br from-background to-muted/20">
        <CadastroHeader
          icon={variant === "vendedor" ? UserCog : variant === "transportadora" ? Truck : Building2}
          title={entityConfig.plural}
          subtitle={entityConfig.subtitle}
          stats={[
            { label: sortedEmpresas.length === 1 ? entityConfig.singular.toLowerCase() : entityConfig.plural.toLowerCase(), value: sortedEmpresas.length, tone: "primary" },
          ]}
          actions={
            <>
              <Button onClick={() => runWithDirtyGuard(() => {
                setShowForm(true);
                setEditingEmpresa(null);
                setFormData({});
                setFormSnapshot("{}");
                setContatosVinculados([]);
                setCriarNovoContato(false);
                setActiveTab("empresa");
                setPendingTab(null);
                setTimeout(() => {
                  checkForDraft(`empresas_draft:${variant}:new`, {});
                }, 0);
              })} className="gap-2 shadow-sm h-9 sm:h-10">
                <Plus className="w-4 h-4" />
                {variant === "empresa" ? "Nova Empresa" : (variant === "vendedor" ? "Novo Vendedor" : "Nova Transportadora")}
              </Button>
              {!hideAdminButtons && (
                <Button
                  onClick={() => setImportDialogOpen(true)}
                  variant="outline"
                  className="gap-2 shadow-sm h-9 sm:h-10"
                >
                  <Upload className="w-4 h-4" />
                  <span className="hidden sm:inline">Importar via API</span>
                  <span className="sm:hidden">Importar</span>
                </Button>
              )}
            </>
          }
          toolbar={
            <>
              {!hideAdminButtons && (
                <TableColumnsConfig
                  columns={tableColumns}
                  onColumnsChange={handleColumnsChange}
                  fieldsTabLabel="Campos da Empresa"
                  fieldsConfigComponent={
                    estabelecimentoId ? (
                      <EmpresaFieldsCRUD
                        estabelecimentoId={estabelecimentoId}
                        onChanged={async () => {
                          if (estabelecimentoId) {
                            await loadFieldConfigs(estabelecimentoId);
                          }
                        }}
                      />
                    ) : (
                      <div className="text-center text-muted-foreground">
                        Carregando configurações...
                      </div>
                    )
                  }
                />
              )}

              <div className="flex-1 min-w-0">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder={`Buscar ${entityConfig.plural.toLowerCase()}...`}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 h-9 sm:h-10 rounded-xl border-border/50 focus-visible:ring-1 bg-background text-sm"
                  />
                </div>
              </div>

              {variant === "empresa" && (
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full md:w-[200px] h-9 sm:h-10 rounded-xl text-sm">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nao_prospect">Ocultar prospects</SelectItem>
                    <SelectItem value="all">Todos (incluir prospects)</SelectItem>
                    <SelectItem value="somente_prospect">Somente prospects</SelectItem>
                    <SelectItem value="cliente_ativo">Clientes ativos</SelectItem>
                    <SelectItem value="cliente_inativo">Clientes inativos</SelectItem>
                    <SelectItem value="lead_qualificado">Leads qualificados</SelectItem>
                    <SelectItem value="perdido">Perdidos</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {variant === "vendedor" && (
                <Select value={filtroGerenteVendedor} onValueChange={setFiltroGerenteVendedor}>
                  <SelectTrigger className="w-full md:w-[220px] h-9 sm:h-10 rounded-xl text-sm">
                    <SelectValue placeholder="Gerente" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os gerentes</SelectItem>
                    {usuarios.map((u: any) => (
                      <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {searchTerm && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearchTerm("")}
                  className="gap-2 text-muted-foreground hover:text-foreground h-9 px-3"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Limpar</span>
                </Button>
              )}
            </>
          }
        />



        <div className="flex-1 overflow-auto p-3 sm:p-4 md:p-6">
          {!loading && sortedEmpresas.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center px-4">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-muted/30 flex items-center justify-center mx-auto mb-3 sm:mb-4">
                  <Plus className="w-6 h-6 sm:w-8 sm:h-8 text-muted-foreground/50" />
                </div>
                <p className="text-base sm:text-lg font-light text-foreground mb-2">Nenhuma empresa encontrada</p>
                <p className="text-xs sm:text-sm text-muted-foreground">Adicione sua primeira empresa para começar</p>
              </div>
            </div>
          ) : (
            <>
            {/* Cartões em todas as larguras (celular, tablet e desktop) */}
            <CadastroCardList
              items={sortedEmpresas.map((empresa: any) => ({
                id: empresa.id,
                title: empresa.nome_fantasia || empresa.nome || "-",
                subtitle: empresa.nome_fantasia ? empresa.nome : undefined,
                badge: <EmpresaAlertsBadge empresa={empresa} />,
                fields: [
                  { label: "CNPJ", value: empresa.cnpj || "-" },
                  { label: "Telefone", value: empresa.telefone || "-" },
                  { label: "E-mail", value: empresa.email || "-", full: true },
                  { label: "Cidade/UF", value: [empresa.cidade, empresa.estado].filter(Boolean).join(" / ") || "-" },
                ],
                actions: (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 rounded-full border-primary/20"
                      onClick={() => runWithDirtyGuard(() => handleEditEmpresa(empresa))}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    {(empresa.status_comercial === 'prospect' || empresa.status_comercial === 'lead_qualificado') && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 rounded-full border-green-600/30 text-green-700"
                        onClick={() => setConvertProspect(empresa)}
                      >
                        <UserCheck className="w-4 h-4" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 rounded-full border-primary/20"
                      onClick={() => setNotasEmpresa(empresa)}
                    >
                      <NotebookPen className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 rounded-full border-destructive/20 text-destructive ml-auto"
                      onClick={() => handleDeleteEmpresa(empresa.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </>
                ),
              }))}
            />

            {/* Tabela desktop desativada: listagem sempre em cartões */}
            <div className="hidden bg-card rounded-2xl border border-border/40 shadow-lg overflow-x-auto relative">
              <table className="w-full table-fixed">


                <thead className="border-b border-border/40 bg-muted/40 backdrop-blur-sm">
                  <tr>
                    {tableColumns.filter(col => col.visible).map((column, index) => (
                      <th
                        key={column.id}
                         className={`text-left px-3 sm:px-4 py-2.5 sm:py-3.5 font-semibold text-xs uppercase tracking-wider text-muted-foreground/80 relative ${
                          index === 0 && column.id === 'actions' ? 'sticky left-0 z-30 bg-muted text-center text-foreground border-r border-border shadow-[4px_0_10px_-4px_hsl(var(--foreground)/0.18)]' : index === 0 ? 'sticky left-0 z-30 bg-muted border-r border-border shadow-[4px_0_10px_-4px_hsl(var(--foreground)/0.18)]' : ''
                        }`}
                        style={{ width: column.id === 'actions' ? Math.max(column.width, 180) : column.width, minWidth: column.id === 'actions' ? Math.max(column.width, 180) : column.width }}
                      >
                        <div className="flex items-center justify-between gap-2 pr-4">
                          <span>{column.label}</span>
                          {column.id !== 'actions' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-5 w-5 hover:bg-background/50 rounded-full"
                              onClick={() => handleSort(column.id)}
                            >
                              {getSortIcon(column.id)}
                            </Button>
                          )}
                        </div>
                        {column.id !== 'actions' && (
                          <div
                            className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize hover:bg-primary/60 hover:w-1 bg-border/30 z-20 transition-all"
                            style={{ touchAction: 'none' }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const startX = e.clientX;
                            const startWidth = column.width;

                            const handleMouseMove = (moveEvent: MouseEvent) => {
                              moveEvent.preventDefault();
                              const diff = moveEvent.clientX - startX;
                              const newWidth = Math.max(80, startWidth + diff);
                              setTableColumns(prev =>
                                prev.map(col =>
                                  col.id === column.id ? { ...col, width: newWidth } : col
                                )
                              );
                            };

                            const handleMouseUp = () => {
                              document.removeEventListener('mousemove', handleMouseMove);
                              document.removeEventListener('mouseup', handleMouseUp);
                              document.body.style.cursor = '';
                            document.body.style.userSelect = '';
                          };

                          document.body.style.cursor = 'col-resize';
                          document.body.style.userSelect = 'none';
                          document.addEventListener('mousemove', handleMouseMove);
                          document.addEventListener('mouseup', handleMouseUp);
                        }}
                        />
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading && <TableRow><TableCell colSpan={tableColumns.length} className="h-24 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /><span className="sr-only">Carregando...</span></TableCell></TableRow>}
                  {sortedEmpresas.map((empresa) => (
                    <tr key={empresa.id} className="border-b border-border/30 hover:bg-muted/40 transition-colors duration-150 group">
                      {tableColumns.filter(col => col.visible).map((column, index) => {
                        if (column.id === 'actions') {
                          return (
                              <td key="actions" className="p-2 sm:p-3 sticky left-0 z-20 bg-card group-hover:bg-muted border-r border-border shadow-[4px_0_10px_-4px_hsl(var(--foreground)/0.18)] transition-colors duration-150">
                               <div className="flex items-center justify-center gap-1 flex-nowrap whitespace-nowrap">
                                <EmpresaAlertsBadge empresa={empresa as any} />

                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-2 rounded-full hover:bg-primary hover:text-primary-foreground transition-all duration-200 border-primary/20"
                                  onClick={() => runWithDirtyGuard(() => handleEditEmpresa(empresa))}
                                  title="Editar empresa"
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                {((empresa as any).status_comercial === 'prospect' || (empresa as any).status_comercial === 'lead_qualificado') && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2 rounded-full hover:bg-green-600 hover:text-white transition-all duration-200 border-green-600/30 text-green-700"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConvertProspect(empresa);
                                    }}
                                    title="Converter em cliente"
                                  >
                                    <UserCheck className="w-4 h-4" />
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-2 rounded-full hover:bg-primary hover:text-primary-foreground transition-all duration-200 border-primary/20"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setNotasEmpresa(empresa);
                                  }}
                                  title="Notas da empresa"
                                >
                                  <NotebookPen className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-2 rounded-full hover:bg-destructive hover:text-destructive-foreground transition-all duration-200 border-destructive/20"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteEmpresa(empresa.id);
                                  }}
                                  title="Excluir empresa"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </td>
                          );
                        }
                        
                        let cellValue: string | React.ReactNode = "";
                        switch (column.id) {
                          case 'nome_fantasia':
                            cellValue = empresa.nome_fantasia || "-";
                            break;
                          case 'nome':
                            cellValue = empresa.nome || "-";
                            break;
                          case 'cnpj':
                            cellValue = empresa.cnpj || "-";
                            break;
                          case 'telefone':
                            cellValue = empresa.telefone ? (
                              <div className="flex items-center gap-2">
                                <span>{empresa.telefone}</span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0 hover:bg-primary/10"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSoftphoneNumber(empresa.telefone || "");
                                    setSoftphoneOpen(true);
                                  }}
                                >
                                  <Phone className="w-4 h-4 text-primary" />
                                </Button>
                              </div>
                            ) : "-";
                            break;
                          case 'email':
                            cellValue = empresa.email || "-";
                            break;
                          case 'cidade':
                            cellValue = empresa.cidade || "-";
                            break;
                          case 'estado':
                            cellValue = empresa.estado || "-";
                            break;
                          case 'endereco':
                            cellValue = empresa.endereco || "-";
                            break;
                          case 'cep':
                            cellValue = empresa.cep || "-";
                            break;
                          case 'bairro':
                            cellValue = (empresa as any).bairro || "-";
                            break;
                          case 'company_type':
                            cellValue = empresa.custom_fields?.company_type || "-";
                            break;
                          case 'tipo_cliente':
                            cellValue = (empresa as any).tipo_cliente || "B2B";
                            break;
                          case 'inscricao':
                            cellValue = empresa.custom_fields?.inscricao || "-";
                            break;
                          default:
                            // Campos customizados vêm do custom_fields
                            cellValue = empresa.custom_fields?.[column.id] || "-";
                        }
                        
                        return (
                          <td 
                            key={column.id} 
                            className={`p-4 ${column.id === 'nome_fantasia' ? 'font-medium text-foreground' : 'text-muted-foreground'}`}
                            style={{ width: column.width, maxWidth: column.width }}
                          >
                            {column.id === 'telefone' ? (
                              cellValue
                            ) : (
                              <span className="truncate block text-sm">{cellValue}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalCount > pageSize && (
              <Pagination className="mt-4" aria-label={`Paginação de ${entityConfig.plural.toLowerCase()}`}>
                <PaginationContent>
                  <PaginationItem><PaginationPrevious onClick={() => setPage((p) => Math.max(1, p - 1))} className={page === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                  <PaginationItem><PaginationLink isActive>{page} de {Math.ceil(totalCount / pageSize)}</PaginationLink></PaginationItem>
                  <PaginationItem><PaginationNext onClick={() => setPage((p) => Math.min(Math.ceil(totalCount / pageSize), p + 1))} className={page >= Math.ceil(totalCount / pageSize) ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
            </>

          )}
        </div>

        </div>
      ) : (
        <div className="flex-1 flex flex-col h-full bg-gradient-to-br from-muted/30 via-background to-muted/20">
      {/* Header modernizado com ações */}
      <div className={`sticky top-0 z-20 border-b ${empresaIdInicial ? "hidden" : ""} bg-card/95 backdrop-blur-md shadow-sm`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={requestCloseForm}
              className="rounded-full hover:bg-accent shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground truncate">
                  {editingEmpresa
                    ? (formData.company_fantasia || formData.company_name || `Editar ${entityConfig.singular}`)
                    : `${variant === "vendedor" ? "Novo" : "Nova"} ${entityConfig.singular}`}
                </h1>
                {isFormDirty && (
                  <Badge variant="outline" className="gap-1.5 border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 text-xs font-medium shrink-0 animate-in fade-in slide-in-from-left-2 duration-200">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                    </span>
                    <AlertCircle className="w-3 h-3" />
                    Alterações não salvas
                  </Badge>
                )}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 truncate">
                {editingEmpresa ? "Gerencie as informações cadastrais, fiscais e vínculos" : "Preencha os dados para criar um novo cadastro"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={requestCloseForm}>
              Cancelar
            </Button>
            <Button size="sm" onClick={handleSaveEmpresa} className="shadow-sm shadow-primary/20">
              {editingEmpresa ? "Salvar Alterações" : "Salvar"}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto px-3 sm:px-6 py-6">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full max-w-6xl mx-auto">
          <div className="bg-card border border-border/60 rounded-xl shadow-sm shadow-slate-200/40 dark:shadow-none overflow-hidden">
            <div className={`px-2 sm:px-6 border-b border-border/60 bg-card ${empresaIdInicial ? "hidden" : ""}`}>
              <TabsList className="bg-transparent p-0 h-auto gap-1 sm:gap-6 rounded-none w-full justify-start flex-wrap">
                <TabsTrigger
                  value="empresa"
                  className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  <span className="hidden sm:inline">Dados {variant === "empresa" ? "da Empresa" : (variant === "vendedor" ? "do Vendedor" : "da Transportadora")}</span>
                  <span className="sm:hidden">Dados</span>
                </TabsTrigger>
                {variant === "empresa" && (
                  <TabsTrigger
                    value="fiscal"
                    className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                  >
                    <Landmark className="w-4 h-4" />
                    Inf. fiscal
                  </TabsTrigger>
                )}
                {variant === "empresa" && (
                  <TabsTrigger
                    value="financeiro"
                    className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                  >
                    <Wallet className="w-4 h-4" />
                    Financeiro
                  </TabsTrigger>
                )}
                {variant === "empresa" && (
                  <TabsTrigger
                    value="recebimento"
                    className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                  >
                    <PackageCheck className="w-4 h-4" />
                    Recebimento
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value="localizacao"
                  className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                >
                  <MapPin className="w-4 h-4" />
                  Localização
                </TabsTrigger>
                {variant !== "vendedor" && (
                  <TabsTrigger
                    value="qualificacao"
                    className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Qualificação
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value="cadastros-vinculados"
                  className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                >
                  <Link2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Cadastros Vinculados</span>
                  <span className="sm:hidden">Vínculos</span>
                </TabsTrigger>
                {variant === "vendedor" && (
                  <TabsTrigger
                    value="acesso"
                    className="gap-2 py-3 sm:py-4 px-2 sm:px-1 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground font-medium text-sm whitespace-nowrap"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span className="hidden sm:inline">Acesso ao sistema</span>
                    <span className="sm:hidden">Acesso</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </div>


          <TabsContent value="empresa" className="space-y-6 p-4 sm:p-8 mt-0">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-border/50 bg-muted/30 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">Esta empresa é:</span>
              {([
                ["eh_cliente", "Cliente", variant === "empresa" && filtroPapel !== "fornecedores"],
                ["eh_fornecedor", "Fornecedor", filtroPapel === "fornecedores"],
                ["eh_vendedor", "Vendedor", variant === "vendedor"],
                ["eh_transportadora", "Transportadora", variant === "transportadora"],
              ] as const).map(([campo, rotulo, padrao]) => {
                const fixo = (campo === "eh_vendedor" && variant === "vendedor") || (campo === "eh_transportadora" && variant === "transportadora");
                return (
                  <label key={campo} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={fixo ? true : (formData[campo] ?? padrao)}
                      disabled={fixo}
                      onCheckedChange={(v) => setFormData({ ...formData, [campo]: v === true })}
                    />
                    {rotulo}
                  </label>
                );
              })}
            </div>
            <div className="space-y-8">
              <section>
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-foreground">Informações Principais</h2>
                    <p className="text-xs text-muted-foreground">Dados essenciais de identificação e contato</p>
                  </div>
                </div>
                {variant === "vendedor" && (
                  <div className="mb-4 sm:mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Tipo de vendedor <span className="text-destructive">*</span></Label>
                      <Select
                        value={formData.tipo_vendedor || ""}
                        onValueChange={(v) => {
                          setFormData((prev) => ({ ...prev, tipo_vendedor: v }));
                          setFieldErrors((prev) => ({ ...prev, tipo_vendedor: "" }));
                        }}
                      >
                        <SelectTrigger className={fieldErrors.tipo_vendedor ? "border-destructive" : ""}>
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="funcionario">Funcionário</SelectItem>
                          <SelectItem value="representante">Representante</SelectItem>
                        </SelectContent>
                      </Select>
                      {fieldErrors.tipo_vendedor && (
                        <p className="text-xs text-destructive">{fieldErrors.tipo_vendedor}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Gerente responsável <span className="text-destructive">*</span></Label>
                      <Select
                        value={formData.gerente_usuario_id || ""}
                        onValueChange={(v) => {
                          setFormData((prev) => ({ ...prev, gerente_usuario_id: v }));
                          setFieldErrors((prev) => ({ ...prev, gerente_usuario_id: "" }));
                        }}
                      >
                        <SelectTrigger className={fieldErrors.gerente_usuario_id ? "border-destructive" : ""}>
                          <SelectValue placeholder="Selecione o gerente" />
                        </SelectTrigger>
                        <SelectContent>
                          {usuarios.map((u) => (
                            <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldErrors.gerente_usuario_id && (
                        <p className="text-xs text-destructive">{fieldErrors.gerente_usuario_id}</p>
                      )}
                    </div>
                  </div>
                )}
                {variant === "empresa" && !editingEmpresa && (
                  <div className="mb-4 sm:mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Gerente responsável <span className="text-destructive">*</span></Label>
                      <Select
                        value={formData.gerente_usuario_id || ""}
                        onValueChange={(v) => {
                          setFormData((prev) => ({ ...prev, gerente_usuario_id: v, vendedor_vinculo_id: "" }));
                          setFieldErrors((prev) => ({ ...prev, gerente_usuario_id: "" }));
                        }}
                      >
                        <SelectTrigger className={fieldErrors.gerente_usuario_id ? "border-destructive" : ""}>
                          <SelectValue placeholder="Selecione o gerente" />
                        </SelectTrigger>
                        <SelectContent>
                          {usuarios.map((u) => (
                            <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldErrors.gerente_usuario_id && <p className="text-xs text-destructive">{fieldErrors.gerente_usuario_id}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Vendedor (opcional)</Label>
                      <Select
                        disabled={!formData.gerente_usuario_id}
                        value={formData.vendedor_vinculo_id || "__none__"}
                        onValueChange={(v) => {
                          setFormData((prev) => ({ ...prev, vendedor_vinculo_id: v === "__none__" ? "" : v }));
                          setFieldErrors((prev) => ({ ...prev, vendedor_vinculo_id: "" }));
                        }}
                      >
                        <SelectTrigger className={fieldErrors.vendedor_vinculo_id ? "border-destructive" : ""}>
                          <SelectValue placeholder={formData.gerente_usuario_id ? "Sem vendedor" : "Escolha o gerente primeiro"} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">— Sem vendedor —</SelectItem>
                          {vendedoresDoGerente(formData.gerente_usuario_id).map((v: any) => (
                            <SelectItem key={v.id} value={v.id}>{v.nome_fantasia || v.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldErrors.vendedor_vinculo_id && <p className="text-xs text-destructive">{fieldErrors.vendedor_vinculo_id}</p>}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">

                {formFieldsToRender.map((field) => {
                  // Lógica de liberação progressiva
                  const tipoSelecionado = !!formData.company_type;
                  const cnpjPreenchido = !!formData.cpf_cnpj;
                  const isPessoaFisica = formData.company_type === "Pessoa Física";
                  
                  // CPF/CNPJ só habilita após selecionar o tipo (apenas em cadastro novo)
                  const isDisabled = editingEmpresa ? false : (
                    field.id === "cpf_cnpj" ? !tipoSelecionado :
                    field.id === "company_type" ? false :
                    (isPessoaFisica ? false : !cnpjPreenchido)
                  );

                  // Todos os campos permitem edição manual — mesmo após auto-preenchimento
                  // (usuário pode ajustar WhatsApp/telefone/site/e-mail/endereço quando quiser).
                  // Cidade/UF continuam guiadas pelo CEP no Brasil via `isCepDriven` em renderField.
                  const fieldLocked = false;
                  
                  // Rótulos dinâmicos para Pessoa Física
                  let displayLabel = field.label;
                  if (isPessoaFisica) {
                    if (field.id === "company_name") displayLabel = "Nome";
                    if (field.id === "company_fantasia") displayLabel = "Como prefere ser chamado";
                  } else {
                    if (field.id === "company_name") displayLabel = "Razão Social";
                  }
                  
                  // Para campos auto-preenchidos, desabilitar sempre
                  const finalDisabled = fieldLocked || isDisabled;
                  
                  return (
                    <div key={field.id} className="space-y-2">
                      <Label 
                        htmlFor={field.id} 
                        className={`text-sm font-medium ${
                          field.id === 'company_type' || field.id === 'cpf_cnpj' 
                            ? 'text-primary font-semibold text-base' 
                            : 'text-foreground'
                        }`}
                      >
                        {displayLabel} 
                        {field.required && <span className="text-destructive ml-1">*</span>}
                        {fieldLocked && <span className="text-xs text-muted-foreground ml-2">(editável)</span>}
                      </Label>
                      <div className={field.id === 'company_type' || field.id === 'cpf_cnpj' ? 'ring-2 ring-primary/30 rounded-md' : ''}>
                        {renderField(field, finalDisabled)}
                      </div>
                    </div>
                  );
                })}

                </div>
              </section>
            </div>
          </TabsContent>



          <TabsContent value="fiscal" className="space-y-4 p-4 sm:p-8 mt-0">
            <p className="text-xs text-muted-foreground">Campos com * são obrigatórios para faturar. CPF/CNPJ, CEP, endereço, número, cidade e UF também são exigidos.</p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm ">
                <span className="text-xs font-medium text-muted-foreground">Regime tributário *</span>
                <Select value={formData.regime_tributario || "nao_informado"} onValueChange={(v) => setFormData({ ...formData, regime_tributario: v === "nao_informado" ? "" : v })}>
                  <SelectTrigger className="h-8 w-[190px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nao_informado" disabled>Não informado</SelectItem>
                    {REGIMES_TRIBUTARIOS.map((r) => <SelectItem key={r.valor} value={r.valor}>{r.rotulo}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0 space-y-1"><Label className="text-xs">Inscrição estadual *</Label><Input className="h-8" value={formData.inscricao_estadual || ""} onChange={(e) => setFormData({ ...formData, inscricao_estadual: e.target.value })} placeholder="Ou ISENTO" /></div>
              <div className="min-w-0 space-y-1"><Label className="text-xs">Contribuinte de ICMS *</Label>
                <Select value={formData.contribuinte_icms || "auto"} onValueChange={(v) => setFormData({ ...formData, contribuinte_icms: v === "auto" ? "" : v })}>
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="auto" disabled>Selecione</SelectItem>{CONTRIBUINTE_ICMS.map((c) => <SelectItem key={c.valor} value={c.valor}>{c.rotulo}</SelectItem>)}</SelectContent>
                </Select></div>
              <div className="min-w-0 space-y-1"><Label className="text-xs">Inscrição SUFRAMA</Label><Input className="h-8" value={formData.inscricao_suframa || ""} onChange={(e) => setFormData({ ...formData, inscricao_suframa: e.target.value })} placeholder="Zona Franca, se houver" /></div>
              <div className="min-w-0 space-y-1"><Label className="text-xs">CNAE principal</Label><Input className="h-8" value={formData.cnae_fiscal || ""} onChange={(e) => setFormData({ ...formData, cnae_fiscal: e.target.value })} /></div>
              <label className="flex items-center gap-2 text-sm lg:mt-5"><Checkbox checked={!!formData.consumidor_final} onCheckedChange={(v) => setFormData({ ...formData, consumidor_final: v === true })} />Consumidor final</label>
            </div>
          </TabsContent>

          <TabsContent value="financeiro" className="p-4 sm:p-8 mt-0">
            <EmpresaFinanceiroTab
              empresaId={editingEmpresa?.id}
              limiteDigitado={(formData as any).limite_credito ?? ""}
              onLimiteChange={(valor) => setFormData({ ...formData, limite_credito: valor } as any)}
              podeDefinirCredito={podeDefinirCredito}
            />
          </TabsContent>

          <TabsContent value="recebimento" className="p-4 sm:p-8 mt-0">
            <ExigenciasRecebimento palete={formData.recebimento_palete} aoMudarPalete={v => setFormData({ ...formData, recebimento_palete: v })}
              exigeOrdemCompra={formData.exige_ordem_compra} aoMudarOrdemCompra={v => setFormData({ ...formData, exige_ordem_compra: v })} />
            <div className="mt-3"><ExigenciasClienteProduto empresaId={editingEmpresa?.id} /></div>
          </TabsContent>

          <TabsContent value="localizacao" className="p-6">
            <EmpresaLocalizacaoTab
              endereco={formData.address}
              numero={formData.numero || ""}
              bairro={formData.neighborhood}
              cidade={formData.city}
              estado={formData.state}
              cep={formData.cep}
              nome={formData.company_fantasia || formData.company_name}
            />
          </TabsContent>

          <TabsContent value="qualificacao" className="p-6">
            <Card className={`p-6 space-y-8 ${empresaIdInicial ? "pointer-events-none select-text" : ""}`}>
              <div className={`rounded-md ${empresaIdInicial ? "hidden" : ""} border border-border/40 bg-muted/30 p-3 text-xs text-muted-foreground`}>
                Contatos / decisores desta empresa são gerenciados na aba <strong>Contatos Vinculados</strong> (ou na tela de Contatos). Prospects importados criam automaticamente um contato marcado como prospect.
              </div>





              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-4 uppercase tracking-wide">Perfil da Empresa</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Porte</Label>
                    <select className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm" value={formData.porte || ""} onChange={(e) => setFormData({ ...formData, porte: e.target.value })}>
                      <option value="">Selecione...</option>
                      <option value="MEI">MEI</option>
                      <option value="ME">ME</option>
                      <option value="EPP">EPP</option>
                      <option value="Médio">Médio</option>
                      <option value="Grande">Grande</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Situação Cadastral</Label>
                    <select className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm" value={formData.situacao_cadastral || ""} onChange={(e) => setFormData({ ...formData, situacao_cadastral: e.target.value })}>
                      <option value="">Selecione...</option>
                      <option value="ATIVA">ATIVA</option>
                      <option value="BAIXADA">BAIXADA</option>
                      <option value="SUSPENSA">SUSPENSA</option>
                      <option value="INAPTA">INAPTA</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Faturamento estimado</Label>
                    <Input value={formData.faturamento_estimado || ""} onChange={(e) => setFormData({ ...formData, faturamento_estimado: e.target.value })} placeholder="Ex.: R$ 500k - 2M/ano" />
                  </div>
                  <div className="space-y-2">
                    <Label>Nº de funcionários (estimado)</Label>
                    <Input value={formData.funcionarios_estimado || ""} onChange={(e) => setFormData({ ...formData, funcionarios_estimado: e.target.value })} placeholder="Ex.: 10-49" />
                  </div>
                  <div className="space-y-2">
                    <Label>Data de fundação</Label>
                    <Input type="date" value={formData.data_fundacao || ""} onChange={(e) => setFormData({ ...formData, data_fundacao: e.target.value })} />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-4 uppercase tracking-wide">Qualificação Comercial</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Score (0-100)</Label>
                    <Input type="number" min={0} max={100} value={formData.score_prospect ?? ""} onChange={(e) => setFormData({ ...formData, score_prospect: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Prioridade</Label>
                    <select className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm" value={formData.prioridade || ""} onChange={(e) => setFormData({ ...formData, prioridade: e.target.value })}>
                      <option value="">Selecione...</option>
                      <option value="alta">Alta</option>
                      <option value="media">Média</option>
                      <option value="baixa">Baixa</option>
                    </select>
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>Motivo do score</Label>
                    <Input value={formData.score_motivo || ""} onChange={(e) => setFormData({ ...formData, score_motivo: e.target.value })} />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>Produtos de interesse (separe por vírgula)</Label>
                    <Input value={formData.produtos_interesse || ""} onChange={(e) => setFormData({ ...formData, produtos_interesse: e.target.value })} placeholder="Ex.: Cimento, Areia, Blocos" />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>Tags (separe por vírgula)</Label>
                    <Input value={formData.tags || ""} onChange={(e) => setFormData({ ...formData, tags: e.target.value })} placeholder="Ex.: construtora, obra-publica" />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>Observações internas</Label>
                    <Textarea rows={4} value={formData.observacoes_internas || ""} onChange={(e) => setFormData({ ...formData, observacoes_internas: e.target.value })} />
                  </div>
                </div>
              </div>

              <div className={`flex justify-end gap-3 ${empresaIdInicial ? "hidden" : ""}`}>
                <Button variant="outline" onClick={requestCloseForm}>Cancelar</Button>
                <Button onClick={handleSaveEmpresa}>{editingEmpresa ? "Salvar Alterações" : "Salvar"}</Button>
              </div>
            </Card>
          </TabsContent>

          {variant === "vendedor" && (
            <TabsContent value="acesso" className="mt-0">
              {editingEmpresa && estabelecimentoId ? (
                <VendedorAcessoTab
                  vendedorEmpresaId={editingEmpresa.id}
                  vendedorNome={(editingEmpresa as any).nome_fantasia || (editingEmpresa as any).nome || ""}
                  vendedorEmail={(editingEmpresa as any).email}
                  vendedorTelefone={(editingEmpresa as any).telefone || (editingEmpresa as any).whatsapp}
                  estabelecimentoId={estabelecimentoId}
                />
              ) : (
                <p className="p-8 text-sm text-muted-foreground">Salve o representante primeiro para liberar o acesso ao sistema.</p>
              )}
            </TabsContent>
          )}

          <TabsContent value="cadastros-vinculados" className="p-0">
            <Tabs defaultValue="contatos" className="w-full">
              <TabsList className="bg-muted/40 border border-border/30 p-1 rounded-lg mb-4 flex-wrap h-auto">
                <TabsTrigger value="contatos" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-md">
                  Contatos
                </TabsTrigger>
                {(variant === "empresa" || variant === "vendedor") && (
                  <TabsTrigger value="usuarios" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-md">
                    {variant === "empresa" ? "Gerentes e Vendedores" : "Gerentes"}
                  </TabsTrigger>
                )}
                {variant === "empresa" && (
                  <TabsTrigger value="transportadoras" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-md">
                    Transportadoras
                  </TabsTrigger>
                )}
                {(variant === "vendedor" || variant === "transportadora") && (
                  <TabsTrigger value="empresas-vinculadas" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-md">
                    Empresas
                  </TabsTrigger>
                )}
                {entityConfig.showSegmento && (
                  <TabsTrigger value="vinculos" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-md">
                    Segmentos
                  </TabsTrigger>
                )}
                {entityConfig.showSegmento && (
                  <TabsTrigger value="segmentos-prospect" className="data-[state=active]:bg-background data-[state=active]:shadow-sm rounded-md">
                    Segmento Prospect
                  </TabsTrigger>
                )}
              </TabsList>

          <TabsContent value="contatos" className="p-6">
            {!criarNovoContato && (
              <Card className="p-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Contatos Vinculados</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      Vincule os contatos / decisores {variant === "vendedor" ? "deste vendedor" : variant === "transportadora" ? "desta transportadora" : "desta empresa"}.
                    </p>
                  </div>
                  <div className="space-y-4">
                    <Card className="border-primary/20 bg-primary/5">
                      <CardContent className="p-4 space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-semibold">Adicionar Contatos</h4>
                          <Button variant="outline" size="sm" onClick={() => setCriarNovoContato(true)}>
                            <Plus className="w-4 h-4 mr-1" /> Novo
                          </Button>
                        </div>
                        {(() => {
                          const ja = new Set(contatosVinculados.map((v: any) => v?.contato?.id).filter(Boolean));
                          const disp = contatos.filter(c => !ja.has(c.id));
                          return (
                            <FilteredCheckboxList
                              idPrefix="new-cont"
                              items={disp.map((c) => ({ id: c.id, label: c.nome, extra: [c.email, c.telefone].filter(Boolean).join(" • ") || undefined }))}
                              selected={novosContatosVinculo}
                              onToggle={(id, checked) =>
                                setNovosContatosVinculo(checked ? [...novosContatosVinculo, id] : novosContatosVinculo.filter((x) => x !== id))
                              }
                              searchPlaceholder="Buscar por nome, e-mail ou WhatsApp..."
                              emptyText="Nenhum contato disponível."
                              maxHeightClass="max-h-[240px]"
                            />
                          );
                        })()}
                        <Button onClick={handleAddContatosSelecionados} className="w-full" size="sm">
                          <Plus className="w-4 h-4 mr-2" />
                          Adicionar Contatos Selecionados
                        </Button>
                      </CardContent>
                    </Card>
                    <div>
                      <h4 className="text-sm font-semibold mb-3">Contatos Vinculados ({contatosVinculados.length})</h4>
                      {contatosVinculados.length === 0 && (
                        <div className="p-4 border rounded-lg bg-muted/30 text-center">
                          <p className="text-sm text-muted-foreground">Nenhum contato vinculado</p>
                        </div>
                      )}
                <div className="space-y-2">
                  {contatosVinculados.map((vinculo, idx) => (
                    <div key={idx} className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between group hover:border-primary/30 transition-colors cursor-pointer" onClick={() => {
                      const c = contatos.find(x => x.id === vinculo.contato?.id) || vinculo.contato;
                      setViewingVinculo({
                        title: c?.nome || "Contato",
                        subtitle: vinculo.is_primary ? "Contato principal" : undefined,
                        fields: [
                          { label: "Nome", value: c?.nome },
                          { label: "E-mail", value: c?.email },
                          { label: "Telefone / WhatsApp", value: c?.telefone },
                          { label: "Cargo", value: vinculo.cargo },
                          { label: "Departamento", value: vinculo.departamento },
                        ],
                      });
                    }}>
                      <div className="flex-1">
                        <div className="font-medium text-sm">{vinculo.contato?.nome}</div>
                        <div className="text-xs text-muted-foreground">
                          {vinculo.contato?.email}
                        </div>
                      </div>
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        {vinculo.is_primary && (
                          <Badge variant="secondary" className="text-xs">Principal</Badge>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2"
                          onClick={() => {
                            // Editar contato - preservar dados da empresa
                            const contatoCompleto = contatos.find(c => c.id === vinculo.contato?.id);
                            if (contatoCompleto) {
                              // Salvar dados atuais da empresa antes de trocar
                              const empresaData = {
                                company_type: formData.company_type,
                                cpf_cnpj: formData.cpf_cnpj,
                                company_name: formData.company_name,
                                company_fantasia: formData.company_fantasia,
                                phone: formData.phone,
                                email: formData.email,
                                cep: formData.cep,
                                address: formData.address,
                                city: formData.city,
                                state: formData.state,
                                neighborhood: formData.neighborhood,
                                inscricao: formData.inscricao,
                              };

                              // Carregar dados do contato + preservar empresa
                              const data: Record<string, any> = {
                                ...empresaData,
                                name: contatoCompleto.nome,
                                phone: contatoCompleto.telefone,
                                email: contatoCompleto.email,
                                ...contatoCompleto.custom_fields,
                              };
                              setFormData(data);
                              setCriarNovoContato(true);
                            }
                          }}
                        >
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => handleRemoveContatoVinculado(idx)}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
                    </div>
                  </div>
                </div>
              </Card>
            )}


            {/* Formulário de Novo Contato - igual à tela de Contatos */}
            {criarNovoContato && (
              <Card className="p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Cadastrar Contato
                  </h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    onClick={() => {
                      setCriarNovoContato(false);
                      setFormData(prev => {
                        const newData = { ...prev };
                        contactFields.forEach(field => {
                          delete newData[field.id];
                        });
                        return newData;
                      });
                    }}
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {contactFields.map((field) => (
                    <div key={field.id}>
                      <Label 
                        htmlFor={field.id} 
                        className={`text-sm font-medium ${
                          field.id === 'name' || field.id === 'phone' 
                            ? 'text-primary font-semibold text-base' 
                            : 'text-foreground'
                        }`}
                      >
                        {field.label} {field.required && '*'}
                      </Label>
                      <div className={field.id === 'name' || field.id === 'phone' ? 'ring-2 ring-primary/30 rounded-md' : ''}>
                        {renderContactField(field)}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={requestCloseForm}>
                Cancelar
              </Button>
              <Button size="sm" onClick={handleSaveEmpresa}>
                Salvar
              </Button>
            </div>
          </TabsContent>




          
          
          <TabsContent value="vinculos" className="p-6">
            <Card className="p-6">
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-2">Segmentos da Empresa</h3>
                  <p className="text-sm text-muted-foreground mb-6">
                    Gerencie os segmentos desta empresa. Os segmentos adicionados aqui serão automaticamente aplicados aos contatos vinculados.
                  </p>
                </div>

                {editingEmpresa ? (() => {
                  const segmentosNormais = segmentos.filter(s => !s.is_prospect);
                  const idsNormais = new Set(segmentosNormais.map(s => s.id));
                  const vinculosDaEmpresa = vinculos.filter(v => v.empresa_id === editingEmpresa.id);
                  const vinculosSegmentos = vinculosDaEmpresa.filter(v => v.segmento_id !== null && idsNormais.has(v.segmento_id));

                  return (
                    <div className="space-y-4">
                      {/* Adicionar novos segmentos */}
                      <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="p-4 space-y-4">
                          <h4 className="text-sm font-semibold">Adicionar Segmentos</h4>
                          
                          <FilteredCheckboxList
                            idPrefix="new-seg"
                            items={segmentosNormais.map((s) => ({ id: s.id, label: s.nome }))}
                            selected={novosSegmentosVinculo}
                            onToggle={(id, checked) =>
                              setNovosSegmentosVinculo(
                                checked
                                  ? [...novosSegmentosVinculo, id]
                                  : novosSegmentosVinculo.filter((x) => x !== id)
                              )
                            }
                            searchPlaceholder="Buscar segmento..."
                            emptyText="Nenhum segmento disponível."
                          />

                          <Button 
                            onClick={async () => {
                              if (novosSegmentosVinculo.length === 0) {
                                toast.error("Selecione pelo menos um segmento");
                                return;
                              }
                              await handleAdicionarVinculo();
                            }} 
                            className="w-full" 
                            size="sm"
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Adicionar Segmentos Selecionados
                          </Button>
                        </CardContent>
                      </Card>

                      {/* Lista de segmentos vinculados */}
                      <div>
                        <h4 className="text-sm font-semibold mb-3">Segmentos Vinculados ({vinculosSegmentos.length})</h4>
                        {vinculosSegmentos.length > 0 ? (
                          <div className="space-y-2">
                            {vinculosSegmentos.map((vinculo) => {
                              const segmento = segmentos.find(s => s.id === vinculo.segmento_id);

                              return (
                                <div key={vinculo.id} className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between group hover:border-primary/30 transition-colors">
                                  <div className="flex-1">
                                    <p className="text-sm font-medium">
                                      {segmento?.nome || <span className="text-muted-foreground">Segmento não encontrado</span>}
                                    </p>
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={() => handleRemoverVinculo(vinculo.id)}
                                  >
                                    <Trash2 className="w-4 h-4 text-destructive" />
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="p-4 border rounded-lg bg-muted/30 text-center">
                            <p className="text-sm text-muted-foreground">Nenhum segmento vinculado</p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })() : (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Salve a empresa primeiro para gerenciar os segmentos.
                  </p>
                )}
              </div>
            </Card>
            
            <div className="flex justify-end gap-3 mt-6">
              <Button variant="outline" onClick={requestCloseForm} className="border-border/40">
                Fechar
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="segmentos-prospect" className="p-6">
            <Card className="p-6">
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold mb-2">Segmentos de Prospect</h3>
                  <p className="text-sm text-muted-foreground mb-6">
                    Segmentos usados especificamente para classificar prospects. Novos prospects trazidos via Cloud Code / Cursor / ChatGPT são automaticamente vinculados aqui pelo nome de segmento retornado pela IA. Use a tela <strong>Vínculo Segmento Prospect x Gerente/Vendedor</strong> para direcionar o atendimento desses segmentos a gerentes e vendedores.
                  </p>
                </div>

                {editingEmpresa ? (() => {
                  const segmentosProspect = segmentos.filter(s => s.is_prospect);
                  const idsProspect = new Set(segmentosProspect.map(s => s.id));
                  const vinculosDaEmpresa = vinculos.filter(v => v.empresa_id === editingEmpresa.id);
                  const vinculosSegmentos = vinculosDaEmpresa.filter(v => v.segmento_id !== null && idsProspect.has(v.segmento_id));
                  const idsJaVinculados = new Set(vinculosSegmentos.map(v => v.segmento_id));
                  const disponiveis = segmentosProspect.filter(s => !idsJaVinculados.has(s.id));

                  return (
                    <div className="space-y-4">
                      <Card className="border-primary/20 bg-primary/5">
                        <CardContent className="p-4 space-y-4">
                          <h4 className="text-sm font-semibold">Adicionar Segmentos de Prospect</h4>
                          <FilteredCheckboxList
                            idPrefix="new-segp"
                            items={disponiveis.map((s) => ({ id: s.id, label: s.nome }))}
                            selected={novosSegmentosVinculo}
                            onToggle={(id, checked) =>
                              setNovosSegmentosVinculo(
                                checked
                                  ? [...novosSegmentosVinculo, id]
                                  : novosSegmentosVinculo.filter((x) => x !== id)
                              )
                            }
                            searchPlaceholder="Buscar segmento de prospect..."
                            emptyText="Nenhum segmento de prospect disponível. Segmentos são criados automaticamente ao importar registros da Prospecção via Cloud Code / Cursor / ChatGPT."
                          />
                          <Button
                            onClick={async () => {
                              if (novosSegmentosVinculo.length === 0) {
                                toast.error("Selecione pelo menos um segmento");
                                return;
                              }
                              await handleAdicionarVinculo();
                            }}
                            className="w-full"
                            size="sm"
                            disabled={disponiveis.length === 0}
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Adicionar Segmentos Selecionados
                          </Button>
                        </CardContent>
                      </Card>

                      <div>
                        <h4 className="text-sm font-semibold mb-3">Segmentos de Prospect Vinculados ({vinculosSegmentos.length})</h4>
                        {vinculosSegmentos.length > 0 ? (
                          <div className="space-y-2">
                            {vinculosSegmentos.map((vinculo) => {
                              const segmento = segmentos.find(s => s.id === vinculo.segmento_id);
                              return (
                                <div key={vinculo.id} className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between group hover:border-primary/30 transition-colors">
                                  <div className="flex-1">
                                    <p className="text-sm font-medium">
                                      {segmento?.nome || <span className="text-muted-foreground">Segmento não encontrado</span>}
                                    </p>
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={() => handleRemoverVinculo(vinculo.id)}
                                  >
                                    <Trash2 className="w-4 h-4 text-destructive" />
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="p-4 border rounded-lg bg-muted/30 text-center">
                            <p className="text-sm text-muted-foreground">Nenhum segmento de prospect vinculado</p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })() : (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Salve a empresa primeiro para gerenciar os segmentos de prospect.
                  </p>
                )}
              </div>
            </Card>

            <div className="flex justify-end gap-3 mt-6">
              <Button variant="outline" onClick={requestCloseForm} className="border-border/40">
                Fechar
              </Button>
            </div>
          </TabsContent>

          {(variant === "empresa" || variant === "vendedor") && (
            <TabsContent value="usuarios" className="p-6">
              <Card className="p-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Gerentes Vinculados</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      Vincule os gerentes responsáveis por esta empresa.
                    </p>
                  </div>
                  {editingEmpresa ? (() => {
                    const vinculosDaEmpresa = vinculos.filter(v => v.empresa_id === editingEmpresa.id);
                    const vinculosUsuarios = vinculosDaEmpresa.filter(v => v.usuario_id !== null);
                    const idsJaVinculados = new Set(vinculosUsuarios.map(v => v.usuario_id));
                    const usuariosDisponiveis = usuarios.filter(u => !idsJaVinculados.has(u.id));
                    const nomeVendedorPorId = (vid: string) => {
                      const e = empresas.find(x => x.id === vid) as any;
                      return e?.nome_fantasia || e?.nome || "vendedor";
                    };

                    // ===== Modo VENDEDOR: apenas 1 gerente, com Select =====
                    if (variant === "vendedor") {
                      const gerenteAtual = vinculosUsuarios.find(v => !v.auto_via_vendedor_id);
                      const gerenteAtualUser = gerenteAtual ? usuarios.find(u => u.id === gerenteAtual.usuario_id) : null;

                      const trocarGerente = async (novoUserId: string) => {
                        if (!estabelecimentoId) return;
                        if (novoUserId === (gerenteAtual?.usuario_id || "")) return;
                        try {
                          if (gerenteAtual) {
                            const { error: delErr } = await supabase
                              .from("empresa_vinculos")
                              .delete()
                              .eq("id", gerenteAtual.id);
                            if (delErr) throw delErr;
                          }
                          if (novoUserId && novoUserId !== "__none__") {
                            const { error: insErr } = await supabase.from("empresa_vinculos").insert({
                              empresa_id: editingEmpresa.id,
                              usuario_id: novoUserId,
                              segmento_id: null,
                              vendedor_id: editingEmpresa.id,
                              transportadora_id: null,
                              estabelecimento_id: estabelecimentoId,
                            });
                            if (insErr) throw insErr;
                            toast.success("Gerente vinculado!");
                          } else {
                            toast.success("Gerente removido!");
                          }
                          await fetchEmpresas(estabelecimentoId);
                        } catch (e: any) {
                          toast.error("Erro ao atualizar gerente: " + e.message);
                        }
                      };

                      return (
                        <div className="space-y-4">
                          <Card className="border-primary/20 bg-primary/5">
                            <CardContent className="p-4 space-y-3">
                              <div>
                                <h4 className="text-sm font-semibold">Gerente responsável</h4>
                                <p className="text-xs text-muted-foreground mt-1">
                                  Cada vendedor pode ter apenas <strong>1 gerente</strong>. Selecione abaixo para vincular ou trocar.
                                </p>
                              </div>
                              <Select
                                value={gerenteAtual?.usuario_id || "__none__"}
                                onValueChange={trocarGerente}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Selecione um gerente" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none__">— Sem gerente —</SelectItem>
                                  {gerenteAtualUser && (
                                    <SelectItem value={gerenteAtualUser.id}>
                                      {gerenteAtualUser.nome} (atual)
                                    </SelectItem>
                                  )}
                                  {usuariosDisponiveis.map((u) => (
                                    <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              {gerenteAtual && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => trocarGerente("__none__")}
                                >
                                  <Trash2 className="w-4 h-4 mr-2 text-destructive" />
                                  Remover gerente
                                </Button>
                              )}
                            </CardContent>
                          </Card>

                          {vinculosUsuarios.filter(v => !!v.auto_via_vendedor_id).length > 0 && (
                            <div>
                              <h4 className="text-sm font-semibold mb-3">Vínculos automáticos</h4>
                              <div className="space-y-2">
                                {vinculosUsuarios.filter(v => !!v.auto_via_vendedor_id).map((v) => {
                                  const u = usuarios.find(x => x.id === v.usuario_id);
                                  return (
                                    <div key={v.id} className="p-3 border rounded-lg flex items-center justify-between bg-blue-500/5 border-blue-500/30">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-sm font-medium">{u?.nome || "Usuário"}</p>
                                        <Badge variant="outline" className="text-[10px] border-blue-500/50 text-blue-600 dark:text-blue-400">
                                          Auto · via {nomeVendedorPorId(v.auto_via_vendedor_id!)}
                                        </Badge>
                                      </div>
                                      <span className="text-[10px] text-muted-foreground italic pr-2">gerenciado pelo vendedor</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    // ===== EMPRESA: gerente obrigatório + vendedor do gerente =====
                    if (variant === "empresa") {
                      const gerenteSel = novosUsuariosVinculo[0] || "";
                      const vendsGerente = vendedoresDoGerente(gerenteSel);
                      const gerentesDiretos = vinculosUsuarios.filter(v => !v.auto_via_vendedor_id);
                      const vinculosVend = vinculosDaEmpresa.filter(v => v.vendedor_id && !v.usuario_id);
                      const nomeVend = (id: string) => { const x: any = vendedoresLista.find((y: any) => y.id === id); return x?.nome_fantasia || x?.nome || "Vendedor"; };
                      const vendAtribuidos = new Set<string>();
                      return (
                        <div className="space-y-4">
                          <Card className="border-primary/20 bg-primary/5">
                            <CardContent className="p-4 space-y-3">
                              <h4 className="text-sm font-semibold">Adicionar gerente e vendedor</h4>
                              <p className="text-xs text-muted-foreground">A empresa pode ter mais de um gerente. O vendedor é opcional e só mostra os vendedores do gerente escolhido.</p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                  <Label className="text-xs">Gerente <span className="text-destructive">*</span></Label>
                                  <Select value={gerenteSel} onValueChange={(v) => { setNovosUsuariosVinculo([v]); setVendedorDoGerenteVinculo(""); }}>
                                    <SelectTrigger><SelectValue placeholder="Selecione o gerente" /></SelectTrigger>
                                    <SelectContent>
                                      {usuarios.map((u) => (<SelectItem key={u.id} value={u.id}>{u.nome}{idsJaVinculados.has(u.id) ? " (já vinculado)" : ""}</SelectItem>))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="space-y-1.5">
                                  <Label className="text-xs">Vendedor (opcional)</Label>
                                  <Select value={vendedorDoGerenteVinculo || "__none__"} onValueChange={(v) => setVendedorDoGerenteVinculo(v === "__none__" ? "" : v)} disabled={!gerenteSel}>
                                    <SelectTrigger><SelectValue placeholder={gerenteSel ? "Sem vendedor" : "Escolha o gerente primeiro"} /></SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="__none__">— Sem vendedor —</SelectItem>
                                      {vendsGerente.map((v: any) => (<SelectItem key={v.id} value={v.id}>{v.nome_fantasia || v.nome}</SelectItem>))}
                                    </SelectContent>
                                  </Select>
                                  {gerenteSel && vendsGerente.length === 0 && <p className="text-[11px] text-muted-foreground">Esse gerente não tem vendedores vinculados.</p>}
                                </div>
                              </div>
                              <Button onClick={handleAdicionarUsuariosVinculo} className="w-full" size="sm" disabled={!gerenteSel}>
                                <Plus className="w-4 h-4 mr-2" /> Vincular
                              </Button>
                            </CardContent>
                          </Card>
                          <div>
                            <h4 className="text-sm font-semibold mb-3">Vinculados</h4>
                            {gerentesDiretos.length === 0 && vinculosVend.length === 0 ? (
                              <div className="p-4 border rounded-lg bg-muted/30 text-center"><p className="text-sm text-muted-foreground">Nenhum gerente vinculado</p></div>
                            ) : (
                              <div className="space-y-2">
                                {gerentesDiretos.map((g) => {
                                  const u = usuarios.find(x => x.id === g.usuario_id);
                                  const idsDoGer = new Set(vendedoresDoGerente(g.usuario_id).map((v: any) => v.id));
                                  const seus = vinculosVend.filter(v => idsDoGer.has(v.vendedor_id));
                                  seus.forEach(v => vendAtribuidos.add(v.id));
                                  return (
                                    <div key={g.id} className="p-3 border rounded-lg bg-muted/30 space-y-2">
                                      <div className="flex items-center justify-between group">
                                        <p className="text-sm font-medium">{u?.nome || "Usuário"} <Badge variant="outline" className="ml-2 text-[10px]">Gerente</Badge></p>
                                        <Button variant="ghost" size="sm" onClick={() => handleRemoverVinculoSimples(g.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                                      </div>
                                      {seus.map(v => (
                                        <div key={v.id} className="ml-4 pl-3 border-l flex items-center justify-between">
                                          <p className="text-sm">{nomeVend(v.vendedor_id)} <Badge variant="secondary" className="ml-2 text-[10px]">Vendedor</Badge></p>
                                          <Button variant="ghost" size="sm" onClick={() => handleRemoverVinculoSimples(v.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })}
                                {vinculosVend.filter(v => !vendAtribuidos.has(v.id)).map(v => (
                                  <div key={v.id} className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between">
                                    <p className="text-sm">{nomeVend(v.vendedor_id)} <Badge variant="secondary" className="ml-2 text-[10px]">Vendedor sem gerente vinculado</Badge></p>
                                    <Button variant="ghost" size="sm" onClick={() => handleRemoverVinculoSimples(v.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    // ===== Demais variants: multi-vínculo (comportamento antigo) =====
                    return (
                      <div className="space-y-4">
                        <Card className="border-primary/20 bg-primary/5">
                          <CardContent className="p-4 space-y-4">
                            <h4 className="text-sm font-semibold">Adicionar Gerentes</h4>
                            <FilteredCheckboxList
                              idPrefix="new-user"
                              items={usuariosDisponiveis.map((u) => ({ id: u.id, label: u.nome }))}
                              selected={novosUsuariosVinculo}
                              onToggle={(id, checked) =>
                                setNovosUsuariosVinculo(
                                  checked
                                    ? [...novosUsuariosVinculo, id]
                                    : novosUsuariosVinculo.filter((x) => x !== id)
                                )
                              }
                              searchPlaceholder="Buscar gerente..."
                              emptyText="Nenhum gerente disponível."
                            />
                            <Button onClick={handleAdicionarUsuariosVinculo} className="w-full" size="sm">
                              <Plus className="w-4 h-4 mr-2" />
                              Adicionar Gerentes Selecionados
                            </Button>
                          </CardContent>
                        </Card>

                        <div>
                          <h4 className="text-sm font-semibold mb-3">Gerentes Vinculados</h4>
                          {vinculosUsuarios.length > 0 ? (
                            <div className="space-y-2">
                              {vinculosUsuarios.map((v) => {
                                const u = usuarios.find(x => x.id === v.usuario_id);
                                const isAuto = !!v.auto_via_vendedor_id;
                                return (
                                  <div key={v.id} className={`p-3 border rounded-lg flex items-center justify-between group transition-colors ${isAuto ? "bg-blue-500/5 border-blue-500/30" : "bg-muted/30 hover:border-primary/30"}`}>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="text-sm font-medium">{u?.nome || "Gerente não encontrado"}</p>
                                      {isAuto && (
                                        <Badge variant="outline" className="text-[10px] border-blue-500/50 text-blue-600 dark:text-blue-400" title={`Vinculado automaticamente por estar no vendedor ${nomeVendedorPorId(v.auto_via_vendedor_id)}`}>
                                          Auto · via {nomeVendedorPorId(v.auto_via_vendedor_id)}
                                        </Badge>
                                      )}
                                    </div>
                                    {isAuto ? (
                                      <span className="text-[10px] text-muted-foreground italic pr-2">gerenciado pelo vendedor</span>
                                    ) : (
                                      <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => handleRemoverVinculoSimples(v.id)}>
                                        <Trash2 className="w-4 h-4 text-destructive" />
                                      </Button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-4 border rounded-lg bg-muted/30 text-center">
                              <p className="text-sm text-muted-foreground">Nenhum gerente vinculado</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })() : (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Salve a empresa primeiro para gerenciar os usuários.
                    </p>
                  )}
                </div>
              </Card>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={requestCloseForm} className="border-border/40">Fechar</Button>
              </div>
            </TabsContent>
          )}

          {variant === "empresa" && (
            <TabsContent value="vendedores" className="p-6">
              <Card className="p-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Vendedores Vinculados</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      Vincule os vendedores responsáveis por esta empresa.
                    </p>
                  </div>
                  {editingEmpresa ? (() => {
                    const vinculosDaEmpresa = vinculos.filter(v => v.empresa_id === editingEmpresa.id);
                    const vinculosVendedores = vinculosDaEmpresa.filter(v => v.vendedor_id !== null && v.vendedor_id !== undefined);
                    const idsJaVinculados = new Set(vinculosVendedores.map(v => v.vendedor_id));
                    const vendedoresDisponiveis = vendedoresLista.filter(v => !idsJaVinculados.has(v.id));
                    return (
                      <div className="space-y-4">
                        <Card className="border-primary/20 bg-primary/5">
                          <CardContent className="p-4 space-y-4">
                            <h4 className="text-sm font-semibold">Adicionar Vendedores</h4>
                            <FilteredCheckboxList
                              idPrefix="new-vend"
                              items={vendedoresDisponiveis.map((v) => ({ id: v.id, label: v.nome_fantasia || v.nome }))}
                              selected={novosVendedoresVinculo}
                              onToggle={(id, checked) =>
                                setNovosVendedoresVinculo(
                                  checked
                                    ? [...novosVendedoresVinculo, id]
                                    : novosVendedoresVinculo.filter((x) => x !== id)
                                )
                              }
                              searchPlaceholder="Buscar vendedor..."
                              emptyText="Nenhum vendedor disponível. Cadastre em Listas → Vendedores."
                            />
                            <Button onClick={handleAdicionarVendedoresVinculo} className="w-full" size="sm">
                              <Plus className="w-4 h-4 mr-2" />
                              Adicionar Vendedores Selecionados
                            </Button>
                          </CardContent>
                        </Card>
                        <div>
                          <h4 className="text-sm font-semibold mb-3">Vendedores Vinculados</h4>
                          {vinculosVendedores.length > 0 ? (
                            <div className="space-y-2">
                              {vinculosVendedores.map((v) => {
                                const vend = vendedoresLista.find(x => x.id === v.vendedor_id);
                                return (
                                  <div key={v.id} className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between group hover:border-primary/30 transition-colors">
                                    <p className="text-sm font-medium">{vend?.nome_fantasia || vend?.nome || "Vendedor não encontrado"}</p>
                                    <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => handleRemoverVinculoSimples(v.id)}>
                                      <Trash2 className="w-4 h-4 text-destructive" />
                                    </Button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-4 border rounded-lg bg-muted/30 text-center">
                              <p className="text-sm text-muted-foreground">Nenhum vendedor vinculado</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })() : (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Salve a empresa primeiro para gerenciar os vendedores.
                    </p>
                  )}
                </div>
              </Card>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={requestCloseForm} className="border-border/40">Fechar</Button>
              </div>
            </TabsContent>
          )}
          {variant === "empresa" && (
            <TabsContent value="transportadoras" className="p-6">
              <Card className="p-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Transportadoras Vinculadas</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      Vincule as transportadoras que atendem esta empresa.
                    </p>
                  </div>
                  {editingEmpresa ? (() => {
                    const vinculosDaEmpresa = vinculos.filter(v => v.empresa_id === editingEmpresa.id);
                    const vinculosTransp = vinculosDaEmpresa.filter(v => v.transportadora_id !== null && v.transportadora_id !== undefined);
                    const idsJaVinculados = new Set(vinculosTransp.map(v => v.transportadora_id));
                    const transportadorasDisponiveis = transportadorasLista.filter(t => !idsJaVinculados.has(t.id));
                    return (
                      <div className="space-y-4">
                        <Card className="border-primary/20 bg-primary/5">
                          <CardContent className="p-4 space-y-4">
                            <h4 className="text-sm font-semibold">Adicionar Transportadoras</h4>
                            <FilteredCheckboxList
                              idPrefix="new-transp"
                              items={transportadorasDisponiveis.map((t) => ({ id: t.id, label: t.nome_fantasia || t.nome }))}
                              selected={novasTransportadorasVinculo}
                              onToggle={(id, checked) =>
                                setNovasTransportadorasVinculo(
                                  checked
                                    ? [...novasTransportadorasVinculo, id]
                                    : novasTransportadorasVinculo.filter((x) => x !== id)
                                )
                              }
                              searchPlaceholder="Buscar transportadora..."
                              emptyText="Nenhuma transportadora disponível. Cadastre em Listas → Transportadoras."
                            />
                            <Button onClick={handleAdicionarTransportadorasVinculo} className="w-full" size="sm">
                              <Plus className="w-4 h-4 mr-2" />
                              Adicionar Transportadoras Selecionadas
                            </Button>
                          </CardContent>
                        </Card>
                        <div>
                          <h4 className="text-sm font-semibold mb-3">Transportadoras Vinculadas ({vinculosTransp.length})</h4>
                          {vinculosTransp.length > 0 ? (
                            <div className="space-y-2">
                              {vinculosTransp.map((v) => {
                                const transp = transportadorasLista.find(x => x.id === v.transportadora_id);
                                return (
                                  <div key={v.id} className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between group hover:border-primary/30 transition-colors">
                                    <p className="text-sm font-medium">{transp?.nome_fantasia || transp?.nome || "Transportadora não encontrada"}</p>
                                    <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => handleRemoverVinculoSimples(v.id)}>
                                      <Trash2 className="w-4 h-4 text-destructive" />
                                    </Button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-4 border rounded-lg bg-muted/30 text-center">
                              <p className="text-sm text-muted-foreground">Nenhuma transportadora vinculada</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })() : (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Salve a empresa primeiro para gerenciar as transportadoras.
                    </p>
                  )}
                </div>
              </Card>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={requestCloseForm} className="border-border/40">Fechar</Button>
              </div>
            </TabsContent>
          )}
          {(variant === "vendedor" || variant === "transportadora") && (
            <TabsContent value="empresas-vinculadas" className="p-6">
              <Card className="p-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold mb-2">Empresas Vinculadas</h3>
                    <p className="text-sm text-muted-foreground mb-6">
                      Vincule as empresas atendidas por {variant === "vendedor" ? "este vendedor" : "esta transportadora"}.
                    </p>
                  </div>
                  {editingEmpresa ? (() => {
                    const key = variant === "vendedor" ? "vendedor_id" : "transportadora_id";
                    const vinculosDesta = vinculos.filter((v) => v[key] === editingEmpresa.id);
                     const idsJaVinculados = new Set(vinculosDesta.map((v) => v.empresa_id));
                    const listaEmpresasReais = empresasParaVincular;
                    const empresasDisponiveis = listaEmpresasReais.filter((e) => !idsJaVinculados.has(e.id));
                    return (
                      <div className="space-y-4">
                        <Card className="border-primary/20 bg-primary/5">
                          <CardContent className="p-4 space-y-4">
                            <h4 className="text-sm font-semibold">Adicionar Empresas</h4>
                            <FilteredCheckboxList
                              idPrefix="new-emp"
                              items={empresasDisponiveis.map((e) => ({
                                id: e.id,
                                label: e.nome_fantasia || e.nome,
                                extra: e.cnpj || undefined,
                              }))}
                              selected={novasEmpresasVinculo}
                              onToggle={(id, checked) =>
                                setNovasEmpresasVinculo(
                                  checked
                                    ? [...novasEmpresasVinculo, id]
                                    : novasEmpresasVinculo.filter((x) => x !== id)
                                )
                              }
                              searchPlaceholder="Buscar empresa por nome ou CNPJ..."
                              emptyText="Nenhuma empresa disponível."
                              maxHeightClass="max-h-[240px]"
                            />
                            <Button onClick={handleAdicionarEmpresasVinculo} className="w-full" size="sm">
                              <Plus className="w-4 h-4 mr-2" />
                              Adicionar Empresas Selecionadas
                            </Button>
                          </CardContent>
                        </Card>
                        <div>
                          <h4 className="text-sm font-semibold mb-3">Empresas Vinculadas ({vinculosDesta.length})</h4>
                          {vinculosDesta.length > 0 ? (
                            <div className="space-y-2">
                              {vinculosDesta.map((v) => {
                                const emp = listaEmpresasReais.find((x) => x.id === v.empresa_id);
                                return (
                                  <div
                                    key={v.id}
                                    className="p-3 border rounded-lg bg-muted/30 flex items-center justify-between group hover:border-primary/30 transition-colors cursor-pointer"
                                    onClick={() => setViewingVinculo({
                                      title: emp?.nome_fantasia || emp?.nome || "Empresa",
                                      fields: [
                                        { label: "Razão social", value: emp?.nome },
                                        { label: "Nome fantasia", value: emp?.nome_fantasia },
                                        { label: "CNPJ / CPF", value: emp?.cnpj },
                                        { label: "E-mail", value: (emp as any)?.email },
                                        { label: "Telefone", value: (emp as any)?.telefone },
                                        { label: "Cidade", value: (emp as any)?.cidade },
                                        { label: "Estado", value: (emp as any)?.estado },
                                      ],
                                    })}
                                  >
                                    <div>
                                      <p className="text-sm font-medium">{emp?.nome_fantasia || emp?.nome || "Empresa não encontrada"}</p>
                                      {emp?.cnpj && <p className="text-xs text-muted-foreground">{emp.cnpj}</p>}
                                    </div>
                                    <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => { e.stopPropagation(); handleRemoverVinculoSimples(v.id); }}>
                                      <Trash2 className="w-4 h-4 text-destructive" />
                                    </Button>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-4 border rounded-lg bg-muted/30 text-center">
                              <p className="text-sm text-muted-foreground">Nenhuma empresa vinculada</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })() : (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Salve primeiro para gerenciar as empresas vinculadas.
                    </p>
                  )}
                </div>
              </Card>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={requestCloseForm} className="border-border/40">Fechar</Button>
              </div>
            </TabsContent>
          )}
            </Tabs>
          </TabsContent>
          </div>
        </Tabs>

        </div>
        </div>
      )}

      {/* Visualização somente-leitura de item vinculado */}
      <VinculoViewDialog
        open={!!viewingVinculo}
        onOpenChange={(o) => { if (!o) setViewingVinculo(null); }}
        title={viewingVinculo?.title || ""}
        subtitle={viewingVinculo?.subtitle}
        fields={viewingVinculo?.fields || []}
      />



      {/* Dialog de exclusão com dependências */}
      {empresaToDelete && (
        <DeleteWithDependenciesDialog
          open={deleteDialogOpen}
          onOpenChange={(o) => { setDeleteDialogOpen(o); if (!o) setEmpresaToDelete(null); }}
          entity="empresa"
          permitirLimparVinculos={false}
          transferencia={variant === 'vendedor' ? 'vendedor' : undefined}
          entityLabel={variant === 'vendedor' ? 'vendedor' : variant === 'transportadora' ? 'transportadora' : 'empresa'}
          id={empresaToDelete.id}
          name={empresaToDelete.nome_fantasia || empresaToDelete.nome}
          onDelete={async () => {
            const { data: orcs } = await supabase.from('orcamentos').select('id').eq('empresa_id', empresaToDelete.id).limit(1);
            if (orcs && orcs.length > 0) {
              throw new Error('Não é possível excluir: existem orçamentos vinculados. Use Inativar.');
            }
            await supabase.from('customer_empresas').delete().eq('empresa_id', empresaToDelete.id);
            // Libera o prospect na Prospecção de Empresas: volta como "novo" para poder ser selecionado de novo
            const { error: prospeccaoError } = await supabase
              .from('prospeccao_empresas')
              .update({ empresa_id: null, status: 'novo', importado_em: null })
              .eq('empresa_id', empresaToDelete.id);
            if (prospeccaoError) console.error('Erro ao liberar prospect na prospecção:', prospeccaoError);
            const { error } = await supabase.from('empresas').delete().eq('id', empresaToDelete.id);
            if (error) throw error;
            if (estabelecimentoId) fetchEmpresas(estabelecimentoId);
          }}
          onInactivated={() => { if (estabelecimentoId) fetchEmpresas(estabelecimentoId); }}
        />
      )}
      
      {/* Confirmação de vínculo de usuário: avisa que uma tarefa será criada na agenda */}
      <AlertDialog open={confirmVinculoOpen} onOpenChange={setConfirmVinculoOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar vínculo</AlertDialogTitle>
            <AlertDialogDescription>
              Ao vincular {novosUsuariosVinculo.length === 1 ? "este gerente" : "estes gerentes"} a esta empresa, será criada automaticamente uma tarefa na agenda de hoje de cada gerente vinculado. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={executarVinculoUsuarios}>
              Confirmar vínculo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de confirmação para descartar alterações */}
      <AlertDialog
        open={discardDialogOpen}
        onOpenChange={(open) => {
          setDiscardDialogOpen(open);
          if (!open) {
            setPendingTab(null);
            if (blocker.state === "blocked") blocker.reset();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>
              Você tem alterações não salvas neste cadastro. Se sair agora, elas serão perdidas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel
              onClick={() => {
                setPendingTab(null);
                setPendingAction(null);
                if (blocker.state === "blocked") blocker.reset();
              }}
            >
              Continuar editando
            </AlertDialogCancel>
            <Button
              variant="outline"
              onClick={() => {
                try {
                  setFormData(JSON.parse(formSnapshot));
                } catch {}
                try {
                  if (draftKey) localStorage.removeItem(draftKey);
                } catch {}
                setPendingTab(null);
                setPendingAction(null);
                if (blocker.state === "blocked") blocker.reset();
                setDiscardDialogOpen(false);
                toast.success("Alterações revertidas para o último estado salvo");
              }}
            >
              Restaurar
            </Button>
            <AlertDialogAction
              onClick={() => {
                setDiscardDialogOpen(false);
                if (pendingAction) {
                  try { clearDraft(); } catch {}
                  const action = pendingAction;
                  setPendingAction(null);
                  setFormSnapshot(JSON.stringify(formData));
                  action();
                } else if (pendingTab) {
                  setFormData(JSON.parse(formSnapshot));
                  setActiveTab(pendingTab);
                  setPendingTab(null);
                } else if (blocker.state === "blocked") {
                  setFormSnapshot(JSON.stringify(formData));
                  blocker.proceed();
                } else {
                  closeForm();
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de restauração de rascunho */}
      <AlertDialog
        open={!!draftRestore}
        onOpenChange={(open) => { if (!open) setDraftRestore(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Recuperar rascunho não salvo?</AlertDialogTitle>
            <AlertDialogDescription>
              Encontramos alterações não salvas deste cadastro
              {draftRestore?.savedAt ? ` de ${new Date(draftRestore.savedAt).toLocaleString('pt-BR')}` : ''}.
              Deseja restaurá-las?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                clearDraft();
                setDraftRestore(null);
              }}
            >
              Descartar rascunho
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (draftRestore?.data) {
                  setFormData(draftRestore.data);
                }
                setDraftRestore(null);
              }}
            >
              Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {/* Dialog de CNPJ/CPF duplicado */}
      <AlertDialog open={duplicateDialogOpen} onOpenChange={setDuplicateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {duplicateSameVariant ? 'CNPJ/CPF já cadastrado' : 'CNPJ/CPF encontrado em outro cadastro'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {duplicateSameVariant ? (
                <>
                  Este CNPJ/CPF já está cadastrado como <strong>{entityConfig.singular}</strong> em <strong>{duplicateEmpresa?.nome_fantasia || duplicateEmpresa?.nome}</strong>.
                  {"\n\n"}
                  Não é permitido duplicar dentro do mesmo tipo de cadastro. Limpe o campo para continuar.
                </>
              ) : (
                <>
                  Este CNPJ/CPF já pertence a <strong>{duplicateEmpresa?.nome_fantasia || duplicateEmpresa?.nome}</strong>
                  {duplicateEmpresa && (duplicateEmpresa as any).tipo_cliente ? <> (cadastrado como <strong>{(duplicateEmpresa as any).tipo_cliente}</strong>)</> : null}.
                  {"\n\n"}
                  Deseja criar um novo cadastro já preenchido com os dados dele?
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel onClick={() => {
              setDuplicateDialogOpen(false);
              setDuplicateEmpresa(null);
              setDuplicateSameVariant(false);
              if (duplicateSameVariant) {
                setFormData(prev => ({ ...prev, cpf_cnpj: '' }));
              }
            }}>
              {duplicateSameVariant ? 'Fechar' : 'Cancelar'}
            </AlertDialogCancel>
            {!duplicateSameVariant && (
              <Button variant="secondary" onClick={() => {
                if (duplicateEmpresa) {
                  const d: any = duplicateEmpresa;
                  setFormData(prev => ({
                    ...prev,
                    company_name: d.nome || '',
                    company_fantasia: d.nome_fantasia || '',
                    cep: d.cep ? maskCEP(d.cep) : '',
                    address: d.endereco || '',
                    city: d.cidade || '',
                    neighborhood: d.bairro || '',
                    state: d.estado || '',
                    telefone: d.telefone ? maskWhatsApp(d.telefone) : '',
                    whatsapp: d.whatsapp ? maskWhatsApp(d.whatsapp) : '',
                    email: d.email || '',
                    site: d.site || '',
                  }));
                  toast.success('Dados preenchidos a partir do cadastro existente');
                }
                setDuplicateDialogOpen(false);
                setDuplicateEmpresa(null);
                setDuplicateSameVariant(false);
              }}>
                Preencher e criar novo
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>



      {/* Dialog de Importação via API */}
      {estabelecimentoId && (
        <APIImportDialogEmpresas
          open={importDialogOpen}
          onOpenChange={setImportDialogOpen}
          onImportComplete={() => fetchEmpresas(estabelecimentoId)}
          estabelecimentoId={estabelecimentoId}
        />
      )}
      
      {/* Softphone Dialog */}
      <SoftphoneDialog 
        open={softphoneOpen}
        onOpenChange={setSoftphoneOpen}
        initialNumber={softphoneNumber}
      />

      <ConvertProspectDialog
        empresa={convertProspect}
        open={!!convertProspect}
        onOpenChange={(v) => !v && setConvertProspect(null)}
        onConverted={() => estabelecimentoId && fetchEmpresas(estabelecimentoId)}
      />

      {notasEmpresa && (
        <NotasEntidadeDialog
          open={!!notasEmpresa}
          onOpenChange={(v) => !v && setNotasEmpresa(null)}
          entidadeTipo="empresa"
          entidadeId={notasEmpresa.id}
          entidadeNome={(notasEmpresa as any).company_fantasia || (notasEmpresa as any).company_name}
        />
      )}
    </>

  );
}

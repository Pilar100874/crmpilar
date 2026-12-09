import { marcarPendencia } from "@/lib/atendimento/finalizarAtendimento";
import { User, Phone, Building2, Plus, ChevronDown, ChevronUp, MessageSquare, Calendar, Inbox, Receipt, Mail, Pencil, Briefcase, Edit3, UserPlus, Check, X, ExternalLink, Unlink, MapPin, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { abrirPilarSip } from "@/components/portaria/PilarFoneWeb";
import { prepararNumeroComRegras } from "@/lib/telefonia/regrasDiscagem";
import { abrirChatDoContato, novoEmailParaContato, abrirExtrasDaEmpresa } from "@/lib/atendimento/navegacaoContato";

import { lazy, Suspense } from "react";
const EmpresasLazy = lazy(() => import("@/pages/Empresas"));
import { pendenciasCadastro, camposPendentes, type CampoPendente } from "@/lib/atendimento/pendenciasCadastro";
import { VincularEmpresaDialog } from "./VincularEmpresaDialog";
import { VincularContatoDialog } from "./VincularContatoDialog";
import { EditEmpresaDialog } from "./EditEmpresaDialog";
import { useState, useEffect, useRef } from "react";
import { GlobalFilter } from "./GlobalClientFilter";
import { toast } from "@/lib/toast-config";
import { supabase } from "@/integrations/supabase/client";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PainelAtendimentoHeader } from "./PainelAtendimentoHeader";


export type PanelType = "chat" | "agenda" | "email" | "orcamento";

interface UnifiedDetailsPanelProps {
  onOcultar?: () => void;
  type: PanelType;
  // Dados do cliente/empresa
  nome?: string;
  telefone?: string;
  whatsapp?: string;
  email?: string;
  customerId?: string;
  empresaId?: string;
  // Dados específicos por tipo
  protocolo?: string;
  status?: string;
  valorTotal?: number;
  canal?: string;
  dataHora?: string;
  // Para agenda
  titulo?: string;
  descricao?: string;
  // Empresas vinculadas
  companies?: any[];
  onCompaniesUpdated?: () => void;
  // Filtro global
  onSetGlobalFilter?: (filter: GlobalFilter) => void;
  // Edição inline
  onEditContato?: (customerId: string) => void;
  onEditEmpresa?: (empresaId: string, customerEmpresaId?: string) => void;
  // Criação inline
  onCreateContato?: () => void;
  onCreateEmpresa?: (customerId?: string) => void;
  onCompanyCardClick?: (empresa: any) => void;
  /** Muda a cada pedido para abrir, destacar e focar os campos que faltam (ex.: antes de um orçamento). */
  focoPendencias?: number;
  /** Pendências a destacar; sem ela, usa as do próprio cadastro exibido. */
  pendenciasFoco?: string[];
}

export function UnifiedDetailsPanel({ 
  onOcultar,
  type,
  nome,
  telefone,
  whatsapp,
  email,
  customerId,
  empresaId,
  protocolo,
  status,
  valorTotal,
  canal,
  dataHora,
  titulo,
  descricao,
  companies = [],
  onCompaniesUpdated,
  onSetGlobalFilter,
  onEditContato,
  onEditEmpresa,
  onCreateContato,
  onCreateEmpresa,
  onCompanyCardClick,
  focoPendencias,
  pendenciasFoco
}: UnifiedDetailsPanelProps) {
  const [empresasOpen, setEmpresasOpen] = useState(true);
  const [extrasPicker, setExtrasPicker] = useState<{ tipo: "localizacao" | "qualificacao"; empresas: any[] } | null>(null);

  const handleExtrasClick = (tipo: "localizacao" | "qualificacao") => {
    const empresasList = (companies || [])
      .map((c: any) => c?.empresas || c)
      .filter((e: any) => e?.id);
    if (empresasList.length > 1) {
      setExtrasPicker({ tipo, empresas: empresasList });
      return;
    }
    const empresa = empresasList[0];
    const id = empresa?.id || empresaId;
    if (!id) return;
    const nomeEmpresa = empresa?.nome_fantasia || empresa?.nome || empresa?.company_fantasia || empresa?.company_name || nome;
    abrirExtraInline({ tipo, empresaId: id });
  };
  const [extraInline, setExtraInline] = useState<{ tipo: "localizacao" | "qualificacao"; empresaId: string } | null>(null);
  const abrirExtraInline = (v: { tipo: "localizacao" | "qualificacao"; empresaId: string }) =>
    setExtraInline((atual) => (atual && atual.tipo === v.tipo && atual.empresaId === v.empresaId ? null : v));
  const [contatoOpen, setContatoOpen] = useState(true);
  const [extrasOpen, setExtrasOpen] = useState(true);
  const [showVincularDialog, setShowVincularDialog] = useState(false);
  const [showVincularContatoDialog, setShowVincularContatoDialog] = useState(false);
  const [editingEmpresaId, setEditingEmpresaId] = useState<string | null>(null);
  const [desvincularEmpresa, setDesvincularEmpresa] = useState<{ id: string; nome: string } | null>(null);
  const [isDesvinculating, setIsDesvinculating] = useState(false);
  const [desvincularContato, setDesvincularContato] = useState(false);
  const [isDesvinculatingContato, setIsDesvinculatingContato] = useState(false);
  
  // Estado para edição inline do contato
  const [isEditingContato, setIsEditingContato] = useState(false);
  const [editFormData, setEditFormData] = useState({
    nome: '',
    whatsapp: '',
    telefone: '',
    email: '',
    cargo: ''
  });
  const [isSaving, setIsSaving] = useState(false);

  // Sincronizar dados do formulário quando props mudam
  useEffect(() => {
    const primaryCompanyData = companies.find(c => c.is_primary) || companies[0];
    setEditFormData({
      nome: nome || '',
      whatsapp: whatsapp || '',
      telefone: telefone || '',
      email: email || '',
      cargo: primaryCompanyData?.cargo || ''
    });
  }, [nome, whatsapp, telefone, email, companies]);

  // Pendências pedidas de fora (orçamento): abre as seções, entra em edição e foca o primeiro ponto a corrigir.
  const raizRef = useRef<HTMLDivElement>(null);
  const faltasCadastro = pendenciasFoco ?? pendenciasCadastro({ nome, telefone, whatsapp, email, companies });
  const camposFoco: CampoPendente[] = focoPendencias ? camposPendentes(faltasCadastro) : [];
  const chaveFoco = camposFoco.join(",");
  const pendente = (campo: CampoPendente) => camposFoco.includes(campo);
  const marca = (ativo: boolean) => (ativo ? { "data-campo-pendente": "", "aria-invalid": true } : {});
  const destaque = "border-destructive ring-1 ring-destructive";
  useEffect(() => {
    if (!focoPendencias || !chaveFoco) return;
    setEmpresasOpen(true);
    setContatoOpen(true);
    if (customerId && /nome|whatsapp|email/.test(chaveFoco)) setIsEditingContato(true);
    const espera = window.setTimeout(() => {
      const alvo = raizRef.current?.querySelector<HTMLElement>("[data-campo-pendente]");
      alvo?.scrollIntoView({ block: "center" });
      alvo?.focus();
    }, 200);
    return () => window.clearTimeout(espera);
  }, [focoPendencias, chaveFoco, customerId]);

  // Aplicar máscara de telefone
  const formatPhone = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    if (numbers.length <= 2) return numbers;
    if (numbers.length <= 4) return `+${numbers.slice(0, 2)} (${numbers.slice(2)}`;
    if (numbers.length <= 6) return `+${numbers.slice(0, 2)} (${numbers.slice(2, 4)}) ${numbers.slice(4)}`;
    if (numbers.length <= 11) return `+${numbers.slice(0, 2)} (${numbers.slice(2, 4)}) ${numbers.slice(4, 9)}-${numbers.slice(9)}`;
    return `+${numbers.slice(0, 2)} (${numbers.slice(2, 4)}) ${numbers.slice(4, 9)}-${numbers.slice(9, 13)}`;
  };

  const handlePhoneChange = (field: 'whatsapp' | 'telefone', value: string) => {
    setEditFormData(prev => ({ ...prev, [field]: formatPhone(value) }));
  };

  const handleSaveContato = async () => {
    if (!customerId) return;
    
    setIsSaving(true);
    try {
      // Atualizar dados do customer
      const { error } = await supabase
        .from('customers')
        .update({
          nome: editFormData.nome,
          telefone: editFormData.whatsapp, // telefone é o campo WhatsApp no banco
          tel: editFormData.telefone,       // tel é o campo Telefone no banco
          email: editFormData.email
        })
        .eq('id', customerId);

      if (error) throw error;

      // Atualizar cargo na empresa vinculada principal (se houver)
      const primaryCompanyData = companies.find(c => c.is_primary) || companies[0];
      if (primaryCompanyData?.id && editFormData.cargo !== (primaryCompanyData.cargo || '')) {
        const { error: cargoError } = await supabase
          .from('customer_empresas')
          .update({ cargo: editFormData.cargo || null })
          .eq('id', primaryCompanyData.id);

        if (cargoError) {
          console.error('Erro ao atualizar cargo:', cargoError);
        }
      }

      toast.success('Contato atualizado com sucesso!');
      setIsEditingContato(false);
      onCompaniesUpdated?.(); // Recarregar dados
    } catch (error) {
      console.error('Erro ao salvar contato:', error);
      toast.error('Erro ao salvar contato');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    const primaryCompanyData = companies.find(c => c.is_primary) || companies[0];
    setEditFormData({
      nome: nome || '',
      whatsapp: whatsapp || '',
      telefone: telefone || '',
      email: email || '',
      cargo: primaryCompanyData?.cargo || ''
    });
    setIsEditingContato(false);
  };

  // Obtém o cargo da primeira empresa vinculada
  const primaryCompany = companies.find(c => c.is_primary) || companies[0];
  const currentCargo = primaryCompany?.cargo || "";
  const customerEmpresaId = primaryCompany?.id;

  const getIcon = () => {
    switch (type) {
      case "chat": return <MessageSquare className="w-10 h-10 text-primary" />;
      case "agenda": return <Calendar className="w-10 h-10 text-primary" />;
      case "email": return <Inbox className="w-10 h-10 text-primary" />;
      case "orcamento": return <Receipt className="w-10 h-10 text-primary" />;
      default: return <User className="w-10 h-10 text-primary" />;
    }
  };

  const getTitle = () => {
    if (nome) return nome;
    switch (type) {
      case "chat": return "Conversa";
      case "agenda": return titulo || "Tarefa";
      case "email": return "Email";
      case "orcamento": return "Orçamento";
      default: return "Detalhes";
    }
  };

  const handleEditEmpresaClick = (empresa: any) => {
    const empresaData = empresa.empresas || empresa;
    if (empresaData?.id) {
      setEditingEmpresaId(empresaData.id);
    }
  };

  const handleEditContatoClick = () => {
    if (customerId && onEditContato) {
      onEditContato(customerId);
    }
  };

  const handleDesvincularEmpresa = async () => {
    if (!desvincularEmpresa) return;
    
    setIsDesvinculating(true);
    try {
      const { error } = await supabase
        .from('customer_empresas')
        .delete()
        .eq('id', desvincularEmpresa.id);

      if (error) throw error;

      toast.success('Empresa desvinculada com sucesso!');
      setDesvincularEmpresa(null);
      onCompaniesUpdated?.();
    } catch (error) {
      console.error('Erro ao desvincular empresa:', error);
      toast.error('Erro ao desvincular empresa');
    } finally {
      setIsDesvinculating(false);
    }
  };

  const handleDesvincularContato = async () => {
    if (!customerId || companies.length === 0) return;
    
    setIsDesvinculatingContato(true);
    try {
      // Desvincular todas as empresas do contato
      const { error } = await supabase
        .from('customer_empresas')
        .delete()
        .eq('customer_id', customerId);

      if (error) throw error;

      toast.success('Contato desvinculado de todas as empresas!');
      setDesvincularContato(false);
      onCompaniesUpdated?.();
    } catch (error) {
      console.error('Erro ao desvincular contato:', error);
      toast.error('Erro ao desvincular contato');
    } finally {
      setIsDesvinculatingContato(false);
    }
  };
  if (!nome && !protocolo && !titulo) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-card">
        <div className="p-4 text-center text-muted-foreground flex-1 flex items-center justify-center">
          <div>
            {getIcon()}
            <p className="text-sm mt-3">Nenhum item selecionado</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={raizRef} className="flex-1 flex flex-col min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-card">
      {/* PARTE 1 - Nome da Empresa/Cliente */}
      <PainelAtendimentoHeader title="Detalhes do cliente" subtitle={getTitle()} icon={User} onClose={onOcultar} closeLabel="Fechar detalhes do cliente" />

      {/* Conteúdo Principal */}
      <div className="flex-1 p-4 sm:p-6 space-y-4">
        {(() => {
          const faltas = faltasCadastro;
          if (!faltas.length) return null;
          return (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs">
              <p className="font-semibold text-destructive">Cadastro incompleto</p>
              <p className="mt-1 text-foreground">Falta: {faltas.join(", ")}.</p>
              <p className="mt-1 text-muted-foreground">{focoPendencias ? "Corrija os campos destacados abaixo para começar o orçamento." : "Corrija em Contato / Empresa vinculada abaixo."}</p>
            </div>
          );
        })()}
        
        {/* PARTE 2 - Empresa Vinculada - Colapsável */}
        <Collapsible open={empresasOpen} onOpenChange={setEmpresasOpen}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between p-0 h-auto hover:bg-transparent"
            >
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                <span className="font-semibold text-sm">Empresa Vinculada</span>
              </div>
              {empresasOpen ? (
                <ChevronUp className="w-4 h-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              )}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3">
            {companies.length === 0 ? (
              <Card className="p-4 text-center rounded-2xl border-dashed">
                <Building2 className="w-8 h-8 mx-auto mb-2 text-muted-foreground/30" />
                <p className="text-xs text-muted-foreground">Nenhuma empresa vinculada</p>
                {(customerId || email || whatsapp || telefone) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`text-xs text-primary mt-2 ${pendente("vincularEmpresa") ? destaque : ""}`}
                    {...marca(pendente("vincularEmpresa"))}
                    onClick={() => setShowVincularDialog(true)}
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    Vincular Empresa
                  </Button>
                )}
              </Card>
            ) : (
              <div className="space-y-2">
                {companies.map((company, idx) => {
                  const empresa = company.empresas || company;
                  return (
                    <Card
                      key={idx}
                      role={onCompanyCardClick ? "button" : undefined}
                      tabIndex={onCompanyCardClick ? 0 : undefined}
                      aria-label={onCompanyCardClick ? `Abrir detalhes de ${empresa?.nome_fantasia || empresa?.nome || "empresa"}` : undefined}
                      onClick={() => onCompanyCardClick?.(empresa)}
                      onKeyDown={(event) => {
                        if (onCompanyCardClick && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          onCompanyCardClick(empresa);
                        }
                      }}
                      className={`p-3 rounded-2xl hover:bg-muted/50 transition-colors ${onCompanyCardClick ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : ""}`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">
                            {empresa?.nome_fantasia || empresa?.nome}
                          </p>
                          {empresa?.cnpj && (
                            <p className="text-xs text-muted-foreground whitespace-nowrap truncate" title={`CNPJ: ${empresa.cnpj}`}>
                              CNPJ: {empresa.cnpj}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {company.is_primary && (
                            <Badge className="text-[10px] bg-primary text-primary-foreground">
                              Principal
                            </Badge>
                          )}
                          {/* Botão Editar Empresa na tela central */}
                          {onEditEmpresa && empresa?.id && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className={`h-7 w-7 p-0 text-orange-600 hover:bg-orange-50 ${pendente("documentoEmpresa") && !empresa?.cnpj ? destaque : ""}`}
                              {...marca(pendente("documentoEmpresa") && !empresa?.cnpj)}
                              title={pendente("documentoEmpresa") && !empresa?.cnpj ? "Editar empresa: falta o CNPJ/CPF" : "Editar empresa"}
                              onClick={(event) => {
                                event.stopPropagation();
                                onEditEmpresa(empresa.id, company.id);
                              }}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          {/* Botão Desvincular Empresa */}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 hover:bg-destructive/10 hover:text-destructive"
                            title="Desvincular empresa"
                            onClick={(event) => {
                              event.stopPropagation();
                              setDesvincularEmpresa({
                                id: company.id,
                                nome: empresa?.nome_fantasia || empresa?.nome || 'esta empresa'
                              });
                            }}
                          >
                            <Unlink className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                      {(company.cargo || company.departamento) && (
                        <div className="flex gap-2 flex-wrap">
                          {company.cargo && (
                            <Badge variant="outline" className="text-[10px]">{company.cargo}</Badge>
                          )}
                          {company.departamento && (
                            <Badge variant="secondary" className="text-[10px]">{company.departamento}</Badge>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
                {(customerId || email || whatsapp || telefone) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`w-full text-xs text-primary ${pendente("vincularEmpresa") ? destaque : ""}`}
                    {...marca(pendente("vincularEmpresa"))}
                    onClick={() => setShowVincularDialog(true)}
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    Vincular Empresa
                  </Button>
                )}
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>

        {/* PARTE 3 - Contato - Colapsável */}
        <Collapsible open={contatoOpen} onOpenChange={setContatoOpen}>
          <div className="flex items-center justify-between">
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                className="flex-1 justify-between p-0 h-auto hover:bg-transparent"
              >
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-primary" />
                  <span className="font-semibold text-sm">Contato</span>
                </div>
                {contatoOpen ? (
                  <ChevronUp className="w-4 h-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-muted-foreground" />
                )}
              </Button>
            </CollapsibleTrigger>
            {/* Botões Editar/Criar ao lado do título */}
            <div className="flex items-center gap-0.5 ml-2">
              {isEditingContato ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-green-600 hover:bg-green-50"
                    onClick={handleSaveContato}
                    disabled={isSaving}
                    title="Salvar"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-red-600 hover:bg-red-50"
                    onClick={handleCancelEdit}
                    disabled={isSaving}
                    title="Cancelar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </>
              ) : customerId ? (
                <>
                  {/* Botão edição inline */}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-primary hover:bg-primary/10"
                    onClick={() => setIsEditingContato(true)}
                    title="Editar aqui (inline)"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  {/* Botão abrir edição completa na tela central */}
                  {onEditContato && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-orange-600 hover:bg-orange-50"
                      onClick={handleEditContatoClick}
                      title="Editar na tela central"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {/* Botão desvincular contato de todas as empresas */}
                  {companies.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setDesvincularContato(true)}
                      title="Desvincular de todas as empresas"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </>
              ) : onCreateContato && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-green-600 hover:bg-green-50"
                  onClick={onCreateContato}
                  title="Criar contato"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>
          <CollapsibleContent className="mt-3">
            <Card className="p-3 rounded-2xl space-y-3">

              {/* Nome */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
                  <User className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <span className="text-xs text-muted-foreground">Nome</span>
                </div>
                {isEditingContato ? (
                  <Input
                    value={editFormData.nome}
                    onChange={(e) => setEditFormData(prev => ({ ...prev, nome: e.target.value }))}
                    className={`h-7 text-xs flex-1 max-w-[140px] ${pendente("nome") && !editFormData.nome.trim() ? destaque : ""}`}
                    {...marca(pendente("nome") && !editFormData.nome.trim())}
                    placeholder="Nome"
                  />
                ) : (
                  <span className="text-xs truncate max-w-[140px]">{nome || '-'}</span>
                )}
              </div>

              {/* WhatsApp */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
                  <span className="text-xs text-muted-foreground">WhatsApp</span>
                </div>
                {isEditingContato ? (
                  <Input
                    value={editFormData.whatsapp}
                    onChange={(e) => handlePhoneChange('whatsapp', e.target.value)}
                    className={`h-7 text-xs flex-1 max-w-[140px] ${pendente("whatsapp") && !editFormData.whatsapp.trim() && !editFormData.telefone.trim() ? destaque : ""}`}
                    {...marca(pendente("whatsapp") && !editFormData.whatsapp.trim() && !editFormData.telefone.trim())}
                    placeholder="+55 (00) 00000-0000"
                  />
                ) : whatsapp ? (
                  <button
                    type="button"
                    onClick={() => abrirChatDoContato({ customerId, nome, whatsapp })}
                    title="Abrir a conversa deste cliente no Chat"
                    className="text-xs truncate max-w-[140px] text-primary hover:underline"
                  >
                    {whatsapp}
                  </button>

                ) : (
                  <span className="text-xs truncate max-w-[140px]">-</span>
                )}

              </div>

              {/* Telefone */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
                  <span className="text-xs text-muted-foreground">Telefone</span>
                </div>
                {isEditingContato ? (
                  <Input
                    value={editFormData.telefone}
                    onChange={(e) => handlePhoneChange('telefone', e.target.value)}
                    className="h-7 text-xs flex-1 max-w-[140px]"
                    placeholder="+55 (00) 00000-0000"
                  />
                ) : telefone ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const numero = await prepararNumeroComRegras(telefone);
                      abrirPilarSip(numero || telefone.replace(/\D/g, ''));
                      marcarPendencia(customerId);
                    }}
                    title="Abrir o Pilar Fone com este número"
                    className="text-xs truncate max-w-[140px] text-primary hover:underline"
                  >
                    {telefone}
                  </button>

                ) : (
                  <span className="text-xs truncate max-w-[140px]">-</span>
                )}

              </div>

              {/* Email */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
                  <Mail className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <span className="text-xs text-muted-foreground">Email</span>
                </div>
                {isEditingContato ? (
                  <Input
                    value={editFormData.email}
                    onChange={(e) => setEditFormData(prev => ({ ...prev, email: e.target.value }))}
                    className={`h-7 text-xs flex-1 max-w-[140px] ${pendente("email") && !editFormData.email.trim() ? destaque : ""}`}
                    {...marca(pendente("email") && !editFormData.email.trim())}
                    placeholder="email@exemplo.com"
                    type="email"
                  />
                ) : (
                  <div className="flex items-center gap-1">
                    {email ? (
                      <>
                        <button
                          type="button"
                          onClick={() => novoEmailParaContato({ customerId, email, nome })}
                          className="text-xs truncate max-w-[120px] text-primary hover:underline"
                          title="Escrever e-mail para este cliente"
                        >
                          {email}
                        </button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-primary flex-shrink-0"
                          onClick={() => novoEmailParaContato({ customerId, email, nome })}
                          title="Escrever e-mail para este cliente"
                        >
                          <Mail className="w-3 h-3" />
                        </Button>
                      </>

                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </div>
                )}
              </div>

              {/* Cargo */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-shrink-0">
                  <Briefcase className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <span className="text-xs text-muted-foreground">Cargo</span>
                </div>
                {isEditingContato ? (
                  <Input
                    value={editFormData.cargo}
                    onChange={(e) => setEditFormData(prev => ({ ...prev, cargo: e.target.value }))}
                    className="h-7 text-xs flex-1 max-w-[140px]"
                    placeholder="Cargo"
                  />
                ) : (
                  <span className="text-xs truncate max-w-[140px]">{currentCargo || '-'}</span>
                )}
              </div>
            </Card>
            
            {/* Botão Vincular Contato - abaixo do card de contato */}
            {companies.length > 0 && companies[0]?.empresas?.id && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-xs text-primary mt-2"
                onClick={() => setShowVincularContatoDialog(true)}
              >
                <UserPlus className="w-3 h-3 mr-1" />
                Vincular Contato
              </Button>
            )}
          </CollapsibleContent>
        </Collapsible>

        {/* PARTE 4 - Extras - Colapsável */}
        {(() => {
          const empresaExtra = companies.find((c: any) => c?.empresas?.id)?.empresas;
          const extraEmpresaId = empresaExtra?.id || empresaId;
          const extraEmpresaNome = empresaExtra?.nome_fantasia || empresaExtra?.nome || empresaExtra?.company_fantasia || empresaExtra?.company_name || nome;
          if (!extraEmpresaId) return null;
          return (
            <Collapsible open={extrasOpen} onOpenChange={setExtrasOpen}>
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex-1 justify-between p-0 h-auto hover:bg-transparent w-full"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <span className="font-semibold text-sm">Extras</span>
                  </div>
                  {extrasOpen ? (
                    <ChevronUp className="w-4 h-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-2">
                <div className="flex flex-col gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start text-xs"
                    onClick={() => handleExtrasClick("localizacao")}
                  >
                    <MapPin className="w-3.5 h-3.5 mr-2 text-primary" />
                    Ver localização
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start text-xs"
                    onClick={() => handleExtrasClick("qualificacao")}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 mr-2 text-primary" />
                    Ver qualificação
                  </Button>
                  {extraInline && (
                    <div className="mt-1 rounded-md border border-border bg-background">
                      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
                        <span className="text-xs font-semibold">{extraInline.tipo === "localizacao" ? "Localização" : "Qualificação"}</span>
                        <Button variant="ghost" size="icon" className="h-6 w-6" title="Recolher" onClick={() => setExtraInline(null)}>
                          <ChevronUp className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="min-w-0 overflow-x-hidden">
                        <Suspense fallback={<div className="py-6 text-center text-xs text-muted-foreground">Carregando...</div>}>
                          <EmpresasLazy key={`${extraInline.empresaId}-${extraInline.tipo}`} empresaIdInicial={extraInline.empresaId} abaInicial={extraInline.tipo} onFecharEmbutido={() => setExtraInline(null)} />
                        </Suspense>
                      </div>
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          );
        })()}
      </div>

      {/* Dialogs */}
      <VincularEmpresaDialog
        open={showVincularDialog}
        onOpenChange={setShowVincularDialog}
        customerId={customerId}
        emailVinculo={type === 'email' ? email : undefined}
        whatsappVinculo={type === 'chat' ? (whatsapp || telefone) : undefined}
        onSuccess={onCompaniesUpdated}
      />

      {editingEmpresaId && (
        <EditEmpresaDialog
          open={!!editingEmpresaId}
          onOpenChange={(open) => !open && setEditingEmpresaId(null)}
          empresaId={editingEmpresaId}
          onSuccess={onCompaniesUpdated}
        />
      )}

      <DeleteConfirmDialog
        open={!!desvincularEmpresa}
        onOpenChange={(open) => !open && setDesvincularEmpresa(null)}
        onConfirm={handleDesvincularEmpresa}
        title="Desvincular empresa"
        description={`Tem certeza que deseja desvincular "${desvincularEmpresa?.nome}" deste contato?`}
        isLoading={isDesvinculating}
      />

      <DeleteConfirmDialog
        open={desvincularContato}
        onOpenChange={setDesvincularContato}
        onConfirm={handleDesvincularContato}
        title="Desvincular contato"
        description={`Tem certeza que deseja desvincular "${nome}" de todas as empresas vinculadas?`}
        isLoading={isDesvinculatingContato}
      />

      {/* Dialog para escolher a empresa dos Extras quando há mais de uma */}
      <Dialog open={!!extrasPicker} onOpenChange={(open) => !open && setExtrasPicker(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {extrasPicker?.tipo === "localizacao" ? "Ver localização de qual empresa?" : "Ver qualificação de qual empresa?"}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {extrasPicker?.empresas.map((emp: any) => (
              <Button
                key={emp.id}
                variant="outline"
                className="w-full justify-start text-xs"
                onClick={() => {
                  const nomeEmpresa = emp?.nome_fantasia || emp?.nome || emp?.company_fantasia || emp?.company_name || "empresa";
                  abrirExtraInline({ tipo: extrasPicker.tipo, empresaId: emp.id });
                  setExtrasPicker(null);
                }}
              >
                <Building2 className="w-3.5 h-3.5 mr-2 text-primary" />
                {emp?.nome_fantasia || emp?.nome || emp?.company_fantasia || emp?.company_name || "Empresa"}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog para vincular contato a empresa */}
      {companies.length > 0 && companies[0]?.empresas?.id && (
        <VincularContatoDialog
          open={showVincularContatoDialog}
          onOpenChange={setShowVincularContatoDialog}
          empresaId={companies[0].empresas.id}
          onSuccess={onCompaniesUpdated}
        />
      )}
    </div>
  );
}

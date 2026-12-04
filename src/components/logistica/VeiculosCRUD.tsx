import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Car, Search, Smartphone, Fuel, Send, Radio, CheckCircle2, AlertCircle, Loader2, RefreshCw, Copy, Check } from 'lucide-react';
import { BloqueioCombustivelDialog } from './BloqueioCombustivelDialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { IgnicaoBadge } from '@/components/logistica/IgnicaoBadge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Veiculo } from '@/types/logistica';
import { buildTrackerParametersSms, configurarRastreador, getTrackerRenderedCommands, TrackerModelLite } from '@/lib/trackerConfig';
import { OPERADORAS_APN, findOperadoraByApn } from '@/lib/operadorasSms';
import { VeiculosBulkImportDialog } from './VeiculosBulkImportDialog';
import DispositivosRastreamento from './DispositivosRastreamento';
import { GrupoFilterSelect } from './GrupoFilterSelect';
import { useGrupoFilter, filterByGrupo, GRUPO_ALL } from '@/lib/logistica/grupoFilter';
import { limitePadraoPorTipo, carregarLimitesVelocidade } from '@/lib/logistica/limitesVelocidade';
import {
  CvVehicleResumo,
  encontrarCvVehicleVinculado,
  mapVehicleTypeParaLogistica,
  normalizarPlaca,
  validarInsercaoRastreamento,
  veiculosDisponiveisParaRastreamento,
} from '@/lib/logistica/veiculoCadastroRule';


interface VeiculosCRUDProps {
  estabelecimentoId: string;
}

interface DispositivoAprovado {
  id: string;
  device_uuid: string;
  nome_dispositivo: string | null;
  veiculo_id: string | null;
  estabelecimento_id: string | null;
  status?: string;
  plataforma?: string | null;
  ultimo_acesso?: string | null;
  usuario_id?: string | null;
  usuario_nome?: string | null;
  veiculo_placa?: string | null;
}



const tipos = [
  'Pessoa',
  'Celular',
  'Carro',
  'Van',
  'Caminhão Leve',
  'Caminhão Médio',
  'Caminhão Pesado',
  'Moto',
  'Bicicleta',
  'Outro'
];

const TRACKING_URL = `${import.meta.env.VITE_SUPABASE_URL || 'https://ioxugupvxlcdweldocmq.supabase.co'}/functions/v1/rastreamento-posicao`;

export const VeiculosCRUD: React.FC<VeiculosCRUDProps> = ({ estabelecimentoId }) => {
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [cvVehicles, setCvVehicles] = useState<CvVehicleResumo[]>([]);
  const [dispositivos, setDispositivos] = useState<DispositivoAprovado[]>([]);
  const [trackerModels, setTrackerModels] = useState<TrackerModelLite[]>([]);
  const [ultimasPosicoes, setUltimasPosicoes] = useState<Record<string, string>>({});
  const [ignicaoPorVeiculo, setIgnicaoPorVeiculo] = useState<Record<string, boolean | null>>({});
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [comunicacaoFilter, setComunicacaoFilter] = useState<'todos' | 'online' | 'inativo' | 'sem_sinal' | 'offline'>('todos');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedVeiculo, setSelectedVeiculo] = useState<Veiculo | null>(null);
  const [bloqueioOpen, setBloqueioOpen] = useState(false);
  const [veiculoBloqueio, setVeiculoBloqueio] = useState<Veiculo | null>(null);
  const [dispositivoTab, setDispositivoTab] = useState<'selecionar' | 'digitar'>('selecionar');
  const [enviandoSms, setEnviandoSms] = useState(false);
  const [configurandoTracker, setConfigurandoTracker] = useState(false);
  const [verificandoEntrega, setVerificandoEntrega] = useState(false);
  const [deliveryStatuses, setDeliveryStatuses] = useState<Record<string, { entregue_at: string | null; status: string; erro_mensagem: string | null }>>({});

  // Carrega limites de velocidade configurados por tipo
  useEffect(() => {
    carregarLimitesVelocidade(estabelecimentoId);
  }, [estabelecimentoId]);

  // Reseta status de entrega quando trocar de veículo e busca automaticamente ao abrir
  useEffect(() => {
    setDeliveryStatuses({});
    if (!selectedVeiculo) return;
    const log = (selectedVeiculo as any).tracker_config_log;
    if (!Array.isArray(log) || log.length === 0) return;
    const ids = log.map((l: any) => l.provider_message_id).filter(Boolean);
    if (ids.length === 0) return;
    supabase
      .from('sms_queue')
      .select('id, entregue_at, status, erro_mensagem')
      .in('id', ids)
      .then(({ data }) => {
        if (!data) return;
        const map: Record<string, any> = {};
        data.forEach((r: any) => { map[r.id] = r; });
        setDeliveryStatuses(map);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVeiculo?.id]);

  const verificarEntregaSms = async () => {
    if (!selectedVeiculo) return;
    const log = (selectedVeiculo as any).tracker_config_log;
    if (!Array.isArray(log) || log.length === 0) {
      toast.info('Nenhum SMS enviado ainda para conferir entrega.');
      return;
    }
    const ids = log.map((l: any) => l.provider_message_id).filter(Boolean);
    if (ids.length === 0) {
      toast.warning('Este log é anterior à captura de entrega. Reenvie os parâmetros para acompanhar o DLR.');
      return;
    }
    setVerificandoEntrega(true);
    try {
      const { data, error } = await supabase
        .from('sms_queue')
        .select('id, entregue_at, status, erro_mensagem')
        .in('id', ids);
      if (error) throw error;
      const map: Record<string, any> = {};
      (data || []).forEach((r: any) => { map[r.id] = r; });
      setDeliveryStatuses(map);
      const entregues = (data || []).filter((r: any) => r.entregue_at).length;
      toast.success(`${entregues}/${ids.length} SMS confirmados como entregues no chip do rastreador.`);
    } catch (e: any) {
      toast.error(e.message || 'Falha ao consultar status de entrega');
    } finally {
      setVerificandoEntrega(false);
    }
  };
  const [bulkOpen, setBulkOpen] = useState(false);
  const [mainTab, setMainTab] = useState<'veiculos' | 'dispositivos'>('veiculos');
  const [urlCopiada, setUrlCopiada] = useState(false);
  const [formData, setFormData] = useState({
    cv_vehicle_id: '',
    placa: '',
    descricao: '',
    motorista: '',
    tipo_veiculo: '',
    limite_velocidade: '',

    unidade_id: '',
    traccar_device_id: '',
    dispositivo_id: '',
    tracker_model_id: '',
    telefone_sms: '',
    tipo_chip: 'm2m' as 'normal' | 'm2m',
    operadora_id: '',
    enviar_sms_automatico: false,
    configurar_tracker_ao_salvar: true,
    ativo: true,
    tipo_dispositivo: 'rastreador' as 'rastreador' | 'app' | 'nenhum',
    tracker_expect_sms_reply: false,
  });

  const { grupoId, setGrupoId, unidades } = useGrupoFilter(estabelecimentoId);

  const isPessoa = formData.tipo_veiculo === 'Pessoa';

  // Aplica override de APN da operadora selecionada em uma cópia do modelo
  const modelComOperadora = (model: TrackerModelLite): TrackerModelLite => {
    const op = OPERADORAS_APN.find(o => o.id === formData.operadora_id);
    if (!op) return model;
    return { ...model, apn: op.apn, apn_user: op.apn_user, apn_password: op.apn_password };
  };

  useEffect(() => {
    fetchVeiculos();
    fetchCvVehicles();
    fetchDispositivos();
    fetchTrackerModels();

    // Refresh periódico das últimas posições (a cada 20s)
    const interval = setInterval(() => {
      refreshUltimasPosicoes();
    }, 20000);

    // Realtime: qualquer INSERT em veiculo_posicoes atualiza o mapa imediatamente
    const channel = supabase
      .channel('veiculos-crud-posicoes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'veiculo_posicoes' },
        (payload: any) => {
          const row = payload?.new;
          if (!row?.veiculo_id || !row?.data_hora) return;
          setUltimasPosicoes(prev => {
            const cur = prev[row.veiculo_id];
            if (cur && new Date(cur).getTime() >= new Date(row.data_hora).getTime()) return prev;
            return { ...prev, [row.veiculo_id]: row.data_hora };
          });
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [estabelecimentoId]);

  const refreshUltimasPosicoes = async () => {
    try {
      const ids = veiculos.map(v => v.id);
      if (!ids.length) return;
      const { data: pos } = await supabase
        .from('veiculo_posicoes')
        .select('veiculo_id, data_hora, ignicao')
        .in('veiculo_id', ids)
        .order('data_hora', { ascending: false });
      const map: Record<string, string> = {};
      const ign: Record<string, boolean | null> = {};
      (pos || []).forEach((p: any) => {
        if (!map[p.veiculo_id]) {
          map[p.veiculo_id] = p.data_hora;
          ign[p.veiculo_id] = typeof p.ignicao === 'boolean' ? p.ignicao : null;
        }
      });
      setUltimasPosicoes(map);
      setIgnicaoPorVeiculo(ign);
    } catch (e) {
      console.error('Error refreshing positions:', e);
    }
  };

  const fetchTrackerModels = async () => {
    try {
      const { data, error } = await supabase
        .from('tracker_device_models')
        .select('id,nome,protocolo,porta,host,senha_padrao,apn,apn_user,apn_password,sms_commands,supports_bloqueio')
        .eq('estabelecimento_id', estabelecimentoId)
        .eq('ativo', true)
        .order('ordem', { ascending: true });
      if (error) throw error;
      setTrackerModels((data || []) as unknown as TrackerModelLite[]);
    } catch (e) {
      console.error('Error fetching tracker models:', e);
    }
  };

  const fetchVeiculos = async () => {
    try {
      const { data, error } = await supabase
        .from('veiculos')
        .select('*')
        .eq('estabelecimento_id', estabelecimentoId)
        .order('placa');

      if (error) throw error;
      const list = (data || []) as Veiculo[];
      setVeiculos(list);

      // Última posição por veículo (para flag "Rastreador ativo")
      const ids = list.map(v => v.id);
      if (ids.length) {
        const { data: pos } = await supabase
          .from('veiculo_posicoes')
          .select('veiculo_id, data_hora, ignicao')
          .in('veiculo_id', ids)
          .order('data_hora', { ascending: false });
        const map: Record<string, string> = {};
        const ign: Record<string, boolean | null> = {};
        (pos || []).forEach((p: any) => {
          if (!map[p.veiculo_id]) {
            map[p.veiculo_id] = p.data_hora;
            ign[p.veiculo_id] = typeof p.ignicao === 'boolean' ? p.ignicao : null;
          }
        });
        setUltimasPosicoes(map);
        setIgnicaoPorVeiculo(ign);
      } else {
        setUltimasPosicoes({});
        setIgnicaoPorVeiculo({});
      }
    } catch (error) {
      console.error('Error fetching vehicles:', error);
      toast.error('Erro ao carregar veículos');
    } finally {
      setLoading(false);
    }
  };

  const fetchCvVehicles = async () => {
    try {
      const { data, error } = await supabase
        .from('cv_vehicles')
        .select('id, name, plate, vehicle_type, fleet_type, unidade_id, veiculo_id, active')
        .eq('estabelecimento_id', estabelecimentoId)
        .order('name');
      if (error) throw error;
      setCvVehicles((data || []) as CvVehicleResumo[]);
    } catch (error) {
      console.error('Error fetching cv_vehicles:', error);
    }
  };

  const fetchDispositivos = async () => {
    try {
      const { data, error } = await supabase
        .from('dispositivos_rastreamento')
        .select('id, device_uuid, nome_dispositivo, veiculo_id, estabelecimento_id, status, plataforma, ultimo_acesso, usuario_id')
        .in('status', ['aprovado', 'pendente']);

      if (error) throw error;

      const usuarioIds = Array.from(new Set((data || []).map(d => d.usuario_id).filter(Boolean))) as string[];
      const veiculoIds = Array.from(new Set((data || []).map(d => d.veiculo_id).filter(Boolean))) as string[];

      const [usuariosRes, veiculosRes] = await Promise.all([
        usuarioIds.length
          ? supabase.from('usuarios').select('id, nome').in('id', usuarioIds)
          : Promise.resolve({ data: [] as any[] }),
        veiculoIds.length
          ? supabase.from('veiculos').select('id, placa').in('id', veiculoIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const uMap = new Map((usuariosRes.data || []).map((u: any) => [u.id, u.nome]));
      const vMap = new Map((veiculosRes.data || []).map((v: any) => [v.id, v.placa]));

      const enriched = (data || []).map(d => ({
        ...d,
        usuario_nome: d.usuario_id ? (uMap.get(d.usuario_id) || null) : null,
        veiculo_placa: d.veiculo_id ? (vMap.get(d.veiculo_id) || null) : null,
      }));

      setDispositivos(enriched);
    } catch (error) {
      console.error('Error fetching devices:', error);
    }
  };



  const handleOpenDialog = (veiculo?: any) => {
    // Find if this vehicle has a linked device
    const linkedDevice = veiculo ? dispositivos.find(d => d.veiculo_id === veiculo.id) : null;
    
    if (veiculo) {
      setSelectedVeiculo(veiculo);
      const linkedTracker = !!((veiculo as any).tracker_model_id);
      const linkedCv = veiculo.tipo_veiculo === 'Pessoa'
        ? undefined
        : encontrarCvVehicleVinculado(cvVehicles, { id: veiculo.id, placa: veiculo.placa });
      setFormData({
        cv_vehicle_id: linkedCv?.id || '',
        placa: veiculo.placa,
        descricao: veiculo.descricao || '',
        motorista: veiculo.motorista || '',
        tipo_veiculo: veiculo.tipo_veiculo || '',
        limite_velocidade: (veiculo as any).limite_velocidade != null ? String((veiculo as any).limite_velocidade) : '',

        unidade_id: (veiculo as any).unidade_id || '',
        traccar_device_id: veiculo.traccar_device_id || '',
        dispositivo_id: linkedDevice?.id || '',
        tracker_model_id: (veiculo as any).tracker_model_id || '',
        telefone_sms: (veiculo as any).telefone_sms || '',
        tipo_chip: ((veiculo as any).tipo_chip as 'normal' | 'm2m') || 'm2m',
        operadora_id: findOperadoraByApn((veiculo as any).apn_operadora)?.id || '',
        enviar_sms_automatico: false,
        configurar_tracker_ao_salvar: !(veiculo as any).tracker_model_id ? true : false,
        ativo: veiculo.ativo,
        tipo_dispositivo: linkedDevice ? 'app' : (linkedTracker ? 'rastreador' : 'nenhum'),
        tracker_expect_sms_reply: !!(veiculo as any).tracker_expect_sms_reply,
      });
    } else {
      setSelectedVeiculo(null);
      setFormData({
        cv_vehicle_id: '',
        placa: '',
        descricao: '',
        motorista: '',
        tipo_veiculo: '',
        limite_velocidade: '',

        unidade_id: grupoId && grupoId !== GRUPO_ALL ? grupoId : '',
        traccar_device_id: '',
        dispositivo_id: '',
        tracker_model_id: '',
        telefone_sms: '',
        tipo_chip: 'm2m',
        operadora_id: '',
        enviar_sms_automatico: false,
        configurar_tracker_ao_salvar: true,
        ativo: true,
        tipo_dispositivo: 'rastreador',
        tracker_expect_sms_reply: false,
      });
    }
    setDispositivoTab('selecionar');
    setDialogOpen(true);
  };

  const selecionarCvVehicle = (cvId: string) => {
    const cv = cvVehicles.find(v => v.id === cvId);
    if (!cv) return;
    setFormData(prev => ({
      ...prev,
      cv_vehicle_id: cv.id,
      placa: cv.plate.toUpperCase(),
      descricao: cv.name || prev.descricao,
      tipo_veiculo: mapVehicleTypeParaLogistica(cv.vehicle_type, cv.fleet_type),
      unidade_id: cv.unidade_id || prev.unidade_id,
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    const validacao = validarInsercaoRastreamento({
      tipoVeiculo: formData.tipo_veiculo,
      placa: formData.placa,
      cvVehicleId: formData.cv_vehicle_id,
      cvVehicles,
      editandoExistente: Boolean(selectedVeiculo),
    });
    if (!validacao.ok) {
      toast.error(validacao.erro || 'Veículo não cadastrado na tela de Veículos');
      return;
    }

    const identificador = (validacao.cvVehicle?.plate ?? formData.placa).trim();
    if (!identificador) {
      toast.error(isPessoa ? 'Nome é obrigatório' : 'Placa é obrigatória');
      return;
    }

    // Impede duplicidade de placa/nome no mesmo estabelecimento
    const normalized = isPessoa ? identificador : identificador.toUpperCase();
    const duplicado = veiculos.find(v =>
      v.id !== selectedVeiculo?.id &&
      (isPessoa
        ? (v.placa || '').trim().toUpperCase() === normalized.toUpperCase()
        : normalizarPlaca(v.placa) === normalizarPlaca(normalized))
    );
    if (duplicado) {
      toast.error(isPessoa
        ? 'Já existe uma pessoa cadastrada com esse nome'
        : 'Já existe um veículo cadastrado com essa placa');
      return;
    }


    setSaving(true);
    try {
      let veiculoId = selectedVeiculo?.id;

      if (selectedVeiculo) {
        const { error } = await supabase
          .from('veiculos')
          .update({
            placa: normalized,
            descricao: formData.descricao || null,
            motorista: formData.motorista || null,
            tipo_veiculo: formData.tipo_veiculo || null,
            limite_velocidade: formData.limite_velocidade ? Number(formData.limite_velocidade) : null,

            unidade_id: formData.unidade_id || null,
            traccar_device_id: formData.traccar_device_id || null,
            ativo: formData.ativo
          })
          .eq('id', selectedVeiculo.id);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('veiculos')
          .insert({
            estabelecimento_id: estabelecimentoId,
            placa: normalized,
            descricao: formData.descricao || null,
            motorista: formData.motorista || null,
            tipo_veiculo: formData.tipo_veiculo || null,
            limite_velocidade: formData.limite_velocidade ? Number(formData.limite_velocidade) : null,

            unidade_id: formData.unidade_id || null,
            traccar_device_id: formData.traccar_device_id || null,
            ativo: formData.ativo
          })
          .select('id')
          .single();

        if (error) throw error;
        veiculoId = data?.id;
      }

      // Vincula o veículo da tela Controle de Veículos -> Veículos ao registro do Rastreamento
      if (veiculoId && !isPessoa && validacao.cvVehicle) {
        await supabase
          .from('cv_vehicles')
          .update({ veiculo_id: null })
          .eq('veiculo_id', veiculoId)
          .neq('id', validacao.cvVehicle.id);
        await supabase
          .from('cv_vehicles')
          .update({ veiculo_id: veiculoId })
          .eq('id', validacao.cvVehicle.id);
      }

      // Handle device linking
      if (veiculoId) {
        // First, unlink any device previously linked to this vehicle
        await supabase
          .from('dispositivos_rastreamento')
          .update({ veiculo_id: null })
          .eq('veiculo_id', veiculoId);

        // Then link the selected device (if any) — auto-aprova se ainda estava pendente
        if (formData.dispositivo_id) {
          const novoDisp = dispositivos.find(d => d.id === formData.dispositivo_id);
          const { error: dispErr } = await supabase
            .from('dispositivos_rastreamento')
            .update({
              veiculo_id: veiculoId,
              status: 'aprovado',
              estabelecimento_id: estabelecimentoId,
              aprovado_em: new Date().toISOString(),
            })
            .eq('id', formData.dispositivo_id);
          if (dispErr) {
            console.error('Erro ao ativar dispositivo:', dispErr);
            toast.error('Vínculo salvo, mas não foi possível ativar o dispositivo: ' + dispErr.message);
          }

          // Regra: apenas 1 aparelho ativo por usuário — revoga os demais aprovados
          // do mesmo usuário e transfere o vínculo do veículo para este novo aparelho.
          if (novoDisp?.usuario_id) {
            const { data: outros } = await supabase
              .from('dispositivos_rastreamento')
              .select('id, veiculo_id')
              .eq('usuario_id', novoDisp.usuario_id)
              .eq('status', 'aprovado')
              .neq('id', formData.dispositivo_id);

            if (outros && outros.length > 0) {
              await supabase
                .from('dispositivos_rastreamento')
                .delete()
                .in('id', outros.map(o => o.id));
              toast.info(`${outros.length} aparelho(s) anterior(es) do mesmo usuário foram removidos.`);
            }
          }
        }


      }

      // Persist telefone_sms + tracker_model_id + operadora APN na tabela veiculos
      if (veiculoId) {
        const opSel = OPERADORAS_APN.find(o => o.id === formData.operadora_id);
        await supabase
          .from('veiculos')
          .update({
            telefone_sms: formData.telefone_sms || null,
            tipo_chip: formData.tipo_chip || 'm2m',
            tracker_model_id: formData.tracker_model_id || null,
            apn_operadora: opSel?.apn || null,
            tracker_expect_sms_reply: !!formData.tracker_expect_sms_reply,
          } as any)
          .eq('id', veiculoId);
      }

      // Envio automático de SMS com os dados do veículo (texto livre)
      if (formData.enviar_sms_automatico && formData.telefone_sms && veiculoId) {
        await enviarDadosPorSms(veiculoId, formData.telefone_sms);
      }

      // Configuração automática do rastreador físico via SMS.
      // Em celular normal envia apenas 1 SMS consolidado para conferência dos parâmetros.
      if (
        formData.configurar_tracker_ao_salvar &&
        formData.tracker_model_id &&
        formData.telefone_sms &&
        veiculoId
      ) {
        const model = trackerModels.find(m => m.id === formData.tracker_model_id);
        if (model && (model.sms_commands || []).length > 0) {
          if (formData.tipo_chip === 'normal') {
            toast.info('Enviando SMS único de conferência...');
            await enviarParametrosTrackerSmsUnico(modelComOperadora(model), formData.telefone_sms, veiculoId);
          } else {
            toast.info('Enviando configuração do rastreador por SMS...');
            const result = await configurarRastreador({
              estabelecimentoId,
              veiculoId,
              telefone: formData.telefone_sms,
              model: modelComOperadora(model),
              chipType: formData.tipo_chip === 'm2m' ? 'm2m' : 'normal',
            });
            if (result.status === 'configurado') toast.success('Rastreador configurado com sucesso!');
            else if (result.status === 'parcial') toast.warning('Configuração parcial — alguns SMS falharam. Veja o histórico.');
            else if (result.status === 'falhou') toast.error('Falha na configuração do rastreador');
          }
        }
      }

      toast.success(selectedVeiculo ? 'Veículo / Pessoa atualizado' : 'Veículo / Pessoa criado');
      setDialogOpen(false);
      fetchVeiculos();
      fetchCvVehicles();
      fetchDispositivos();
    } catch (error: any) {
      console.error('Error saving vehicle:', error);
      toast.error(error.message || 'Erro ao salvar veículo');
    } finally {
      setSaving(false);
    }
  };

  const enviarDadosPorSms = async (veiculoId?: string, telefoneOverride?: string) => {
    const telefone = telefoneOverride || formData.telefone_sms;
    if (!telefone) {
      toast.error('Informe o telefone (SIM do equipamento)');
      return;
    }
    const nomeVeiculo = (formData.descricao || formData.placa || '').trim();
    const tipoVeiculo = (formData.tipo_veiculo || '').trim();

    if (!nomeVeiculo) {
      toast.error('Informe o nome/placa do veículo');
      return;
    }

    const model = trackerModels.find(m => m.id === formData.tracker_model_id);
    if (!model) {
      toast.error('Selecione o modelo do rastreador');
      return;
    }

    const modelOper = modelComOperadora(model);
    const server = (modelOper.host || '').trim();
    const port = String(modelOper.porta || '').trim();
    if (!server || !port) {
      toast.error('Configure host e porta do servidor no modelo do rastreador');
      return;
    }
    const mensagem = '0–3 dias: ainda são mais vulneráveis.\n4–7 dias: a fixação aumenta bastante.\n7–10 dias: a maioria dos enxertos já está bem presa';





    try {
      setEnviandoSms(true);
      const { data, error } = await supabase.functions.invoke('send-sms', {
        body: {
          estabelecimento_id: estabelecimentoId,
          destino: telefone,
          mensagem,
          max_tentativas: 1,
        },
      });
      if (error) throw error;

      const ok = !!(data as any)?.success;
      if (ok) toast.success('SMS de dados enviado');
      else toast.error((data as any)?.erro || 'Falha ao enviar SMS');
    } catch (e: any) {
      toast.error(e.message || 'Erro ao enviar SMS');
    } finally {
      setEnviandoSms(false);
    }
  };

  const enviarParametrosTrackerSmsUnico = async (
    model: TrackerModelLite,
    telefoneOverride?: string,
    veiculoId?: string | null,
  ) => {
    const telefone = telefoneOverride || formData.telefone_sms;
    if (!telefone) {
      toast.error('Informe o telefone do chip do rastreador');
      return false;
    }

    const mensagem = buildTrackerParametersSms(model);
    const at = new Date().toISOString();

    try {
      const { data, error } = await supabase.functions.invoke('send-sms', {
        body: {
          estabelecimento_id: estabelecimentoId,
          destino: telefone,
          mensagem,
          max_tentativas: 1,
        },
      });
      if (error) throw error;

      const ok = !!(data as any)?.success;
      if (veiculoId) {
        await supabase
          .from('veiculos')
          .update({
            tracker_model_id: model.id,
            tracker_config_status: ok ? 'pendente' : 'falhou',
            tracker_config_at: at,
            tracker_config_log: [{
              label: 'Conferência em celular normal',
              template: 'sms_unico_parametros',
              rendered: mensagem,
              ok,
              provider_message_id: (data as any)?.provider_message_id ?? null,
              erro: ok ? null : ((data as any)?.erro || 'Falha ao enviar SMS'),
              at,
            }] as any,
            tracker_config_error: ok ? null : ((data as any)?.erro || 'Falha ao enviar SMS'),
          } as any)
          .eq('id', veiculoId);
      }

      if (ok) toast.success('SMS único de conferência enviado');
      else toast.error((data as any)?.erro || 'Falha ao enviar SMS');
      return ok;
    } catch (e: any) {
      toast.error(e.message || 'Erro ao enviar SMS');
      return false;
    }
  };

  const configurarTrackerAgora = async () => {
    if (!formData.telefone_sms) {
      toast.error('Informe o telefone do chip do rastreador');
      return;
    }
    if (!formData.tracker_model_id) {
      toast.error('Selecione o modelo do rastreador');
      return;
    }
    const model = trackerModels.find(m => m.id === formData.tracker_model_id);
    if (!model) return;
    if ((model.sms_commands || []).length === 0) {
      toast.info('Este modelo não tem comandos SMS (é configurado por app).');
      return;
    }
    setConfigurandoTracker(true);
    try {
      if (formData.tipo_chip === 'normal') {
        await enviarParametrosTrackerSmsUnico(modelComOperadora(model), formData.telefone_sms, selectedVeiculo?.id || null);
        fetchVeiculos();
        return;
      }

      const result = await configurarRastreador({
        estabelecimentoId,
        veiculoId: selectedVeiculo?.id || null,
        telefone: formData.telefone_sms,
        model: modelComOperadora(model),
        chipType: formData.tipo_chip === 'm2m' ? 'm2m' : 'normal',
      });
      if (result.status === 'configurado') toast.success('Rastreador configurado!');
      else if (result.status === 'parcial') toast.warning('Parcial — alguns SMS falharam');
      else toast.error('Falha ao configurar');
      fetchVeiculos();
    } catch (e: any) {
      toast.error(e.message || 'Erro ao configurar');
    } finally {
      setConfigurandoTracker(false);
    }
  };

  const reconfigurarVeiculo = async (v: Veiculo) => {
    const telefone = (v as any).telefone_sms as string | null;
    const modelId = (v as any).tracker_model_id as string | null;
    if (!telefone || !modelId) {
      toast.error('Este veículo não tem modelo ou telefone cadastrado');
      return;
    }
    const model = trackerModels.find(m => m.id === modelId);
    if (!model) { toast.error('Modelo não encontrado'); return; }
    toast.info('Reenviando configuração via SMS...');
    const result = await configurarRastreador({
      estabelecimentoId, veiculoId: v.id, telefone, model,
      chipType: (v as any).tipo_chip === 'm2m' ? 'm2m' : 'normal',
    });
    if (result.status === 'configurado') toast.success('Rastreador reconfigurado!');
    else if (result.status === 'parcial') toast.warning('Parcial — alguns SMS falharam');
    else toast.error('Falha ao reconfigurar');
    fetchVeiculos();
  };

  const renderTrackerStatusBadge = (v: Veiculo) => {
    const status = (v as any).tracker_config_status as string | undefined;
    const modelId = (v as any).tracker_model_id as string | undefined;
    if (!modelId) return null;
    switch (status) {
      case 'configurado':
        return <Badge className="bg-green-500 gap-1"><CheckCircle2 className="h-3 w-3" />Configurado</Badge>;
      case 'falhou':
        return <Badge variant="destructive" className="gap-1"><AlertCircle className="h-3 w-3" />Falhou</Badge>;
      case 'enviando':
        return <Badge variant="secondary" className="gap-1"><Loader2 className="h-3 w-3 animate-spin" />Enviando</Badge>;
      default:
        return <Badge variant="outline" className="gap-1"><AlertCircle className="h-3 w-3" />Pendente</Badge>;
    }
  };

  // Flag "Rastreador ativo e funcionando": baseado na última posição recebida
  const renderTrackerOnlineBadge = (v: Veiculo) => {
    const modelId = (v as any).tracker_model_id as string | undefined;
    if (!modelId) return null;
    const last = ultimasPosicoes[v.id];
    if (!last) {
      return (
        <Badge variant="outline" className="gap-1" title="Nenhuma posição recebida ainda">
          <Radio className="h-3 w-3 text-muted-foreground" />Sem sinal
        </Badge>
      );
    }
    const diffMin = (Date.now() - new Date(last).getTime()) / 60000;
    const when = new Date(last).toLocaleString('pt-BR');
    if (diffMin <= 30) {
      return (
        <Badge className="bg-emerald-500 gap-1" title={`Última posição: ${when}`}>
          <Radio className="h-3 w-3" />Online
        </Badge>
      );
    }
    if (diffMin <= 24 * 60) {
      return (
        <Badge className="bg-amber-500 gap-1" title={`Última posição: ${when}`}>
          <Radio className="h-3 w-3" />Inativo
        </Badge>
      );
    }
    return (
      <Badge variant="destructive" className="gap-1" title={`Última posição: ${when}`}>
        <Radio className="h-3 w-3" />Offline
      </Badge>
    );
  };


  const handleDelete = async () => {
    if (!selectedVeiculo) return;

    try {
      await supabase
        .from('cv_vehicles')
        .update({ veiculo_id: null })
        .eq('veiculo_id', selectedVeiculo.id);

      const { error } = await supabase
        .from('veiculos')
        .delete()
        .eq('id', selectedVeiculo.id);

      if (error) throw error;
      toast.success('Veículo excluído');
      setDeleteDialogOpen(false);
      setSelectedVeiculo(null);
      fetchVeiculos();
      fetchCvVehicles();
    } catch (error: any) {
      console.error('Error deleting vehicle:', error);
      toast.error(error.message || 'Erro ao excluir veículo');
    }
  };

  const getVeiculoComunicacaoStatus = (v: Veiculo): 'sem_sinal' | 'online' | 'inativo' | 'offline' => {
    const modelId = (v as any).tracker_model_id as string | undefined;
    if (!modelId) return 'sem_sinal';
    const last = ultimasPosicoes[v.id];
    if (!last) return 'sem_sinal';
    const diffMin = (Date.now() - new Date(last).getTime()) / 60000;
    if (diffMin <= 30) return 'online';
    if (diffMin <= 24 * 60) return 'inativo';
    return 'offline';
  };

  const filteredVeiculos = filterByGrupo(veiculos as any[], grupoId).filter(v => {
    const matchesSearch =
      v.placa.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.motorista?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.descricao?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (v as any).telefone_sms?.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (comunicacaoFilter === 'todos') return true;
    const status = getVeiculoComunicacaoStatus(v);
    return status === comunicacaoFilter;
  });

  const unidadeNomeById = React.useMemo(() => {
    const map: Record<string, string> = {};
    unidades.forEach(u => { map[u.id] = u.nome; });
    return map;
  }, [unidades]);

  const cvDisponiveis = React.useMemo(() => {
    const list = veiculosDisponiveisParaRastreamento(cvVehicles, veiculos, selectedVeiculo?.id);
    if (formData.cv_vehicle_id && !list.some(v => v.id === formData.cv_vehicle_id)) {
      const atual = cvVehicles.find(v => v.id === formData.cv_vehicle_id);
      if (atual) return [atual, ...list];
    }
    return list;
  }, [cvVehicles, veiculos, selectedVeiculo?.id, formData.cv_vehicle_id]);

  return (
    <div className="space-y-4 max-w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2 flex-1 sm:max-w-2xl">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por placa, descrição, motorista ou telefone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={comunicacaoFilter} onValueChange={(val) => setComunicacaoFilter(val as any)}>
            <SelectTrigger className="w-full sm:w-[160px]">
              <Radio className="h-4 w-4 mr-2 text-muted-foreground" />
              <SelectValue placeholder="Comunicação" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="online">Online</SelectItem>
              <SelectItem value="inativo">Inativo</SelectItem>
              <SelectItem value="sem_sinal">Sem sinal</SelectItem>
              <SelectItem value="offline">Offline</SelectItem>
            </SelectContent>
          </Select>
          <GrupoFilterSelect value={grupoId} onChange={setGrupoId} unidades={unidades} />
        </div>
        <div className="grid grid-cols-1 sm:flex sm:flex-row gap-2 w-full sm:w-auto">
          <Button variant="outline" onClick={() => setBulkOpen(true)} className="w-full sm:w-auto justify-center">
            <Plus className="h-4 w-4 mr-2" />
            Cadastro em massa
          </Button>
          <Button onClick={() => handleOpenDialog()} className="w-full sm:w-auto justify-center">
            <Plus className="h-4 w-4 mr-2" />
            Veículo / Pessoa
          </Button>
        </div>
      </div>


      {/* Desktop / tablet grande: tabela */}
      <div className="hidden lg:block border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Placa</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Motorista</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead>Rastreador</TableHead>
              <TableHead>Telefone (SIM)</TableHead>
              <TableHead>Ignição</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[180px]">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredVeiculos.map(veiculo => {
              const model = trackerModels.find(m => m.id === (veiculo as any).tracker_model_id);
              return (
              <TableRow key={veiculo.id}>
                <TableCell className="font-mono font-medium">{veiculo.placa}</TableCell>
                <TableCell>{veiculo.descricao || '-'}</TableCell>
                <TableCell>{veiculo.motorista || '-'}</TableCell>
                <TableCell>{veiculo.tipo_veiculo || '-'}</TableCell>
                <TableCell>{unidadeNomeById[(veiculo as any).unidade_id] || '-'}</TableCell>
                <TableCell>
                  {model ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium">{model.nome}</span>
                      <div className="flex flex-wrap gap-1">
                        {renderTrackerStatusBadge(veiculo)}
                        {renderTrackerOnlineBadge(veiculo)}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {(veiculo as any).telefone_sms || <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>
                  <IgnicaoBadge ignicao={ignicaoPorVeiculo[veiculo.id]} />
                </TableCell>
                <TableCell>
                  <Badge variant={veiculo.ativo ? 'default' : 'secondary'}>
                    {veiculo.ativo ? 'Ativo' : 'Inativo'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {model && (veiculo as any).telefone_sms && (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => reconfigurarVeiculo(veiculo)}
                            >
                              <RefreshCw className="h-4 w-4 text-blue-600" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Reenviar configuração SMS</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )}
                    {model?.supports_bloqueio && (
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Bloqueio de combustível"
                        onClick={() => {
                          setVeiculoBloqueio(veiculo);
                          setBloqueioOpen(true);
                        }}
                      >
                        <Fuel className="h-4 w-4 text-amber-600" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenDialog(veiculo)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setSelectedVeiculo(veiculo);
                        setDeleteDialogOpen(true);
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
              );
            })}
            {filteredVeiculos.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  {loading ? 'Carregando...' : 'Nenhum veículo encontrado'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile / tablet: cards */}
      <div className="lg:hidden space-y-3">
        {filteredVeiculos.length === 0 && (
          <div className="border rounded-lg py-8 text-center text-sm text-muted-foreground">
            {loading ? 'Carregando...' : 'Nenhum veículo encontrado'}
          </div>
        )}
        {filteredVeiculos.map(veiculo => {
          const modelId = (veiculo as any).tracker_model_id as string | undefined;
          const model = modelId ? trackerModels.find(m => m.id === modelId) : null;
          return (
            <div key={veiculo.id} className="border rounded-lg p-3 space-y-2 bg-card">
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-base">{veiculo.placa}</span>
                    <Badge variant={veiculo.ativo ? 'default' : 'secondary'} className="text-[10px]">
                      {veiculo.ativo ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>
                  {veiculo.descricao && (
                    <div className="text-xs text-muted-foreground truncate mt-0.5">{veiculo.descricao}</div>
                  )}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {model && (veiculo as any).telefone_sms && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => reconfigurarVeiculo(veiculo)} title="Reenviar SMS">
                      <RefreshCw className="h-4 w-4 text-blue-600" />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" className="h-8 w-8" title="Combustível"
                    onClick={() => { setVeiculoBloqueio(veiculo); setBloqueioOpen(true); }}>
                    <Fuel className="h-4 w-4 text-amber-600" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenDialog(veiculo)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8"
                    onClick={() => { setSelectedVeiculo(veiculo); setDeleteDialogOpen(true); }}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {veiculo.motorista && (
                  <div className="min-w-0">
                    <span className="text-muted-foreground">Motorista: </span>
                    <span className="truncate">{veiculo.motorista}</span>
                  </div>
                )}
                {veiculo.tipo_veiculo && (
                  <div className="min-w-0">
                    <span className="text-muted-foreground">Tipo: </span>
                    <span>{veiculo.tipo_veiculo}</span>
                  </div>
                )}
                {unidadeNomeById[(veiculo as any).unidade_id] && (
                  <div className="min-w-0 col-span-2">
                    <span className="text-muted-foreground">Unidade: </span>
                    <span>{unidadeNomeById[(veiculo as any).unidade_id]}</span>
                  </div>
                )}
              </div>
              {model && (
                <div className="flex items-center gap-2 flex-wrap pt-1 border-t">
                  <span className="text-[11px] text-muted-foreground">Rastreador:</span>
                  <span className="text-xs font-medium truncate">{model.nome}</span>
                  {renderTrackerStatusBadge(veiculo)}
                  {renderTrackerOnlineBadge(veiculo)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0 sm:w-full">
          <DialogHeader className="px-4 sm:px-6 py-3 sm:py-4 border-b bg-muted/30">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Car className="h-5 w-5 text-primary" />
              {selectedVeiculo
                ? (isPessoa ? 'Editar Pessoa' : 'Editar Veículo')
                : (isPessoa ? 'Nova Pessoa' : 'Novo Veículo / Pessoa')}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 space-y-5">
            {/* Ativo — topo */}
            <div className="flex items-center justify-between border rounded-lg px-3 py-2 bg-muted/30">
              <Label htmlFor="veiculo-ativo" className="cursor-pointer">
                {isPessoa ? 'Pessoa ativa' : 'Veículo ativo'}
              </Label>
              <Switch
                id="veiculo-ativo"
                checked={formData.ativo}
                onCheckedChange={(checked) => setFormData(prev => ({ ...prev, ativo: checked }))}
              />
            </div>

            {/* Bloco: dados básicos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Tipo *</Label>
                <Select
                  value={formData.tipo_veiculo}
                  onValueChange={(value) => {
                    const virouPessoa = value === 'Pessoa';
                    const eraPessoa = formData.tipo_veiculo === 'Pessoa';
                    setFormData(prev => ({
                      ...prev,
                      tipo_veiculo: value,
                      ...(virouPessoa ? { cv_vehicle_id: '', ...(selectedVeiculo ? {} : { placa: '' }) } : {}),
                      ...(eraPessoa && !virouPessoa ? { cv_vehicle_id: '', placa: '' } : {}),
                    }));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {tipos.map(tipo => (
                      <SelectItem key={tipo} value={tipo}>{tipo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!isPessoa && (
                <div className="sm:col-span-2">
                  <Label>Veículo cadastrado (Tela de Veículos) *</Label>
                  <Select
                    value={formData.cv_vehicle_id}
                    onValueChange={selecionarCvVehicle}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um veículo cadastrado na tela de Veículos" />
                    </SelectTrigger>
                    <SelectContent>
                      {cvDisponiveis.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-muted-foreground">
                          Nenhum veículo disponível. Cadastre primeiro em Controle de Veículos → Veículos.
                        </div>
                      ) : (
                        cvDisponiveis.map(cv => (
                          <SelectItem key={cv.id} value={cv.id}>
                            {cv.plate} — {cv.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Apenas veículos previamente cadastrados em Controle de Veículos → Veículos podem ser incluídos no Rastreamento.
                  </p>
                </div>
              )}
              <div>
                <Label>{isPessoa ? 'Nome *' : 'Placa *'}</Label>
                <Input
                  value={formData.placa}
                  readOnly={!isPessoa}
                  className={!isPessoa ? 'bg-muted font-mono' : undefined}
                  onChange={(e) => {
                    if (!isPessoa) return;
                    setFormData(prev => ({ ...prev, placa: e.target.value }));
                  }}
                  placeholder={isPessoa ? 'Nome da pessoa' : 'Selecione o veículo acima'}
                  maxLength={isPessoa ? 100 : 8}
                />
              </div>
              <div>
                <Label>Descrição</Label>
                <Input
                  value={formData.descricao}
                  onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
                  placeholder={isPessoa ? 'Ex: Vendedor externo' : 'Ex: Fiorino Branca'}
                />
              </div>
              <div>
                <Label>Limite de velocidade (km/h)</Label>
                <Input
                  type="number"
                  min={0}
                  value={formData.limite_velocidade}
                  onChange={(e) => setFormData(prev => ({ ...prev, limite_velocidade: e.target.value.replace(/\D/g, '') }))}
                  placeholder={`Padrão do tipo: ${limitePadraoPorTipo(formData.tipo_veiculo)} km/h`}
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Usado no relatório de velocidades excedidas. Em branco usa o padrão do tipo.
                </p>
              </div>

              <div>
                <Label>Unidade</Label>
                <Select
                  value={formData.unidade_id || '__none__'}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, unidade_id: value === '__none__' ? '' : value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a unidade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Sem grupo</SelectItem>
                    {unidades.map(u => (
                      <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>


            {/* Seletor: Rastreador físico vs App aprovado */}
            <div className="border rounded-lg p-3 space-y-3">
              <Label className="flex items-center gap-2 text-sm font-semibold">
                <Smartphone className="h-4 w-4" />
                Como esta {isPessoa ? 'pessoa' : 'veículo'} será rastreado?
              </Label>
              <RadioGroup
                value={formData.tipo_dispositivo}
                onValueChange={(v) => setFormData(prev => ({
                  ...prev,
                  tipo_dispositivo: v as 'rastreador' | 'app' | 'nenhum',
                  // Limpa vínculos do outro tipo
                  ...(v === 'app' ? { tracker_model_id: '' } : {}),
                  ...(v === 'rastreador' ? { dispositivo_id: '' } : {}),
                  ...(v === 'nenhum' ? { tracker_model_id: '', dispositivo_id: '' } : {}),
                }))}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <label className="flex items-start gap-2 border rounded-md p-2 cursor-pointer hover:bg-muted/40">
                  <RadioGroupItem value="rastreador" id="dev-rastreador" className="mt-0.5" />
                  <div className="text-xs">
                    <div className="font-medium flex items-center gap-1"><Radio className="h-3 w-3" /> Rastreador físico</div>
                    <div className="text-muted-foreground">GT06/J16/TK100 com chip próprio.</div>
                  </div>
                </label>
                <label className="flex items-start gap-2 border rounded-md p-2 cursor-pointer hover:bg-muted/40">
                  <RadioGroupItem value="app" id="dev-app" className="mt-0.5" />
                  <div className="text-xs">
                    <div className="font-medium flex items-center gap-1"><Smartphone className="h-3 w-3" /> App / PWA Pilar</div>
                    <div className="text-muted-foreground">Celular com PWA Pilar instalado, Traccar Client ou OsmAnd.</div>
                  </div>
                </label>
                <label className="flex items-start gap-2 border rounded-md p-2 cursor-pointer hover:bg-muted/40">
                  <RadioGroupItem value="nenhum" id="dev-nenhum" className="mt-0.5" />
                  <div className="text-xs">
                    <div className="font-medium">Sem rastreamento</div>
                    <div className="text-muted-foreground">Somente cadastro.</div>
                  </div>
                </label>
              </RadioGroup>
            </div>

            {formData.tipo_dispositivo === 'app' && (
              <div>
                <Label className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4" />
                  Dispositivo aprovado
                </Label>
                <div className="mt-2">
                  <Select
                    value={formData.dispositivo_id || '__none__'}
                    onValueChange={(value) => setFormData(prev => ({
                      ...prev,
                      dispositivo_id: value === '__none__' ? '' : value,
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione um dispositivo aprovado" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Nenhum</SelectItem>
                      {dispositivos
                        .filter(d => !d.veiculo_id || d.veiculo_id === selectedVeiculo?.id)
                        .sort((a, b) => (b.ultimo_acesso || '').localeCompare(a.ultimo_acesso || ''))
                        .map(d => {
                          const partes: string[] = [];
                          if (d.usuario_nome) partes.push(`👤 ${d.usuario_nome}`);
                          partes.push(d.nome_dispositivo || d.device_uuid);
                          if (d.plataforma) partes.push(d.plataforma);
                          if (d.ultimo_acesso) {
                            const dt = new Date(d.ultimo_acesso);
                            partes.push(`último acesso ${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
                          }
                          if (d.status === 'pendente') partes.push('pendente (aprova ao salvar)');
                          if (d.veiculo_placa && d.veiculo_id !== selectedVeiculo?.id) partes.push(`vinculado a ${d.veiculo_placa}`);
                          return (
                            <SelectItem key={d.id} value={d.id}>
                              {partes.join(' · ')}
                            </SelectItem>
                          );
                        })}
                    </SelectContent>
                  </Select>
                  {dispositivos.filter(d => !d.veiculo_id || d.veiculo_id === selectedVeiculo?.id).length === 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Nenhum dispositivo detectado ainda. Peça para a pessoa abrir o <b>PWA Pilar</b> (com login) ou ativar o <b>Traccar Client</b> apontando para a URL abaixo — o aparelho aparecerá aqui automaticamente.
                    </p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-2">
                    ⚠️ Apenas <b>1 aparelho por usuário</b> pode ficar ativo. Ao vincular um novo aparelho de um usuário que já possui outro aprovado, o anterior é <b>desconectado automaticamente</b> e este passa a receber a localização do veículo.
                  </p>
                </div>



                {/* Ajuda: URL do Traccar/OsmAnd */}
                <div className="mt-3 rounded-md border bg-muted/40 p-3 text-xs space-y-2">
                  <div className="font-medium">Usando Traccar Client / OsmAnd?</div>
                  <p className="text-muted-foreground">
                    Configure no app a URL do servidor abaixo e use como identificador o <b>IMEI</b> ou <b>UUID</b> do dispositivo aprovado.
                  </p>
                  <div className="flex items-center gap-2">
                    <Input readOnly value={TRACKING_URL} className="font-mono text-[11px] h-8" />
                    <Button
                      type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(TRACKING_URL);
                          setUrlCopiada(true);
                          toast.success('URL copiada');
                          setTimeout(() => setUrlCopiada(false), 2000);
                        } catch { toast.error('Erro ao copiar'); }
                      }}
                    >
                      {urlCopiada ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                  <div className="pt-2 border-t space-y-1">
                    <div className="font-medium">Downloads dos apps:</div>
                    <div className="flex flex-wrap gap-2">
                      <a href="https://crmpilar.lovable.app" target="_blank" rel="noreferrer" className="underline text-primary">PWA Pilar (instalar)</a>
                      <span className="text-muted-foreground">•</span>
                      <a href="https://play.google.com/store/apps/details?id=org.traccar.client" target="_blank" rel="noreferrer" className="underline text-primary">Traccar Client (Android)</a>
                      <span className="text-muted-foreground">•</span>
                      <a href="https://apps.apple.com/app/traccar-client/id843156974" target="_blank" rel="noreferrer" className="underline text-primary">Traccar Client (iOS)</a>
                      <span className="text-muted-foreground">•</span>
                      <a href="https://play.google.com/store/apps/details?id=net.osmand" target="_blank" rel="noreferrer" className="underline text-primary">OsmAnd (Android)</a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {formData.tipo_dispositivo === 'rastreador' && (<>


            {/* Telefone único usado pelos dois blocos */}
            <div className="border rounded-lg p-3 bg-muted/30 space-y-2">
              <Label className="text-xs">Telefone do chip / SIM do equipamento</Label>
              <Input
                value={formData.telefone_sms}
                onChange={(e) => setFormData(prev => ({ ...prev, telefone_sms: e.target.value }))}
                placeholder="+5511999999999"
                className="mt-1"
              />
              <div>
                <Label className="text-xs">IMEI do rastreador</Label>
                <Input
                  value={formData.traccar_device_id}
                  onChange={(e) => setFormData(prev => ({
                    ...prev,
                    traccar_device_id: e.target.value.replace(/\D/g, ''),
                  }))}
                  placeholder="Ex: 353456789012345"
                  inputMode="numeric"
                  maxLength={17}
                  className="mt-1"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  IMEI do aparelho rastreador físico (GT06/J6/JM01 etc.). É este número que vincula as posições recebidas a este veículo.
                </p>
              </div>
              <div>
                <Label className="text-xs">Tipo do chip</Label>
                <Select
                  value={formData.tipo_chip}
                  onValueChange={(v) => setFormData(prev => ({ ...prev, tipo_chip: v as 'normal' | 'm2m' }))}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="m2m">M2M / Equipamento rastreador</SelectItem>
                    <SelectItem value="normal">Celular normal (teste — Android/iOS)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Use <b>Celular normal</b> para testes: o SMS será enviado a um telefone comum via app Pilar SMS (Android/iOS).
                  Selecione <b>M2M</b> quando o chip estiver no equipamento rastreador em campo.
                </p>
              </div>
            </div>


            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Bloco Rastreador físico via SMS */}
              <div className="border rounded-lg p-3 space-y-3 bg-primary/5 border-primary/20">
                <Label className="flex items-center gap-2 text-sm font-semibold">
                  <Radio className="h-4 w-4 text-primary" />
                  Rastreador físico (SMS)
                </Label>

                <div>
                  <Label className="text-xs">Modelo do rastreador</Label>
                  <Select
                    value={formData.tracker_model_id || '__none__'}
                    onValueChange={(v) => setFormData(prev => ({
                      ...prev, tracker_model_id: v === '__none__' ? '' : v,
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o modelo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Nenhum</SelectItem>
                      {trackerModels.map(m => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.nome} — {m.protocolo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {trackerModels.length === 0 && (
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Nenhum modelo cadastrado. Vá em Pilar Rastreador → Modelos.
                    </p>
                  )}
                </div>

                <div>
                  <Label className="text-xs">Operadora do chip (APN automático)</Label>
                  <Select
                    value={formData.operadora_id || '__model__'}
                    onValueChange={(v) => setFormData(prev => ({
                      ...prev, operadora_id: v === '__model__' ? '' : v,
                    }))}
                  >
                    <SelectTrigger><SelectValue placeholder="Usar APN do modelo" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__model__">Usar APN do modelo</SelectItem>
                      {OPERADORAS_APN.map(o => (
                        <SelectItem key={o.id} value={o.id}>{o.nome} — {o.apn}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Sobrescreve APN/usuário/senha do modelo apenas para este chip.
                  </p>
                </div>

                {formData.tracker_model_id && (() => {
                  const baseModel = trackerModels.find(m => m.id === formData.tracker_model_id);
                  if (!baseModel) return null;
                  const model = modelComOperadora(baseModel);
                  const cmds = getTrackerRenderedCommands(model);
                  return (
                    <div className="rounded-md border bg-background p-2 space-y-1 max-h-32 overflow-y-auto">
                      <p className="text-[11px] text-muted-foreground mb-1">
                        {formData.tipo_chip === 'normal'
                          ? 'Texto que será enviado em 1 SMS de conferência:'
                          : `SMS que serão enviados (${cmds.length}):`}
                      </p>
                      {cmds.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic">Sem comandos — configure pelo app.</p>
                      ) : formData.tipo_chip === 'normal' ? (
                        <div className="text-[11px] leading-tight break-words">
                          <code className="text-[10px] break-all">{buildTrackerParametersSms(model)}</code>
                        </div>
                      ) : cmds.map((c, i) => (
                        <div key={i} className="text-[11px] leading-tight break-words">
                          <span className="font-medium">{c.label}:</span>{' '}
                          <code className="text-[10px] break-all">{c.rendered}</code>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {formData.tipo_chip === 'normal' && (
                  <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-900 dark:text-amber-200">
                    ⚠️ O envio para <b>celular normal</b> pode chegar com parâmetros faltando devido a bloqueios da operadora contra SMS em lote.
                    Para configuração confiável, use um <b>chip M2M</b> instalado no equipamento rastreador.
                  </div>
                )}


                <Button
                  type="button" variant="outline" size="sm" className="w-full"
                  disabled={configurandoTracker || !formData.tracker_model_id || !formData.telefone_sms}
                  onClick={configurarTrackerAgora}
                >
                  {configurandoTracker
                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Configurando...</>
                    : formData.tipo_chip === 'normal'
                      ? <><Send className="h-4 w-4 mr-2" />Enviar conferência em 1 SMS</>
                      : <><Radio className="h-4 w-4 mr-2" />Configurar agora</>}
                </Button>

                {selectedVeiculo && (selectedVeiculo as any).tracker_config_status && (
                  <div className="rounded-md border bg-background p-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium">Último resultado:</span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2"
                          disabled={verificandoEntrega}
                          onClick={verificarEntregaSms}
                          title="Consulta o gateway/chip do rastreador e mostra se cada SMS foi entregue"
                        >
                          {verificandoEntrega
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <RefreshCw className="h-3 w-3" />}
                          <span className="ml-1 text-[11px]">Verificar entrega</span>
                        </Button>
                        {renderTrackerStatusBadge(selectedVeiculo)}
                      </div>
                    </div>
                    {Array.isArray((selectedVeiculo as any).tracker_config_log) &&
                      (selectedVeiculo as any).tracker_config_log.length > 0 && (
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {((selectedVeiculo as any).tracker_config_log as any[]).map((l, i) => {
                          const dlr = l.provider_message_id ? deliveryStatuses[l.provider_message_id] : undefined;
                          return (
                            <div key={i} className="text-xs flex items-start gap-2">
                              {l.ok
                                ? <CheckCircle2 className="h-3 w-3 text-green-500 mt-0.5 shrink-0" />
                                : <AlertCircle className="h-3 w-3 text-destructive mt-0.5 shrink-0" />}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1 flex-wrap">
                                  <span className="font-medium">{l.label}</span>
                                  {l.ok && dlr && (
                                    dlr.entregue_at
                                      ? <Badge variant="default" className="h-4 text-[9px] px-1 bg-green-600">Entregue no chip</Badge>
                                      : dlr.status === 'erro'
                                        ? <Badge variant="destructive" className="h-4 text-[9px] px-1">Não entregue</Badge>
                                        : <Badge variant="outline" className="h-4 text-[9px] px-1">Aguardando confirmação</Badge>
                                  )}
                                  {l.ok && l.provider_message_id && !dlr && (
                                    <Badge variant="outline" className="h-4 text-[9px] px-1">Clique em Verificar entrega</Badge>
                                  )}
                                  {l.device_reply && (
                                    <Badge variant="default" className="h-4 text-[9px] px-1 bg-blue-600">Rastreador respondeu</Badge>
                                  )}
                                </div>
                                {l.erro && <div className="text-destructive text-[10px] break-words">{l.erro}</div>}
                                {dlr?.entregue_at && (
                                  <div className="text-muted-foreground text-[10px]">
                                    entregue {new Date(dlr.entregue_at).toLocaleString('pt-BR')}
                                  </div>
                                )}
                                {l.device_reply && (
                                  <div className="mt-1 rounded bg-blue-500/10 border border-blue-500/30 px-2 py-1">
                                    <div className="text-[9px] uppercase tracking-wider text-blue-700 dark:text-blue-300 font-medium">
                                      Resposta do rastreador {l.device_reply_at && `· ${new Date(l.device_reply_at).toLocaleString('pt-BR')}`}
                                    </div>
                                    <div className="text-[11px] font-mono break-words">{l.device_reply}</div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-2">
                      <b>Entregue no chip</b> = a operadora confirmou que o SMS chegou no chip do rastreador (DLR).<br/>
                      <b>Rastreador respondeu</b> = o próprio rastreador enviou SMS de volta (ex.: <code>APN,... ok</code>).
                      {formData.tracker_expect_sms_reply === false && ' Ative "Aguardar resposta SMS" abaixo se este rastreador responder.'}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-md border p-2 mt-2">
                  <div className="flex-1">
                    <Label htmlFor="expect-sms-reply" className="text-xs font-medium cursor-pointer">
                      Aguardar resposta SMS do rastreador (opcional)
                    </Label>
                    <p className="text-[10px] text-muted-foreground">
                      Marque se este rastreador responde <code>ok</code> por SMS a cada comando.
                      Se o chip não envia SMS de saída, deixe desmarcado — a validação será só pelo DLR e pela conexão no servidor.
                    </p>
                  </div>
                  <Switch
                    id="expect-sms-reply"
                    checked={!!formData.tracker_expect_sms_reply}
                    onCheckedChange={(v) => setFormData({ ...formData, tracker_expect_sms_reply: v })}
                  />
                </div>
              </div>

            </div>
            </>)}

          </div>



          <DialogFooter className="px-4 sm:px-6 py-3 border-t bg-muted/30 gap-2 flex-col-reverse sm:flex-row">
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving} className="w-full sm:w-auto">
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDelete}
        title="Excluir Veículo"
        description={`Tem certeza que deseja excluir o veículo ${selectedVeiculo?.placa}? Esta ação não pode ser desfeita.`}
      />

      <BloqueioCombustivelDialog
        open={bloqueioOpen}
        onOpenChange={setBloqueioOpen}
        veiculo={veiculoBloqueio}
        estabelecimentoId={estabelecimentoId}
      />

      <VeiculosBulkImportDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        estabelecimentoId={estabelecimentoId}
        trackerModels={trackerModels}
        cvVehicles={cvVehicles}
        veiculosExistentes={veiculos}
        onDone={() => {
          fetchVeiculos();
          fetchCvVehicles();
        }}
      />
    </div>
  );
};
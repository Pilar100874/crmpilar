import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { chaveConsultaPedagio, criarCachePedagio } from '@/lib/orcamento/cachePedagio';

interface PedagioResult {
  ida: number;
  volta: number;
  total: number;
  distanciaIdaKm: number;
  distanciaVoltaKm: number;
  distanciaTotalKm: number;
  tempoIdaMin: number;
  tempoVoltaMin: number;
  tempoTotalMin: number;
  loading: boolean;
  error: string | null;
  origemCep: string | null;
  destinoCep: string | null;
  origemEndereco: string | null;
  destinoEndereco: string | null;
  origemCoords: { lat: number; lng: number } | null;
  destinoCoords: { lat: number; lng: number } | null;
  rawResponse: any | null;
  calculated: boolean;
  /** Eixos usados na consulta; null quando o provedor não diferencia eixos ou usou o tipo padrão. */
  eixosAplicados: number | null;
  /** true = pedágio por valor fixo definido em API de Pedágio (nenhum provedor ativo). */
  valorFixo?: boolean;
}

// Consultas de pedágio já feitas nesta sessão: a mesma rota com os mesmos eixos não chama a API de novo
const cachePedagio = criarCachePedagio<PedagioResult>();

export const usePedagioCalculation = (
  estabelecimentoId: string,
  empresaId: string | null
) => {
  const [result, setResult] = useState<PedagioResult>({
    ida: 0,
    volta: 0,
    total: 0,
    distanciaIdaKm: 0,
    distanciaVoltaKm: 0,
    distanciaTotalKm: 0,
    tempoIdaMin: 0,
    tempoVoltaMin: 0,
    tempoTotalMin: 0,
    loading: false,
    error: null,
    origemCep: null,
    destinoCep: null,
    origemEndereco: null,
    destinoEndereco: null,
    origemCoords: null,
    destinoCoords: null,
    rawResponse: null,
    calculated: false,
    eixosAplicados: null
  });

  const calculate = useCallback(async (eixos?: number | null, combustivel?: string | null, tag?: boolean | null) => {
    if (!empresaId || !estabelecimentoId) {
      setResult(prev => ({ 
        ...prev, 
        ida: 0, volta: 0, total: 0, 
        distanciaIdaKm: 0, distanciaVoltaKm: 0, distanciaTotalKm: 0,
        tempoIdaMin: 0, tempoVoltaMin: 0, tempoTotalMin: 0,
        origemCep: null, destinoCep: null,
        origemEndereco: null, destinoEndereco: null,
        origemCoords: null, destinoCoords: null,
        rawResponse: null,
        calculated: false,
        eixosAplicados: null,
        error: 'Selecione uma empresa'
      }));
      return;
    }

    setResult(prev => ({ ...prev, loading: true, error: null }));

    try {
      // 1. Get current authenticated user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setResult(prev => ({ 
          ...prev, 
          loading: false, 
          error: 'Usuário não autenticado',
          calculated: true
        }));
        return;
      }

      // 2. Get user's unit (unidade) from usuarios table
      const { data: usuario, error: usuarioError } = await supabase
        .from('usuarios')
        .select('unidade_id')
        .eq('auth_user_id', user.id)
        .maybeSingle();

      if (usuarioError || !usuario?.unidade_id) {
        setResult(prev => ({ 
          ...prev, 
          loading: false, 
          error: 'Usuário sem unidade cadastrada',
          calculated: true
        }));
        return;
      }

      // 3. Get unit's full address (origin)
      const { data: unidade, error: unidadeError } = await supabase
        .from('unidades')
        .select('cep, logradouro, numero, bairro, cidade, uf')
        .eq('id', usuario.unidade_id)
        .maybeSingle();

      if (unidadeError || !unidade?.cep) {
        setResult(prev => ({ 
          ...prev, 
          loading: false, 
          error: 'Unidade sem CEP cadastrado',
          calculated: true
        }));
        return;
      }

      const origemCep = unidade.cep.replace(/\D/g, '');
      const origemEndereco = [
        unidade.logradouro,
        unidade.numero,
        unidade.bairro,
        unidade.cidade,
        unidade.uf
      ].filter(Boolean).join(', ');

      // 4. Get empresa's full address (destination)
      const { data: empresa, error: empresaError } = await supabase
        .from('empresas')
        .select('cep, endereco, bairro, cidade, estado')
        .eq('id', empresaId)
        .maybeSingle();

      if (empresaError || !empresa?.cep) {
        setResult(prev => ({ 
          ...prev, 
          loading: false, 
          error: 'Cliente sem CEP cadastrado',
          origemCep,
          origemEndereco,
          calculated: true
        }));
        return;
      }

      const destinoCep = empresa.cep.replace(/\D/g, '');
      const destinoEndereco = [
        empresa.endereco,
        empresa.bairro,
        empresa.cidade,
        empresa.estado
      ].filter(Boolean).join(', ');

      // 5. Get toll API configuration
      const { data: pedagioConfig, error: configError } = await supabase
        .from('pedagio_api_config')
        .select('*')
        .eq('estabelecimento_id', estabelecimentoId)
        .eq('ativo', true)
        .maybeSingle();

      // Sem provedor ativo: usa o valor fixo definido em API de Pedágio, quando houver
      let valorFixo: number | null = null;
      if (configError || !pedagioConfig) {
        const { data: fixo } = await (supabase as any).rpc('pedagio_valor_fixo_vigente', { p_estabelecimento_id: estabelecimentoId });
        const lido = fixo === null || fixo === undefined ? NaN : Number(fixo);
        valorFixo = Number.isFinite(lido) && lido >= 0 ? lido : null;
      }
      const consulta = pedagioConfig
        ? { provider: pedagioConfig.provider, api_key: pedagioConfig.api_key, configuracoes: pedagioConfig.configuracoes }
        : valorFixo !== null ? { provider: 'valor_fixo', api_key: '', configuracoes: { valor: valorFixo } } : null;

      if (!consulta) {
        setResult(prev => ({ 
          ...prev, 
          loading: false, 
          error: 'API de pedágio não configurada',
          origemCep,
          destinoCep,
          origemEndereco,
          destinoEndereco,
          calculated: true
        }));
        return;
      }

      const chaveConsulta = chaveConsultaPedagio({
        estabelecimentoId,
        provider: consulta.provider,
        configuracoes: consulta.configuracoes,
        origemCep, destinoCep, origemEndereco, destinoEndereco,
        eixos, combustivel, tag,
      });
      const consultaAnterior = cachePedagio.ler(chaveConsulta);
      if (consultaAnterior) {
        setResult(consultaAnterior);
        return;
      }

      // 6. Call Edge Function to calculate toll with full addresses
      const { data: tollData, error: tollError } = await supabase.functions.invoke('calcular-pedagio', {
        body: {
          provider: consulta.provider,
          api_key: consulta.api_key,
          configuracoes: consulta.configuracoes,
          estabelecimento_id: estabelecimentoId,
          origem_cep: origemCep,
          destino_cep: destinoCep,
          origem_endereco: origemEndereco,
          destino_endereco: destinoEndereco,
          eixos: typeof eixos === 'number' ? eixos : null,
          combustivel: combustivel || null,
          tag: tag === true
        }
      });

      if (tollError) {
        let mensagem = 'Erro ao calcular pedágio';
        if (tollError instanceof FunctionsHttpError) {
          const details = await tollError.context.json().catch(() => null);
          if (details?.error) mensagem = details.error;
        }
        setResult(prev => ({ 
          ...prev, 
          loading: false, 
          error: mensagem,
          origemCep,
          destinoCep,
          origemEndereco,
          destinoEndereco,
          calculated: true
        }));
        return;
      }

      if (tollData?.error) {
        setResult({
          ida: 0,
          volta: 0,
          total: 0,
          distanciaIdaKm: 0,
          distanciaVoltaKm: 0,
          distanciaTotalKm: 0,
          tempoIdaMin: 0,
          tempoVoltaMin: 0,
          tempoTotalMin: 0,
          loading: false,
          error: tollData.error,
          origemCep,
          destinoCep,
          origemEndereco,
          destinoEndereco,
          origemCoords: tollData?.origem_coords || null,
          destinoCoords: tollData?.destino_coords || null,
          rawResponse: null,
          calculated: true,
          eixosAplicados: null
        });
        return;
      }

      const resultadoConsulta: PedagioResult = {
        ida: tollData?.ida || 0,
        volta: tollData?.volta || 0,
        total: tollData?.total || 0,
        distanciaIdaKm: tollData?.distanciaIdaKm || 0,
        distanciaVoltaKm: tollData?.distanciaVoltaKm || 0,
        distanciaTotalKm: tollData?.distanciaTotalKm || 0,
        tempoIdaMin: tollData?.tempoIdaMin || 0,
        tempoVoltaMin: tollData?.tempoVoltaMin || 0,
        tempoTotalMin: tollData?.tempoTotalMin || 0,
        loading: false,
        error: null,
        origemCep,
        destinoCep,
        origemEndereco,
        destinoEndereco,
        origemCoords: tollData?.origem_coords || null,
        destinoCoords: tollData?.destino_coords || null,
        rawResponse: tollData,
        calculated: true,
        eixosAplicados: typeof tollData?.eixos_aplicados === 'number' ? tollData.eixos_aplicados : null,
        valorFixo: tollData?.valor_fixo === true
      };
      cachePedagio.guardar(chaveConsulta, resultadoConsulta);
      setResult(resultadoConsulta);

    } catch (error: any) {
      console.error('Erro ao calcular pedágio:', error);
      setResult(prev => ({ 
        ...prev, 
        loading: false, 
        error: 'Erro ao calcular pedágio',
        calculated: true
      }));
    }
  }, [estabelecimentoId, empresaId]);

  const reset = useCallback(() => {
    setResult({
      ida: 0,
      volta: 0,
      total: 0,
      distanciaIdaKm: 0,
      distanciaVoltaKm: 0,
      distanciaTotalKm: 0,
      tempoIdaMin: 0,
      tempoVoltaMin: 0,
      tempoTotalMin: 0,
      loading: false,
      error: null,
      origemCep: null,
      destinoCep: null,
      origemEndereco: null,
      destinoEndereco: null,
      origemCoords: null,
      destinoCoords: null,
      rawResponse: null,
      calculated: false,
    eixosAplicados: null
    });
  }, []);

  return { ...result, calculate, reset };
};

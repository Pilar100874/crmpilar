import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { lerRotaGoogle, montarRotaGoogle } from './googleRoutes.ts';
import { lerPracasTollGuru, mensagemErroTollGuru, type PracaPedagio } from './tollguru.ts';
import { lerRotaSimplesApi, mensagemErroSimplesApi, montarConsultaSimplesApi, veiculoSimplesApi } from './simplesapi.ts';

const cacheGoogle = new Map<string, { expires: number; result: ReturnType<typeof lerRotaGoogle> }>();
// Mesma rota e mesmo veículo em até 5 minutos não paga outra consulta na SimplesAPI.
const cacheSimples = new Map<string, { expires: number; result: ReturnType<typeof lerRotaSimplesApi> }>();

interface TollRequest {
  provider: string;
  api_key: string;
  configuracoes: any;
  origem_cep: string;
  destino_cep: string;
  origem_endereco?: string;
  destino_endereco?: string;
  estabelecimento_id?: string;
  /** Eixos do veículo que leva a carga; substitui o tipo padrão da configuração. */
  eixos?: number | null;
  /** Combustível cadastrado no veículo que leva a carga; no Google substitui o da configuração. */
  combustivel?: string | null;
  /** Veículo da carga com TAG de pedágio (cadastro do veículo). */
  tag?: boolean | null;
}

// Combustível do cadastro do veículo → tipo de emissão aceito pelo Google Routes.
const EMISSAO_POR_COMBUSTIVEL: Record<string, string> = {
  diesel: 'DIESEL', gasolina: 'GASOLINE', etanol: 'GASOLINE', flex: 'GASOLINE', gnv: 'GASOLINE', eletrico: 'ELECTRIC', hibrido: 'HYBRID',
};

interface Coords {
  lat: number;
  lng: number;
}

const cacheGeocode = new Map<string, Coords>();

async function fetchWithRetry(url: string, options?: RequestInit, retries = 3): Promise<Response> {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) console.error(`Consulta recusada [${response.status}]: ${new URL(url).hostname}`);
      return response;
    } catch (error) {
      console.log(`Tentativa ${i + 1} falhou para ${url}:`, error);
      if (i === retries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
    }
  }
  throw new Error('Max retries reached');
}

async function getCoordsFromAddress(endereco: string, cep: string): Promise<Coords | null> {
  try {
    console.log(`Buscando coordenadas para endereço: ${endereco} / CEP: ${cep}`);
    
    const cleanCep = cep.replace(/\D/g, '');

    // Strategy 0: Google Geocoding (conexão Google Maps) — o serviço gratuito abaixo recusa com frequência chamadas de servidor.
    const gatewayKey = Deno.env.get('LOVABLE_API_KEY');
    const mapsKey = Deno.env.get('GOOGLE_MAPS_API_KEY');
    if (gatewayKey && mapsKey) {
      try {
        const consulta = `${endereco ? `${endereco}, ` : ''}CEP ${cleanCep}, Brasil`;
        const cacheKey = consulta.toLowerCase();
        const emCache = cacheGeocode.get(cacheKey);
        if (emCache) return emCache;
        const resposta = await fetch(`https://connector-gateway.lovable.dev/google_maps/maps/api/geocode/json?region=br&language=pt-BR&address=${encodeURIComponent(consulta)}`, {
          headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': mapsKey }, signal: AbortSignal.timeout(15000),
        });
        if (resposta.ok) {
          const dados = await resposta.json();
          const local = dados?.results?.[0]?.geometry?.location;
          if (dados?.status === 'OK' && typeof local?.lat === 'number' && typeof local?.lng === 'number') {
            const coords = { lat: local.lat, lng: local.lng };
            if (cacheGeocode.size >= 500) cacheGeocode.clear();
            cacheGeocode.set(cacheKey, coords);
            return coords;
          }
          console.error(`Google Geocoding sem resultado: ${dados?.status} ${dados?.error_message || ''}`);
        } else {
          console.error(`Google Geocoding [${resposta.status}]: ${await resposta.text()}`);
        }
      } catch (erroGoogle) {
        console.error('Google Geocoding falhou:', erroGoogle);
      }
    }
    
    // Strategy 1: Try with full address first (more precise)
    if (endereco && endereco.length > 5) {
      const searchAddress = `${endereco}, Brasil`;
      console.log('Estratégia 1 - Buscando por endereço completo:', searchAddress);
      
      const nominatimResponse = await fetchWithRetry(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchAddress)}&limit=1&countrycodes=br`,
        {
          headers: {
            'User-Agent': 'OrcamentoApp/1.0'
          }
        }
      );
      
      if (nominatimResponse.ok) {
        const nominatimData = await nominatimResponse.json();
        if (nominatimData.length > 0) {
          console.log('Coordenadas encontradas por endereço completo:', nominatimData[0]);
          return {
            lat: parseFloat(nominatimData[0].lat),
            lng: parseFloat(nominatimData[0].lon)
          };
        }
      }
      
      // Strategy 2: Try with simplified address (city + state only)
      const addressParts = endereco.split(',').map(p => p.trim());
      if (addressParts.length >= 2) {
        // Try to get city and state from the end
        const lastParts = addressParts.slice(-2);
        const simplifiedAddress = `${lastParts.join(', ')}, Brasil`;
        console.log('Estratégia 2 - Buscando por cidade/estado:', simplifiedAddress);
        
        const simplifiedResponse = await fetchWithRetry(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(simplifiedAddress)}&limit=1&countrycodes=br`,
          {
            headers: {
              'User-Agent': 'OrcamentoApp/1.0'
            }
          }
        );
        
        if (simplifiedResponse.ok) {
          const simplifiedData = await simplifiedResponse.json();
          if (simplifiedData.length > 0) {
            console.log('Coordenadas encontradas por cidade/estado:', simplifiedData[0]);
            return {
              lat: parseFloat(simplifiedData[0].lat),
              lng: parseFloat(simplifiedData[0].lon)
            };
          }
        }
      }
    }

    // Strategy 3: Fallback to ViaCEP + Nominatim
    console.log('Estratégia 3 - Usando ViaCEP para CEP:', cleanCep);
    try {
      const viaCepResponse = await fetchWithRetry(`https://viacep.com.br/ws/${cleanCep}/json/`);
      if (viaCepResponse.ok) {
        const viaCepData = await viaCepResponse.json();
        if (!viaCepData.erro) {
          console.log('ViaCEP data:', viaCepData);

          // Try with city only from ViaCEP
          const searchAddress = `${viaCepData.localidade}, ${viaCepData.uf}, Brasil`;
          console.log('Buscando coordenadas para cidade:', searchAddress);
          
          const nominatimResponse = await fetchWithRetry(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchAddress)}&limit=1&countrycodes=br`,
            {
              headers: {
                'User-Agent': 'OrcamentoApp/1.0'
              }
            }
          );
          
          if (nominatimResponse.ok) {
            const nominatimData = await nominatimResponse.json();
            if (nominatimData.length > 0) {
              console.log('Coordenadas encontradas via ViaCEP:', nominatimData[0]);
              return {
                lat: parseFloat(nominatimData[0].lat),
                lng: parseFloat(nominatimData[0].lon)
              };
            }
          }
        }
      }
    } catch (viaCepError) {
      console.log('ViaCEP falhou, tentando busca direta pelo CEP');
    }

    // Strategy 4: Try direct CEP search in Nominatim
    console.log('Estratégia 4 - Buscando pelo CEP diretamente:', cleanCep);
    const cepResponse = await fetchWithRetry(
      `https://nominatim.openstreetmap.org/search?format=json&postalcode=${cleanCep}&country=Brazil&limit=1`,
      {
        headers: {
          'User-Agent': 'OrcamentoApp/1.0'
        }
      }
    );
    
    if (cepResponse.ok) {
      const cepData = await cepResponse.json();
      if (cepData.length > 0) {
        console.log('Coordenadas encontradas pelo CEP:', cepData[0]);
        return {
          lat: parseFloat(cepData[0].lat),
          lng: parseFloat(cepData[0].lon)
        };
      }
    }

    console.error('Todas as estratégias falharam para encontrar coordenadas');
    return null;
  } catch (error) {
    console.error('Erro ao obter coordenadas:', error);
    return null;
  }
}

interface TollGuruResult {
  ida: number;
  volta: number;
  distanciaIdaKm: number;
  distanciaVoltaKm: number;
  tempoIdaMin: number;
  tempoVoltaMin: number;
  error: string | null;
  pracas?: PracaPedagio[];
}

async function calculateTollGuru(
  apiKey: string,
  configuracoes: any,
  origemCoords: Coords,
  destinoCoords: Coords
): Promise<TollGuruResult> {
  try {
    console.log('TollGuru: Calculando ida...');
    
    const requestBody = {
      from: { lat: origemCoords.lat, lng: origemCoords.lng },
      to: { lat: destinoCoords.lat, lng: destinoCoords.lng },
      vehicle: {
        type: configuracoes?.vehicle_type || '2AxlesTruck'
      }
    };
    
    console.log('Request body:', JSON.stringify(requestBody));
    
    // Use origin-destination-waypoints endpoint (correct TollGuru endpoint)
    const idaResponse = await fetch('https://apis.tollguru.com/toll/v2/origin-destination-waypoints', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey
      },
      body: JSON.stringify(requestBody)
    });

    if (!idaResponse.ok) {
      const errorData = await idaResponse.json().catch(() => ({}));
      console.error('TollGuru ida error:', JSON.stringify(errorData));
      return { 
        ida: 0, volta: 0, 
        distanciaIdaKm: 0, distanciaVoltaKm: 0,
        tempoIdaMin: 0, tempoVoltaMin: 0,
        error: mensagemErroTollGuru(idaResponse.status, errorData) 
      };
    }

    const idaData = await idaResponse.json();
    console.log('TollGuru ida response:', JSON.stringify(idaData, null, 2));
    
    // Extract toll, distance and duration from response
    const idaRoute = idaData?.routes?.[0] || idaData?.summary?.route || idaData;
    const idaToll = idaRoute?.costs?.tag || idaRoute?.costs?.cash || idaRoute?.costs?.minimumTollCost || 0;
    const idaDistanceMeters = idaRoute?.distance?.value || idaRoute?.summary?.distance?.value || idaRoute?.distance || 0;
    const idaDurationSeconds = idaRoute?.duration?.value || idaRoute?.summary?.duration?.value || idaRoute?.duration || 0;
    
    const pracas: PracaPedagio[] = lerPracasTollGuru(idaRoute, 'ida');
    const distanciaIdaKm = idaDistanceMeters / 1000;
    const tempoIdaMin = idaDurationSeconds / 60;

    console.log('TollGuru ida parsed:', { idaToll, distanciaIdaKm, tempoIdaMin });

    // Calculate return trip
    console.log('TollGuru: Calculando volta...');
    const voltaRequestBody = {
      from: { lat: destinoCoords.lat, lng: destinoCoords.lng },
      to: { lat: origemCoords.lat, lng: origemCoords.lng },
      vehicle: {
        type: configuracoes?.vehicle_type || '2AxlesTruck'
      }
    };
    
    const voltaResponse = await fetch('https://apis.tollguru.com/toll/v2/origin-destination-waypoints', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey
      },
      body: JSON.stringify(voltaRequestBody)
    });

    let voltaToll = idaToll;
    let distanciaVoltaKm = distanciaIdaKm;
    let tempoVoltaMin = tempoIdaMin;

    if (voltaResponse.ok) {
      const voltaData = await voltaResponse.json();
      console.log('TollGuru volta response:', JSON.stringify(voltaData, null, 2));
      
      const voltaRoute = voltaData?.routes?.[0] || voltaData?.summary?.route || voltaData;
      voltaToll = voltaRoute?.costs?.tag || voltaRoute?.costs?.cash || voltaRoute?.costs?.minimumTollCost || idaToll;
      const voltaDistanceMeters = voltaRoute?.distance?.value || voltaRoute?.summary?.distance?.value || voltaRoute?.distance || idaDistanceMeters;
      const voltaDurationSeconds = voltaRoute?.duration?.value || voltaRoute?.summary?.duration?.value || voltaRoute?.duration || idaDurationSeconds;
      
      pracas.push(...lerPracasTollGuru(voltaRoute, 'volta'));
      distanciaVoltaKm = voltaDistanceMeters / 1000;
      tempoVoltaMin = voltaDurationSeconds / 60;
      
      console.log('TollGuru volta parsed:', { voltaToll, distanciaVoltaKm, tempoVoltaMin });
    } else {
      console.error('TollGuru volta error, usando valores da ida');
    }

    return { 
      ida: idaToll, 
      volta: voltaToll, 
      distanciaIdaKm,
      distanciaVoltaKm,
      tempoIdaMin,
      tempoVoltaMin,
      pracas,
      error: null 
    };
  } catch (error: any) {
    console.error('Erro TollGuru:', error);
    return { 
      ida: 0, volta: 0, 
      distanciaIdaKm: 0, distanciaVoltaKm: 0,
      tempoIdaMin: 0, tempoVoltaMin: 0,
      error: error.message 
    };
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authorization = req.headers.get('Authorization');
    if (!authorization) return new Response(JSON.stringify({ error: 'Faça login para calcular o pedágio' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const client = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_ANON_KEY') || '', { global: { headers: { Authorization: authorization } } });
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) return new Response(JSON.stringify({ error: 'Sessão inválida; faça login novamente' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const { provider, api_key, configuracoes, origem_cep, destino_cep, origem_endereco, destino_endereco, estabelecimento_id, eixos, combustivel, tag: tagVeiculo }: TollRequest = await req.json();
    if (eixos != null && (!Number.isInteger(eixos) || eixos < 2 || eixos > 20)) {
      return new Response(JSON.stringify({ error: 'Número de eixos inválido' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    if (!['tollguru', 'google_routes', 'simplesapi'].includes(provider) || typeof origem_cep !== 'string' || typeof destino_cep !== 'string' || origem_cep.replace(/\D/g, '').length !== 8 || destino_cep.replace(/\D/g, '').length !== 8 || [origem_endereco, destino_endereco].some(a => a !== undefined && (typeof a !== 'string' || a.length > 500))) {
      return new Response(JSON.stringify({ error: 'Informe um provedor válido e CEPs de origem e destino com 8 dígitos' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // O combustível vem do cadastro da empresa, que aceita tipos novos; só o formato é conferido aqui.
    if (combustivel != null && (typeof combustivel !== 'string' || !/^[a-z0-9_]{1,60}$/.test(combustivel))) {
      return new Response(JSON.stringify({ error: 'Tipo de combustível inválido' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (provider === 'google_routes') {
      const { data: usuario } = await client.from('usuarios').select('id,estabelecimento_id').eq('auth_user_id', auth.user.id).maybeSingle();
      if (!usuario || (estabelecimento_id && estabelecimento_id !== usuario.estabelecimento_id)) return new Response(JSON.stringify({ error: 'Usuário sem acesso à empresa informada' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: config, error: configError } = await client.from('pedagio_api_config').select('configuracoes').eq('estabelecimento_id', usuario.estabelecimento_id).eq('provider', 'google_routes').eq('ativo', true).maybeSingle();
      if (configError || !config) return new Response(JSON.stringify({ error: 'Ative Google Routes na API de Pedágio desta empresa' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const gatewayKey = Deno.env.get('LOVABLE_API_KEY');
      const mapsKey = Deno.env.get('GOOGLE_MAPS_API_KEY');
      if (!gatewayKey || !mapsKey) return new Response(JSON.stringify({ error: 'Conecte Google Maps nas conexões do projeto' }), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      // O combustível vem sempre do cadastro do veículo escolhido pela análise de carga; sem veículo, diesel (padrão da frota).
      const emission = (combustivel && EMISSAO_POR_COMBUSTIVEL[combustivel]) || 'DIESEL'; // combustível criado pelo usuário: diesel, o padrão da frota
      const origem = `${origem_endereco || ''}, CEP ${origem_cep}, Brasil`;
      const destino = `${destino_endereco || ''}, CEP ${destino_cep}, Brasil`;
      const routes = [];
      // Duas consultas limitadas por cálculo: ida e volta, sem repetir em falhas.
      for (const [from, to] of [[origem, destino], [destino, origem]]) {
        const cacheKey = JSON.stringify([usuario.estabelecimento_id, from, to, emission]);
        const cached = cacheGoogle.get(cacheKey);
        if (cached && cached.expires > Date.now()) { routes.push(cached.result); continue; }
        const response = await fetch('https://connector-gateway.lovable.dev/google_maps/routes/directions/v2:computeRoutes', {
          method: 'POST', headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': mapsKey, 'Content-Type': 'application/json', 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.travelAdvisory.tollInfo' },
          body: JSON.stringify(montarRotaGoogle(from, to, emission)), signal: AbortSignal.timeout(25000),
        });
        if (!response.ok) {
          const details = await response.text();
          console.error(`Google Routes [${response.status}]: ${details}`);
          let message = 'Google Routes recusou o cálculo';
          if (response.status === 403) {
            const reason = (() => { try { return JSON.parse(details)?.error?.details?.find((d: { reason?: string }) => d.reason)?.reason; } catch { return null; } })();
            message = reason === 'API_KEY_HTTP_REFERRER_BLOCKED' ? 'A chave de servidor do Google está restrita por site; use restrição por IP ou Nenhuma na chave de servidor, mantendo a chave do navegador restrita' : reason === 'API_KEY_SERVICE_BLOCKED' ? 'Habilite Routes API e inclua essa API nas permissões da chave de servidor no Google Cloud' : 'Google recusou o acesso (403); verifique as permissões e restrições da chave de servidor';
          }
          return new Response(JSON.stringify({ error: message, status: response.status, details }), { status: response.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        try {
          const parsedRoute = lerRotaGoogle(await response.json());
          if (cacheGoogle.size >= 200) cacheGoogle.clear();
          cacheGoogle.set(cacheKey, { expires: Date.now() + 300000, result: parsedRoute });
          routes.push(parsedRoute);
        } catch (error) {
          return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Resposta inválida do Google Routes' }), { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
      }
      const [ida, volta] = routes;
      if (!ida || !volta) throw new Error('Não foi possível calcular ida e volta');
      return new Response(JSON.stringify({ eixos_aplicados: null, ida: ida.pedagio, volta: volta.pedagio, total: ida.pedagio + volta.pedagio, distanciaIdaKm: ida.distanciaKm, distanciaVoltaKm: volta.distanciaKm, distanciaTotalKm: ida.distanciaKm + volta.distanciaKm, tempoIdaMin: ida.tempoMin, tempoVoltaMin: volta.tempoMin, tempoTotalMin: ida.tempoMin + volta.tempoMin, origem_coords: null, destino_coords: null, origem_endereco, destino_endereco, provider, estimativa: true, error: null }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (provider === 'simplesapi') {
      const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: usuario } = await client.from('usuarios').select('id,estabelecimento_id').eq('auth_user_id', auth.user.id).maybeSingle();
      if (!usuario || (estabelecimento_id && estabelecimento_id !== usuario.estabelecimento_id)) return json({ error: 'Usuário sem acesso à empresa informada' }, 403);
      // A chave vem sempre do cadastro salvo da empresa, nunca do que a tela enviou.
      const { data: config, error: configError } = await client.from('pedagio_api_config').select('api_key').eq('estabelecimento_id', usuario.estabelecimento_id).eq('provider', 'simplesapi').eq('ativo', true).maybeSingle();
      if (configError || !config) return json({ error: 'Ative a SimplesAPI na API de Pedágio desta empresa' }, 400);
      const chave = String(config.api_key || '').trim();
      if (!chave) return json({ error: 'Informe a chave da SimplesAPI em API de Pedágio' }, 400);
      const origemCoords = await getCoordsFromAddress(origem_endereco || '', origem_cep);
      if (!origemCoords) return json({ error: 'Não foi possível localizar o endereço de origem no mapa; confira o endereço da unidade' }, 400);
      const destinoCoords = await getCoordsFromAddress(destino_endereco || '', destino_cep);
      if (!destinoCoords) return json({ error: 'Não foi possível localizar o endereço do cliente no mapa; confira o cadastro' }, 400);
      const veiculo = veiculoSimplesApi(eixos);
      const tag = tagVeiculo === true;
      const rotas: ReturnType<typeof lerRotaSimplesApi>[] = [];
      // Duas consultas por cálculo (ida e volta), sem repetir em falhas: cada rota completa é cobrada.
      for (const [de, para, sentido] of [[origemCoords, destinoCoords, 'ida'], [destinoCoords, origemCoords, 'volta']] as const) {
        const cacheKey = JSON.stringify([usuario.estabelecimento_id, de, para, veiculo, tag]);
        const emCache = cacheSimples.get(cacheKey);
        if (emCache && emCache.expires > Date.now()) { rotas.push(emCache.result); continue; }
        const resposta = await fetch('https://api.simplesapi.com.br/v1/toll/route', {
          method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(montarConsultaSimplesApi(de, para, veiculo, tag)), signal: AbortSignal.timeout(40000),
        });
        if (!resposta.ok) {
          const corpo = await resposta.json().catch(() => null);
          console.error(`SimplesAPI [${resposta.status}] ${sentido}: ${corpo?.code || ''} ${corpo?.message || ''}`);
          return json({ error: mensagemErroSimplesApi(resposta.status, corpo) }, resposta.status === 401 ? 400 : resposta.status);
        }
        try {
          const rota = lerRotaSimplesApi(await resposta.json(), sentido);
          if (cacheSimples.size >= 200) cacheSimples.clear();
          cacheSimples.set(cacheKey, { expires: Date.now() + 300000, result: rota });
          rotas.push(rota);
        } catch (erro) {
          return json({ error: erro instanceof Error ? erro.message : 'Resposta inválida da SimplesAPI' }, 422);
        }
      }
      const [ida, volta] = rotas;
      return json({
        eixos_aplicados: veiculo.axles,
        ida: ida.pedagio, volta: volta.pedagio, total: ida.pedagio + volta.pedagio,
        distanciaIdaKm: ida.distanciaKm, distanciaVoltaKm: volta.distanciaKm, distanciaTotalKm: ida.distanciaKm + volta.distanciaKm,
        tempoIdaMin: ida.tempoMin, tempoVoltaMin: volta.tempoMin, tempoTotalMin: ida.tempoMin + volta.tempoMin,
        pracas: [...ida.pracas, ...volta.pracas],
        origem_coords: origemCoords, destino_coords: destinoCoords, origem_endereco, destino_endereco, provider, error: null,
      });
    }

    console.log('Calculating toll:', { provider, origem_cep, destino_cep, origem_endereco, destino_endereco });

    if (!api_key) {
      return new Response(
        JSON.stringify({ error: 'API Key do TollGuru não configurada' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!origem_cep || !destino_cep) {
      return new Response(
        JSON.stringify({ error: 'CEPs de origem e destino são obrigatórios' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get coordinates using full address when available
    const origemCoords = await getCoordsFromAddress(origem_endereco || '', origem_cep);
    const destinoCoords = await getCoordsFromAddress(destino_endereco || '', destino_cep);

    if (!origemCoords) {
      return new Response(
        JSON.stringify({ error: 'Não foi possível obter coordenadas do endereço de origem' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!destinoCoords) {
      return new Response(
        JSON.stringify({ error: 'Não foi possível obter coordenadas do endereço de destino' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Coords:', { origemCoords, destinoCoords });

    if (provider !== 'tollguru') {
      return new Response(
        JSON.stringify({ error: 'Apenas o provedor TollGuru é suportado' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Com eixos informados pela análise de carga, consulta como caminhão desse porte (TollGuru aceita de 2 a 9).
    const eixosAplicados = eixos != null ? Math.min(9, eixos) : null;
    const configPedagio = eixosAplicados != null ? { ...(configuracoes ?? {}), vehicle_type: `${eixosAplicados}AxlesTruck` } : configuracoes;
    const result = await calculateTollGuru(api_key, configPedagio, origemCoords, destinoCoords);
    return new Response(
      JSON.stringify({
        ida: result.ida,
        volta: result.volta,
        total: result.ida + result.volta,
        distanciaIdaKm: result.distanciaIdaKm,
        distanciaVoltaKm: result.distanciaVoltaKm,
        distanciaTotalKm: result.distanciaIdaKm + result.distanciaVoltaKm,
        tempoIdaMin: result.tempoIdaMin,
        tempoVoltaMin: result.tempoVoltaMin,
        tempoTotalMin: result.tempoIdaMin + result.tempoVoltaMin,
        error: result.error,
        eixos_aplicados: eixosAplicados,
        pracas: result.pracas ?? [],
        origem_coords: origemCoords,
        destino_coords: destinoCoords,
        origem_endereco: origem_endereco,
        destino_endereco: destino_endereco
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error: any) {
    console.error('Error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Erro interno' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

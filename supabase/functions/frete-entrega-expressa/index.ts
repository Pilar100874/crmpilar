import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface Ponto {
  endereco: string;
  cep?: string;
  lat?: number;
  lng?: number;
  nome?: string;
  telefone?: string;
}

/** Um tipo de volume do pedido: peso em kg, medidas em cm, valor em reais por volume. */
interface Volume { pesoKg: number; alturaCm: number; larguraCm: number; comprimentoCm: number; quantidade: number; valor: number }

interface Cotacao {
  provider: string;
  nome: string;
  servico?: string | null;
  valor: number | null;
  moeda: string;
  prazo_minutos: number | null;
  prazo_dias?: number | null;
  cotacao_id: string | null;
  erro?: string;
  bruto?: unknown;
}

const PontoSchema = z.object({
  endereco: z.string().trim().max(400).default(""),
  cep: z.string().trim().max(12).optional(),
  lat: z.number().optional(), lng: z.number().optional(),
  nome: z.string().max(120).optional(), telefone: z.string().max(30).optional(),
});
const BodySchema = z.object({
  estabelecimento_id: z.string().uuid().optional(),
  coleta: PontoSchema,
  entrega: PontoSchema,
  provider: z.string().max(40).optional(),
  volumes: z.array(z.object({
    pesoKg: z.number().positive().max(100000), alturaCm: z.number().positive().max(2000), larguraCm: z.number().positive().max(2000),
    comprimentoCm: z.number().positive().max(3000), quantidade: z.number().int().positive().max(100000), valor: z.number().min(0).max(100000000),
  })).max(200).optional(),
});

async function geocode(p: Ponto): Promise<Ponto> {
  if (p.lat != null && p.lng != null) return p;
  // Google Geocoding (conexão Google Maps) primeiro: o serviço gratuito abaixo recusa com frequência chamadas de servidor.
  const gatewayKey = Deno.env.get("LOVABLE_API_KEY");
  const mapsKey = Deno.env.get("GOOGLE_MAPS_API_KEY");
  if (gatewayKey && mapsKey && p.endereco) {
    try {
      const r = await fetch(`https://connector-gateway.lovable.dev/google_maps/maps/api/geocode/json?region=br&language=pt-BR&address=${encodeURIComponent(p.endereco)}`, {
        headers: { Authorization: `Bearer ${gatewayKey}`, "X-Connection-Api-Key": mapsKey }, signal: AbortSignal.timeout(15000),
      });
      if (r.ok) {
        const j = await r.json();
        const local = j?.results?.[0]?.geometry?.location;
        if (j?.status === "OK" && typeof local?.lat === "number" && typeof local?.lng === "number") return { ...p, lat: local.lat, lng: local.lng };
        console.error(`Google Geocoding sem resultado: ${j?.status} ${j?.error_message || ""}`);
      } else {
        console.error(`Google Geocoding [${r.status}]: ${await r.text()}`);
      }
    } catch (e) {
      console.error("Google Geocoding falhou", e);
    }
  }
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(p.endereco)}`;
    const r = await fetch(url, { headers: { "User-Agent": "crm-pilar/1.0" } });
    const j = await r.json();
    if (Array.isArray(j) && j[0]) return { ...p, lat: Number(j[0].lat), lng: Number(j[0].lon) };
  } catch (e) {
    console.error("geocode falhou", e);
  }
  return p;
}

/* ---------------- Uber Direct ---------------- */
async function cotarUber(cfg: any, coleta: Ponto, entrega: Ponto): Promise<Cotacao> {
  const extra = (cfg.configuracao_extra || {}) as Record<string, string>;
  const clientId = extra.client_id;
  const clientSecret = cfg.api_key;
  const customerId = extra.customer_id;
  const base = (cfg.api_url || "https://api.uber.com").replace(/\/+$/, "");
  const out: Cotacao = {
    provider: "uber_direct",
    nome: cfg.nome_display || "Uber Direct",
    valor: null,
    moeda: "BRL",
    prazo_minutos: null,
    cotacao_id: null,
  };
  if (!clientId || !clientSecret || !customerId) {
    return { ...out, erro: "Informe Client ID, Client Secret (API Key) e Customer ID do Uber Direct." };
  }

  let token = cfg.token as string | null;
  if (!token) {
    const tokenRes = await fetch("https://auth.uber.com/oauth/v2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
        scope: "eats.deliveries",
      }),
    });
    const tokenBody = await tokenRes.text();
    if (!tokenRes.ok) {
      console.error(`Uber token [${tokenRes.status}]: ${tokenBody}`);
      return { ...out, erro: `Falha na autenticação Uber (${tokenRes.status}): ${tokenBody}` };
    }
    token = JSON.parse(tokenBody).access_token;
  }

  const payload: Record<string, unknown> = {
    pickup_address: coleta.endereco,
    dropoff_address: entrega.endereco,
  };
  if (coleta.lat != null) { payload.pickup_latitude = coleta.lat; payload.pickup_longitude = coleta.lng; }
  if (entrega.lat != null) { payload.dropoff_latitude = entrega.lat; payload.dropoff_longitude = entrega.lng; }
  if (coleta.telefone) payload.pickup_phone_number = coleta.telefone;
  if (entrega.telefone) payload.dropoff_phone_number = entrega.telefone;

  const res = await fetch(`${base}/v1/customers/${customerId}/delivery_quotes`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const raw = await res.text();
  if (!res.ok) {
    console.error(`Uber quote [${res.status}]: ${raw}`);
    return { ...out, erro: `Uber Direct (${res.status}): ${raw}` };
  }
  const j = JSON.parse(raw);
  const dropoffEta = j.dropoff_eta ?? j.duration ?? null;
  return {
    ...out,
    valor: typeof j.fee === "number" ? j.fee / 100 : null,
    moeda: j.currency || j.currency_code || "BRL",
    prazo_minutos: typeof dropoffEta === "number" ? dropoffEta : null,
    cotacao_id: j.id || null,
    bruto: j,
  };
}

/* ---------------- Lalamove ---------------- */
async function hmacSha256(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function cotarLalamove(cfg: any, coleta: Ponto, entrega: Ponto): Promise<Cotacao> {
  const extra = (cfg.configuracao_extra || {}) as Record<string, string>;
  const apiKey = cfg.api_key;
  const apiSecret = cfg.token;
  const market = extra.market || "BR";
  const servico = extra.service_type || "MOTORCYCLE";
  const base = (cfg.api_url || "https://rest.lalamove.com").replace(/\/+$/, "");
  const out: Cotacao = {
    provider: "lalamove",
    nome: cfg.nome_display || "Lalamove",
    valor: null,
    moeda: "BRL",
    prazo_minutos: null,
    cotacao_id: null,
  };
  if (!apiKey || !apiSecret) {
    return { ...out, erro: "Informe a API Key e o API Secret (Token) da Lalamove." };
  }
  if (coleta.lat == null || entrega.lat == null) {
    return { ...out, erro: "Não foi possível localizar as coordenadas dos endereços." };
  }

  const path = "/v3/quotations";
  const bodyObj = {
    data: {
      serviceType: servico,
      language: "pt_BR",
      stops: [
        {
          coordinates: { lat: String(coleta.lat), lng: String(coleta.lng) },
          address: coleta.endereco,
        },
        {
          coordinates: { lat: String(entrega.lat), lng: String(entrega.lng) },
          address: entrega.endereco,
        },
      ],
    },
  };
  const body = JSON.stringify(bodyObj);
  const timestamp = Date.now().toString();
  const signature = await hmacSha256(apiSecret, `${timestamp}\r\nPOST\r\n${path}\r\n\r\n${body}`);

  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      Authorization: `hmac ${apiKey}:${timestamp}:${signature}`,
      "Content-Type": "application/json",
      Market: market,
    },
    body,
  });
  const raw = await res.text();
  if (!res.ok) {
    console.error(`Lalamove quote [${res.status}]: ${raw}`);
    return { ...out, erro: `Lalamove (${res.status}): ${raw}` };
  }
  const j = JSON.parse(raw);
  const d = j.data || {};
  return {
    ...out,
    valor: d.priceBreakdown?.total ? Number(d.priceBreakdown.total) : null,
    moeda: d.priceBreakdown?.currency || "BRL",
    prazo_minutos: null,
    cotacao_id: d.quotationId || null,
    bruto: j,
  };
}

/* ---------------- Cotação por CEP, peso e medidas ---------------- */
const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const numero = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !v.trim()) return null;
  const n = Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);
  return Number.isFinite(n) ? n : null;
};
const base = (cfg: any, padrao: string) => String(cfg.api_url || padrao).replace(/\/+$/, "");
const falha = (cfg: any, erro: string): Cotacao[] => [{ provider: cfg.provider, nome: cfg.nome_display || cfg.provider, valor: null, moeda: "BRL", prazo_minutos: null, cotacao_id: null, erro }];

async function cotarMelhorEnvio(cfg: any, de: string, para: string, volumes: Volume[]): Promise<Cotacao[]> {
  const token = cfg.token || cfg.api_key;
  if (!token) return falha(cfg, "Informe o token do Melhor Envio no cadastro da integração.");
  const res = await fetch(`${base(cfg, "https://melhorenvio.com.br")}/api/v2/me/shipment/calculate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json", "User-Agent": "CRM Pilar" },
    body: JSON.stringify({
      from: { postal_code: de }, to: { postal_code: para },
      products: volumes.map((v, i) => ({ id: String(i + 1), width: v.larguraCm, height: v.alturaCm, length: v.comprimentoCm, weight: v.pesoKg, insurance_value: v.valor, quantity: v.quantidade })),
    }),
    signal: AbortSignal.timeout(25000),
  });
  const raw = await res.text();
  if (!res.ok) { console.error(`Melhor Envio [${res.status}]: ${raw}`); return falha(cfg, `Melhor Envio recusou a consulta (${res.status}).`); }
  const lista = JSON.parse(raw);
  const out: Cotacao[] = (Array.isArray(lista) ? lista : []).filter((s: any) => !s.error && numero(s.custom_price ?? s.price) !== null).map((s: any) => ({
    provider: cfg.provider, nome: s.company?.name || cfg.nome_display || "Melhor Envio", servico: s.name ?? null,
    valor: numero(s.custom_price ?? s.price), moeda: s.currency === "R$" || !s.currency ? "BRL" : s.currency,
    prazo_minutos: null, prazo_dias: numero(s.custom_delivery_time ?? s.delivery_time), cotacao_id: s.id != null ? String(s.id) : null,
  }));
  return out.length ? out : falha(cfg, "Melhor Envio não retornou serviço disponível para esta carga e destino.");
}

async function cotarFrenet(cfg: any, de: string, para: string, volumes: Volume[]): Promise<Cotacao[]> {
  const token = cfg.token || cfg.api_key;
  if (!token) return falha(cfg, "Informe o token da Frenet no cadastro da integração.");
  const res = await fetch(`${base(cfg, "https://api.frenet.com.br")}/shipping/quote`, {
    method: "POST",
    headers: { token, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      SellerCEP: de, RecipientCEP: para, RecipientCountry: "BR",
      ShipmentInvoiceValue: volumes.reduce((s, v) => s + v.valor * v.quantidade, 0),
      ShippingItemArray: volumes.map((v, i) => ({ Height: v.alturaCm, Length: v.comprimentoCm, Width: v.larguraCm, Weight: v.pesoKg, Quantity: v.quantidade, SKU: String(i + 1) })),
    }),
    signal: AbortSignal.timeout(25000),
  });
  const raw = await res.text();
  if (!res.ok) { console.error(`Frenet [${res.status}]: ${raw}`); return falha(cfg, `Frenet recusou a consulta (${res.status}).`); }
  const j = JSON.parse(raw);
  const lista = j.ShippingSevicesArray ?? j.ShippingServicesArray ?? [];
  const out: Cotacao[] = (Array.isArray(lista) ? lista : []).filter((s: any) => !s.Error && numero(s.ShippingPrice) !== null).map((s: any) => ({
    provider: cfg.provider, nome: s.Carrier || cfg.nome_display || "Frenet", servico: s.ServiceDescription ?? null,
    valor: numero(s.ShippingPrice), moeda: "BRL", prazo_minutos: null, prazo_dias: numero(s.DeliveryTime), cotacao_id: s.ServiceCode != null ? String(s.ServiceCode) : null,
  }));
  return out.length ? out : falha(cfg, "Frenet não retornou serviço disponível para esta carga e destino.");
}

async function cotarKangu(cfg: any, de: string, para: string, volumes: Volume[]): Promise<Cotacao[]> {
  const token = cfg.token || cfg.api_key;
  if (!token) return falha(cfg, "Informe o token da Kangu no cadastro da integração.");
  const res = await fetch(`${base(cfg, "https://portal.kangu.com.br/tms/transporte")}/simular`, {
    method: "POST",
    headers: { token, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      cepOrigem: de, cepDestino: para, origem: "CRM Pilar", ordernar: "preco", servicos: ["E", "X", "M", "R"],
      vlrMerc: volumes.reduce((s, v) => s + v.valor * v.quantidade, 0),
      pesoMerc: volumes.reduce((s, v) => s + v.pesoKg * v.quantidade, 0),
      volumes: volumes.map((v) => ({ peso: v.pesoKg, altura: v.alturaCm, largura: v.larguraCm, comprimento: v.comprimentoCm, tipo: "C", valor: v.valor, quantidade: v.quantidade })),
    }),
    signal: AbortSignal.timeout(25000),
  });
  const raw = await res.text();
  if (!res.ok) { console.error(`Kangu [${res.status}]: ${raw}`); return falha(cfg, `Kangu recusou a consulta (${res.status}).`); }
  const lista = JSON.parse(raw);
  const out: Cotacao[] = (Array.isArray(lista) ? lista : []).filter((s: any) => !s.error && numero(s.vlrFrete) !== null).map((s: any) => ({
    provider: cfg.provider, nome: s.transp_nome || cfg.nome_display || "Kangu", servico: s.descricao ?? null,
    valor: numero(s.vlrFrete), moeda: "BRL", prazo_minutos: null, prazo_dias: numero(s.prazoEnt), cotacao_id: s.idSimulacao != null ? String(s.idSimulacao) : null,
  }));
  return out.length ? out : falha(cfg, "Kangu não retornou serviço disponível para esta carga e destino.");
}

const POR_CEP: Record<string, (cfg: any, de: string, para: string, volumes: Volume[]) => Promise<Cotacao[]>> = {
  melhor_envio: cotarMelhorEnvio, frenet: cotarFrenet, kangu: cotarKangu,
};
const POR_ENDERECO = ["uber_direct", "lalamove"];

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // As chaves das transportadoras ficam no cadastro da empresa: só responde a usuário da própria empresa.
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Não autenticado" }, 401);
    const usuarioClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
    const { data: auth, error: authError } = await usuarioClient.auth.getUser();
    if (authError || !auth?.user) return json({ error: "Não autenticado" }, 401);

    const lido = BodySchema.safeParse(await req.json().catch(() => null));
    if (!lido.success) return json({ error: "Dados inválidos", campos: lido.error.flatten().fieldErrors }, 400);
    const body = lido.data;

    const { data: usuario } = await usuarioClient.from("usuarios").select("id,estabelecimento_id").eq("auth_user_id", auth.user.id).maybeSingle();
    if (!usuario?.estabelecimento_id || (body.estabelecimento_id && body.estabelecimento_id !== usuario.estabelecimento_id)) {
      return json({ error: "Usuário sem acesso à empresa informada" }, 403);
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let query = supabase.from("frete_terceiros_config").select("*").eq("estabelecimento_id", usuario.estabelecimento_id).eq("ativo", true);
    if (body.provider) query = query.eq("provider", body.provider);
    const { data: configs, error } = await query;
    if (error) throw error;
    if (!configs?.length) return json({ cotacoes: [], aviso: "Nenhuma integração de frete de terceiros ativa." });

    const volumes = (body.volumes ?? []) as Volume[];
    const cepDe = soDigitos(body.coleta.cep), cepPara = soDigitos(body.entrega.cep);
    const usaEndereco = configs.some((c: any) => POR_ENDERECO.includes(c.provider)) && !!body.coleta.endereco && !!body.entrega.endereco;
    const [coleta, entrega] = usaEndereco
      ? await Promise.all([geocode(body.coleta as Ponto), geocode(body.entrega as Ponto)])
      : [body.coleta as Ponto, body.entrega as Ponto];

    const grupos = await Promise.all(configs.map(async (cfg: any): Promise<Cotacao[]> => {
      try {
        if (POR_ENDERECO.includes(cfg.provider)) {
          if (!coleta.endereco || !entrega.endereco) return falha(cfg, "Informe os endereços de coleta e de entrega.");
          return [cfg.provider === "uber_direct" ? await cotarUber(cfg, coleta, entrega) : await cotarLalamove(cfg, coleta, entrega)];
        }
        const cotar = POR_CEP[cfg.provider];
        if (!cotar) return falha(cfg, "Este provedor ainda não tem consulta automática de preço: lance o valor da cotação manualmente.");
        if (cepDe.length !== 8 || cepPara.length !== 8) return falha(cfg, "Informe o CEP de origem e o CEP de destino.");
        if (!volumes.length) return falha(cfg, "Informe o peso e as medidas dos volumes para cotar.");
        return await cotar(cfg, cepDe, cepPara, volumes);
      } catch (e) {
        console.error("Erro na cotação", cfg.provider, e);
        return falha(cfg, "Não foi possível consultar este provedor agora.");
      }
    }));

    const cotacoes = grupos.flat().map(({ bruto: _bruto, ...c }) => c);
    cotacoes.sort((a, b) => (a.valor ?? Infinity) - (b.valor ?? Infinity));
    return json({ cotacoes });
  } catch (e) {
    console.error("frete-entrega-expressa erro:", e);
    return json({ error: "Não foi possível consultar os fretes de terceiros." }, 500);
  }
});

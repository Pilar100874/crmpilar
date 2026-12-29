import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'
import { authenticateCronRequest } from '../_shared/cron-auth.ts'
import { carregarDadosProducao, carregarPedidosAbertos, lerComprometidos } from '../_shared/producao/carregar.ts'
import { ordensAGerar } from '../_shared/producao/geracaoOrdens.ts'
import { ajusteAutomatico } from '../_shared/producao/dadosProducao.ts'

/**
 * Production autopilot without anyone at the screen. First it turns uncovered customer items and minimum-stock
 * needs into real orders (producao_gerar_ordens_servico skips what another run already created), then it runs the
 * same planning engine the screens use and writes through producao_aplicar_plano_servico, which never lets an
 * order pass ahead of a scheduled delivery.
 * A production note or an order conclusion (origem "producao") always recalculates the caller's company, even with
 * the autopilot off; in that case it only replans and never creates orders.
 * Callers: the scheduled job (all companies with the autopilot on) or a signed-in internal user (own company).
 */
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Corpo = z.object({ origem: z.enum(['producao']).optional() })
const hojeEmSaoPaulo = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!, admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  const corpo = Corpo.safeParse(await req.json().catch(() => ({})))
  if (!corpo.success) return json({ error: 'Dados inválidos', campos: corpo.error.flatten().fieldErrors }, 400)
  let empresas: string[], somenteReplanejar = false
  if (!authenticateCronRequest(req)) {
    const { data, error } = await admin.from('producao_config').select('estabelecimento_id').eq('piloto_automatico', true)
    if (error) return json({ error: 'Não foi possível ler a configuração da produção' }, 500)
    empresas = (data ?? []).map((c) => c.estabelecimento_id)
  } else {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)
    const usuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })
    const { data: claims, error } = await usuario.auth.getClaims(authHeader.replace('Bearer ', ''))
    if (error || !claims?.claims?.sub) return json({ error: 'Unauthorized' }, 401)
    const [interno, empresa] = await Promise.all([usuario.rpc('is_usuario_interno', { _uid: claims.claims.sub }), usuario.rpc('get_auth_user_estabelecimento_id')])
    if (interno.error || empresa.error || interno.data !== true || !empresa.data) return json({ error: 'Acesso negado' }, 403)
    const { data: cfg } = await admin.from('producao_config').select('piloto_automatico').eq('estabelecimento_id', empresa.data).maybeSingle()
    somenteReplanejar = corpo.data.origem === 'producao' && !cfg?.piloto_automatico
    empresas = cfg?.piloto_automatico || somenteReplanejar ? [empresa.data as string] : []
  }

  const hoje = hojeEmSaoPaulo(), resultados: { ajustado: boolean; criadas: number; resumo?: string; erro?: string }[] = []
  const carregar = async (id: string) => {
    const [dados, abertos, comprometidos] = await Promise.all([carregarDadosProducao(admin, id, hoje), carregarPedidosAbertos(admin, id), admin.rpc('producao_pedidos_comprometidos_servico', { p_estabelecimento: id })])
    if (comprometidos.error) throw comprometidos.error
    return { ...dados, ...abertos, comprometidos: lerComprometidos(comprometidos.data) }
  }
  for (const id of empresas) {
    let criadas = 0
    try {
      let dados = await carregar(id)
      const novas = somenteReplanejar ? [] : ordensAGerar(dados, hoje)
      if (novas.length) {
        const { data, error } = await admin.rpc('producao_gerar_ordens_servico', { p_estabelecimento: id, p_itens: novas })
        if (error) throw error
        criadas = Number(data) || 0
        if (criadas) dados = await carregar(id)
      }
      const ajuste = ajusteAutomatico(dados, hoje)
      if (ajuste.mudou) {
        const { error } = await admin.rpc('producao_aplicar_plano_servico', {
          p_estabelecimento: id, p_itens: ajuste.itens, p_resumo: `${corpo.data.origem === 'producao' ? 'Recalculado após a produção' : 'Piloto automático'}: ${ajuste.resumo}`,
          p_tipo: ajuste.remanejadas ? 'remanejamento' : ajuste.agrupadas ? 'agrupamento' : 'prioridade',
        })
        if (error) throw error
      }
      await admin.from('producao_config').update({ piloto_ultima_execucao: new Date().toISOString() }).eq('estabelecimento_id', id)
      resultados.push({ ajustado: ajuste.mudou, criadas, resumo: [criadas && `${criadas} ordem(ns) criada(s)`, ajuste.resumo].filter(Boolean).join(', ') || undefined })
    } catch (e) {
      console.error('producao-piloto', id, e)
      const msg = (e as { message?: string })?.message
      resultados.push({ ajustado: false, criadas, erro: typeof msg === 'string' && /^A OP nº/.test(msg) ? msg : 'Não foi possível ajustar o plano' })
    }
  }
  return json({ empresas: empresas.length, ajustadas: resultados.filter((r) => r.ajustado).length, criadas: resultados.reduce((t, r) => t + r.criadas, 0), resultados })
})

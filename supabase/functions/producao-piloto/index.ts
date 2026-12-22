import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { authenticateCronRequest } from '../_shared/cron-auth.ts'
import { carregarDadosProducao } from '../_shared/producao/carregar.ts'
import { ajusteAutomatico } from '../_shared/producao/dadosProducao.ts'

/**
 * Production autopilot without anyone at the screen. Runs the same planning engine the screens use and writes
 * through producao_aplicar_plano_servico, which never lets an order pass ahead of a scheduled delivery.
 * Callers: the scheduled job (all companies with the autopilot on) or a signed-in internal user (own company).
 */
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const hojeEmSaoPaulo = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!, admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  let empresas: string[]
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
    empresas = cfg?.piloto_automatico ? [empresa.data as string] : []
  }

  const hoje = hojeEmSaoPaulo(), resultados: { ajustado: boolean; resumo?: string; erro?: string }[] = []
  for (const id of empresas) {
    try {
      const ajuste = ajusteAutomatico(await carregarDadosProducao(admin, id, hoje), hoje)
      if (ajuste.mudou) {
        const { error } = await admin.rpc('producao_aplicar_plano_servico', {
          p_estabelecimento: id, p_itens: ajuste.itens, p_resumo: `Piloto automático: ${ajuste.resumo}`,
          p_tipo: ajuste.remanejadas ? 'remanejamento' : ajuste.agrupadas ? 'agrupamento' : 'prioridade',
        })
        if (error) throw error
      }
      await admin.from('producao_config').update({ piloto_ultima_execucao: new Date().toISOString() }).eq('estabelecimento_id', id)
      resultados.push({ ajustado: ajuste.mudou, resumo: ajuste.resumo || undefined })
    } catch (e) {
      console.error('producao-piloto', id, e)
      const msg = (e as { message?: string })?.message
      resultados.push({ ajustado: false, erro: typeof msg === 'string' && /^A OP nº/.test(msg) ? msg : 'Não foi possível ajustar o plano' })
    }
  }
  return json({ empresas: empresas.length, ajustadas: resultados.filter((r) => r.ajustado).length, resultados })
})

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { desativarPreparacao, lerPreparacao, lerPreparacaoAtiva, salvarPreparacao, sincronizarPendentes, type PreparacaoOffline } from '@/lib/estoque/offlineSeparacao';

export function useConexaoSeparacao() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const mudar = () => {
      setOnline(navigator.onLine);
      // One shared id: every screen using this hook shows a single notice.
      if (navigator.onLine) toast.success('Conexão restabelecida. Dê baixa das coletas pendentes.', { id: 'separacao-conexao', duration: 8000 });
      else toast.error('Sem internet. As coletas ficam guardadas só neste aparelho, sem baixa no estoque.', { id: 'separacao-conexao', duration: Infinity });
    };
    window.addEventListener('online', mudar); window.addEventListener('offline', mudar);
    return () => { window.removeEventListener('online', mudar); window.removeEventListener('offline', mudar); };
  }, []);
  return online;
}
export function useSeparacaoOffline() {
  const online = useConexaoSeparacao();
  const [preparacao, setPreparacao] = useState<PreparacaoOffline | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState('');
  const [sincronizando, setSincronizando] = useState(false);
  const ocupado = useRef(false);
  const authAtual = useRef<string | null>(null);
  useEffect(() => {
    let ativo = true;
    const carregar = async () => {
      try {
        if (!navigator.onLine) {
          const p = await lerPreparacaoAtiva();
          authAtual.current = p?.authId ?? null;
          if (ativo) { setPreparacao(p); setCarregado(true); }
          return;
        }
        const { data } = await supabase.auth.getSession();
        authAtual.current = data.session?.user.id ?? null;
        const p = data.session?.user.id ? await lerPreparacao(data.session.user.id) : null;
        const anterior = await lerPreparacaoAtiva();
        if (anterior && data.session?.user.id && anterior.authId !== authAtual.current) await desativarPreparacao();
        if (ativo) { setPreparacao(p); setCarregado(true); }
      } catch { if (ativo) { setCarregado(true); setErro('Não foi possível abrir os dados preparados neste aparelho.'); } }
    };
    void carregar();
    const receber = (evento: Event) => {
      const p = (evento as CustomEvent<PreparacaoOffline>).detail;
      if (p.authId === authAtual.current) setPreparacao(p);
    };
    window.addEventListener('separacao:offline-salvo', receber);
    const { data: listener } = supabase.auth.onAuthStateChange?.((evento, session) => {
      if (evento === 'SIGNED_OUT') { authAtual.current = null; setPreparacao(null); void desativarPreparacao().catch(() => setErro('Não foi possível desativar a preparação neste aparelho.')); }
      else if (session && navigator.onLine) void carregar();
    }) ?? { data: { subscription: { unsubscribe() {} } } };
    return () => { ativo = false; listener.subscription.unsubscribe(); window.removeEventListener('separacao:offline-salvo', receber); };
  }, []);
  const salvar = useCallback(async (p: PreparacaoOffline) => {
    await salvarPreparacao(p); setPreparacao(p);
    window.dispatchEvent(new CustomEvent('separacao:offline-salvo', { detail: p }));
  }, []);
  async function sincronizar() {
    if (!preparacao || !online || ocupado.current) return;
    ocupado.current = true; setSincronizando(true); setErro('');
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || data.user?.id !== preparacao.authId) throw new Error('Entre com o mesmo operador para sincronizar.');
      await sincronizarPendentes(preparacao, async p => {
        const { error } = await supabase.rpc('estoque_sincronizar_coleta', {
          p_id: p.id, p_usuario: preparacao.usuarioId, p_estabelecimento: preparacao.estabelecimentoId,
          p_orcamento: p.pedidoId, p_produto: p.produtoId, p_origem: p.origem, p_vaga: p.vaga,
          p_quantidade: p.quantidade, p_pedida: p.pedida, p_coletada: p.coletada, p_codigo: p.codigo,
        });
        if (error) throw error;
      }, salvar);
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha na sincronização. As pendências continuam guardadas.'); }
    finally { ocupado.current = false; setSincronizando(false); }
  }
  return { online, preparacao, carregado, erro, salvar, sincronizar, sincronizando };
}
import { useState } from 'react';
import { CloudUpload, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { validarPendente, type ItemOffline } from '@/lib/estoque/offlineSeparacao';
import { useSeparacaoOffline } from '@/hooks/useSeparacaoOffline';

export function ColetaOffline({ estado, onVoltar }: { estado: ReturnType<typeof useSeparacaoOffline>; onVoltar?: () => void }) {
  const { preparacao: p, online, salvar, sincronizar, sincronizando, erro } = estado;
  const [falha, setFalha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [codigos, setCodigos] = useState<Record<string, string>>({});
  async function guardar(item: ItemOffline, k: string) {
    if (!p || salvando) return;
    const quantidade = Number((valores[k] ?? String(item.quantidade)).replace(',', '.'));
    const codigo = codigos[k] ?? '';
    const problema = validarPendente(item, quantidade, codigo, p.pendentes);
    if (problema) { setFalha(problema); return; }
    setSalvando(true); setFalha('');
    try { await salvar({ ...p, pendentes: [...p.pendentes, { ...item, id: crypto.randomUUID(), quantidade, codigo: codigo.trim() || null, criadaEm: new Date().toISOString() }] }); }
    catch { setFalha('Não foi possível guardar no aparelho. Não feche a tela; tente novamente.'); }
    finally { setSalvando(false); }
  }
  return <section className="mx-auto max-w-5xl space-y-3 p-3 sm:p-4" aria-label="Coleta offline">
    <div className="rounded-xl border border-warning/40 bg-warning/10 p-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><WifiOff className="h-4 w-4" />{online ? 'Coletas pendentes no aparelho' : 'Separação sem internet'}</h2>
      <p className="mt-1 text-xs text-muted-foreground">Coletas aqui são pendências, não confirmações. Sem internet não há reserva exclusiva: evite pegar o mesmo item que outro operador. O pedido só avança após reconectar e validar.</p>
      {p && <p className="mt-1 text-xs">Preparado em {new Date(p.preparadaEm).toLocaleString('pt-BR')} · {p.pendentes.length} pendências</p>}
    </div>
    {(falha || erro) && <p role="alert" className="break-words text-sm text-destructive">{falha || erro}</p>}
    {!p && <p className="text-sm text-muted-foreground">Nenhum pedido preparado neste aparelho para sua conta. Conecte à internet e use Preparar uso offline na etapa Separar.</p>}
    {p && <>
      <ul className="grid gap-3 sm:grid-cols-2">{p.itens.map(item => {
        const k = `${item.pedidoId}:${item.produtoId}:${item.origem}`;
        const pendente = p.pendentes.find(i => i.pedidoId === item.pedidoId && i.produtoId === item.produtoId);
        return <li key={k} className="min-w-0 space-y-2 rounded-xl border bg-card p-3">
          <p className="break-words text-sm font-semibold">{item.nome}</p>
          <p className="break-words text-xs text-muted-foreground">Pedido #{item.pedidoId.slice(0, 8)} · {p.pedidos.find(o => o.id === item.pedidoId)?.cliente}</p>
          <p className="break-words text-xs">Pegar: {item.endereco}<br />Colocar: {item.destino}</p>
          {pendente ? <div className="rounded-lg bg-muted p-2 text-xs"><strong>Guardado no aparelho: {pendente.quantidade} {item.unidade}</strong><p>Aguardando confirmação no sistema.</p>{pendente.erro && <p role="alert" className="mt-1 break-words text-destructive">{pendente.erro}</p>}</div>
            : <><Label htmlFor={`codigo-${k}`}>Código do produto{item.exigeLeitura ? ' (obrigatório)' : ''}</Label><Input id={`codigo-${k}`} value={codigos[k] ?? ''} onChange={e => setCodigos(v => ({ ...v, [k]: e.target.value }))} placeholder="Bipe ou digite o código" />
              <Label htmlFor={`qtd-${k}`}>Quantidade coletada de {item.nome}</Label><Input id={`qtd-${k}`} inputMode="decimal" value={valores[k] ?? String(item.quantidade)} onChange={e => setValores(v => ({ ...v, [k]: e.target.value }))} />
              <Button size="sm" className="w-full" disabled={salvando || sincronizando} onClick={() => void guardar(item, k)}>Guardar coleta pendente</Button></>}
        </li>;
      })}</ul>
      {online && <Button disabled={sincronizando || !p.pendentes.length} onClick={() => void sincronizar()}><CloudUpload className="mr-2 h-4 w-4" />{sincronizando ? 'Validando coletas...' : 'Validar e sincronizar pendências'}</Button>}
      {online && !p.pendentes.length && <p role="status" className="text-sm text-muted-foreground">Nenhuma coleta pendente. Reabra a separação para conferir o saldo atual.</p>}
    </>}
    {online && onVoltar && <Button variant="outline" onClick={onVoltar}>Voltar à separação online</Button>}
  </section>;
}
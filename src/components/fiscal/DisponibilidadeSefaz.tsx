import {useCallback,useEffect,useState} from 'react';
import {Activity,ExternalLink,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {chamarFiscal} from '@/lib/fiscal/servicoFiscal';
import {disponibilidadeAntiga,ESTADOS_SEFAZ,SERVICOS_SEFAZ,FONTE_SEFAZ,type DisponibilidadeSefaz as Dados,type StatusSefaz} from '../../../supabase/functions/_shared/disponibilidadeSefaz';
const nomes:Record<StatusSefaz,string>={online:'Online',offline:'Indisponível',instavel:'Instável',desconhecido:'Não confirmado'};
const cores:Record<StatusSefaz,string>={online:'text-success',offline:'text-destructive',instavel:'text-warning',desconhecido:'text-muted-foreground'};
export function DisponibilidadeSefaz() {
  const [dados,setDados]=useState<Dados|null>(null),[erro,setErro]=useState(''),[busy,setBusy]=useState(false);
  const carregar=useCallback(async()=>{
    setBusy(true);
    try {const r=await chamarFiscal('sefaz-disponibilidade',{});setDados(r);setErro('');}
    catch(e){setErro(e instanceof Error?e.message:'Não foi possível consultar o Portal Nacional da NF-e.');}
    finally {setBusy(false);}
  },[]);
  useEffect(()=>{void carregar();const t=setInterval(()=>{if(document.visibilityState==='visible') void carregar();},60000);return()=>clearInterval(t);},[carregar]);
  const antiga=!!dados&&disponibilidadeAntiga(dados.verificadoEm);
  const naoConfirmado=!!erro||antiga;
  const estados=dados?.estados??ESTADOS_SEFAZ.map(([uf,nome,autorizador])=>({uf,nome,autorizador,status:'desconhecido' as const,servicos:SERVICOS_SEFAZ.map(s=>({nome:s.nome,status:'desconhecido' as const}))}));
  return <section className="min-w-0 space-y-3 border-b pb-4" aria-label="Disponibilidade SEFAZ por estado">
    <div className="flex flex-wrap items-center gap-2">
      <Activity className="h-5 w-5 text-primary"/><h2 className="font-semibold">SEFAZ por estado</h2>
      <span className="text-xs text-muted-foreground">NF-e · Produção</span>
      <Button className="ml-auto" variant="outline" size="sm" disabled={busy} onClick={carregar}><RefreshCw className={`mr-2 h-4 w-4 ${busy?'animate-spin motion-reduce:animate-none':''}`}/>Atualizar SEFAZ</Button>
      <Button size="icon" variant="ghost" asChild><a href={FONTE_SEFAZ} target="_blank" rel="noopener noreferrer" title="Abrir disponibilidade no Portal Nacional da NF-e" aria-label="Abrir Portal Nacional da NF-e"><ExternalLink className="h-4 w-4"/></a></Button>
    </div>
    {erro&&<p role="alert" className="break-words text-sm text-destructive">{erro} Isso não confirma que a SEFAZ esteja fora do ar.</p>}
    {antiga&&<p className="text-sm text-warning">A verificação oficial está desatualizada. A disponibilidade atual não foi confirmada.</p>}
    {!dados&&busy&&<p className="text-sm text-muted-foreground">Consultando o Portal Nacional da NF-e…</p>}
    {dados&&<p className="text-xs text-muted-foreground">Verificação oficial: {dados.verificadoEm?new Date(dados.verificadoEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não informada'} · Horário de Brasília{naoConfirmado?' · Último resultado conhecido':''}</p>}
    <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
      {estados.map(e=><details key={e.uf} className="min-w-0 border-b border-border py-2">
        <summary className="cursor-pointer text-sm marker:text-muted-foreground"><span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 align-middle"><strong>{e.uf}</strong><span className="break-words">{e.nome}</span><span className={`text-xs font-medium ${cores[naoConfirmado?'desconhecido':e.status]}`}>{nomes[naoConfirmado?'desconhecido':e.status]}</span></span></summary>
        <p className="mt-2 text-xs text-muted-foreground">Autorizador: {e.autorizador}</p>
        <dl className="mt-1 space-y-1">{e.servicos.map(s=><div key={s.nome} className="flex flex-wrap justify-between gap-x-2 text-xs"><dt>{s.nome}</dt><dd className={cores[naoConfirmado?'desconhecido':s.status]}>{nomes[naoConfirmado?'desconhecido':s.status]}</dd></div>)}</dl>
      </details>)}
    </div>
  </section>;
}
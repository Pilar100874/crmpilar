import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Label} from '@/components/ui/label';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Badge} from '@/components/ui/badge';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter} from '@/components/ui/dialog';
import {Building2,Download,FileInput,RefreshCw,Search} from 'lucide-react';
import {toast} from 'sonner';
import {useContextoInterno,brl} from '@/lib/estoque/contexto';
import {paginarLista} from '@/lib/estoque/listagemEstoque';
import {PaginacaoEstoque} from '@/components/estoque/PaginacaoEstoque';
import {FiscalEmissionEngine} from '@/lib/fiscal/servicoFiscal';
import {TituloFiscal} from '@/components/fiscal/TituloFiscal';
import { useFilialPadrao } from "@/lib/unidade/unidadeSelecionada";
const sb=supabase as any;
const MANIFESTACOES=[['ciencia','Ciência da operação'],['confirmacao','Confirmação da operação'],['desconhecimento','Desconhecimento da operação'],['nao_realizada','Operação não realizada']];
export default function DocumentosDfe({embedded=false}:{embedded?:boolean}){
  const ctx=useContextoInterno();
  const [unidades,setUnidades]=useState<any[]>([]),[unidade,setUnidade]=useState(''),[ambiente,setAmbiente]=useState('producao'),[controle,setControle]=useState<any>(null),[docs,setDocs]=useState<any[]>([]),[notas,setNotas]=useState<any[]>([]),[busca,setBusca]=useState(''),[pagina,setPagina]=useState(1),[porPagina,setPorPagina]=useState(25),[busy,setBusy]=useState(false),[evento,setEvento]=useState<any>(null),[tipo,setTipo]=useState('ciencia'),[texto,setTexto]=useState('');
  useFilialPadrao(unidades,u=>setUnidade(v=>v||u));
  const carregar=async()=>{if(!unidade)return;const [c,d,n]=await Promise.all([sb.from('fiscal_dfe_controle').select('*').eq('unidade_id',unidade).eq('ambiente',ambiente).maybeSingle(),sb.from('fiscal_dfe_documentos').select('*').eq('unidade_id',unidade).eq('ambiente',ambiente).order('nsu',{ascending:false}).limit(500),sb.from('notas_fiscais').select('id,chave,status').eq('estabelecimento_id',ctx.estabelecimentoId).eq('tipo','entrada')]);setControle(c.data);setDocs(d.data??[]);setNotas(n.data??[]);};
  useEffect(()=>{if(ctx.estabelecimentoId)sb.from('unidades').select('id,nome,cnpj,cidade,uf').eq('estabelecimento_id',ctx.estabelecimentoId).order('nome').then(({data}:any)=>setUnidades(data??[]));},[ctx.estabelecimentoId]);
  useEffect(()=>{carregar();},[unidade,ambiente]);
  useEffect(()=>{setPagina(1);},[busca,unidade,ambiente,porPagina]);
  const executar=async()=>{setBusy(true);try{const r=await FiscalEmissionEngine.executar({acao:'distribuir',unidade_id:unidade,ambiente,idempotencia:crypto.randomUUID()});toast.info(`${r.documentos_recebidos??0} documentos recebidos · ${r.mensagem??''}`);await carregar();}catch(e:any){toast.error(e.message);}finally{setBusy(false);}};
  const lista=useMemo(()=>docs.filter(d=>`${d.chave??''} ${d.documento?.emitente_nome??''} ${d.documento?.nome??''}`.toLowerCase().includes(busca.toLowerCase())),[docs,busca]);
  const paginacao=useMemo(()=>paginarLista(lista,pagina,porPagina),[lista,pagina,porPagina]);
  const permitXml=lista.filter(d=>d.xml).length;
  const jaImp=lista.filter(d=>notas.some(n=>n.chave===d.chave)).length;
  const permitido=!controle?.proxima_consulta||new Date(controle.proxima_consulta)<=new Date();
  return (
    <div className={embedded?'space-y-3 min-w-0':'p-3 sm:p-6 space-y-3 min-w-0'}>
      <header className="flex flex-wrap gap-2 items-center">
        {!embedded&&<TituloFiscal icone={Download} titulo="Documentos recebidos · DF-e" descricao="Notas emitidas contra a empresa e manifestação do destinatário"/>}
        <span className="flex-1"/>
        <Button size="sm" variant="outline" className="h-9" asChild><Link to="/estoque/entrada">Importar XML</Link></Button>
      </header>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5"><div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Documentos</span><Download className="h-3.5 w-3.5"/></div><p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{lista.length}</p></div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5"><div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>XML disponível</span><FileInput className="h-3.5 w-3.5"/></div><p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{permitXml}</p></div>
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2.5 col-span-2 sm:col-span-1"><div className="flex items-center justify-between text-[11px] text-muted-foreground"><span>Já importados</span><Building2 className="h-3.5 w-3.5"/></div><p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{jaImp}</p></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div><Label className="text-xs">Filial *</Label><Select value={unidade||undefined} onValueChange={setUnidade}><SelectTrigger className="h-9 text-sm"><div className="flex items-center gap-2 truncate"><Building2 className="h-4 w-4 shrink-0 text-muted-foreground"/><SelectValue placeholder="Selecione a filial"/></div></SelectTrigger><SelectContent>{unidades.map(u=><SelectItem key={u.id} value={u.id}>{u.nome}{u.uf?` (${u.cidade?`${u.cidade}/${u.uf}`:u.uf})`:''}</SelectItem>)}</SelectContent></Select></div>
        <div><Label className="text-xs">Ambiente</Label><Select value={ambiente} onValueChange={setAmbiente}><SelectTrigger className="h-9 text-sm"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="producao">Produção</SelectItem><SelectItem value="homologacao">Homologação</SelectItem></SelectContent></Select></div>
        <div className="flex items-end"><Button size="sm" className="h-9" disabled={!unidade||busy||!permitido} onClick={executar}><RefreshCw className="mr-2 h-4 w-4"/>{busy?'Consultando…':'Consultar SEFAZ'}</Button></div>
      </div>
      {controle&&<div className="flex flex-wrap gap-4 text-xs text-muted-foreground"><span>Último NSU: {controle.ultimo_nsu}</span><span>Máximo NSU: {controle.max_nsu}</span><span>Nova consulta: {controle.proxima_consulta?new Date(controle.proxima_consulta).toLocaleString('pt-BR'):'Disponível'}</span></div>}
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"/>
        <Input className="h-9 pl-8 text-sm" placeholder="Buscar por fornecedor ou chave..." value={busca} onChange={e=>setBusca(e.target.value)}/>
      </div>
      {!paginacao.total ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">Nenhum documento salvo nesta filial e ambiente. A consulta exige emissor próprio conectado.</div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2">Fornecedor / Chave</th>
                <th className="hidden w-28 px-3 py-2 text-right sm:table-cell">Valor</th>
                <th className="hidden w-32 px-3 py-2 md:table-cell">Situação</th>
                <th className="w-40 px-3 py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginacao.itensPagina.map(d=>{
                const n=notas.find(n=>n.chave===d.chave);
                return (
                  <tr key={d.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-3 py-2 min-w-0">
                      <p className="truncate font-medium text-foreground">{d.documento?.emitente_nome??d.documento?.nome??'Documento fiscal'}</p>
                      <p className="truncate text-[11px] text-muted-foreground">NSU {d.nsu} • {d.chave}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 md:hidden">
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">{n?'Importado':d.xml?'XML':'Resumo'}</Badge>
                        {d.documento?.valor_total!=null&&<span className="text-xs font-semibold sm:hidden">{brl(d.documento.valor_total)}</span>}
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 text-right font-semibold tabular-nums sm:table-cell">{d.documento?.valor_total!=null?brl(d.documento.valor_total):'—'}</td>
                    <td className="hidden px-3 py-2 md:table-cell"><Badge variant="outline" className="text-[11px]">{n?'Já importado':d.xml?'XML disponível':'Resumo'}</Badge></td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={!d.chave||busy} onClick={()=>{setEvento(d);setTipo('ciencia');setTexto('');}}>Manifestar</Button>
                        {d.xml&&!n&&<Button size="sm" className="h-7 px-2 text-xs" asChild><Link to={`/estoque/entrada?dfe=${d.id}`}>Importar</Link></Button>}
                        {n&&<Button size="sm" variant="outline" className="h-7 px-2 text-xs" asChild><Link to={`/entradas/conferencia/${n.id}`}>Conferir</Link></Button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <PaginacaoEstoque paginaAtual={paginacao.paginaAtual} totalPaginas={paginacao.totalPaginas} inicioExibido={paginacao.inicioExibido} fimExibido={paginacao.fimExibido} total={paginacao.total} porPagina={porPagina} onMudarPagina={setPagina} onMudarPorPagina={setPorPagina} rotuloItem="documentos"/>
      <Dialog open={!!evento} onOpenChange={o=>!o&&setEvento(null)}><DialogContent><DialogHeader><DialogTitle>Manifestação do destinatário</DialogTitle></DialogHeader><p className="text-xs break-all">{evento?.chave}</p><Select value={tipo} onValueChange={setTipo}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{MANIFESTACOES.map(([v,l])=><SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>{tipo==='nao_realizada'&&<div><Label>Justificativa *</Label><Textarea value={texto} onChange={e=>setTexto(e.target.value)}/></div>}<DialogFooter><Button variant="outline" onClick={()=>setEvento(null)}>Voltar</Button><Button disabled={busy} onClick={async()=>{if(tipo==='nao_realizada'&&texto.trim().length<15)return toast.error('Informe justificativa com pelo menos 15 caracteres');setBusy(true);try{const r=await FiscalEmissionEngine.executar({acao:'manifestar',unidade_id:unidade,ambiente,chave:evento.chave,evento:tipo,texto});toast[r.aceito?'success':'error'](r.mensagem??(r.aceito?'Manifestação aceita':'Manifestação rejeitada'));setEvento(null);await carregar();}catch(e:any){toast.error(e.message);}finally{setBusy(false);}}}>Confirmar manifestação</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

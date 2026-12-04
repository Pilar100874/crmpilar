import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Boxes, Box, Truck, Plus, Save, Play, Loader2, Search, Trash2, Package, Download, Layers, History } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import { VisualizadorCubagem3D } from '@/components/cubagem/VisualizadorCubagem3D';
import { capacidadeEfetivaPesoKg, formatarCubagem, volumeVeiculoM3, type DadosCubagemProduto, type DadosCubagemVeiculo } from '@/lib/cubagem/calculosCubagem';
import { consolidarVolumes, validarMontagem, volumeDoProduto, type VolumeCarga, type ResultadoCarga } from '@/lib/cubagem/planejamentoCarga';
import { useContextoInterno, baixarCsv, qtd } from '@/lib/estoque/contexto';
import { CVPageHeader } from './CVPageHeader';
import { useEtapasPendentes, useConfirmarSaidaEtapas } from '@/contexts/UnsavedChangesContext';

type Veiculo = DadosCubagemVeiculo & {id:string;name:string;plate:string;unidade_id:string|null};
type Produto = DadosCubagemProduto & {id:string;nome:string;sku:string|null;sku_secundario:string|null};
type Plano = {id:string;nome:string;vehicle_id:string;itens:Json;resultado:Json;updated_at:string};
const novoVolume = (): VolumeCarga => ({id:crypto.randomUUID(),nome:'Novo volume',sku:'',produtoIds:[],quantidade:1,comprimento:0,largura:0,altura:0,peso:0,formato:'retangular',tipo:'caixa',destino:''});
const vazioConsolidacao = {nome:'',tipo:'caixa' as 'caixa'|'palete',comprimento:0,largura:0,altura:0,peso:0};
const normalizar = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export default function CVPlanejamentoCargas() {
 const navigate=useNavigate();const [params]=useSearchParams();const {estabelecimentoId,usuarioId}=useContextoInterno();
 const [veiculos,setVeiculos]=useState<Veiculo[]>([]);const [produtos,setProdutos]=useState<Produto[]>([]);const [planos,setPlanos]=useState<Plano[]>([]);
 const [vehicleId,setVehicleId]=useState(params.get('veiculo')??'');const [nome,setNome]=useState('');const [planId,setPlanId]=useState('');
 const [linhas,setLinhas]=useState<VolumeCarga[]>([]);const [resultado,setResultado]=useState<ResultadoCarga|null>(null);
 const [selecionado,setSelecionado]=useState('');const [selecoes,setSelecoes]=useState<string[]>([]);const [busca,setBusca]=useState('');
 const [carregando,setCarregando]=useState(true);const [simulando,setSimulando]=useState(false);const [salvando,setSalvando]=useState(false);
 const [excluir,setExcluir]=useState<VolumeCarga|null>(null);const [agrupando,setAgrupando]=useState(false);const [grupo,setGrupo]=useState(vazioConsolidacao);
 const [salvo,setSalvo]=useState('');const confirmarSaida=useConfirmarSaidaEtapas();
 const serializado=JSON.stringify({nome,vehicleId,linhas,resultado});
 const pendente=(linhas.length>0||nome.trim().length>0)&&serializado!==salvo;
 useEtapasPendentes('planejamento-carga',pendente,'Planejamento de cargas');
 const worker=useRef<Worker|null>(null);const veiculo=veiculos.find(v=>v.id===vehicleId);const atual=linhas.find(l=>l.id===selecionado);
 const produtosFiltrados=useMemo(()=>{const b=normalizar(busca.trim());return produtos.filter(p=>!b||normalizar(`${p.nome} ${p.sku??''} ${p.sku_secundario??''}`).includes(b)).slice(0,30);},[produtos,busca]);
 const carregarPlanos=async()=>{if(!estabelecimentoId)return;const {data,error}=await supabase.from('cv_cargo_plans').select('id,nome,vehicle_id,itens,resultado,updated_at').eq('estabelecimento_id',estabelecimentoId).order('updated_at',{ascending:false}).limit(100);if(error)throw error;setPlanos(data??[]);};
 useEffect(()=>{if(!estabelecimentoId)return;let ativo=true;(async()=>{try{
  const [v,p]=await Promise.all([
   supabase.from('cv_vehicles').select('id,name,plate,unidade_id,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg').eq('estabelecimento_id',estabelecimentoId).eq('active',true).order('name'),
   (async()=>{const todos:Produto[]=[];for(let inicio=0;;inicio+=1000){const {data,error}=await supabase.from('produtos').select('id,nome,sku:codigo,sku_secundario,formato_geometrico,comprimento,largura,altura,diametro,peso_unitario,tipo_agrupamento,quantidade_por_agrupamento,embalagem_comprimento,embalagem_largura,embalagem_altura,embalagem_peso').eq('estabelecimento_id',estabelecimentoId).order('id').range(inicio,inicio+999);if(error)throw error;todos.push(...(data??[]));if(!data||data.length<1000)break;}return todos;})(),
  ]);if(v.error)throw v.error;if(!ativo)return;setVeiculos(v.data??[]);setProdutos(p);await carregarPlanos();
 }catch{if(ativo)toast.error('Não foi possível carregar os dados de planejamento.');}finally{if(ativo)setCarregando(false);}})();return()=>{ativo=false};},[estabelecimentoId]);
 useEffect(()=>()=>worker.current?.terminate(),[]);
 const invalidar=()=>{worker.current?.terminate();worker.current=null;setSimulando(false);setResultado(null);};
 const alterar=(id:string,d:Partial<VolumeCarga>)=>{invalidar();setLinhas(ls=>ls.map(l=>l.id===id?{...l,...d}:l));};
 const adicionar=(l:VolumeCarga)=>{invalidar();setLinhas(ls=>[...ls,l]);setSelecionado(l.id);};
 const simular=()=>{if(!veiculo)return toast.error('Selecione o veículo.');const erro=validarMontagem(veiculo,linhas);if(erro){const faltante=linhas.find(l=>![l.comprimento,l.largura,l.altura,l.peso].every(n=>Number.isFinite(n)&&n>0));if(faltante)setSelecionado(faltante.id);return toast.error(erro);}invalidar();setSimulando(true);
  const w=new Worker(new URL('../../lib/cubagem/planejamentoCarga.worker.ts',import.meta.url),{type:'module'});worker.current=w;
  w.onmessage=e=>{if(worker.current!==w)return;setSimulando(false);if(e.data.erro)toast.error(e.data.erro);else setResultado(e.data.resultado);w.terminate();worker.current=null;};
  w.onerror=()=>{if(worker.current!==w)return;setSimulando(false);toast.error('Não foi possível calcular a carga.');w.terminate();worker.current=null;};
  w.postMessage({veiculo,linhas});
 };
 const salvar=async()=>{if(!veiculo||!estabelecimentoId||!usuarioId)return toast.error('Selecione o veículo.');if(!nome.trim()){document.getElementById('carga-nome')?.focus();return;}if(!linhas.length)return toast.error('Adicione os volumes da carga.');setSalvando(true);try{
  const base={nome:nome.trim(),vehicle_id:veiculo.id,unidade_id:veiculo.unidade_id,itens:JSON.parse(JSON.stringify(linhas)) as Json,resultado:resultado?JSON.parse(JSON.stringify(resultado)) as Json:null};
  const query=planId?supabase.from('cv_cargo_plans').update(base).eq('id',planId).eq('estabelecimento_id',estabelecimentoId):supabase.from('cv_cargo_plans').insert({...base,estabelecimento_id:estabelecimentoId,criado_por:usuarioId});
  const {data,error}=await query.select('id').single();if(error)throw error;setPlanId(data.id);setSalvo(serializado);await carregarPlanos();toast.success('Planejamento salvo.');
 }catch{toast.error('Não foi possível salvar o planejamento.');}finally{setSalvando(false);}};
 const abrirPlano=(id:string)=>{const p=planos.find(p=>p.id===id);if(!p)return;invalidar();setPlanId(p.id);setNome(p.nome);setVehicleId(p.vehicle_id);setLinhas(p.itens as unknown as VolumeCarga[]);setResultado(p.resultado as unknown as ResultadoCarga|null);setSelecionado('');setSelecoes([]);setAgrupando(false);setSalvo(JSON.stringify({nome:p.nome,vehicleId:p.vehicle_id,linhas:p.itens,resultado:p.resultado}));};
 const novo=()=>{invalidar();setPlanId('');setNome('');setLinhas([]);setSelecionado('');setSelecoes([]);setAgrupando(false);setSalvo('');};
 const iniciarNovo=()=>{if(!confirmarSaida(novo,['planejamento-carga']))novo();};
 const trocarPlano=(id:string)=>{if(!confirmarSaida(()=>abrirPlano(id),['planejamento-carga']))abrirPlano(id);};
 const consolidar=()=>{if(!grupo.nome.trim()||![grupo.comprimento,grupo.largura,grupo.altura,grupo.peso].every(n=>Number.isFinite(n)&&n>0))return toast.error('Informe identificação, medidas e peso bruto da embalagem.');const selecionadas=linhas.filter(l=>selecoes.includes(l.id));if(!selecionadas.length)return;
  const l=consolidarVolumes(selecionadas,grupo);invalidar();setLinhas(ls=>[...ls.filter(l=>!selecoes.includes(l.id)),l]);setSelecionado(l.id);setSelecoes([]);setAgrupando(false);
 };
 const exportar=()=>{if(!resultado)return;baixarCsv(`${nome||'planejamento-carga'}.csv`,[['Volume','Veículo','X (cm)','Y (cm)','Z (cm)','Comprimento (cm)','Largura (cm)','Altura (cm)','Peso (kg)','Situação'],...resultado.posicoes.map(p=>[p.nome,veiculo?.plate??'',p.x,p.y,p.z,p.comprimento,p.largura,p.altura,p.peso,'Alocado']),...resultado.pendentes.map(p=>[`${p.nome} (${p.quantidade})`,veiculo?.plate??'','','','','','','','',p.motivo])]);};
 const totalVolumes=linhas.reduce((n,l)=>n+(Number(l.quantidade)||0),0);const pendentes=resultado?.pendentes.reduce((n,p)=>n+p.quantidade,0)??0;
 const dadosCena=resultado?.veiculo??veiculo;
 return <div className="min-w-0 space-y-4">
  <CVPageHeader icon={Boxes} title="Planejamento de Cargas 3D" actions={<><Button variant="outline" onClick={iniciarNovo}><Plus className="mr-2 h-4 w-4"/>Novo planejamento</Button><Button variant="outline" onClick={()=>navigate(`/controle-veiculos/cubagem${vehicleId?`?veiculo=${vehicleId}`:''}`)}><Truck className="mr-2 h-4 w-4"/>Cubagem e peso</Button><Button disabled={salvando||simulando||!linhas.length} onClick={salvar}>{salvando?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Save className="mr-2 h-4 w-4"/>}Salvar</Button></>}/>
  <div className="grid gap-3 md:grid-cols-3">
   <div className="space-y-1.5"><Label htmlFor="carga-nome">Nome do planejamento *</Label><Input id="carga-nome" value={nome} onChange={e=>setNome(e.target.value)} placeholder="Identificação da carga"/></div>
   <div className="space-y-1.5"><Label>Veículo *</Label><Select value={vehicleId} onValueChange={id=>{invalidar();setVehicleId(id);}}><SelectTrigger aria-label="Veículo da carga"><SelectValue placeholder="Selecione o veículo"/></SelectTrigger><SelectContent>{veiculos.map(v=><SelectItem key={v.id} value={v.id}>{v.plate} · {v.name}</SelectItem>)}</SelectContent></Select></div>
   <div className="space-y-1.5"><Label className="flex items-center gap-1"><History className="h-3.5 w-3.5"/>Planejamentos salvos</Label><Select value={planId} onValueChange={trocarPlano}><SelectTrigger aria-label="Planejamentos salvos"><SelectValue placeholder="Abrir planejamento"/></SelectTrigger><SelectContent>{planos.map(p=><SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent></Select></div>
  </div>
  {carregando?<div className="py-8 text-muted-foreground flex gap-2"><Loader2 className="h-4 w-4 animate-spin"/>Carregando produtos e veículos…</div>:<>
   <div className="flex flex-wrap items-center justify-between gap-2 border-y py-3">
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{veiculo?.plate??'Nenhum veículo'}</span><span>{formatarCubagem(veiculo?volumeVeiculoM3(veiculo):null)}</span><span>Capacidade: {qtd(veiculo?capacidadeEfetivaPesoKg(veiculo):null)} kg</span></div>
    <div className="flex gap-2"><Button variant="outline" size="sm" disabled={!resultado} onClick={exportar} title="Exportar posições"><Download className="mr-1 h-4 w-4"/>Exportar</Button><Button size="sm" onClick={simular} disabled={simulando||!veiculo||!linhas.length}>{simulando?<Loader2 className="mr-1 h-4 w-4 animate-spin"/>:<Play className="mr-1 h-4 w-4"/>}Simular carga</Button></div>
   </div>
   <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(240px,0.65fr)_minmax(0,1.35fr)]">
    <aside className="min-w-0 space-y-3">
     <div className="flex items-center justify-between"><h2 className="font-semibold text-sm flex gap-2 items-center"><Package className="h-4 w-4"/>Mercadorias</h2><Badge variant="secondary">{totalVolumes} volumes</Badge></div>
     <div className="relative"><Search className="absolute left-2.5 top-3 h-4 w-4 text-muted-foreground"/><Input aria-label="Buscar produtos para carga" placeholder="Nome, SKU ou SKU secundário" value={busca} onChange={e=>setBusca(e.target.value)} className="pl-9"/></div>
     <div className="max-h-48 overflow-y-auto border rounded-md divide-y">
      {produtosFiltrados.map(p=><div key={p.id} className="flex min-w-0 items-center gap-2 p-2"><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium" title={p.nome}>{p.nome}</p><p className="text-[11px] text-muted-foreground truncate">{p.sku||p.sku_secundario||'Sem SKU'}</p></div><Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title={`Adicionar ${p.nome}`} onClick={()=>adicionar(volumeDoProduto(p))}><Plus className="h-4 w-4"/></Button></div>)}
      {!produtosFiltrados.length&&<p className="p-3 text-xs text-muted-foreground">Nenhum produto encontrado.</p>}
     </div>
     <Button variant="outline" size="sm" className="w-full" onClick={()=>adicionar(novoVolume())}><Plus className="mr-1 h-4 w-4"/>Volume avulso / embalagem</Button>
     <div className="flex items-center justify-between gap-2 border-t pt-3"><h2 className="text-sm font-semibold">Volumes da carga</h2><Button size="sm" variant="outline" disabled={!selecoes.length} onClick={()=>{setGrupo({...vazioConsolidacao,peso:linhas.filter(l=>selecoes.includes(l.id)).reduce((n,l)=>n+l.peso*l.quantidade,0)});setAgrupando(true);}}><Layers className="mr-1 h-3.5 w-3.5"/>Consolidar</Button></div>
     <div className="max-h-80 overflow-y-auto divide-y border rounded-md">
      {linhas.map(l=><div key={l.id} className={`flex min-w-0 items-center gap-2 p-2 ${l.id===selecionado?'bg-primary/10':''}`}><Checkbox aria-label={`Selecionar ${l.nome}`} checked={selecoes.includes(l.id)} onCheckedChange={v=>setSelecoes(s=>v?[...s,l.id]:s.filter(id=>id!==l.id))}/><Button variant="ghost" className="h-auto flex-1 min-w-0 justify-start p-1 text-left" onClick={()=>{setSelecionado(l.id);setAgrupando(false);}}><span className="min-w-0"><span className="block truncate text-xs font-medium">{l.nome}</span><span className="block text-[11px] text-muted-foreground">{l.quantidade} × {l.tipo==='individual'?'item':l.tipo} · {qtd(l.peso*l.quantidade)} kg</span></span></Button><Button size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-destructive" title={`Remover ${l.nome}`} onClick={()=>setExcluir(l)}><Trash2 className="h-3.5 w-3.5"/></Button></div>)}
      {!linhas.length&&<div className="py-10 text-center text-muted-foreground"><Box className="mx-auto mb-2 h-8 w-8"/><p className="text-xs">Nenhum volume adicionado.</p></div>}
     </div>
    </aside>
    <div className="min-w-0 space-y-3">
     <VisualizadorCubagem3D modo="veiculo" comprimento={dadosCena?.comprimento_interno_cm} largura={dadosCena?.largura_interna_cm} altura={dadosCena?.altura_interna_cm} posicoes={resultado?.posicoes??[]} selecionado={selecionado} onSelecionar={id=>{setSelecionado(id);setAgrupando(false);}} titulo={resultado?'Distribuição da carga':'Compartimento de carga'}/>
     <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y py-3">
      {[['Alocados',resultado?`${resultado.posicoes.length} / ${totalVolumes}`:'—'],['Peso carregado',resultado?`${qtd(resultado.peso)} kg`:'—'],['Ocupação',resultado?`${qtd(resultado.ocupacao)}%`:'—'],['Pendentes',resultado?String(pendentes):'—']].map(([label,value])=><div key={label} className="min-w-0"><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-lg font-semibold truncate">{value}</p></div>)}
     </div>
     <div className="text-xs text-muted-foreground space-y-1"><p>Restrição: volumes apoiados no piso, sem empilhamento automático. Cilindros reservam uma área retangular conservadora.</p><p>Peso por eixo e resistência da embalagem não avaliados. A simulação não substitui a conferência operacional.</p></div>
     {resultado&&resultado.pendentes.length>0&&<div className="border-l-2 border-destructive pl-3 space-y-1"><h3 className="text-sm font-medium">Volumes não alocados</h3>{resultado.pendentes.map((p,i)=><p key={i} className="text-xs text-muted-foreground">{p.quantidade} × {p.nome}: {p.motivo}</p>)}</div>}
     {agrupando?<section className="border-t pt-4 space-y-3"><h3 className="text-sm font-semibold">Consolidar {selecoes.length} itens em uma embalagem</h3><div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="grupo-nome">Identificação *</Label><Input id="grupo-nome" value={grupo.nome} onChange={e=>setGrupo(g=>({...g,nome:e.target.value}))}/></div><div><Label>Tipo</Label><Select value={grupo.tipo} onValueChange={tipo=>setGrupo(g=>({...g,tipo:tipo as 'caixa'|'palete'}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="caixa">Caixa</SelectItem><SelectItem value="palete">Palete</SelectItem></SelectContent></Select></div>{(['comprimento','largura','altura','peso'] as const).map(c=><div key={c}><Label htmlFor={`grupo-${c}`}>{c==='peso'?'Peso bruto (kg)':`${c[0].toUpperCase()}${c.slice(1)} (cm)`} *</Label><Input id={`grupo-${c}`} type="number" min="0.01" step="0.01" value={grupo[c]||''} onChange={e=>setGrupo(g=>({...g,[c]:Number(e.target.value)}))}/></div>)}</div><div className="flex gap-2"><Button onClick={consolidar}>Confirmar embalagem</Button><Button variant="outline" onClick={()=>setAgrupando(false)}>Cancelar</Button></div></section>:atual&&<section className="border-t pt-4 space-y-3"><h3 className="text-sm font-semibold">Dados do volume</h3><div className="grid gap-3 sm:grid-cols-2"><div className="sm:col-span-2"><Label htmlFor="volume-nome">Identificação *</Label><Input id="volume-nome" value={atual.nome} onChange={e=>alterar(atual.id,{nome:e.target.value})}/></div><div><Label htmlFor="volume-quantidade">Quantidade de volumes *</Label><Input id="volume-quantidade" type="number" min="1" step="1" value={atual.quantidade} onChange={e=>alterar(atual.id,{quantidade:Number(e.target.value)})}/></div><div><Label>Separação</Label><Select value={atual.tipo} onValueChange={tipo=>alterar(atual.id,{tipo:tipo as VolumeCarga['tipo'],formato:tipo==='individual'?atual.formato:'retangular'})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="individual">Individual</SelectItem><SelectItem value="caixa">Caixa</SelectItem><SelectItem value="palete">Palete</SelectItem></SelectContent></Select></div>{(['comprimento','largura','altura','peso'] as const).map(c=><div key={c}><Label htmlFor={`volume-${c}`}>{c==='peso'?'Peso por volume (kg)':`${c[0].toUpperCase()}${c.slice(1)} (cm)`} *</Label><Input id={`volume-${c}`} type="number" min="0.01" step="0.01" value={atual[c]||''} onChange={e=>alterar(atual.id,{[c]:Number(e.target.value)})}/></div>)}<div className="sm:col-span-2"><Label htmlFor="volume-destino">Destino / pedido</Label><Input id="volume-destino" value={atual.destino} onChange={e=>alterar(atual.id,{destino:e.target.value})}/></div></div></section>}
    </div>
   </div>
  </>}
  <DeleteConfirmDialog open={!!excluir} onOpenChange={v=>{if(!v)setExcluir(null)}} onConfirm={()=>{if(!excluir)return;invalidar();setLinhas(ls=>ls.filter(l=>l.id!==excluir.id));setSelecoes(s=>s.filter(id=>id!==excluir.id));setExcluir(null);}} title="Remover volume da carga?" description={`O volume ${excluir?.nome??''} será removido deste planejamento. O cadastro e o estoque não serão alterados.`}/>
 </div>;
}

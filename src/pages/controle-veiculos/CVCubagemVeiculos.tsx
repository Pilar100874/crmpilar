import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Truck, Save, Boxes, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { VeiculoCubagemTab } from '@/components/cv/VeiculoCubagemTab';
import { validarCubagemVeiculo, type DadosCubagemVeiculo } from '@/lib/cubagem/calculosCubagem';
import { CVPageHeader } from './CVPageHeader';
import { useContextoInterno } from '@/lib/estoque/contexto';
import { useUnsavedChanges, useConfirmarSaidaEtapas } from '@/contexts/UnsavedChangesContext';

type Veiculo = DadosCubagemVeiculo & { id: string; name: string; plate: string };
const campos = ['comprimento_interno_cm','largura_interna_cm','altura_interna_cm','capacidade_peso_kg','tara_kg','peso_bruto_maximo_kg'] as const;
export default function CVCubagemVeiculos() {
 const [params, setParams] = useSearchParams(); const navigate=useNavigate();
 const [veiculos,setVeiculos]=useState<Veiculo[]>([]); const [dados,setDados]=useState<DadosCubagemVeiculo>({});
 const [salvando,setSalvando]=useState(false); const [carregando,setCarregando]=useState(true);
 const {estabelecimentoId}=useContextoInterno(); const id=params.get('veiculo') ?? '';
 const veiculoOriginal=veiculos.find(v=>v.id===id);
 const assinatura=(d:DadosCubagemVeiculo)=>JSON.stringify(campos.map(c=>d[c]===null||d[c]===undefined||String(d[c]).trim()===''?null:Number(d[c])));
 const pendente=!!veiculoOriginal&&assinatura(dados)!==assinatura(veiculoOriginal);
 const confirmarSaida=useConfirmarSaidaEtapas();
 useUnsavedChanges('cubagem-veiculo',pendente,undefined,'Cubagem e peso do veículo');
 const trocarVeiculo=(v:string)=>{if(!confirmarSaida(()=>setParams({veiculo:v}),['cubagem-veiculo']))setParams({veiculo:v});};
 useEffect(()=>{ if(!estabelecimentoId) return; let ativo=true; (async()=>{
  const {data,error}=await supabase.from('cv_vehicles').select('id,name,plate,comprimento_interno_cm,largura_interna_cm,altura_interna_cm,capacidade_peso_kg,tara_kg,peso_bruto_maximo_kg').eq('estabelecimento_id',estabelecimentoId).order('name');
  if(!ativo)return; if(error)toast.error('Não foi possível carregar os veículos.');else setVeiculos(data??[]);setCarregando(false);
 })(); return()=>{ativo=false}; },[estabelecimentoId]);
 useEffect(()=>{const v=veiculos.find(v=>v.id===id);setDados(v??{});},[id,veiculos]);
 const salvar=async()=>{
  if(!id||!estabelecimentoId)return; const erro=validarCubagemVeiculo(dados);if(erro)return toast.error(erro);
  setSalvando(true);const payload=Object.fromEntries(campos.map(c=>[c,dados[c]===null||dados[c]===undefined||String(dados[c]).trim()===''?null:Number(dados[c])])) as Partial<Record<typeof campos[number], number | null>>;
  const {data,error}=await supabase.from('cv_vehicles').update(payload).eq('id',id).eq('estabelecimento_id',estabelecimentoId).select('id').single();
  setSalvando(false);if(error||!data)return toast.error('Não foi possível salvar as medidas.');setVeiculos(vs=>vs.map(v=>v.id===id?{...v,...payload}:v));toast.success('Cubagem e peso do veículo salvos.');
 };
 return <div className="space-y-5 min-w-0">
  <CVPageHeader icon={Truck} title="Cubagem e peso dos veículos" actions={<><Button variant="outline" onClick={()=>navigate(`/controle-veiculos/cargas${id?`?veiculo=${id}`:''}`)}><Boxes className="mr-2 h-4 w-4"/>Montar carga</Button><Button disabled={!id||salvando} onClick={salvar}>{salvando?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Save className="mr-2 h-4 w-4"/>}Salvar medidas</Button></>} />
  <div className="space-y-2 max-w-lg"><Label>Veículo</Label><Select value={id} onValueChange={trocarVeiculo}><SelectTrigger aria-label="Veículo para cubagem"><SelectValue placeholder="Selecione o veículo"/></SelectTrigger><SelectContent>{veiculos.map(v=><SelectItem key={v.id} value={v.id}>{v.plate} · {v.name}</SelectItem>)}</SelectContent></Select></div>
  {carregando?<p className="text-muted-foreground">Carregando veículos…</p>:id&&veiculos.some(v=>v.id===id)?<VeiculoCubagemTab dados={dados} onChange={d=>setDados(atual=>({...atual,...d}))}/>:<div className="py-14 text-center text-muted-foreground"><Truck className="mx-auto mb-3 h-10 w-10"/>{veiculos.length?'Selecione um veículo.':'Nenhum veículo cadastrado.'}<Button className="mt-4 mx-auto block" variant="outline" onClick={()=>navigate('/controle-veiculos/veiculos')}>Cadastro de veículos</Button></div>}
 </div>;
}

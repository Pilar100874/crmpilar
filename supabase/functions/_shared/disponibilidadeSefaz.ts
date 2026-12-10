export const FONTE_SEFAZ = 'https://www.nfe.fazenda.gov.br/portal/disponibilidade.aspx';
export const ESTADOS_SEFAZ = [
  ['AC','Acre','SVRS'],['AL','Alagoas','SVRS'],['AP','Amapá','SVRS'],['AM','Amazonas','AM'],
  ['BA','Bahia','BA'],['CE','Ceará','SVRS'],['DF','Distrito Federal','SVRS'],['ES','Espírito Santo','SVRS'],
  ['GO','Goiás','GO'],['MA','Maranhão','SVAN'],['MT','Mato Grosso','MT'],['MS','Mato Grosso do Sul','MS'],
  ['MG','Minas Gerais','MG'],['PA','Pará','SVRS'],['PB','Paraíba','SVRS'],['PR','Paraná','PR'],
  ['PE','Pernambuco','PE'],['PI','Piauí','SVRS'],['RJ','Rio de Janeiro','SVRS'],['RN','Rio Grande do Norte','SVRS'],
  ['RS','Rio Grande do Sul','RS'],['RO','Rondônia','SVRS'],['RR','Roraima','SVRS'],['SC','Santa Catarina','SVRS'],
  ['SP','São Paulo','SP'],['SE','Sergipe','SVRS'],['TO','Tocantins','SVRS'],
] as const;
export const SERVICOS_SEFAZ = [
  {nome:'Autorização', coluna:1}, {nome:'Retorno da autorização', coluna:2},
  {nome:'Inutilização', coluna:3}, {nome:'Consulta de protocolo', coluna:4},
  {nome:'Status do serviço', coluna:5}, {nome:'Recepção de eventos', coluna:8},
] as const;
export type StatusSefaz = 'online' | 'instavel' | 'offline' | 'desconhecido';
export type ServicoSefaz = {nome:string; status:StatusSefaz};
export type EstadoSefaz = {uf:string; nome:string; autorizador:string; status:StatusSefaz; servicos:ServicoSefaz[]};
export type DisponibilidadeSefaz = {fonte:string; ambiente:'producao'; verificadoEm:string | null; consultadoEm:string; estados:EstadoSefaz[]; aviso?:string};
export function disponibilidadeNaoConfirmada(agora=new Date()):DisponibilidadeSefaz {
  return {
    fonte:FONTE_SEFAZ, ambiente:'producao', verificadoEm:null, consultadoEm:agora.toISOString(),
    aviso:'O Portal Nacional da NF-e não respondeu à consulta. A disponibilidade dos estados não foi confirmada. Consulte o link oficial ou tente novamente mais tarde.',
    estados:ESTADOS_SEFAZ.map(([uf,nome,autorizador])=>({uf,nome,autorizador,status:'desconhecido',servicos:SERVICOS_SEFAZ.map(s=>({nome:s.nome,status:'desconhecido'}))})),
  };
}
export function statusDoIndicador(html:string):StatusSefaz {
  const imagens = [...html.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
  if(imagens.some(i=>/bola_vermelha/i.test(i))) return 'offline';
  if(imagens.some(i=>/bola_amarela/i.test(i))) return 'instavel';
  if(imagens.some(i=>/bola_verde/i.test(i))) return 'online';
  return 'desconhecido';
}
export function statusDosServicos(servicos:ServicoSefaz[]):StatusSefaz {
  if(servicos.some(s=>s.status==='offline')) return 'offline';
  if(servicos.some(s=>s.status==='instavel')) return 'instavel';
  if(!servicos.length || servicos.some(s=>s.status==='desconhecido')) return 'desconhecido';
  return 'online';
}
export function disponibilidadeAntiga(verificadoEm:string | null, agora=Date.now()) {
  if(!verificadoEm) return true;
  const idade=agora-Date.parse(verificadoEm);
  return !Number.isFinite(idade) || idade< -60000 || idade>15*60000;
}
export function lerDisponibilidadeSefaz(html:string, agora=new Date()):DisponibilidadeSefaz {
  const tabela=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]).find(t=>/Autorizador/i.test(t)&&/Autoriza[çc][ãa]o4/i.test(t));
  if(!tabela) throw new Error('O Portal Nacional da NF-e não retornou a tabela de disponibilidade.');
  const data=tabela.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  const verificadoEm=data ? new Date(`${data[3]}-${data[2]}-${data[1]}T${data[4]}:${data[5]}:${data[6]}-03:00`).toISOString() : null;
  const autores=new Map<string,ServicoSefaz[]>();
  for(const linha of tabela.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const celulas=[...linha[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1]);
    const autor=celulas[0]?.replace(/<[^>]*>/g,'').trim().toUpperCase();
    if(autor) autores.set(autor,SERVICOS_SEFAZ.map(s=>({nome:s.nome,status:statusDoIndicador(celulas[s.coluna]??'')})));
  }
  if(!ESTADOS_SEFAZ.some(e=>autores.has(e[2]))) throw new Error('O Portal Nacional da NF-e não retornou os autorizadores.');
  const estados=ESTADOS_SEFAZ.map(([uf,nome,autorizador])=>{
    const servicos=autores.get(autorizador)??SERVICOS_SEFAZ.map(s=>({nome:s.nome,status:'desconhecido' as const}));
    return {uf,nome,autorizador,status:statusDosServicos(servicos),servicos};
  });
  return {fonte:FONTE_SEFAZ,ambiente:'producao',verificadoEm,consultadoEm:agora.toISOString(),estados};
}
import {createClient} from 'npm:@supabase/supabase-js@2';
import {corsHeaders} from 'npm:@supabase/supabase-js@2/cors';
import {FONTE_SEFAZ, lerDisponibilidadeSefaz, disponibilidadeNaoConfirmada, type DisponibilidadeSefaz} from '../_shared/disponibilidadeSefaz.ts';
let cache:{data:DisponibilidadeSefaz; expira:number} | null=null;
let consulta:Promise<DisponibilidadeSefaz> | null=null;
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
async function lerPortal(client?:Deno.HttpClient) {
  let url=FONTE_SEFAZ;
  const cookies=new Map<string,string>();
  for(let i=0;i<5;i++) {
    const resposta=await fetch(url,{client,redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Cookie:[...cookies.values()].join('; ')}});
    for(const cookie of resposta.headers.getSetCookie()) {
      const par=cookie.split(';')[0];
      cookies.set(par.split('=')[0],par);
    }
    if(resposta.status>=300&&resposta.status<400) {
      const location=resposta.headers.get('location');
      await resposta.body?.cancel();
      if(!location) throw new Error('Redirecionamento inválido do Portal Nacional.');
      const destino=new URL(location,url);
      if(destino.origin!==new URL(FONTE_SEFAZ).origin) throw new Error('Destino não permitido.');
      url=destino.href;
      continue;
    }
    if(!resposta.ok) {await resposta.body?.cancel();throw new Error('O Portal Nacional da NF-e está indisponível para consulta.');}
    return await resposta.text();
  }
  throw new Error('O Portal Nacional da NF-e não completou a consulta.');
}
async function consultarPortal() {
  let html:string;
  const direto=Deno.createHttpClient({http2:false});
  try { html=await lerPortal(direto); }
  catch {
    // O portal pode omitir o intermediário YR2. Acrescentar a CA oficial não desativa a validação TLS.
    const cert=await fetch('https://letsencrypt.org/certs/gen-y/int-yr2.pem',{signal:AbortSignal.timeout(10000)});
    if(!cert.ok) throw new Error('Não foi possível validar a conexão segura com o Portal Nacional da NF-e.');
    const pem=await cert.text();
    if(!pem.includes('-----BEGIN CERTIFICATE-----')) throw new Error('Certificado intermediário indisponível.');
    const client=Deno.createHttpClient({caCerts:[pem],http2:false});
    try { html=await lerPortal(client); }
    finally { client.close(); }
  }
  finally { direto.close(); }
  const data=lerDisponibilidadeSefaz(html);
  cache={data,expira:Date.now()+60000};
  return data;
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST') return json({error:'Método não permitido'},405);
  try {
    const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY');
    if(!url||!key) throw new Error('Consulta fiscal não configurada.');
    const authorization=req.headers.get('Authorization')??'';
    const sb=createClient(url,key,{global:{headers:{Authorization:authorization}}});
    const {data,error}=await sb.auth.getClaims(authorization.replace(/^Bearer /i,''));
    if(error||!data?.claims?.sub) return json({error:'Não autenticado'},401);
    let body:unknown;
    try {body=await req.json();} catch {return json({error:'Corpo da consulta deve ser um objeto JSON vazio'},400);}
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length) return json({error:'Consulta não aceita parâmetros'},400);
    if(cache&&cache.expira>Date.now()) return json(cache.data);
    if(!consulta) consulta=consultarPortal().catch(()=>{
      // A falha da fonte não comprova indisponibilidade da SEFAZ nem é falha do aplicativo.
      const data=disponibilidadeNaoConfirmada();
      cache={data,expira:Date.now()+60000};
      return data;
    }).finally(()=>{consulta=null;});
    return json(await consulta);
  } catch {return json({error:'Não foi possível iniciar a consulta fiscal. Tente novamente.'},500);}
});
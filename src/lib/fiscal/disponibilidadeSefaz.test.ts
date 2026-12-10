import {describe,it,expect} from 'vitest';
import {lerDisponibilidadeSefaz, statusDoIndicador, disponibilidadeAntiga, disponibilidadeNaoConfirmada} from '../../../supabase/functions/_shared/disponibilidadeSefaz';
const celula=(cor:string)=>`<td><img src="imagens/bola_${cor}_P.png"></td>`;
const linha=(autor:string,cor='verde')=>`<tr><td>${autor}</td>${Array.from({length:5},()=>celula(cor)).join('')}<td>-</td>${celula('verde')}${celula(cor)}</tr>`;
const tabela=(linhas:string)=>`<table><caption>Última Verificação: 10/12/2026 15:59:04</caption><tr><th>Autorizador</th><th>Autorização4</th></tr>${linhas}</table>`;
describe('Disponibilidade nacional SEFAZ',()=>{
  it('falha do portal mantém todos os estados e serviços não confirmados, sem inventar verificação',()=>{
    const d=disponibilidadeNaoConfirmada(new Date('2026-12-10T19:34:00Z'));
    expect(d.estados).toHaveLength(27);
    expect(d.estados.every(e=>e.status==='desconhecido'&&e.servicos.every(s=>s.status==='desconhecido'))).toBe(true);
    expect(d.verificadoEm).toBeNull();
    expect(d.consultadoEm).toBe('2026-12-10T19:34:00.000Z');
    expect(d.aviso).toBeTruthy();
    expect(d).not.toHaveProperty('error');
  });
  it('inclui os 26 estados e o DF e resolve autorizadores compartilhados',()=>{
    const d=lerDisponibilidadeSefaz(tabela(linha('SP')+linha('SVRS')+linha('SVAN','vermelha')));
    expect(d.estados).toHaveLength(27);
    expect(new Set(d.estados.map(e=>e.uf)).size).toBe(27);
    expect(d.estados.find(e=>e.uf==='DF')).toMatchObject({autorizador:'SVRS',status:'online'});
    expect(d.estados.find(e=>e.uf==='MA')).toMatchObject({autorizador:'SVAN',status:'offline'});
    expect(d.estados.find(e=>e.uf==='AM')?.status).toBe('desconhecido');
  });
  it('interpreta indicadores oficiais sem transformar ausência em offline',()=>{
    expect(statusDoIndicador(celula('verde'))).toBe('online');
    expect(statusDoIndicador(celula('amarela'))).toBe('instavel');
    expect(statusDoIndicador(celula('vermelha'))).toBe('offline');
    expect(statusDoIndicador('<span></span>')).toBe('desconhecido');
    expect(()=>lerDisponibilidadeSefaz('Falha de acesso')).toThrow();
  });
  it('um serviço com falha impede rotular o estado como online',()=>{
    const l=linha('SP').replace(celula('verde'),celula('vermelha'));
    const sp=lerDisponibilidadeSefaz(tabela(l)).estados.find(e=>e.uf==='SP');
    expect(sp?.status).toBe('offline');
    expect(sp?.servicos.find(s=>s.nome==='Status do serviço')?.status).toBe('online');
  });
  it('preserva o horário oficial de Brasília e marca consulta antiga',()=>{
    const d=lerDisponibilidadeSefaz(tabela(linha('SP')));
    expect(d.verificadoEm).toBe('2026-12-10T18:59:04.000Z');
    expect(disponibilidadeAntiga(d.verificadoEm,Date.parse('2026-12-10T19:09:04Z'))).toBe(false);
    expect(disponibilidadeAntiga(d.verificadoEm,Date.parse('2026-12-10T19:15:04Z'))).toBe(true);
    expect(disponibilidadeAntiga(null)).toBe(true);
  });
});
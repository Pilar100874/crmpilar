import { describe, expect, it } from 'vitest';
import { simularCarga, volumeDoProduto, consolidarVolumes, avaliarSegurancaCarga } from './planejamentoCarga';
const veiculo = { comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220, capacidade_peso_kg: 8000 };
const linha = { id:'1', nome:'Caixa', sku:'1', produtoIds:['p1'], quantidade:2, comprimento:120, largura:100, altura:80, peso:30, formato:'retangular' as const, tipo:'caixa' as const, destino:'' };
describe('montagem de carga', () => {
 it('usa medidas da caixa, ignorando produto individual', () => {
  const v=volumeDoProduto({id:'p',nome:'Item',comprimento:999,largura:999,altura:999,tipo_agrupamento:'caixa',quantidade_por_agrupamento:12,embalagem_comprimento:120,embalagem_largura:100,embalagem_altura:80,embalagem_peso:30});
  expect([v.comprimento,v.largura,v.altura,v.peso]).toEqual([120,100,80,30]);
 });
 it('consolida vários itens num único palete sem somar suas dimensões', () => {
  const v=consolidarVolumes([linha,{...linha,id:'2',produtoIds:['p2']}],{nome:'Palete',tipo:'palete',comprimento:120,largura:100,altura:150,peso:100});
  expect(v.produtoIds).toEqual(['p1','p2']);expect(v.quantidade).toBe(1);expect(v.altura).toBe(150);
 });
 it('aloca volumes sem sobreposição e sem flutuar', () => {
  const r=simularCarga(veiculo,[{...linha,quantidade:12}]);expect(r.posicoes.length).toBe(12);
  for (const p of r.posicoes) {expect(p.y).toBe(0);expect(p.x+p.largura).toBeLessThanOrEqual(240);expect(p.z+p.comprimento).toBeLessThanOrEqual(600);}
  for (const [i,a] of r.posicoes.entries()) for(const b of r.posicoes.slice(i+1)) expect(a.x+a.largura<=b.x||b.x+b.largura<=a.x||a.z+a.comprimento<=b.z||b.z+b.comprimento<=a.z).toBe(true);
 });
 it('rejeita volumes maiores que o veículo', () => {const r=simularCarga(veiculo,[{...linha,altura:221}]);expect(r.posicoes).toHaveLength(0);expect(r.pendentes[0].quantidade).toBe(2);});
 it('respeita capacidade útil e PBT menos tara', () => {const r=simularCarga({...veiculo,capacidade_peso_kg:100,tara_kg:1000,peso_bruto_maximo_kg:1040},[linha]);expect(r.peso).toBe(30);expect(r.capacidade).toBe(40);expect(r.pendentes[0].motivo).toBe('Limite de peso atingido');});
 it('informa falta de espaço sem empilhar sem resistência conhecida', () => {const r=simularCarga(veiculo,[{...linha,quantidade:13}]);expect(r.posicoes).toHaveLength(12);expect(r.pendentes[0].motivo).toBe('Sem espaço livre no piso');});
 it('exige peso e medidas para simular', () => {expect(()=>simularCarga(veiculo,[{...linha,peso:0}])).toThrow('Informe medidas e peso');});
 it('representa cilindros com envelope conservador', () => {const v=volumeDoProduto({id:'p',nome:'Tambor',formato_geometrico:'cilindrico',diametro:60,altura:100,peso_unitario:40});expect([v.comprimento,v.largura,v.altura]).toEqual([60,60,100]);});
 it('empilha em duas camadas quando o produto permite empilhar sem limite de peso', () => {
  const r = simularCarga(veiculo, [{ ...linha, quantidade: 24, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null }]);
  expect(r.posicoes).toHaveLength(24);
  expect(r.pendentes).toHaveLength(0);
  const noPiso = r.posicoes.filter(p => p.y === 0);
  const empilhadas = r.posicoes.filter(p => p.y === 80);
  expect(noPiso).toHaveLength(12);
  expect(empilhadas).toHaveLength(12);
 });
 it('respeita o peso máximo suportado em cima somando camadas acumuladas', () => {
  // Compartimento cabe apenas 1 caixa na base (120x100) e altura 300 (até 3 camadas de altura 80)
  const bauPequeno = { comprimento_interno_cm: 120, largura_interna_cm: 100, altura_interna_cm: 300, capacidade_peso_kg: 1000 };
  // Cada caixa pesa 30 kg e suporta no máximo 50 kg em cima -> só cabe 1 caixa em cima (30 kg <= 50), não 2 (60 kg > 50)
  const r = simularCarga(bauPequeno, [{ ...linha, quantidade: 3, peso: 30, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: 50 }]);
  expect(r.posicoes).toHaveLength(2);
  expect(r.posicoes.map(p => p.y).sort((a, b) => a - b)).toEqual([0, 80]);
  expect(r.pendentes[0].quantidade).toBe(1);
 });
 it('coloca volume não empilhável em cima de base empilhável respeitando o limite de peso', () => {
  const bauPequeno = { comprimento_interno_cm: 120, largura_interna_cm: 100, altura_interna_cm: 200, capacidade_peso_kg: 1000 };
  const base = { ...linha, id: 'base', nome: 'Base', quantidade: 1, peso: 40, altura: 80, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: 35 };
  const topo = { ...linha, id: 'topo', nome: 'Topo', quantidade: 1, peso: 25, altura: 80, permiteEmpilharEmCima: false, pesoMaximoEmCimaKg: null };
  const r = simularCarga(bauPequeno, [topo, base]);
  expect(r.posicoes).toHaveLength(2);
  const posBase = r.posicoes.find(p => p.linhaId === 'base')!;
  const posTopo = r.posicoes.find(p => p.linhaId === 'topo')!;
  expect(posBase.y).toBe(0);
  expect(posTopo.y).toBe(80);
  expect(posBase.sequencia!).toBeLessThan(posTopo.sequencia!);
 });
 it('herda regras de empilhamento do cadastro do produto em volumeDoProduto', () => {
  const v = volumeDoProduto({ id: 'p', nome: 'Caixa', comprimento: 60, largura: 40, altura: 40, peso_unitario: 10, permite_empilhamento_acima: true, peso_maximo_empilhamento_kg: 80 });
  expect(v.permiteEmpilharEmCima).toBe(true);
  expect(v.pesoMaximoEmCimaKg).toBe(80);
 });
 it('recusa volume mais alto que o baú quando exige lado para cima e aloca deitado quando permite qualquer ângulo', () => {
  const bauBaixo = { comprimento_interno_cm: 240, largura_interna_cm: 120, altura_interna_cm: 100, capacidade_peso_kg: 1000 };
  const tuboAlto = { ...linha, id: 'alto', nome: 'Tubo alto', comprimento: 50, largura: 50, altura: 180, peso: 20, quantidade: 2 };

  const travado = simularCarga(bauBaixo, [{ ...tuboAlto, permiteQualquerAngulo: false }]);
  expect(travado.posicoes).toHaveLength(0);
  expect(travado.pendentes[0].motivo).toBe('Dimensões maiores que o compartimento');

  const livre = simularCarga(bauBaixo, [{ ...tuboAlto, permiteQualquerAngulo: true }]);
  expect(livre.posicoes).toHaveLength(2);
  expect(livre.pendentes).toHaveLength(0);
  expect(livre.posicoes.every(p => p.altura === 50)).toBe(true);
 });
 it('define eixoCilindro ao deitar cilindro quando permite qualquer ângulo e herda flag em volumeDoProduto', () => {
  const v = volumeDoProduto({
   id: 'c1', nome: 'Bobina longa', formato_geometrico: 'cilindrico', diametro: 60, altura: 150, peso_unitario: 40,
   permite_girar_qualquer_angulo: true,
  });
  expect(v.permiteQualquerAngulo).toBe(true);
  const bauBaixo = { comprimento_interno_cm: 200, largura_interna_cm: 120, altura_interna_cm: 100, capacidade_peso_kg: 1000 };
  const r = simularCarga(bauBaixo, [v]);
  expect(r.posicoes).toHaveLength(1);
  expect(r.posicoes[0].altura).toBe(60);
  expect(['x', 'z']).toContain(r.posicoes[0].eixoCilindro);
 });
 it('respeita sentido obrigatório longitudinal e transversal sem girar o volume automaticamente', () => {
  const caixa = { ...linha, id: 's1', nome: 'Caixa longa', comprimento: 180, largura: 80, altura: 60, quantidade: 2 };

  const long = simularCarga(veiculo, [{ ...caixa, sentidoObrigatorio: 'longitudinal' }]);
  expect(long.posicoes).toHaveLength(2);
  expect(long.posicoes.every(p => p.comprimento === 180 && p.largura === 80 && p.altura === 60)).toBe(true);

  const trans = simularCarga(veiculo, [{ ...caixa, sentidoObrigatorio: 'transversal' }]);
  expect(trans.posicoes).toHaveLength(2);
  expect(trans.posicoes.every(p => p.largura === 180 && p.comprimento === 80 && p.altura === 60)).toBe(true);
 });
 it('recusa volume quando o sentido obrigatório escolhido não cabe no baú', () => {
  const bauEstreito = { comprimento_interno_cm: 300, largura_interna_cm: 120, altura_interna_cm: 150, capacidade_peso_kg: 1000 };
  const barra = { ...linha, id: 'b1', nome: 'Barra 180cm', comprimento: 180, largura: 60, altura: 50, quantidade: 1 };

  const travadaAtravessada = simularCarga(bauEstreito, [{ ...barra, sentidoObrigatorio: 'transversal' }]);
  expect(travadaAtravessada.posicoes).toHaveLength(0);
  expect(travadaAtravessada.pendentes[0].motivo).toBe('Não cabe no sentido obrigatório escolhido');

  const travadaAoLongo = simularCarga(bauEstreito, [{ ...barra, sentidoObrigatorio: 'longitudinal' }]);
  expect(travadaAoLongo.posicoes).toHaveLength(1);
 });
 it('trava cilindro deitado no eixo escolhido quando permite qualquer ângulo', () => {
  const bauBaixo = { comprimento_interno_cm: 240, largura_interna_cm: 200, altura_interna_cm: 100, capacidade_peso_kg: 1000 };
  const bobina = volumeDoProduto({
   id: 'c2', nome: 'Bobina 150cm', formato_geometrico: 'cilindrico', diametro: 60, altura: 150, peso_unitario: 40,
   permite_girar_qualquer_angulo: true,
  });
  const rX = simularCarga(bauBaixo, [{ ...bobina, sentidoObrigatorio: 'deitado_transversal' }]);
  expect(rX.posicoes).toHaveLength(1);
  expect(rX.posicoes[0].eixoCilindro).toBe('x');
  expect(rX.posicoes[0].largura).toBe(150);

  const rZ = simularCarga(bauBaixo, [{ ...bobina, sentidoObrigatorio: 'deitado_longitudinal' }]);
  expect(rZ.posicoes).toHaveLength(1);
  expect(rZ.posicoes[0].eixoCilindro).toBe('z');
  expect(rZ.posicoes[0].comprimento).toBe(150);
 });
 it('equilibra o peso lateralmente entre esquerda e direita do baú', () => {
  const bauLargo = { comprimento_interno_cm: 400, largura_interna_cm: 240, altura_interna_cm: 200, capacidade_peso_kg: 5000 };
  const pesado = { ...linha, id: 'pesado', nome: 'Palete pesado', comprimento: 120, largura: 80, altura: 100, peso: 500, quantidade: 2 };
  const r = simularCarga(bauLargo, [pesado]);
  expect(r.posicoes).toHaveLength(2);
  expect(r.equilibrio?.status).toBe('equilibrada');
  expect(r.equilibrio?.seguranca.status).toBe('segura');
  expect(r.equilibrio?.seguranca.travados).toBe(2);
  expect(Math.abs((r.equilibrio?.esquerdaPct ?? 0) - 50)).toBeLessThanOrEqual(5);
  // Gira para 120 cm na largura (2 × 120 = 240 cm): ficam encostados um no outro e nas duas paredes, 0 vão e 50%/50% de peso
  const xs = r.posicoes.map(p => p.x).sort((a, b) => a - b);
  expect(xs[0]).toBe(0);
  expect(xs[1]).toBe(120);
 });
 it('sequencia entrada e saída (LIFO) para vários pedidos: última entrega no fundo, 1ª entrega perto da porta', () => {
  const bau = { comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220, capacidade_peso_kg: 8000 };
  const ped1 = { ...linha, id: 'p1', nome: 'Pedido 1 (1ª entrega)', comprimento: 120, largura: 100, altura: 80, peso: 100, quantidade: 2, ordemEntrega: 1 };
  const ped2 = { ...linha, id: 'p2', nome: 'Pedido 2 (2ª entrega)', comprimento: 120, largura: 100, altura: 80, peso: 100, quantidade: 2, ordemEntrega: 2 };
  const r = simularCarga(bau, [ped1, ped2]);
  expect(r.posicoes).toHaveLength(4);
  const posP1 = r.posicoes.filter(p => p.linhaId === 'p1');
  const posP2 = r.posicoes.filter(p => p.linhaId === 'p2');
  // Pedido 2 (sai por último) fica mais ao fundo (z menor) e entra primeiro (sequencia menor)
  expect(Math.max(...posP2.map(p => p.z))).toBeLessThan(Math.min(...posP1.map(p => p.z)));
  expect(Math.max(...posP2.map(p => p.sequencia!))).toBeLessThan(Math.min(...posP1.map(p => p.sequencia!)));
  // Pedido 1 (1ª entrega) tem ordemSaida menor (sai primeiro da porta)
  expect(Math.max(...posP1.map(p => p.ordemSaida!))).toBeLessThan(Math.min(...posP2.map(p => p.ordemSaida!)));
 });
 it('impede empilhar pedido que sai depois em cima de pedido que sai primeiro', () => {
  const bauPequeno = { comprimento_interno_cm: 120, largura_interna_cm: 100, altura_interna_cm: 200, capacidade_peso_kg: 1000 };
  const saiPrimeiro = { ...linha, id: 'e1', nome: '1ª entrega', quantidade: 1, peso: 40, altura: 80, ordemEntrega: 1, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: 200 };
  const saiDepois = { ...linha, id: 'e2', nome: '2ª entrega', quantidade: 1, peso: 40, altura: 80, ordemEntrega: 2, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: 200 };
  const r = simularCarga(bauPequeno, [saiPrimeiro, saiDepois]);
  expect(r.posicoes).toHaveLength(2);
  const pos1 = r.posicoes.find(p => p.linhaId === 'e1')!;
  const pos2 = r.posicoes.find(p => p.linhaId === 'e2')!;
  // 2ª entrega vai embaixo (y=0) e 1ª entrega em cima (y=80), para sair primeiro sem tirar a 2ª
  expect(pos2.y).toBe(0);
  expect(pos1.y).toBe(80);
 });
 it('trava volumes mutuamente quando fecham a largura do baú e marca a carga como segura', () => {
  const bau = { comprimento_interno_cm: 400, largura_interna_cm: 240, altura_interna_cm: 200, capacidade_peso_kg: 5000 };
  const caixa80 = { ...linha, id: 'c80', nome: 'Caixa 80cm', comprimento: 100, largura: 80, altura: 80, peso: 100, quantidade: 3, sentidoObrigatorio: 'longitudinal' as const };
  const r = simularCarga(bau, [caixa80]);
  expect(r.posicoes).toHaveLength(3);
  expect(r.equilibrio?.seguranca.status).toBe('segura');
  expect(r.equilibrio?.seguranca.travados).toBe(3);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
 });
 it('alerta quando há vão lateral livre e detecta volume solto sem apoio', () => {
  const bau = { comprimento_interno_cm: 400, largura_interna_cm: 240, altura_interna_cm: 200, capacidade_peso_kg: 5000 };
  const unico = { ...linha, id: 'u1', nome: 'Caixa única', comprimento: 100, largura: 80, altura: 80, peso: 50, quantidade: 1 };
  const r = simularCarga(bau, [unico]);
  expect(r.posicoes).toHaveLength(1);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
  expect(r.equilibrio?.seguranca.apoioParcial).toBe(1);
  expect(r.equilibrio?.seguranca.status).toBe('atencao');

  // Simula posição solta no meio do baú sem encostar em paredes nem em outros volumes
  const seg = avaliarSegurancaCarga(bau, [{
   id: 'solto', linhaId: 'u1', nome: 'Solto', x: 80, y: 0, z: 150, largura: 60, comprimento: 60, altura: 60, peso: 30, formato: 'retangular', tipo: 'caixa',
  }]);
  expect(seg.status).toBe('instavel');
  expect(seg.soltos).toBe(1);
 });
 it('mantém unidades juntas quando manterAgrupado está ativo e permite separar quando desativado', () => {
  const bauLargo = { comprimento_interno_cm: 400, largura_interna_cm: 240, altura_interna_cm: 200, capacidade_peso_kg: 5000 };
  const item = { ...linha, id: 'grp', nome: 'Caixa agrupada', comprimento: 120, largura: 80, altura: 80, peso: 200, quantidade: 2, sentidoObrigatorio: 'longitudinal' as const };

  const agrupado = simularCarga(bauLargo, [{ ...item, manterAgrupado: true }]);
  expect(agrupado.posicoes).toHaveLength(2);
  const [a, b] = agrupado.posicoes.sort((p1, p2) => p1.x - p2.x || p1.z - p2.z);
  // Encostadas uma na outra (lateralmente ou em profundidade)
  const encostadasX = Math.abs(a.x + a.largura - b.x) <= 1.5 && a.z === b.z;
  const encostadasZ = Math.abs(a.z + a.comprimento - b.z) <= 1.5 && a.x === b.x;
  expect(encostadasX || encostadasZ).toBe(true);
  // Mesmo com 2 volumes que não fecham a largura toda, ficam apoiados um no outro (sem corredor vazio no meio)
  expect(agrupado.posicoes[0]!.x === 0 && agrupado.posicoes[1]!.x === 80 || agrupado.posicoes[1]!.x === 0 && agrupado.posicoes[0]!.x === 80).toBe(true);
  expect(agrupado.equilibrio?.seguranca.soltos).toBe(0);
  expect(agrupado.equilibrio?.seguranca.travados).toBe(1);
 });
 it('mantém todas as unidades de um item agrupado em um único bloco contíguo mesmo com outros produtos criando vãos à frente', () => {
  const bauCarga = { comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 220, capacidade_peso_kg: 10000 };
  const produtoA = {
   ...linha, id: 'prod-a', nome: 'Palete Grande',
   comprimento: 120, largura: 100, altura: 100, peso: 300, quantidade: 2,
   permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null, manterAgrupado: false,
  };
  const produtoB = {
   ...linha, id: 'prod-b', nome: 'Caixa Agrupada',
   comprimento: 80, largura: 60, altura: 60, peso: 50, quantidade: 4,
   permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null, manterAgrupado: true,
  };
  const res = simularCarga(bauCarga, [produtoA, produtoB]);
  const grupoB = res.posicoes.filter(p => p.linhaId === 'prod-b');
  expect(grupoB).toHaveLength(4);

  // Verifica que as 4 unidades de prod-b formam exatamente 1 componente conectado (todas encostadas entre si)
  const encostam = (a: typeof grupoB[number], b: typeof grupoB[number]) => {
   const sobre = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
   const cx = (Math.abs(a.x + a.largura - b.x) <= 1.5 || Math.abs(b.x + b.largura - a.x) <= 1.5) && sobre(a.z, a.z + a.comprimento, b.z, b.z + b.comprimento) && sobre(a.y, a.y + a.altura, b.y, b.y + b.altura);
   const cz = (Math.abs(a.z + a.comprimento - b.z) <= 1.5 || Math.abs(b.z + b.comprimento - a.z) <= 1.5) && sobre(a.x, a.x + a.largura, b.x, b.x + b.largura) && sobre(a.y, a.y + a.altura, b.y, b.y + b.altura);
   const cy = (Math.abs(a.y + a.altura - b.y) <= 1.5 || Math.abs(b.y + b.altura - a.y) <= 1.5) && sobre(a.x, a.x + a.largura, b.x, b.x + b.largura) && sobre(a.z, a.z + a.comprimento, b.z, b.z + b.comprimento);
   return cx || cz || cy;
  };
  const visitados = new Set<number>([0]);
  const fila = [0];
  while (fila.length > 0) {
   const u = fila.shift()!;
   for (let j = 0; j < grupoB.length; j++) {
    if (!visitados.has(j) && encostam(grupoB[u]!, grupoB[j]!)) {
     visitados.add(j);
     fila.push(j);
    }
   }
  }
  expect(visitados.size).toBe(4);
 });
 it('não divide um item agrupado entre o topo de outro produto e o piso atrás quando o topo não comporta todas as unidades', () => {
  const bauGrande = { comprimento_interno_cm: 1200, largura_interna_cm: 350, altura_interna_cm: 300, capacidade_peso_kg: 15000 };
  const c1 = { ...linha, id: 'a', nome: 'Caixa A', comprimento: 100, largura: 100, altura: 100, peso: 20, quantidade: 6, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null, manterAgrupado: true };
  const c2 = { ...linha, id: 'b', nome: 'Caixa B', comprimento: 80, largura: 80, altura: 80, peso: 15, quantidade: 6, permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null, manterAgrupado: true };
  const res = simularCarga(bauGrande, [c1, c2]);
  const grupoB = res.posicoes.filter(p => p.linhaId === 'b');
  expect(grupoB).toHaveLength(6);

  const encostam = (a: typeof grupoB[number], b: typeof grupoB[number]) => {
   const sobre = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > 1;
   const cx = (Math.abs(a.x + a.largura - b.x) <= 1.5 || Math.abs(b.x + b.largura - a.x) <= 1.5) && sobre(a.z, a.z + a.comprimento, b.z, b.z + b.comprimento) && sobre(a.y, a.y + a.altura, b.y, b.y + b.altura);
   const cz = (Math.abs(a.z + a.comprimento - b.z) <= 1.5 || Math.abs(b.z + b.comprimento - a.z) <= 1.5) && sobre(a.x, a.x + a.largura, b.x, b.x + b.largura) && sobre(a.y, a.y + a.altura, b.y, b.y + b.altura);
   const cy = (Math.abs(a.y + a.altura - b.y) <= 1.5 || Math.abs(b.y + b.altura - a.y) <= 1.5) && sobre(a.x, a.x + a.largura, b.x, b.x + b.largura) && sobre(a.z, a.z + a.comprimento, b.z, b.z + b.comprimento);
   return cx || cz || cy;
  };
  const visitados = new Set<number>([0]);
  const fila = [0];
  while (fila.length > 0) {
   const u = fila.shift()!;
   for (let j = 0; j < grupoB.length; j++) {
    if (!visitados.has(j) && encostam(grupoB[u]!, grupoB[j]!)) {
     visitados.add(j);
     fila.push(j);
    }
   }
  }
  expect(visitados.size).toBe(6);
 });
 it('mantém cilindros agrupados em um único bloco compacto mesmo quando outro produto maior não está agrupado', () => {
  const bauGrande = { comprimento_interno_cm: 1200, largura_interna_cm: 350, altura_interna_cm: 300, capacidade_peso_kg: 15000 };
  const interfolha = {
   ...linha, id: 'inter', nome: 'Interfolha Celulose', formato: 'retangular' as const,
   comprimento: 200, largura: 100, altura: 100, peso: 12, quantidade: 30,
   permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null, permiteQualquerAngulo: true, manterAgrupado: false,
  };
  const saco = {
   ...linha, id: 'saco', nome: 'saco', formato: 'cilindrico' as const,
   comprimento: 20, largura: 20, altura: 100, peso: 2, quantidade: 100,
   permiteEmpilharEmCima: true, pesoMaximoEmCimaKg: null, permiteQualquerAngulo: true, manterAgrupado: true,
  };
  const res = simularCarga(bauGrande, [interfolha, saco]);
  expect(res.posicoes).toHaveLength(130);
  const sacos = res.posicoes.filter(p => p.linhaId === 'saco');
  expect(sacos).toHaveLength(100);
  const minZ = Math.min(...sacos.map(s => s.z));
  const maxZ = Math.max(...sacos.map(s => s.z + s.comprimento));
  // Todos os 100 sacos ficam concentrados num único bloco compacto (<= 200 cm em vez de espalhados pelo caminhão)
  expect(maxZ - minZ).toBeLessThanOrEqual(200);
 });
 it('encaixa cilindros deitados no rebaixo (berço) entre dois cilindros, reduzindo altura e travando a carga', () => {
  // Baú com altura 115 cm: 2 camadas retangulares (2 × 60 = 120 cm) não caberiam,
  // mas no rebaixo (60 + 60 × 0,866 ≈ 111,96 cm) os 3 cilindros deitados cabem travados!
  const bauBaixo = { comprimento_interno_cm: 130, largura_interna_cm: 120, altura_interna_cm: 115, capacidade_peso_kg: 3000 };
  const bobinas = {
   ...linha,
   id: 'bob1',
   nome: 'Bobina',
   formato: 'cilindrico' as const,
   comprimento: 60,
   largura: 60,
   altura: 120,
   peso: 150,
   quantidade: 3,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
   sentidoObrigatorio: 'deitado_longitudinal' as const,
  };
  const r = simularCarga(bauBaixo, [bobinas]);
  expect(r.posicoes).toHaveLength(3);
  const topo = r.posicoes.find(p => p.y > 1)!;
  expect(topo).toBeDefined();
  // Centro do 3º cilindro exatamente no meio entre os 2 de baixo (x ≈ 30) e y ≈ 51,96 cm
  expect(topo.x).toBeCloseTo(30, 0);
  expect(topo.y).toBeCloseTo(51.96, 1);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
  expect(r.equilibrio?.seguranca.travados).toBe(3);
  expect(r.equilibrio?.seguranca.status).toBe('segura');
 });
 it('encaixa cilindro deitado no rebaixo entre dois produtos laterais', () => {
  const bau = { comprimento_interno_cm: 130, largura_interna_cm: 180, altura_interna_cm: 150, capacidade_peso_kg: 3000 };
  const caixas = { ...linha, id: 'cx', nome: 'Caixa lateral', comprimento: 120, largura: 60, altura: 90, peso: 200, quantidade: 2, sentidoObrigatorio: 'longitudinal' as const };
  const tubo = {
   ...linha,
   id: 'tb',
   nome: 'Tubo',
   formato: 'cilindrico' as const,
   comprimento: 60,
   largura: 60,
   altura: 120,
   peso: 80,
   quantidade: 1,
   permiteQualquerAngulo: true,
   sentidoObrigatorio: 'deitado_longitudinal' as const,
  };
  const r = simularCarga(bau, [caixas, tubo]);
  expect(r.posicoes).toHaveLength(3);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
  expect(r.equilibrio?.seguranca.travados).toBe(3);
 });
 it('carrega sempre da frente (cabine) para o fundo sem deixar pilha solta presa na porta', () => {
  const bauLongo = { comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 240, capacidade_peso_kg: 15000 };
  const caixas = { ...linha, id: 'cx', nome: 'Caixa', comprimento: 100, largura: 80, altura: 100, peso: 100, quantidade: 8, permiteEmpilharEmCima: true };
  const cilindros = {
   ...linha,
   id: 'cil',
   nome: 'Cilindro',
   formato: 'cilindrico' as const,
   comprimento: 40,
   largura: 40,
   altura: 100,
   peso: 25,
   quantidade: 20,
   permiteEmpilharEmCima: true,
  };
  const r = simularCarga(bauLongo, [caixas, cilindros]);
  expect(r.posicoes).toHaveLength(28);
  // Todos os volumes empilhados (y > 0) precisam estar apoiados na frente (z = 0 ou encostados em outro volume na frente)
  for (const p of r.posicoes) {
   if (p.y > 0.1) {
    const apoiadoFrente = p.z <= 1.5 || r.posicoes.some(o =>
     o.id !== p.id
     && Math.abs(o.z + o.comprimento - p.z) <= 1.5
     && Math.min(p.y + p.altura, o.y + o.altura) - Math.max(p.y, o.y) >= Math.min(p.altura, o.altura) * 0.25
     && Math.min(p.x + p.largura, o.x + o.largura) - Math.max(p.x, o.x) >= Math.min(p.largura, o.largura) * 0.25,
    );
    expect(apoiadoFrente).toBe(true);
   }
  }
  // Nenhum volume encostado na porta quando a carga ocupa menos da metade do comprimento
  const maxZ = Math.max(...r.posicoes.map(p => p.z + p.comprimento));
  expect(maxZ).toBeLessThan(bauLongo.comprimento_interno_cm - 100);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
 });
 it('preserva exatamente o formato e as medidas reais do cilindro ao girar para qualquer posição', () => {
  const bau = { comprimento_interno_cm: 600, largura_interna_cm: 240, altura_interna_cm: 240, capacidade_peso_kg: 15000 };
  const tubo = {
   ...linha,
   id: 'tubo1',
   nome: 'Tubo 20x100',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 100,
   peso: 12,
   quantidade: 120,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
  };
  const r = simularCarga(bau, [tubo]);
  expect(r.posicoes.length).toBe(120);
  for (const p of r.posicoes) {
   // As 3 dimensões do cilindro nunca podem deformar: sempre 20, 20 e 100
   const dims = [p.largura, p.altura, p.comprimento].sort((a, b) => a - b);
   expect(dims).toEqual([20, 20, 100]);
   // eixoCilindro sempre definido e coerente com o eixo de comprimento 100
   expect(['x', 'y', 'z']).toContain(p.eixoCilindro);
   if (p.eixoCilindro === 'x') expect(p.largura).toBe(100);
   if (p.eixoCilindro === 'y') expect(p.altura).toBe(100);
   if (p.eixoCilindro === 'z') expect(p.comprimento).toBe(100);
  }
 });
 it('empilha rolos/cilindros deitados apoiados nas laterais do veículo em camadas retas, sem formar pirâmide', () => {
  // Baú 200 cm de largura com rolos de diâmetro 20 cm (10 rolos por camada par, 9 por camada ímpar)
  const bau = { comprimento_interno_cm: 120, largura_interna_cm: 200, altura_interna_cm: 120, capacidade_peso_kg: 10000 };
  const rolos = {
   ...linha,
   id: 'rolo1',
   nome: 'Rolo 20x100',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 100,
   peso: 15,
   quantidade: 48, // 10 (camada 0) + 9 (camada 1) + 10 (camada 2) + 9 (camada 3) + 10 (camada 4)
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
   sentidoObrigatorio: 'deitado_longitudinal' as const,
  };
  const r = simularCarga(bau, [rolos]);
  expect(r.posicoes).toHaveLength(48);
  // Camada 2 (y ≈ 34,64 cm) e camada 4 (y ≈ 69,28 cm) devem ter 10 rolos encostados nas duas paredes laterais
  const camada2 = r.posicoes.filter(p => Math.abs(p.y - 34.64) < 1);
  const camada4 = r.posicoes.filter(p => Math.abs(p.y - 69.28) < 1);
  expect(camada2).toHaveLength(10);
  expect(camada4).toHaveLength(10);
  expect(Math.min(...camada2.map(p => p.x))).toBeLessThanOrEqual(0.5);
  expect(Math.max(...camada2.map(p => p.x + p.largura))).toBeGreaterThanOrEqual(199.5);
  expect(Math.min(...camada4.map(p => p.x))).toBeLessThanOrEqual(0.5);
  expect(Math.max(...camada4.map(p => p.x + p.largura))).toBeGreaterThanOrEqual(199.5);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
  expect(r.equilibrio?.seguranca.status).toBe('segura');
 });
 it('nunca empilha cilindros deitados topo-com-topo e evita rolos transversais soltos voltados para a porta', () => {
  // Cenário semelhante ao baú com caixas na frente e muitos rolos/tubos atrás (orientação livre)
  const bau = { comprimento_interno_cm: 600, largura_interna_cm: 220, altura_interna_cm: 220, capacidade_peso_kg: 15000 };
  const caixas = {
   ...linha,
   id: 'cx1',
   nome: 'Caixa',
   comprimento: 100,
   largura: 100,
   altura: 80,
   peso: 120,
   quantidade: 6,
   permiteEmpilharEmCima: true,
  };
  const rolos = {
   ...linha,
   id: 'roloLivre',
   nome: 'Rolo 20x180',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 180,
   peso: 18,
   quantidade: 60,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
  };
  const r = simularCarga(bau, [caixas, rolos]);
  const posRolos = r.posicoes.filter(p => p.linhaId === 'roloLivre');
  expect(posRolos).toHaveLength(60);
  // Com orientação livre, deve sempre priorizar eixo Z (rolando no sentido das laterais do veículo)
  expect(posRolos.every(p => p.eixoCilindro === 'z')).toBe(true);
  // Nenhum cilindro deitado pode ficar empilhado diretamente topo-com-topo sobre outro cilindro do mesmo eixo
  for (const p of posRolos) {
   if (p.y <= 0.1 || p.eixoCilindro === 'y') continue;
   const topoSobreUm = posRolos.some(o =>
    o.id !== p.id
    && o.eixoCilindro === p.eixoCilindro
    && Math.abs(o.y + o.altura - p.y) <= 0.5
    && Math.abs(o.x - p.x) <= 0.5
    && Math.abs(o.z - p.z) <= 0.5,
   );
   expect(topoSobreUm).toBe(false);
  }
 });
 it('mesmo quando travado em deitado transversal (eixo X), só empilha em berço estável sem topo-com-topo', () => {
  const bau = { comprimento_interno_cm: 400, largura_interna_cm: 200, altura_interna_cm: 120, capacidade_peso_kg: 10000 };
  const rolos = {
   ...linha,
   id: 'roloX',
   nome: 'Rolo transversal',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 180,
   peso: 20,
   quantidade: 25,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
   sentidoObrigatorio: 'deitado_transversal' as const,
  };
  const r = simularCarga(bau, [rolos]);
  expect(r.posicoes).toHaveLength(25);
  const empilhados = r.posicoes.filter(p => p.y > 0.1);
  expect(empilhados.length).toBeGreaterThan(0);
  for (const p of empilhados) {
   // Nenhum cilindro transversal empilhado diretamente em cima (mesmo z) de outro cilindro
   const topoSobreUm = r.posicoes.some(o =>
    o.id !== p.id
    && Math.abs(o.y + o.altura - p.y) <= 0.5
    && Math.abs(o.z - p.z) <= 0.5,
   );
   expect(topoSobreUm).toBe(false);
   // Deve estar na altura de berço (y ≈ 17,32 cm na 2ª camada, não 20 cm)
   expect(p.y % 20).not.toBeCloseTo(0, 1);
  }
 });
 it('empilha caixas e rolos na frente quando não há excesso de peso nos eixos, deixando espaço livre no fundo', () => {
  // Carreta longa (1000 cm) com carga leve/média: deve empilhar caixas e rolos na frente em parede compacta
  const carreta = { comprimento_interno_cm: 1000, largura_interna_cm: 240, altura_interna_cm: 240, capacidade_peso_kg: 25000 };
  const caixas = {
   ...linha,
   id: 'cxEmp',
   nome: 'Caixa grande',
   comprimento: 100,
   largura: 100,
   altura: 80,
   peso: 80,
   quantidade: 12,
   permiteEmpilharEmCima: true,
  };
  const rolos = {
   ...linha,
   id: 'roloEmp',
   nome: 'Rolo lateral',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 150,
   peso: 15,
   quantidade: 30,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
  };
  const r = simularCarga(carreta, [caixas, rolos]);
  expect(r.posicoes).toHaveLength(42);
  // As 12 caixas (2 por largura × 3 de altura = 6 por parede) devem ocupar no máximo 200 cm de comprimento (2 paredes cheias)
  const maxZCaixas = Math.max(...r.posicoes.filter(p => p.linhaId === 'cxEmp').map(p => p.z + p.comprimento));
  expect(maxZCaixas).toBeLessThanOrEqual(205);
  // Os 30 rolos de 20×150 cabem empilhados na lateral (2 de largura × várias camadas em berço) sem avançar até o fundo
  const maxZTotal = Math.max(...r.posicoes.map(p => p.z + p.comprimento));
  expect(maxZTotal).toBeLessThanOrEqual(460);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
 });
 it('apoia na lateral do veículo os volumes restantes de uma fileira superior parcial (nunca isolados no centro)', () => {
  // Baú 200 cm de largura: 10 bobinas em pé (diâmetro 20 cm, altura 90 cm) por fileira.
  // Com 33 bobinas: 1ª fileira completa (20: 10 piso + 10 topo) e 2ª fileira com 10 no piso e 3 no topo.
  // As 3 bobinas da fileira superior devem ficar apoiadas em uma lateral do baú, nunca soltas no centro.
  const bau = { comprimento_interno_cm: 400, largura_interna_cm: 200, altura_interna_cm: 200, capacidade_peso_kg: 5000 };
  const caixas = {
   ...linha,
   id: 'cxFrente',
   nome: 'Caixa branca',
   comprimento: 100,
   largura: 100,
   altura: 100,
   peso: 80,
   quantidade: 4,
   permiteEmpilharEmCima: true,
  };
  const bobinas = {
   ...linha,
   id: 'bobPe',
   nome: 'Bobina verde',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 90,
   peso: 25,
   quantidade: 33,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: false,
  };
  const r = simularCarga(bau, [caixas, bobinas]);
  expect(r.posicoes).toHaveLength(37);
  const bobinasPos = r.posicoes.filter(p => p.linhaId === 'bobPe');
  const maxZBob = Math.max(...bobinasPos.map(p => p.z));
  const ultimaFileiraTopo = bobinasPos.filter(p => Math.abs(p.z - maxZBob) <= 1 && p.y > 1);
  expect(ultimaFileiraTopo).toHaveLength(3);
  // Pelo menos uma das 3 bobinas do topo precisa encostar na parede esquerda (x <= 1.5) ou direita (x + w >= 198.5)
  const encostaParede = ultimaFileiraTopo.some(p => p.x <= 1.5 || p.x + p.largura >= 198.5);
  expect(encostaParede).toBe(true);
  // Nenhuma bobina pode ficar solta
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
 });

 it('não intercala outro produto nos vãos ou ao lado de um item com Manter agrupado (carga real Interfolha + sacos)', () => {
  const v: any = { comprimento_interno_cm: 1200, largura_interna_cm: 350, altura_interna_cm: 300, capacidade_peso_kg: 12000, tara_kg: 300, peso_bruto_maximo_kg: 12000 };
  const linhas = (agruparCaixa: boolean, agruparSaco: boolean): any[] => [
   { id: 'A', nome: 'Interfolha', peso: 12, tipo: 'individual', altura: 100, largura: 100, comprimento: 200, formato: 'retangular', quantidade: 44, ordemEntrega: 1, pesoMaximoEmCimaKg: null, permiteEmpilharEmCima: true, permiteQualquerAngulo: true, manterAgrupado: agruparCaixa },
   { id: 'B', nome: 'saco', peso: 2, tipo: 'individual', altura: 100, largura: 20, comprimento: 20, formato: 'cilindrico', quantidade: 300, ordemEntrega: 1, pesoMaximoEmCimaKg: null, permiteEmpilharEmCima: true, permiteQualquerAngulo: true, manterAgrupado: agruparSaco },
  ];
  for (const [a, b] of [[false, true], [true, false]] as const) {
   const r = simularCarga(v, linhas(a, b));
   expect(r.posicoes).toHaveLength(344);
   const agrupado = r.posicoes.filter(p => p.linhaId === (a ? 'A' : 'B'));
   const outros = r.posicoes.filter(p => p.linhaId !== (a ? 'A' : 'B'));
   const z0 = Math.min(...agrupado.map(p => p.z));
   const z1 = Math.max(...agrupado.map(p => p.z + p.comprimento));
   // Nenhum volume do outro produto ocupa a mesma seção do baú do bloco agrupado
   expect(outros.filter(p => p.z < z1 - 5 && p.z + p.comprimento > z0 + 5)).toHaveLength(0);
  }
 }, 120000);

 it('preenche cilindros deitados de parede a parede sem afunilar em pirâmide atrás de caixas mais estreitas que o baú', () => {
  // Baú 250 cm de largura: caixas de 100 cm ocupam 0..200 cm (deixando 50 cm na lateral).
  // Os 90 cilindros de 20 cm atrás das caixas devem ocupar toda a largura (12 por camada em berço de parede a parede),
  // sem afunilar em pirâmide limitada aos 200 cm das caixas da frente.
  const bau = { comprimento_interno_cm: 1200, largura_interna_cm: 250, altura_interna_cm: 260, capacidade_peso_kg: 12000 };
  const caixas = {
   ...linha,
   id: 'cxEstreita',
   nome: 'Caixa frente',
   comprimento: 200,
   largura: 100,
   altura: 100,
   peso: 12,
   quantidade: 10,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
   manterAgrupado: true,
  };
  const cilindros = {
   ...linha,
   id: 'cilAtras',
   nome: 'Rolo longo',
   formato: 'cilindrico' as const,
   comprimento: 20,
   largura: 20,
   altura: 250,
   peso: 2,
   quantidade: 90,
   permiteEmpilharEmCima: true,
   permiteQualquerAngulo: true,
  };
  const r = simularCarga(bau, [caixas, cilindros]);
  expect(r.posicoes).toHaveLength(100);
  const cils = r.posicoes.filter(p => p.linhaId === 'cilAtras');
  expect(cils).toHaveLength(90);
  // Todos os cilindros devem estar deitados no eixo Z em uma única seção (sem desperdiçar espaço nem avançar para a porta)
  expect(cils.every(c => c.eixoCilindro === 'z')).toBe(true);
  const piso = cils.filter(c => c.y <= 0.5);
  expect(piso).toHaveLength(12);
  // Altura máxima deve ser de 8 camadas (7×12 + 6 = 90 → y <= 130 cm), nunca uma pirâmide de 14 camadas até o teto
  const maxY = Math.max(...cils.map(c => c.y));
  expect(maxY).toBeLessThanOrEqual(130);
  expect(r.equilibrio?.seguranca.soltos).toBe(0);
 });
});

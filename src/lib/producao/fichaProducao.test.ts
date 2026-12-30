import { describe, it, expect } from 'vitest';
import { planejar } from './planejamento';
import { simularLote } from './simulacaoLote';
import { calcularProducao, validarFicha, lerFicha, unidadesCompativeis, converterQuantidade, sincronizarUnidades, type FichaProducao } from './fichaProducao';
const ficha: FichaProducao = {
  quantidade_base: 10, unidade_produto: 'un',
  materiais: [
    { id: 'x', nome: 'X', opcoes: [{ id: 'x1', produto_id: 'x', quantidade: 2, unidade: 'kg' }, { id: 'a1', produto_id: 'a', quantidade: 3, unidade: 'kg' }] },
    { id: 'y', nome: 'Y', opcoes: [{ id: 'y1', produto_id: 'y', quantidade: 5, unidade: 'un' }] },
  ],
  etapas: [
    { id: 'e1', nome: 'Primeira', opcoes: [{ id: 'mx', maquina_id: 'x', capacidade_minuto: 20 }, { id: 'mg', maquina_id: 'g', capacidade_minuto: 40 }] },
    { id: 'e2', nome: 'Segunda', opcoes: [{ id: 'my', maquina_id: 'y', capacidade_minuto: 5 }] },
  ],
};
describe('ficha de produção', () => {
  it('sem regra por matéria-prima, a etapa roda na única matéria-prima com rendimento e conta as trocas de bobina', () => {
    const f: FichaProducao = { quantidade_base: 1, unidade_produto: 'un',
      materiais: [{ id: 'g', nome: 'Bobina', opcoes: [{ id: 'b1', produto_id: 'bob', quantidade: 1, unidade: 'un', rendimento: 100 }] }, { id: 'c', nome: 'Caixa', opcoes: [{ id: 'c1', produto_id: 'cx', quantidade: 1, unidade: 'un', embalagem: true }] }],
      etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 10, setup_troca_material_minutos: 5 }] }] };
    expect(calcularProducao(f, 350)!.etapas[0].material_id).toBe('bob');
    // Duas matérias-primas com rendimento: o sistema não adivinha qual roda na etapa.
    f.materiais.push({ id: 'h', nome: 'Outra', opcoes: [{ id: 'h1', produto_id: 'out', quantidade: 1, unidade: 'un', rendimento: 50 }] });
    expect(calcularProducao(f, 350)!.etapas[0].material_id).toBeUndefined();
  });
  it('não permite duas matérias-primas iguais entre grupos ou substitutos', () => {
    const f = structuredClone(ficha);
    f.materiais[1].opcoes[0].produto_id = 'x';
    expect(validarFicha(f)).toMatch(/Não repita/);
    f.materiais[1].opcoes[0].produto_id = 'a';
    expect(validarFicha(f)).toMatch(/Não repita/);
    f.materiais[1].opcoes[0].produto_id = 'y';
    f.materiais[0].opcoes[1].produto_id = 'x';
    expect(validarFicha(f)).toMatch(/Não repita/);
    expect(validarFicha(ficha)).toBeNull();
  });
  it('escala o consumo de cada matéria-prima para a quantidade-base', () => {
    expect(calcularProducao(ficha, 100)?.materiais.map(m => [m.produto_id, m.quantidade, m.unidade])).toEqual([['x', 20, 'kg'], ['y', 50, 'un']]);
  });
  it('substitui X por A sem consumir as duas opções juntas e preserva Y', () => {
    expect(calcularProducao(ficha, 100, { x: 'a1' })?.materiais.map(m => [m.produto_id, m.quantidade])).toEqual([['a', 30], ['y', 50]]);
  });
  it('respeita etapas em sequência e calcula o gargalo da linha', () => {
    const r = calcularProducao(ficha, 100);
    expect(r?.etapas.map(e => e.minutos)).toEqual([5, 20]);
    expect(r?.minutosSequenciais).toBe(25);
    expect(r?.capacidadeLinha).toBe(5);
  });
  it('usa a capacidade própria da máquina alternativa G', () => {
    const r = calcularProducao(ficha, 100, { e1: 'mg' });
    expect(r?.etapas.map(e => e.maquina_id)).toEqual(['g', 'y']);
    expect(r?.minutosSequenciais).toBe(22.5);
    expect(r?.capacidadeLinha).toBe(5);
  });
  it('sinaliza máquina em manutenção sem substituir silenciosamente', () => {
    expect(calcularProducao(ficha, 100, {}, ['x'])?.indisponivel).toBe(true);
    expect(calcularProducao(ficha, 100, { e1: 'mg' }, ['x'])?.indisponivel).toBe(false);
  });
  it('rejeita quantidade-base, consumo e capacidade sem valores positivos', () => {
    expect(validarFicha({ ...ficha, quantidade_base: 0 })).toBeTruthy();
    expect(validarFicha({ ...ficha, materiais: [{ id: 'x', nome: 'X', opcoes: [{ id: 'x1', produto_id: 'x', quantidade: 0, unidade: 'kg' }] }] })).toBeTruthy();
    expect(validarFicha({ ...ficha, etapas: [{ id: 'e', nome: 'Etapa', opcoes: [{ id: 'm', maquina_id: 'm', capacidade_minuto: 0 }] }] })).toBeTruthy();
  });
});

describe('funcionários extras', () => {
  it('preserva quantidades e serviços ao reabrir a ficha, sem alterar a produção', () => {
    const f: FichaProducao = { ...ficha, funcionarios_extras: [
      { id: 'embalagem', quantidade: 2, servico: 'Embalar produtos' },
      { id: 'abastecimento', quantidade: 1, servico: 'Abastecer a máquina' },
    ] };
    const reaberta = lerFicha(JSON.parse(JSON.stringify(f)));
    expect(reaberta.funcionarios_extras).toEqual(f.funcionarios_extras);
    expect(validarFicha(reaberta)).toBeNull();
    expect(calcularProducao(reaberta, 100)?.minutosSequenciais).toBe(25);
  });
  it('exige quantidade inteira positiva por serviço', () => {
    for (const quantidade of [0, -1, 1.5]) {
      expect(validarFicha({ ...ficha, funcionarios_extras: [{ id: 'a', quantidade, servico: 'Embalar' }] })).toMatch(/inteira/);
    }
  });
  it('exige o serviço quando há funcionários extras', () => {
    expect(validarFicha({ ...ficha, funcionarios_extras: [{ id: 'a', quantidade: 2, servico: '  ' }] })).toMatch(/serviço/);
  });
  it('aceita fichas antigas sem funcionários extras', () => {
    expect(validarFicha(lerFicha(ficha))).toBeNull();
    expect(lerFicha(ficha).funcionarios_extras).toBeUndefined();
  });
});

describe('metas por matéria-prima', () => {
  it('usa a meta da matéria-prima escolhida, inclusive do substituto', () => {
    const f = structuredClone(ficha);
    f.materiais[0].opcoes[0].meta_producao = 500;
    f.materiais[0].opcoes[1].meta_producao = 800;
    expect(calcularProducao(f, 100)?.materiais[0].meta_producao).toBe(500);
    expect(calcularProducao(f, 100, { x: 'a1' })?.materiais[0].meta_producao).toBe(800);
  });
  it('exige meta positiva quando informada', () => {
    const f = structuredClone(ficha);
    f.materiais[0].opcoes[0].meta_producao = 0;
    expect(validarFicha(f)).toMatch(/meta de produção/i);
  });
});

describe('tempo de setup', () => {
  it('soma o setup de cada máquina ao tempo da etapa e ao total', () => {
    const f = { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [
      { id: 'e1', nome: 'Corte', opcoes: [{ id: 'o1', maquina_id: 'm1', capacidade_minuto: 10, setup_minutos: 15 }] },
      { id: 'e2', nome: 'Dobra', opcoes: [{ id: 'o2', maquina_id: 'm2', capacidade_minuto: 5, setup_minutos: 5 }] },
    ] };
    const r = calcularProducao(f, 50);
    expect(r?.etapas.map(e => e.minutos)).toEqual([20, 15]);
    expect(r?.minutosSequenciais).toBe(35);
    expect(r?.setupTotal).toBe(20);
  });
  it('setup negativo é recusado', () => {
    expect(validarFicha({ quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'X', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 1, setup_minutos: -1 }] }] })).toMatch(/setup/);
  });
  it('informa o setup de cada reposição sem somá-lo ao setup inicial', () => {
    const f: FichaProducao = { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 10, setup_minutos: 15, setup_troca_material_minutos: 4 }] }] };
    const r = calcularProducao(f, 100);
    expect(r?.etapas[0].minutos).toBe(25);
    expect(r?.etapas[0].setupTrocaMaterial).toBe(4);
    expect(r?.setupTotal).toBe(15);
  });
  it('recusa tempo de reposição negativo', () => {
    expect(validarFicha({ quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'X', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 1, setup_troca_material_minutos: -1 }] }] })).toMatch(/reposição/);
  });
});

describe('exceções por matéria-prima e máquina', () => {
  const bobina: FichaProducao = {
    quantidade_base: 1, unidade_produto: 'un',
    materiais: [{ id: 'bobina', nome: 'Bobina', opcoes: [
      { id: '80', produto_id: 'mp80', quantidade: 2, unidade: 'kg' },
      { id: '40', produto_id: 'mp40', quantidade: 2, unidade: 'kg' },
    ] }],
    etapas: [{ id: 'corte', nome: 'Corte', material_regra_id: 'bobina', opcoes: [
      { id: 'a', maquina_id: 'a', capacidade_minuto: 5, setup_minutos: 10, regras_materiais: [{ material_opcao_id: '80', permitida: true, simultaneos: 2 }] },
      { id: 'b', maquina_id: 'b', capacidade_minuto: 5, regras_materiais: [{ material_opcao_id: '80', permitida: false, simultaneos: 1 }] },
      { id: 'c', maquina_id: 'c', capacidade_minuto: 8, regras_materiais: [{ material_opcao_id: '80', permitida: true, simultaneos: 2 }] },
    ] }],
  };
  it('produz 2 por vez pela matéria-prima sem informar largura', () => {
    const r = calcularProducao(bobina, 100);
    expect(r?.etapas[0].simultaneos).toBe(2);
    expect(r?.etapas[0].capacidade).toBe(10);
    expect(r?.minutosSequenciais).toBe(20);
    expect(r?.materiais[0].quantidade).toBe(200);
  });
  it('bloqueia a máquina B para a matéria-prima não aceita', () => {
    const r = calcularProducao(bobina, 100, { corte: 'b' });
    expect(r?.incompativel).toBe(true);
    expect(r?.minutosSequenciais).toBeNull();
    expect(r?.capacidadeLinha).toBeNull();
    expect(r?.etapas[0].maquina_id).toBe('b');
  });
  it('permite B com outra matéria-prima e 1 por vez', () => {
    const r = calcularProducao(bobina, 100, { corte: 'b', bobina: '40' });
    expect(r?.incompativel).toBe(false);
    expect(r?.etapas[0].simultaneos).toBe(1);
    expect(r?.minutosSequenciais).toBe(20);
  });
  it('preserva capacidade própria da máquina C', () => {
    expect(calcularProducao(bobina, 100, { corte: 'c' })?.etapas[0].capacidade).toBe(16);
  });
  it('não multiplica outras etapas da sequência', () => {
    const f = structuredClone(bobina); f.etapas.push({ id: 'embalar', nome: 'Embalar', opcoes: [{ id: 'p', maquina_id: 'p', capacidade_minuto: 3 }] });
    expect(calcularProducao(f, 100)?.capacidadeLinha).toBe(3);
  });
  it('rejeita quantidade por vez fracionada ou zero', () => {
    const f = structuredClone(bobina);
    const regra = f.etapas[0].opcoes[0].regras_materiais?.[0];
    if (!regra) throw new Error('Regra ausente');
    regra.simultaneos = 0;
    expect(validarFicha(f)).toMatch(/inteira/);
    regra.simultaneos = 1.5;
    expect(validarFicha(f)).toMatch(/inteira/);
  });
  it('rejeita regra vinculada a opção de outro grupo', () => {
    const f = structuredClone(bobina); f.etapas[0].material_regra_id = 'outro';
    expect(validarFicha(f)).toMatch(/existente/);
  });
  it('converte fichas antigas preservando rendimento e bloqueio', () => {
    const f = lerFicha({ quantidade_base: 1, unidade_produto: 'un', largura_produto_cm: 40,
      materiais: [{ id: 'm', nome: 'Bobina', opcoes: [{ id: '80', produto_id: 'mp80', quantidade: 2, unidade: 'kg', largura_cm: 80 }] }],
      etapas: [{ id: 'e', nome: 'Corte', material_largura_id: 'm', opcoes: [
        { id: 'a', maquina_id: 'a', capacidade_minuto: 5 },
        { id: 'b', maquina_id: 'b', capacidade_minuto: 5, largura_max_cm: 40 },
      ] }],
    });
    expect(calcularProducao(f, 100)?.etapas[0].capacidade).toBe(10);
    expect(calcularProducao(f, 100, { e: 'b' })?.incompativel).toBe(true);
    expect(lerFicha(f)).toEqual(f);
  });
});

describe('perda máxima por matéria-prima', () => {
  it('soma a perda máxima ao consumo e rejeita 100%', async () => {
    const { calcularProducao, validarFicha } = await import('./fichaProducao');
    const f = { quantidade_base: 1, unidade_produto: 'un', etapas: [], materiais: [{ id: 'g', nome: 'MP', opcoes: [{ id: 'o', produto_id: 'p', quantidade: 2, unidade: 'kg', perda_max_percentual: 10 }] }] };
    const r = calcularProducao(f, 100)!;
    expect(r.materiais[0].quantidade).toBe(200);
    expect(r.materiais[0].quantidade_com_perda).toBeCloseTo(220);
    expect(validarFicha({ ...f, materiais: [{ ...f.materiais[0], opcoes: [{ ...f.materiais[0].opcoes[0], perda_max_percentual: 100 }] }] })).toBeTruthy();
  });
});

describe('unidade da matéria-prima vem do cadastro do produto', () => {
  it('usa a unidade cadastrada em cada matéria-prima e no produto acabado', async () => {
    const { sincronizarUnidades } = await import('./fichaProducao');
    const s = sincronizarUnidades(ficha, { x: 'm', a: 'kg', y: 'rolo' }, 'caixa');
    expect(s.materiais[0].opcoes.map(o => o.unidade)).toEqual(['m', 'kg']);
    expect(s.materiais[1].opcoes[0].unidade).toBe('rolo');
    expect(s.unidade_produto).toBe('caixa');
  });
  it('mantém a unidade salva quando o produto ainda não tem unidade no cadastro', async () => {
    const { sincronizarUnidades } = await import('./fichaProducao');
    const s = sincronizarUnidades(ficha, { x: '', y: null }, '');
    expect(s.materiais[0].opcoes.map(o => o.unidade)).toEqual(['kg', 'kg']);
    expect(s.unidade_produto).toBe('un');
  });
  it('não gera ficha nova quando nada muda', async () => {
    const { sincronizarUnidades } = await import('./fichaProducao');
    expect(sincronizarUnidades(ficha, { x: 'kg', a: 'kg', y: 'un' }, 'un')).toBe(ficha);
  });
  it('aceita a unidade cadastrada mesmo com espaços', async () => {
    const { unidadeCadastrada } = await import('./fichaProducao');
    expect(unidadeCadastrada({ x: ' kg ' }, 'x')).toBe('kg');
    expect(unidadeCadastrada({ x: null }, 'x')).toBe('');
  });
});

describe('conversões compatíveis na produção', () => {
  it('converte kg para gramas e preserva a quantidade física', () => {
    expect(converterQuantidade(2, 'kg', 'g')).toBe(2000);
    expect(converterQuantidade(2000, 'g', 'kg')).toBe(2);
  });
  it('nunca converte kg para unidade', () => {
    expect(unidadesCompativeis('kg')).not.toContain('un');
    expect(converterQuantidade(2, 'kg', 'un')).toBeNull();
    const f = structuredClone(ficha);
    f.materiais[0].opcoes[0].unidade = 'un';
    expect(validarFicha(f, { x: 'kg', a: 'kg', y: 'un' })).not.toBeNull();
  });
  it('preserva consumo em gramas ao sincronizar e reabrir cadastro em kg', () => {
    const f = structuredClone(ficha);
    f.materiais[0].opcoes[0].unidade = 'g';
    f.materiais[0].opcoes[0].quantidade = 2000;
    const reaberta = sincronizarUnidades(lerFicha(JSON.parse(JSON.stringify(f))), { x: 'kg', a: 'kg', y: 'un' }, 'un');
    expect(reaberta.materiais[0].opcoes[0].unidade).toBe('g');
    expect(calcularProducao(reaberta, 100)?.materiais[0].quantidade).toBe(20000);
    expect(validarFicha(reaberta, { x: 'kg', a: 'kg', y: 'un' })).toBeNull();
  });
  it('converte volume e comprimento sem misturar dimensões ou embalagens', () => {
    expect(converterQuantidade(1, 'L', 'mL')).toBe(1000);
    expect(converterQuantidade(1, 'm', 'cm')).toBe(100);
    expect(converterQuantidade(1, 't', 'kg')).toBe(1000);
    expect(converterQuantidade(1, 'kg', 'L')).toBeNull();
    expect(converterQuantidade(1, 'm²', 'm')).toBeNull();
    expect(unidadesCompativeis('caixa')).toEqual(['caixa']);
  });
});

describe('rendimento por matéria-prima', () => {
  it('consumo segue o rendimento e insumos sem rendimento acompanham as unidades', async () => {
    const f = structuredClone(ficha);
    f.quantidade_base = 1;
    f.materiais[0].opcoes[0].quantidade = 10; f.materiais[0].opcoes[0].rendimento = 1;
    f.materiais[0].opcoes[1].quantidade = 20; f.materiais[0].opcoes[1].rendimento = 2;
    f.materiais[1].opcoes[0].quantidade = 1;
    const a = calcularProducao(f, 4)!; const b = calcularProducao(f, 4, { x: 'a1' })!;
    expect(a.materiais[0].quantidade).toBe(40); expect(a.materiais[0].ciclos).toBe(4);
    expect(b.materiais[0].quantidade).toBe(40); expect(b.materiais[0].ciclos).toBe(2);
    expect(b.materiais[1].quantidade).toBe(4);
  });
  it('rejeita rendimento zero ou negativo', () => {
    const f = structuredClone(ficha); f.materiais[0].opcoes[0].rendimento = -1;
    expect(validarFicha(f)).toMatch(/rendimento/i);
  });
});

describe('montagem rápida e ciclo seguido', () => {
  const base = (): import('./fichaProducao').FichaProducao => ({ quantidade_base: 1, unidade_produto: 'un', etapas: [], materiais: [
    { id: 'g1', nome: 'Bobina', opcoes: [{ id: 'a', produto_id: 'A', quantidade: 10, unidade: 'kg', rendimento: 1 }, { id: 'b', produto_id: 'B', quantidade: 20, unidade: 'kg', rendimento: 2 }] },
    { id: 'g2', nome: 'Saco', segue_grupo_id: 'g1', opcoes: [{ id: 's', produto_id: 'S', quantidade: 1, unidade: 'un' }] },
  ] });
  it('saco segue os ciclos da bobina escolhida', async () => {
    const { calcularProducao } = await import('./fichaProducao');
    expect(calcularProducao(base(), 10)!.materiais[1].quantidade).toBe(10);
    expect(calcularProducao(base(), 10, { g1: 'b' })!.materiais[1].quantidade).toBe(5);
  });
  it('não permite seguir material que também segue', async () => {
    const { validarFicha } = await import('./fichaProducao');
    const f = base(); f.materiais[0].segue_grupo_id = 'g2';
    expect(validarFicha(f)).toMatch(/rendimento próprio/);
  });
  it('lote ignora matérias-primas repetidas e falta de estoque sugere substituto', async () => {
    const m = await import('./montagemFicha');
    expect(m.adicionarMateriasEmLote(base(), ['A', 'X', 'X'], { X: 'Tubete' }, { X: 'un' }).materiais.length).toBe(3);
    const r = m.analisarAbastecimento(base(), 10, {}, [{ id: 'A', unidade: 'kg', estoque: 50, preco_tabela: 2 }, { id: 'B', unidade: 'kg', estoque: 200, preco_tabela: 1 }, { id: 'S', unidade: 'un', estoque: 100, preco_tabela: 0.5 }])!;
    expect(r.materiais[0].falta).toBe(50);
    expect(r.materiais[0].alternativa?.produto_id).toBe('B');
    expect(r.custoTotal).toBe(205);
  });
  it('importar receita gera ids novos mantendo vínculos', async () => {
    const { importarReceita } = await import('./montagemFicha');
    const f = importarReceita(base());
    expect(f.materiais[0].id).not.toBe('g1');
    expect(f.materiais[1].segue_grupo_id).toBe(f.materiais[0].id);
  });
});

import { validarFicha as validarNome } from './fichaProducao';
describe('nome do material obrigatório', () => {
  it('bloqueia material sem nome', () => {
    expect(validarNome({ quantidade_base: 1, unidade_produto: 'un', etapas: [], materiais: [{ id: 'g', nome: ' ', opcoes: [{ id: 'o', produto_id: 'p', quantidade: 1, unidade: 'kg' }] }] })).toBe('Informe o nome de cada material');
  });
});

describe('produção sem o item, funcionários e setups por dia', () => {
  it('material opcional não bloqueia a produção quando falta em estoque', async () => {
    const m = await import('./montagemFicha');
    const f: FichaProducao = { quantidade_base: 1, unidade_produto: 'un', etapas: [], materiais: [
      { id: 'g1', nome: 'Bobina', opcoes: [{ id: 'a', produto_id: 'A', quantidade: 10, unidade: 'kg' }] },
      { id: 'g2', nome: 'Etiqueta', opcional: true, opcoes: [{ id: 'e', produto_id: 'E', quantidade: 1, unidade: 'un' }] },
    ] };
    const dados = [{ id: 'A', unidade: 'kg', estoque: 100 }, { id: 'E', unidade: 'un', estoque: 0 }];
    expect(m.analisarAbastecimento(f, 10, {}, dados)!.faltando).toBe(false);
    f.materiais[1].opcional = undefined;
    expect(m.analisarAbastecimento(f, 10, {}, dados)!.faltando).toBe(true);
  });
  it('preserva opcional, funcionários e setups ao reabrir a ficha', () => {
    const f: FichaProducao = { quantidade_base: 1, unidade_produto: 'un', materiais: [{ id: 'g', nome: 'X', opcional: true, opcoes: [{ id: 'o', produto_id: 'p', quantidade: 1, unidade: 'kg' }] }], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'm', maquina_id: 'm1', capacidade_minuto: 10, operadores_necessarios: 2, max_setups_dia: 4 }] }] };
    const reaberta = lerFicha(JSON.parse(JSON.stringify(f)));
    expect(reaberta.materiais[0].opcional).toBe(true);
    expect(reaberta.etapas[0].opcoes[0].operadores_necessarios).toBe(2);
    expect(reaberta.etapas[0].opcoes[0].max_setups_dia).toBe(4);
    expect(validarFicha(reaberta)).toBeNull();
  });
  it('exige funcionários inteiro não negativo e setups por dia inteiro positivo', () => {
    const base = (op: Partial<FichaProducao['etapas'][number]['opcoes'][number]>): FichaProducao => ({ quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'X', opcoes: [{ id: 'o', maquina_id: 'm', capacidade_minuto: 1, ...op }] }] });
    expect(validarFicha(base({ operadores_necessarios: -1 }))).toMatch(/funcionários necessários/i);
    expect(validarFicha(base({ operadores_necessarios: 1.5 }))).toMatch(/funcionários necessários/i);
    expect(validarFicha(base({ max_setups_dia: 0 }))).toMatch(/setups por dia/i);
    expect(validarFicha(base({ max_setups_dia: 2.5 }))).toMatch(/setups por dia/i);
    expect(validarFicha(base({ operadores_necessarios: 3, max_setups_dia: 6 }))).toBeNull();
  });
  it('alerta quando a máquina escolhida precisa de mais funcionários do que os habilitados', async () => {
    const m = await import('./montagemFicha');
    const f: FichaProducao = { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [{ id: 'e', nome: 'Corte', opcoes: [{ id: 'o', maquina_id: 'm1', capacidade_minuto: 10, operadores_necessarios: 2 }] }] };
    expect(m.alertasLinha(f, 10, {}, { m1: 1 }).join(' ')).toMatch(/precisa de 2 funcionário/);
    expect(m.alertasLinha(f, 10, {}, { m1: 2 }).join(' ')).not.toMatch(/precisa de 2 funcionário/);
  });
});


describe('rendimento de máquina por produto individual, sem grupo de regras', () => {
  const receita = (): FichaProducao => ({ quantidade_base: 1, unidade_produto: 'un', materiais: [
    { id: 'g', nome: 'Papel', opcoes: [{ id: 'a', produto_id: 'p1', quantidade: 1, unidade: 'kg' }, { id: 'b', produto_id: 'p2', quantidade: 1, unidade: 'kg' }] },
    { id: 'outro', nome: 'Embalagem', opcoes: [{ id: 'c', produto_id: 'p3', quantidade: 1, unidade: 'un' }] },
  ], etapas: [{ id: 'e', nome: 'Produzir', opcoes: [{ id: 'm', maquina_id: 'maq', capacidade_minuto: 10, regras_materiais: [
    { material_opcao_id: 'a', permitida: true, simultaneos: 1, capacidade_minuto: 20 },
    { material_opcao_id: 'b', permitida: false, simultaneos: 1 },
  ] }] }] });
  it('usa o rendimento individual e preserva ao reler a ficha', () => {
    const f = lerFicha(receita());
    expect(validarFicha(f)).toBeNull();
    expect(calcularProducao(f, 100)?.etapas[0]).toMatchObject({ capacidade: 20, minutosProducao: 5, material_id: 'p1' });
  });
  it('bloqueia só o substituto específico, sem exigir grupo de regras', () => {
    expect(calcularProducao(receita(), 100, { g: 'b' })).toMatchObject({ incompativel: true, minutosSequenciais: null });
    expect(calcularProducao(receita(), 100)).toMatchObject({ incompativel: false });
  });
  it('sem exceção usa a capacidade padrão da máquina', () => {
    const f = receita(); f.etapas[0].opcoes[0].regras_materiais = [];
    expect(calcularProducao(f, 100, { g: 'b' })?.etapas[0]).toMatchObject({ capacidade: 10, minutosProducao: 10 });
  });
  it('não ignora bloqueio de outro material consumido e não multiplica rendimentos', () => {
    const f = receita(); f.etapas[0].opcoes[0].regras_materiais!.push({ material_opcao_id: 'c', permitida: true, simultaneos: 1, capacidade_minuto: 5 });
    expect(calcularProducao(f, 100)?.etapas[0].capacidade).toBe(5);
    f.etapas[0].opcoes[0].regras_materiais![2].permitida = false;
    expect(calcularProducao(f, 100)?.incompativel).toBe(true);
  });
  it('recusa rendimento inválido e referência que não existe na ficha', () => {
    const f = receita(); f.etapas[0].opcoes[0].regras_materiais![0].capacidade_minuto = 0;
    expect(validarFicha(f)).toMatch(/rendimento/);
    f.etapas[0].opcoes[0].regras_materiais![0].capacidade_minuto = 1;
    f.etapas[0].opcoes[0].regras_materiais![0].material_opcao_id = 'inexistente';
    expect(validarFicha(f)).toMatch(/matéria-prima da ficha/);
  });
});


describe('embalagens fora das regras da esteira', () => {
  const receita = (): FichaProducao => ({ quantidade_base: 1, unidade_produto: 'un', materiais: [
    { id: 'g', nome: 'Papel', opcoes: [{ id: 'papel', produto_id: 'p', quantidade: 2, unidade: 'kg' }] },
    { id: 'emb', nome: 'Saco', opcoes: [{ id: 'saco', produto_id: 's', quantidade: 1, unidade: 'un', embalagem: true, rendimento: 10 }] },
  ], etapas: [{ id: 'e', nome: 'Produzir', material_regra_id: 'emb', opcoes: [{ id: 'm', maquina_id: 'maq', capacidade_minuto: 10, regras_materiais: [
    { material_opcao_id: 'saco', permitida: false, simultaneos: 1, capacidade_minuto: 1 },
  ] }] }] });
  it('preserva a marcação ao reler e mantém o consumo sem aplicar bloqueio, rendimento ou ciclos de embalagem à máquina', () => {
    const f = lerFicha(JSON.parse(JSON.stringify(receita())));
    expect(f.materiais[1].opcoes[0].embalagem).toBe(true);
    expect(calcularProducao(f, 100)).toMatchObject({ incompativel: false, materiais: [{ quantidade: 200 }, { produto_id: 's', quantidade: 10 }], etapas: [{ capacidade: 10, minutosProducao: 10, material_id: undefined }] });
    const r = simularLote(f, { quantidade: 100, horasDia: 8, escolhas: {}, semTrocaProduto: [], reposicoes: {} }, { materias: [], operadoresPorMaquina: {}, indisponiveis: [] });
    expect(r?.etapas[0].reposicoesSugeridas).toBe(0);
    f.materiais[1].opcoes[0].embalagem = false;
    expect(calcularProducao(f, 100)?.incompativel).toBe(true);
  });
  it('planeja consumindo a embalagem e ignora seu bloqueio antigo, mas continua bloqueando matéria-prima de fabricação', () => {
    const f = receita();
    const entrada = { hoje: '2026-01-05', calendario: { horaInicio: '08:00', horaFim: '17:00', intervaloMinutos: 60, diasSemana: [1,2,3,4,5] }, maquinas: [{ id: 'maq', nome: 'Máquina', limpezaMinutos: 0, limpezaQuando: 'fim_ordem' as const, operadores: [] }], ordens: [{ id: 'o', numero: 1, produtoId: 'acabado', quantidade: 100, dataNecessaria: '2026-01-05' }], fichas: { acabado: f }, unidades: { p: 'kg', s: 'un' }, saldos: { p: 200, s: 10 }, compras: [], paradas: [], faltas: [], horasExtras: [] };
    const r = planejar(entrada).ordens[0];
    expect(r.bloqueio).toBeNull();
    expect(r.materiais).toContainEqual(expect.objectContaining({ produtoId: 's', quantidade: 10 }));
    expect(r.etapas[0].minutos).toBe(10);
    f.etapas[0].opcoes[0].regras_materiais!.push({ material_opcao_id: 'papel', permitida: false, simultaneos: 1 });
    expect(planejar(entrada).ordens[0].bloqueio).toBe('sem_maquina');
  });
});

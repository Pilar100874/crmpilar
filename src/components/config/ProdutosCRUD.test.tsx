import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProdutosCRUD } from './ProdutosCRUD';

const dados = vi.hoisted(() => ({ recargas: 0, salvos: 0, concluir: null as null | (() => void) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: null } }) },
  rpc: async () => ({ data: null, error: null }),
  from: (tabela: string) => {
    let selecao = ''; let escrita = false; let unico = false;
    const produto = { id: 'produto', nome: 'Produto teste', codigo: 'P1', ativo: true, produzido: true,
      estabelecimento_id: 'empresa', marca: 'Teste', unidade: 'un', categoria_id: 'cat', grupo_id: 'grp',
      ncm_id: 'ncm', origem: 'nacional', tipo_item_fiscal: '04', comprimento: 10, largura: 10,
      altura: 10, peso_unitario: 1, formato_geometrico: 'retangular', tipo_agrupamento: 'individual',
      ficha_producao: { quantidade_base: 1, unidade_produto: 'un', materiais: [], etapas: [
        { id: 'e', nome: 'Fabricar', opcoes: [{ id: 'o', maquina_id: 'maq', capacidade_minuto: 10 }] },
      ] } };
    const registros: Record<string, unknown[]> = { produtos: [produto], produto_categorias: [{ id: 'cat', nome: 'Categoria' }],
      produto_grupos: [{ id: 'grp', nome: 'Grupo' }], ncm_codigos: [{ id: 'ncm', codigo: '48181000', descricao: 'Papel' }],
      producao_maquinas: [{ id: 'maq', nome: 'Máquina', ativo: true }] };
    const q: any = {
      select: (campos: string) => { selecao = campos; return q; },
      update: () => { escrita = true; if (tabela === 'produtos') dados.salvos++; return q; },
      eq: () => q, in: () => q, order: () => q, limit: () => q, gte: () => q, delete: () => q,
      maybeSingle: () => { unico = true; return q; },
      then: (resolve: any, reject: any) => {
        const resultado = { data: escrita || unico ? null : registros[tabela] || [], error: null };
        if (tabela === 'produtos' && selecao.startsWith('*, estoque:')) {
          dados.recargas++;
          if (dados.recargas > 1) return new Promise(r => { dados.concluir = () => r(resultado); }).then(resolve, reject);
        }
        return Promise.resolve(resultado).then(resolve, reject);
      },
    };
    return q;
  },
} }));
vi.mock('@/hooks/usePermissoesUsuario', () => ({ usePermissoesUsuario: () => ({ pode: () => true }) }));
afterEach(() => { cleanup(); dados.recargas = 0; dados.salvos = 0; dados.concluir = null; });

it('preserva a etapa da ficha durante e depois do recarregamento ao salvar', async () => {
  render(<ProdutosCRUD estabelecimentoId="empresa" />);
  await screen.findByRole('button', { name: 'Novo Produto' });
  fireEvent.click(screen.getByRole('button', { name: /^Editar$/ }));
  await screen.findAllByRole('button', { name: /^Salvar$/ });
  fireEvent.mouseDown(screen.getByRole('tab', { name: /^Produção$/ }), { button: 0, ctrlKey: false });
  await screen.findByRole('button', { name: 'Etapa 3: Máquinas' });
  fireEvent.click(screen.getByRole('button', { name: 'Etapa 3: Máquinas' }));
  const etapa = screen.getByRole('button', { name: 'Etapa 3: Máquinas' });
  fireEvent.click(screen.getAllByRole('button', { name: /^Salvar$/ })[0]);
  await waitFor(() => expect(dados.recargas).toBe(2));
  expect(dados.salvos).toBe(1);
  expect(etapa).toBeInTheDocument();
  expect(etapa).toHaveAttribute('aria-current', 'step');
  await act(async () => { dados.concluir!(); });
  expect(screen.getByRole('button', { name: 'Etapa 3: Máquinas' })).toBe(etapa);
  expect(etapa).toHaveAttribute('aria-current', 'step');
});
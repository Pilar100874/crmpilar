import { describe, it, expect } from 'vitest';
import { estadoAposSalvarProduto, type ImagemSalva } from './saidaCadastroProduto';

const produtoSalvo = { id: 'p-1', nome: 'Bob Interfolha 60' };

const imagens: ImagemSalva[] = [
  { id: 'i-1', url: 'https://x/a.jpg', storage_path: 'est/a.jpg', is_principal: true, ordem: 0 },
  { id: 'i-2', url: 'https://x/b.jpg', storage_path: null, is_principal: false, ordem: 1 },
];

describe('saída do cadastro de produtos ao salvar', () => {
  it('mantém a tela do cadastro aberta', () => {
    expect(estadoAposSalvarProduto(produtoSalvo, imagens).showDialog).toBe(true);
  });

  it('passa a editar o produto salvo, para o próximo salvar não criar cópia', () => {
    expect(estadoAposSalvarProduto(produtoSalvo, imagens).editingProduto).toBe(produtoSalvo);
  });

  it('devolve as fotos já salvas, sem arquivo local para reenviar', () => {
    const fotos = estadoAposSalvarProduto(produtoSalvo, imagens).productImages;
    expect(fotos).toHaveLength(2);
    expect(fotos[0]).toEqual({
      id: 'i-1',
      url: 'https://x/a.jpg',
      storage_path: 'est/a.jpg',
      is_principal: true,
      ordem: 0,
    });
    expect(fotos.every((f) => !('file' in f))).toBe(true);
  });

  it('limpa o arquivo escolhido e a marcação de cópia', () => {
    const apos = estadoAposSalvarProduto(produtoSalvo, imagens);
    expect(apos.selectedFile).toBeNull();
    expect(apos.duplicandoDe).toBeNull();
  });

  it('não inventa fotos quando o produto não tem nenhuma', () => {
    expect(estadoAposSalvarProduto(produtoSalvo, []).productImages).toEqual([]);
    expect(estadoAposSalvarProduto(produtoSalvo, undefined as unknown as ImagemSalva[]).productImages).toEqual([]);
  });
});

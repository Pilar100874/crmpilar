import type { ProductImage } from '@/components/config/ProductPhotoTab';

/** Registro de foto como vem da tabela produto_imagens. */
export type ImagemSalva = {
  id: string;
  url: string;
  storage_path?: string | null;
  is_principal: boolean;
  ordem: number;
};

/**
 * O cadastro de produtos só fecha pelo botão Voltar: salvar mantém a tela aberta.
 *
 * O produto salvo passa a ser o produto em edição, para que um novo "Salvar"
 * atualize o mesmo registro em vez de criar uma cópia, e as fotos voltam do banco
 * já sem arquivo local, para não serem enviadas de novo.
 */
export function estadoAposSalvarProduto<TProduto>(produtoSalvo: TProduto, imagens: ImagemSalva[]) {
  return {
    /** Continuar na tela do cadastro. */
    showDialog: true,
    editingProduto: produtoSalvo,
    productImages: (imagens || []).map((i) => ({
      id: i.id,
      url: i.url,
      storage_path: i.storage_path ?? undefined,
      is_principal: i.is_principal,
      ordem: i.ordem,
    })) as ProductImage[],
    selectedFile: null,
    duplicandoDe: null,
  };
}

/**
 * O servidor de pré-visualização marca todo elemento JSX com um atributo `data-…` de origem.
 * Nas cenas 3D o react-three-fiber lê `data-a-b` como o caminho `objeto.data.a.b` e quebra a cena
 * inteira quando `data` não existe. Todo objeto que entra numa cena recebe do react-three-fiber a
 * propriedade `__r3f`; nesse instante ele ganha um `data` descartável que absorve a marca, sem guardar
 * nada no objeto. Vale para qualquer objeto 3D, inclusive os de bibliotecas (controles de câmera,
 * modelos carregados). Só é instalado na pré-visualização (ver main.tsx).
 */

/** Aceita `data-a` e `data-a-b` e descarta o valor. */
const absorvedor = (): object =>
  new Proxy({}, { get: (_alvo, chave) => (typeof chave === "string" ? {} : undefined), set: () => true });

const propriedadeReal = (valor: unknown): PropertyDescriptor => ({ value: valor, writable: true, configurable: true, enumerable: true });

function darDataDescartavel(objeto: object): void {
  if ((objeto as { data?: unknown }).data !== undefined) return; // o objeto já tem o seu próprio `data`
  Object.defineProperty(objeto, "data", {
    configurable: true,
    enumerable: false,
    get: absorvedor,
    set(valor: unknown) {
      Object.defineProperty(this, "data", propriedadeReal(valor));
    },
  });
}

export function aceitarAtributosDoPreview(): void {
  if (Object.getOwnPropertyDescriptor(Object.prototype, "__r3f")) return;
  Object.defineProperty(Object.prototype, "__r3f", {
    configurable: true,
    enumerable: false,
    get: () => undefined,
    set(valor: unknown) {
      Object.defineProperty(this, "__r3f", propriedadeReal(valor));
      try {
        darDataDescartavel(this);
      } catch {
        // objeto selado: fica como estava
      }
    },
  });
}

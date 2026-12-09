import { describe, expect, it } from "vitest";
import { aceitarAtributosDoPreview } from "./atributosPreview";

/** Mesmo caminho que o react-three-fiber percorre para um atributo `data-tsd-source`. */
const aplicar = (objeto: any, atributo: string, valor: string) => {
  const chaves = atributo.split("-");
  const ultima = chaves.pop()!;
  chaves.reduce((acc, chave) => acc[chave], objeto)[ultima] = valor;
};

describe("marca de origem da pré-visualização nas cenas 3D", () => {
  aceitarAtributosDoPreview();

  it("objeto que entra na cena aceita a marca sem quebrar e sem guardar nada", () => {
    const objeto: any = { position: 1 };
    objeto.__r3f = { root: null };
    expect(() => aplicar(objeto, "data-tsd-source", "/src/x.tsx:1:1")).not.toThrow();
    expect(Object.keys(objeto)).toEqual(["position", "__r3f"]);
    expect(objeto.__r3f).toEqual({ root: null });
  });

  it("objeto com `data` próprio mantém o seu valor", () => {
    const objeto: any = { data: [1, 2] };
    objeto.__r3f = {};
    expect(objeto.data).toEqual([1, 2]);
    const outro: any = {};
    outro.__r3f = {};
    outro.data = "real";
    expect(outro.data).toBe("real");
  });

  it("objetos fora das cenas 3D não são tocados", () => {
    const comum: any = {};
    expect(comum.data).toBeUndefined();
    expect(comum.__r3f).toBeUndefined();
  });
});

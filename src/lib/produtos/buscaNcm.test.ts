import { describe, expect, it } from "vitest";
import { filtroNcm, formatarCodigoNcm } from "./buscaNcm";

describe("busca de NCM", () => {
  it("procura por código digitado com ou sem pontos", () => {
    expect(formatarCodigoNcm("48051100")).toBe("4805.11.00");
    expect(filtroNcm("48051")).toEqual({ tipo: "codigo", padrao: "4805.1%" });
    expect(filtroNcm("4805.11")).toEqual({ tipo: "codigo", padrao: "4805.11%" });
  });

  it("procura por texto, palavra a palavra e sem depender de acento", () => {
    expect(filtroNcm("papel higiênico")).toEqual({
      tipo: "texto",
      padroes: ["%p_p_l%", "%h_g_#n___%".replace("#", "_")],
    });
  });

  it("sem busca lista todos", () => {
    expect(filtroNcm("  ")).toEqual({ tipo: "todos" });
  });
});

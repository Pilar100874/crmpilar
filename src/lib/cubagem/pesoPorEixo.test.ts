import { describe, expect, it } from "vitest";
import { analisarPesoPorEixo, conjuntosDeEixos } from "./pesoPorEixo";

const soma = (a: { cargaKg: number }[]) => a.reduce((t, g) => t + g.cargaKg, 0);

describe("peso por eixo", () => {
  it("usa os limites legais por conjunto de eixos", () => {
    expect(conjuntosDeEixos(2)!.conjuntos.map((c) => c.limiteKg)).toEqual([6000, 10000]);
    expect(conjuntosDeEixos(3)!.conjuntos.map((c) => c.limiteKg)).toEqual([6000, 17000]);
    expect(conjuntosDeEixos(4)!.conjuntos.map((c) => c.limiteKg)).toEqual([12000, 17000]);
    expect(conjuntosDeEixos(5)!.conjuntos.map((c) => c.limiteKg)).toEqual([6000, 10000, 25500]);
    expect(conjuntosDeEixos(6)!.conjuntos.map((c) => c.limiteKg)).toEqual([6000, 17000, 25500]);
    expect(conjuntosDeEixos(null)).toBeNull();
  });

  it("reparte toda a carga entre os eixos, sem perder peso", () => {
    const a = analisarPesoPorEixo({ comprimento_interno_cm: 600, numero_eixos: 2 }, [{ z: 0, comprimento: 300, peso: 2000 }, { z: 300, comprimento: 200, peso: 1000 }])!;
    expect(soma(a.grupos)).toBeCloseTo(3000, 5);
    expect(a.semTara).toBe(true);
  });

  it("carga na traseira pesa mais no eixo traseiro do que a mesma carga na frente", () => {
    const v = { comprimento_interno_cm: 600, numero_eixos: 2 };
    const frente = analisarPesoPorEixo(v, [{ z: 0, comprimento: 100, peso: 4000 }])!;
    const tras = analisarPesoPorEixo(v, [{ z: 500, comprimento: 100, peso: 4000 }])!;
    const traseiro = (a: typeof frente) => a.grupos.find((g) => g.chave === "traseiro")!.cargaKg;
    expect(traseiro(tras)).toBeGreaterThan(traseiro(frente));
  });

  it("separa dentro do limite, tolerância de 12,5% e excesso", () => {
    const v = { comprimento_interno_cm: 600, numero_eixos: 2 };
    // Volume centrado sobre o eixo traseiro (62% de 600 = 372 cm): todo o peso fica nele.
    const sobreEixo = (peso: number) => analisarPesoPorEixo(v, [{ z: 322, comprimento: 100, peso }])!;
    expect(sobreEixo(10000).status).toBe("ok");
    expect(sobreEixo(11000).status).toBe("tolerancia");
    expect(sobreEixo(11300).status).toBe("excedido");
  });

  it("soma a tara do veículo quando cadastrada", () => {
    const a = analisarPesoPorEixo({ comprimento_interno_cm: 600, numero_eixos: 2, tara_kg: 4000 }, [])!;
    expect(a.semTara).toBe(false);
    expect(a.grupos[0].totalKg).toBeCloseTo(2200, 5);
    expect(a.grupos[1].totalKg).toBeCloseTo(1800, 5);
  });

  it("usa as distâncias dos eixos do cadastro quando as duas estão informadas", () => {
    // Eixo dianteiro 100 cm à frente da carroceria e traseiro 400 cm atrás dele (z = 300)
    const v = { comprimento_interno_cm: 600, numero_eixos: 2, distancia_entre_eixos_cm: 400, distancia_apoio_dianteiro_cm: 100 };
    const sobreTraseiro = analisarPesoPorEixo(v, [{ z: 250, comprimento: 100, peso: 4000 }])!;
    expect(sobreTraseiro.medidasCadastradas).toBe(true);
    expect(sobreTraseiro.grupos[1].cargaKg).toBeCloseTo(4000, 5);
    expect(sobreTraseiro.grupos[0].cargaKg).toBeCloseTo(0, 5);
    // Centro da carga em z = 100: metade da distância entre eixos, metade em cada um
    const meio = analisarPesoPorEixo(v, [{ z: 50, comprimento: 100, peso: 4000 }])!;
    expect(meio.grupos[0].cargaKg).toBeCloseTo(2000, 5);
    expect(meio.grupos[1].cargaKg).toBeCloseTo(2000, 5);
  });

  it("carreta usa o pino-rei e os eixos da carreta do cadastro", () => {
    // Pino-rei a 100 cm do início e eixos da carreta 800 cm atrás dele (z = 900)
    const v = { comprimento_interno_cm: 1200, numero_eixos: 6, distancia_entre_eixos_cm: 800, distancia_apoio_dianteiro_cm: 100 };
    const a = analisarPesoPorEixo(v, [{ z: 850, comprimento: 100, peso: 10000 }])!;
    expect(a.grupos.find((g) => g.chave === "carreta")!.cargaKg).toBeCloseTo(10000, 5);
  });

  it("com só uma distância informada continua na geometria típica", () => {
    const tipico = analisarPesoPorEixo({ comprimento_interno_cm: 600, numero_eixos: 2 }, [{ z: 0, comprimento: 100, peso: 1000 }])!;
    const parcial = analisarPesoPorEixo({ comprimento_interno_cm: 600, numero_eixos: 2, distancia_entre_eixos_cm: 400 }, [{ z: 0, comprimento: 100, peso: 1000 }])!;
    expect(parcial.medidasCadastradas).toBe(false);
    expect(parcial.grupos[1].cargaKg).toBeCloseTo(tipico.grupos[1].cargaKg, 5);
  });

  it("não analisa veículo sem eixos ou sem comprimento", () => {
    expect(analisarPesoPorEixo({ comprimento_interno_cm: 600, numero_eixos: null }, [])).toBeNull();
    expect(analisarPesoPorEixo({ comprimento_interno_cm: 0, numero_eixos: 3 }, [])).toBeNull();
  });
});

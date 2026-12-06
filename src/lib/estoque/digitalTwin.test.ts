import { describe, expect, it } from "vitest";
import { statusPosicao, quantidadeInformada, quantidadeLancamentoValida, STATUS_ARMAZENAGEM, limitesGalpao } from "./digitalTwin";
const local={id:"a",setor_id:"s",rua:1,modulo:1,nivel:1,posicao:1};
describe("endereços do Digital Twin",()=>{
  it.each(STATUS_ARMAZENAGEM)("preserva o estado $id informado, independentemente dos vínculos",s=>{
    expect(statusPosicao({...local,status_armazenagem:s.id},true)).toBe(s.id);
    expect(statusPosicao({...local,status_armazenagem:s.id},false)).toBe(s.id);
  });
  it("conserva a classificação de vínculos antigos sem inventar quantidade",()=>{
    expect(statusPosicao(local,true)).toBe("ocupada");expect(statusPosicao(local,false)).toBe("disponivel");
    expect(quantidadeInformada(undefined)).toBeNull();expect(quantidadeInformada(null)).toBeNull();expect(quantidadeInformada(0)).toBe(0);
  });
  it.each(["", " ", "0", "-1", "abc"])("bloqueia o lançamento sem uma quantidade maior que zero: %s",valor=>{
    expect(quantidadeLancamentoValida(valor)).toBeNull();
  });
  it("aceita quantidades inteiras e fracionadas no lançamento",()=>{
    expect(quantidadeLancamentoValida("1")).toBe(1);
    expect(quantidadeLancamentoValida("2.5")).toBe(2.5);
  });
  it.each(["tradicional","escama","hibrido"] as const)("dimensiona o galpão para todos os módulos no layout %s",layout=>{
    const b=limitesGalpao({nome:"S",layout,ruas:4,modulos:6,niveis:3,posicoes:2});
    expect(b.modulos).toHaveLength(24);
    b.modulos.forEach(m=>{expect(m.x).toBeGreaterThan(b.minX);expect(m.x).toBeLessThan(b.maxX);expect(m.z).toBeGreaterThan(b.minZ);expect(m.z).toBeLessThan(b.maxZ);});
  });
});
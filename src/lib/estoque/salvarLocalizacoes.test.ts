import { describe, expect, it, vi } from "vitest";
import { salvarEAtualizarLocalizacoes } from "./salvarLocalizacoes";

describe("salvamento de localizações com falha de conexão", () => {
  it("repete apenas a leitura após salvar, nunca a criação de endereços", async () => {
    const salvar = vi.fn().mockResolvedValue("setor-24");
    const atualizar = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(undefined);
    const retorno = await salvarEAtualizarLocalizacoes(salvar, atualizar);
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(atualizar).toHaveBeenCalledTimes(2);
    expect(atualizar).toHaveBeenLastCalledWith("setor-24");
    expect(retorno).toEqual({ resultado: "setor-24" });
  });

  it("mantém a confirmação da gravação mesmo quando a lista não pode atualizar", async () => {
    const erro = new TypeError("Failed to fetch");
    const salvar = vi.fn().mockResolvedValue("setor-24");
    const atualizar = vi.fn().mockRejectedValue(erro);
    expect(await salvarEAtualizarLocalizacoes(salvar, atualizar)).toEqual({ resultado: "setor-24", erroAtualizacao: erro });
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(atualizar).toHaveBeenCalledTimes(2);
  });

  it("não repete uma gravação cuja resposta se perdeu", async () => {
    const erro = new TypeError("Failed to fetch");
    const salvar = vi.fn().mockRejectedValue(erro);
    const atualizar = vi.fn();
    await expect(salvarEAtualizarLocalizacoes(salvar, atualizar)).rejects.toBe(erro);
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(atualizar).not.toHaveBeenCalled();
  });
});
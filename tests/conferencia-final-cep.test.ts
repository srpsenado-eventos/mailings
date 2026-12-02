import { describe, expect, it, vi } from "vitest";
import { cepDoEndereco, conferirCeps } from "@/lib/conferencia-final/cep";

describe("cepDoEndereco", () => {
  it("extrai o último CEP do endereço", () => {
    expect(cepDoEndereco("Quadra 1, Bloco 12345678, Brasília, DF, 70160900")).toBe("70160900");
  });
  it("aceita CEP com ponto e traço", () => {
    expect(cepDoEndereco("Praça X, 70.160-900")).toBe("70160900");
  });
  it("número de 9 dígitos ou mais depois do CEP não vira CEP", () => {
    expect(cepDoEndereco("Praça X, 70160-900, tel. 61999990000")).toBe("70160900");
    expect(cepDoEndereco("Ramal 123456789")).toBeUndefined();
  });
  it("sem CEP devolve undefined", () => {
    expect(cepDoEndereco("Praça X, sem número")).toBeUndefined();
  });
});

describe("conferirCeps", () => {
  it('CEP inexistente pela resposta erro true e "true"', async () => {
    const consultar = vi
      .fn()
      .mockResolvedValueOnce({ erro: true })
      .mockResolvedValueOnce({ erro: "true" });
    const r = await conferirCeps(["11111111", "22222222"], consultar, 0);
    expect(r).toEqual(["CEP inexistente", "CEP inexistente"]);
  });

  it("confere, sem CEP e falha da consulta é não verificado, nunca inexistente", async () => {
    const consultar = vi
      .fn()
      .mockResolvedValueOnce({ cep: "70160-900" })
      .mockRejectedValueOnce(new Error("rede"))
      .mockResolvedValueOnce({ outra: 1 });
    const r = await conferirCeps(["70160900", undefined, "33333333", "44444444"], consultar, 0);
    expect(r).toEqual(["Confere", "Sem CEP no endereço", "Não verificado", "Não verificado"]);
  });

  it("consulta uma vez por CEP repetido", async () => {
    const consultar = vi.fn().mockResolvedValue({ cep: "70160-900" });
    const r = await conferirCeps(["70160900", "70160900", "70160900"], consultar, 0);
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(r).toEqual(["Confere", "Confere", "Confere"]);
  });

  it("consulta recebe só os 8 dígitos", async () => {
    const consultar = vi.fn().mockResolvedValue({ cep: "x" });
    await conferirCeps(["70160900", "01001000"], consultar, 0);
    for (const [arg] of consultar.mock.calls) expect(arg).toMatch(/^\d{8}$/);
  });
});

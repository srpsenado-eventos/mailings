import { describe, expect, it } from "vitest";
import { classificarContato, contarConferencia, naFonteSemContato } from "../lib/conferencia-final/classificar";
import type { PessoaConferida } from "../lib/conferencia-final/tipos";
import type { ComparacaoCampo, ResultadoContato, ResultadoGrupo } from "../lib/types";

function contato(nome: string, cargo: string, extra: Partial<ResultadoContato> = {}, nomeComp?: Partial<ComparacaoCampo>): ResultadoContato {
  return {
    contato: { nome, cargo, grupo: "Senadores", id: "1" },
    semaforo: "verde",
    score: 1,
    comparacoes: [{ campo: "nome", valorPlanilha: nome, situacao: "confere", valorEsperado: nome, ...nomeComp }],
    camposDivergentes: [],
    origem: "oficial",
    ...extra,
  };
}

function grupo(contatos: ResultadoContato[], extra: Partial<ResultadoGrupo> = {}): ResultadoGrupo {
  return { grupo: "Senadores", semFonte: false, contatos, novos: [], ...extra };
}

describe("classificarContato", () => {
  it("indeterminado com só regra de escrita no nome sai não verificado, sem nome na fonte", () => {
    const a = contato("Dr. Fulano de Tal", "Ministro", { semaforo: "indeterminado" }, {
      situacao: "divergente", valorEsperado: "Fulano de Tal", origemValor: "coerencia",
    });
    const res = classificarContato(a, grupo([a], { erroFonte: "PDF: HTTP 500" }), []);
    expect(res).toMatchObject({ resultado: "Não verificado", motivo: "PDF: HTTP 500" });
    expect(res.nomeNaFonte).toBeUndefined();
  });

  it("regra de escrita no nome não substitui a comparação da página", () => {
    const a = contato("Dr. Fulano de Tal", "Ministro", {
      comparacoes: [
        { campo: "nome", valorPlanilha: "Dr. Fulano de Tal", situacao: "divergente", valorEsperado: "Fulano de Tal", origemValor: "coerencia" },
        { campo: "nome", valorPlanilha: "Dr. Fulano de Tal", situacao: "confere", valorEsperado: "Fulano de Tal" },
      ],
    });
    expect(classificarContato(a, grupo([a]), []).resultado).toBe("Confirmado no cargo");
  });

  it("classifica confirmado, grafia, fora do cargo e excluído", () => {
    const a = contato("Fulano de Tal", "Senador");
    const b = contato("Beltrana", "Senadora", {}, { situacao: "divergente", valorEsperado: "Beltrana X" });
    const c = contato("Sicrano", "Senador", { possivelSaida: true, semaforo: "vermelho", comparacoes: [] });
    const d = contato("Presidente Fulano", "Presidente do Congresso Nacional");
    const g = grupo([a, b, c, d]);
    const res = [a, b, c, d].map((x) => classificarContato(x, g, ["presidente"]));
    expect(res[0]).toMatchObject({ resultado: "Confirmado no cargo", id: "1" });
    expect(res[1]).toMatchObject({ resultado: "Grafia diferente da fonte", nomeNaFonte: "Beltrana X" });
    expect(res[2].resultado).toBe("Fora do cargo");
    expect(res[3]).toMatchObject({
      resultado: "Excluído da conferência",
      motivo: "Cargo Presidente do Congresso Nacional: excluído ao rodar (--excluir-cargo)",
    });
  });

  it("fonte inacessível deixa todos não verificados e nenhum fora do cargo", () => {
    const a = contato("Fulano", "Senador", { semaforo: "indeterminado", comparacoes: [] });
    const g = grupo([a], { fonteInacessivel: true, erroFonte: "HTTP 403" });
    expect(classificarContato(a, g, [])).toMatchObject({ resultado: "Não verificado", motivo: "HTTP 403" });
  });

  it("leitura parcial nunca vira fora do cargo", () => {
    const casado = contato("Fulano", "Senador");
    const naoCasado = contato("Beltrano", "Senador", { semaforo: "indeterminado", comparacoes: [] });
    const g = grupo([casado, naoCasado], { erroFonte: "Fonte B: HTTP 500" });
    const [a, b] = [casado, naoCasado].map((x) => classificarContato(x, g, []));
    expect(a.resultado).toBe("Confirmado no cargo");
    expect(b).toMatchObject({ resultado: "Não verificado", motivo: "Fonte B: HTTP 500" });
    expect([a, b].some((p) => p.resultado === "Fora do cargo")).toBe(false);
  });

  it("grupo sem fonte e composição mudada deixam não verificado", () => {
    const a = contato("Fulano", "Senador", { comparacoes: [] });
    expect(classificarContato(a, grupo([a], { semFonte: true }), []).resultado).toBe("Não verificado");
    expect(classificarContato(a, grupo([a], { mudouFormato: { lidaEm: "2026-12-02T12:00:00Z", trocados: 5, total: 8 } }), []).resultado).toBe("Não verificado");
  });

  it("exclusão tem precedência sobre possível saída", () => {
    const a = contato("Fulano", "Presidente do Senado", { possivelSaida: true, comparacoes: [] });
    expect(classificarContato(a, grupo([a]), ["presidente"]).resultado).toBe("Excluído da conferência");
  });

  it("nome não verificado na comparação sai não verificado", () => {
    const a = contato("Fulano", "Senador", {}, { situacao: "nao_verificado", valorEsperado: undefined });
    expect(classificarContato(a, grupo([a]), []).resultado).toBe("Não verificado");
  });

  it("grafia divergente sem valor esperado sai sem nome da fonte", () => {
    const a = contato("Fulano", "Senador", {}, { situacao: "divergente", valorEsperado: undefined });
    const r = classificarContato(a, grupo([a]), []);
    expect(r.resultado).toBe("Grafia diferente da fonte");
    expect(r.nomeNaFonte).toBeUndefined();
  });

  it("acento diferente da fonte sai grafia diferente com o nome da fonte", () => {
    const a = contato("Jose", "Senador", {}, { situacao: "divergente", valorEsperado: "José" });
    expect(classificarContato(a, grupo([a]), [])).toMatchObject({ resultado: "Grafia diferente da fonte", nomeNaFonte: "José" });
  });

  it("contato sem fonte cadastrada sai não achado na fonte", () => {
    const a = contato("Fulano", "Governador", {
      semaforo: "vermelho",
      comparacoes: [],
      camposDivergentes: [{ campo: "fonte", valorPlanilha: "sem URL cadastrada" }],
    });
    expect(classificarContato(a, grupo([a]), [])).toMatchObject({
      resultado: "Não achado na fonte",
      motivo: "sem fonte cadastrada para este contato",
    });
  });
});

describe("contarConferencia e naFonteSemContato", () => {
  it("contagens somam por resultado e conferidos não contam excluídos", () => {
    const p = (resultado: PessoaConferida["resultado"], cep?: "CEP inexistente"): PessoaConferida => ({
      nome: "x",
      cargo: "y",
      resultado,
      ...(cep ? { cep } : {}),
    });
    const c = contarConferencia(
      [p("Confirmado no cargo"), p("Confirmado no cargo", "CEP inexistente"), p("Fora do cargo"), p("Excluído da conferência"), p("Não verificado")],
      [{ nome: "Z" }],
    );
    expect(c).toMatchObject({
      conferidos: 4,
      confirmados: 2,
      foraDoCargo: 1,
      excluidos: 1,
      naoVerificados: 1,
      naFonteSemContato: 1,
      cepInexistente: 1,
    });
  });

  it("traz só os novos com cargo", () => {
    const g = grupo([], { novos: [{ nome: "A", cargo: "Senador" }, { nome: "B" }] });
    expect(naFonteSemContato(g)).toEqual([{ nome: "A", cargo: "Senador" }]);
  });
});

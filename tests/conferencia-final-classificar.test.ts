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
    const a = contato("Fulano", "Senador", { semaforo: "indeterminado", comparacoes: [] });
    const g = grupo([a], { erroFonte: "Fonte B: HTTP 500" });
    const r = classificarContato(a, g, []);
    expect(r.resultado).toBe("Não verificado");
    expect(r.motivo).toBe("Fonte B: HTTP 500");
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

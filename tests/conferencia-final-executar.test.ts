import { describe, expect, it, vi } from "vitest";
import type { analisar as analisarReal, Dependencias } from "../lib/analise";
import { GRUPO_SENADORES_ELEITOS } from "../data/grupos-posse";
import { analisar as analisarDeVerdade } from "../lib/analise";
import { conferirGrupo, contatosDoGrupo, GrupoDesconhecidoError, GrupoSemFonteError } from "../lib/conferencia-final/executar";
import type { ContatoPlanilha, ResultadoAnalise, ResultadoContato, ResultadoGrupo } from "../lib/types";

const EM = new Date("2026-12-02T18:05:00Z");
const URL_FONTE = "https://fonte.example.gov.br/senadores";

function contato(nome: string, cargo: string, extra: Partial<ContatoPlanilha> = {}): ContatoPlanilha {
  return { nome, cargo, grupo: "Senadores", id: nome.length.toString(), ...extra };
}

function resultado(c: ContatoPlanilha, extra: Partial<ResultadoContato> = {}, esperado = c.nome): ResultadoContato {
  return {
    contato: c,
    semaforo: "verde",
    score: 1,
    comparacoes: [{ campo: "nome", valorPlanilha: c.nome, situacao: "confere", valorEsperado: esperado }],
    camposDivergentes: [],
    origem: "oficial",
    ...extra,
  };
}

function analiseDe(contatos: ResultadoContato[], extra: Partial<ResultadoGrupo> = {}): ResultadoAnalise {
  const grupo: ResultadoGrupo = { grupo: "Senadores", fonteUrl: URL_FONTE, semFonte: false, contatos, novos: [], ...extra };
  return { arquivoNome: "x.xlsx", grupos: [grupo], resumo: {} as ResultadoAnalise["resumo"] };
}

const depsDeAnalise = {} as Dependencias;

function deps(analise: ResultadoAnalise, consulta: (cep: string) => Promise<unknown> = async () => ({ cep: "x" })) {
  const analisar = vi.fn(async (..._args: Parameters<typeof analisarReal>) => analise);
  return {
    analisar: analisar as unknown as typeof analisarReal,
    chamadas: analisar,
    depsAnalise: depsDeAnalise,
    consultarCep: consulta,
    agora: () => EM,
  };
}

const entrada = (contatos: ContatoPlanilha[], extra = {}) => ({
  arquivoNome: "senadores.xlsx", contatos, grupo: "Senadores", excluirCargo: [] as string[], ...extra,
});

describe("conferirGrupo", () => {
  it("grupo lista ou neutro recusa com GrupoSemFonteError código 2", async () => {
    const d = deps(analiseDe([]));
    for (const grupo of [GRUPO_SENADORES_ELEITOS, "Convidados do presidente eleito - Posse 2027"]) {
      const falha = await conferirGrupo(entrada([contato("Fulano de Tal", "Senador")], { grupo }), d).catch((e: unknown) => e);
      expect(falha).toBeInstanceOf(GrupoSemFonteError);
      expect((falha as GrupoSemFonteError).codigo).toBe(2);
      expect((falha as GrupoSemFonteError).message).toContain(`o grupo ${grupo} não tem fonte de página (modo `);
    }
    expect(d.chamadas).not.toHaveBeenCalled();
  });

  it("só os contatos do grupo entram, inclusive com rótulo combinado", async () => {
    const a = contato("Fulano de Tal", "Senador");
    const b = contato("Beltrana", "Senadora", { grupo: "Ministros de Estado;Senadores" });
    const c = contato("Sicrano", "Ministro", { grupo: "Ministros de Estado" });
    expect(contatosDoGrupo([a, b, c], "Senadores")).toEqual([a, b]);

    const d = deps(analiseDe([resultado(a), resultado(b)]));
    const { conferencia } = await conferirGrupo(entrada([a, b, c]), d);
    expect(d.chamadas.mock.calls[0][1]).toEqual([a, { ...b, grupo: "Senadores" }]);
    expect(b.grupo).toBe("Ministros de Estado;Senadores");
    expect(conferencia.planilha).toEqual({ nome: "senadores.xlsx", contatosLidos: 3, contatosDoGrupo: 2 });
    expect(conferencia.id).toBe("Senadores#2026-12-02T18:05:00.000Z");
    expect(conferencia.fontes).toEqual([{ url: URL_FONTE, lidaEm: "2026-12-02T18:05:00.000Z" }]);
  });

  it("CEP inexistente não muda o resultado da pessoa e conta no cabeçalho", async () => {
    const a = contato("Fulano de Tal", "Senador", { endereco: "Rua X, 1, Brasília, DF, 70050-906" });
    const b = contato("Beltrana", "Senadora", { endereco: "Rua Y, 2, 70165-900" });
    const c = contato("Sicrano", "Senador");
    const consulta = vi.fn(async (cep: string) => (cep === "70050906" ? { erro: true } : { cep: "ok" }));
    const d = deps(analiseDe([resultado(a), resultado(b), resultado(c)]), consulta);
    const { conferencia, ceps } = await conferirGrupo(entrada([a, b, c]), d);
    expect(conferencia.pessoas.map((p) => p.resultado)).toEqual(["Confirmado no cargo", "Confirmado no cargo", "Confirmado no cargo"]);
    expect(conferencia.pessoas.map((p) => p.cep)).toEqual(["CEP inexistente", "Confere", "Sem CEP no endereço"]);
    expect(conferencia.contagens.cepInexistente).toBe(1);
    expect(conferencia.contagens.confirmados).toBe(3);
    expect(ceps).toEqual(["70050906", "70165900", undefined]);
    expect(consulta.mock.calls.map((x) => x[0])).toEqual(["70050906", "70165900"]);
  });

  it("nenhum CEP, telefone ou e-mail na conferência devolvida", async () => {
    const a = contato("Fulano de Tal", "Senador", {
      endereco: "Rua X, 1, 70050-906", telefone: "(61) 99999-0000", email: "fulano@example.org",
    });
    const d = deps(analiseDe([resultado(a)], {}), async () => ({ erro: true }));
    const { conferencia } = await conferirGrupo(entrada([a]), d);
    const json = JSON.stringify(conferencia);
    expect(json).not.toMatch(/\d{5}-?\d{3}/);
    expect(json).not.toContain("@");
    expect(json).not.toContain("99999");
    expect(json).not.toContain("Rua X");
  });

  it("classifica presença, grafia, fora do cargo, exclusão e quem está só na fonte", async () => {
    const a = contato("Fulano de Tal", "Senador");
    const b = contato("Beltrana", "Senadora");
    const c = contato("Sicrano", "Senador");
    const p = contato("Presidente Fulano", "Presidente do Congresso Nacional");
    const analise = analiseDe(
      [resultado(a), resultado(b, { comparacoes: [{ campo: "nome", valorPlanilha: "Beltrana", situacao: "divergente", valorEsperado: "Beltrana Silva" }] }), resultado(c, { possivelSaida: true, semaforo: "vermelho", comparacoes: [] }), resultado(p)],
      { novos: [{ nome: "Ciclana", cargo: "Senadora" }] },
    );
    const { conferencia } = await conferirGrupo(entrada([a, b, c, p], { excluirCargo: ["presidente"] }), deps(analise));
    expect(conferencia.pessoas.map((x) => x.resultado)).toEqual([
      "Confirmado no cargo", "Grafia diferente da fonte", "Fora do cargo", "Excluído da conferência",
    ]);
    expect(conferencia.contagens).toMatchObject({ conferidos: 3, confirmados: 1, grafiaDiferente: 1, foraDoCargo: 1, excluidos: 1, naFonteSemContato: 1 });
    expect(conferencia.naFonteSemContato).toEqual([{ nome: "Ciclana", cargo: "Senadora" }]);
  });

  it("fonte que falha deixa todos não verificados", async () => {
    const a = contato("Fulano de Tal", "Senador");
    const analise = analiseDe([resultado(a, { semaforo: "indeterminado", comparacoes: [] })], { fonteInacessivel: true, erroFonte: "HTTP 403" });
    const { conferencia } = await conferirGrupo(entrada([a]), deps(analise));
    expect(conferencia.pessoas[0]).toMatchObject({ resultado: "Não verificado", motivo: "HTTP 403" });
    expect(conferencia.fontes).toEqual([]);
  });
});

describe("conferirGrupo: fonte certa e fontes lidas", () => {
  it("contato de rótulo combinado é lido pela fonte do grupo conferido", async () => {
    const urls = { Senadores: "https://senado.example.gov.br", "Ministros de Estado": "https://planalto.example.gov.br" } as Record<string, string>;
    const lidas: string[] = [];
    const depsAnalise: Dependencias = {
      resolverFonte: (grupo) => {
        const url = urls[grupo];
        return url
          ? { grupoCanonico: grupo, fontes: [{ url, ativo: true }], fontesIndividuais: [], sugestoes: [] }
          : { fontes: [], fontesIndividuais: [], sugestoes: [] };
      },
      raspar: async (f) => {
        lidas.push(f.url);
        return {
          url: f.url, textoLimpo: "Fulano de Tal Senador", destaques: [],
          pessoas: f.url.includes("senado") ? [{ nome: "Fulano de Tal", cargo: "Senador", origem: "pagina" }] : [{ nome: "Outro Alguém", cargo: "Ministro", origem: "pagina" }],
        };
      },
      extrairComposicao: async () => [],
    };
    const c = contato("Fulano de Tal", "Senador", { grupo: "Ministros de Estado;Senadores" });
    const { conferencia } = await conferirGrupo(entrada([c]), {
      analisar: analisarDeVerdade, depsAnalise, consultarCep: async () => ({ cep: "x" }), agora: () => EM,
    });
    expect(lidas).toEqual(["https://senado.example.gov.br"]);
    expect(conferencia.pessoas[0].resultado).toBe("Confirmado no cargo");
    expect(conferencia.fontes.map((f) => f.url)).toEqual(["https://senado.example.gov.br"]);
  });

  it("grupo lido pela alternativa registra a alternativa, não a principal", async () => {
    const a = contato("Fulano de Tal", "Senador");
    const analise = analiseDe([resultado(a)], { alternativa: { url: "https://alt.example.gov.br", urlPrincipal: URL_FONTE, motivoPrincipal: "HTTP 500" } });
    const { conferencia } = await conferirGrupo(entrada([a]), deps(analise));
    expect(conferencia.fontes.map((f) => f.url)).toEqual(["https://alt.example.gov.br"]);
  });

  it("página individual: registra a lida (pela alternativa, se foi) e não a que caiu", async () => {
    const a = contato("Fulano de Tal", "Senador");
    const b = contato("Beltrana", "Senadora");
    const lida = resultado(a, { fonteUrl: "https://ind-a.example.gov.br", alternativa: { url: "https://ind-a-alt.example.gov.br", urlPrincipal: "https://ind-a.example.gov.br", motivoPrincipal: "HTTP 500" } });
    const caida = resultado(b, { fonteUrl: "https://ind-b.example.gov.br", semaforo: "indeterminado", comparacoes: [{ campo: "nome", valorPlanilha: "Beltrana", situacao: "nao_verificado" }] });
    const { conferencia } = await conferirGrupo(entrada([a, b]), deps(analiseDe([lida, caida], { fonteUrl: undefined })));
    expect(conferencia.fontes.map((f) => f.url)).toEqual(["https://ind-a-alt.example.gov.br"]);
  });

  it("grupo fora do agrupador e do catálogo recusa com código 2 antes de analisar", async () => {
    const d = deps(analiseDe([]));
    const falha = await conferirGrupo(entrada([contato("Fulano de Tal", "Senador")], { grupo: "Grupo Que Nao Existe XYZ" }), d).catch((e: unknown) => e);
    expect(falha).toBeInstanceOf(GrupoDesconhecidoError);
    expect((falha as GrupoDesconhecidoError).codigo).toBe(2);
    expect(d.chamadas).not.toHaveBeenCalled();
  });
});

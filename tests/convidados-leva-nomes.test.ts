import { describe, expect, test } from "vitest";
import { conferirNomes, LIMITE_NOME, type EntradaNomes } from "@/lib/convidados/leva-nomes";
import type { LinhaDeNome } from "@/lib/convidados/lista-nomes";
import { HISTORICO_VAZIO, registrar } from "@/lib/decisoes";
import type { ContatoPlanilha, DeputadoAtual, EleitoPlanilha } from "@/lib/types";
import { GRUPO_DEPUTADOS_ELEITOS, GRUPO_DEPUTADOS_FEDERAIS } from "@/data/grupos-posse";

/**
 * Dados fictícios: 3 deputados na Câmara (Bruno é reeleito), 4 eleitos no TSE
 * (Bruno, que está em exercício; Diego, de primeiro mandato; duas "Elisa Homonima" em UFs diferentes).
 */
const DEPUTADOS: DeputadoAtual[] = [
  { uf: "SP", nomeParlamentar: "Ana Lima", nomeCivil: "Ana Teste Lima", sexo: "F" },
  { uf: "RJ", nomeParlamentar: "Bruno Costa", nomeCivil: "Bruno Exemplo Costa", sexo: "M" },
  { uf: "MG", nomeParlamentar: "Carla Souza", nomeCivil: "Carla Modelo Souza", sexo: "F" },
];

const eleito = (uf: string, nomeUrna: string, nomeCompleto: string, genero?: string): EleitoPlanilha => ({
  casa: "camara", uf, nomeUrna, nomeCompleto, situacaoTse: "Eleito", statusMandato: "", ...(genero ? { genero } : {}),
});

const ELEITOS: EleitoPlanilha[] = [
  eleito("RJ", "Bruno Costa", "Bruno Exemplo Costa", "Masculino"),
  eleito("BA", "Diego Ficticio", "Diego Ficticio Ramos", "Masculino"),
  eleito("PE", "Elisa Homonima", "Elisa Homonima Dias", "Feminino"),
  eleito("CE", "Elisa Homonima", "Elisa Homonima Neves"),
];

const FONTE_CAMARA = "deputado.xls de 30/11/2026";
const ATUAL = "Deputado Federal";
const ELEITO = "Deputado Federal eleito";

function entrada(linhas: Array<[string, string]>, extra: Partial<EntradaNomes> = {}): EntradaNomes {
  const lista: LinhaDeNome[] = linhas.map(([nome, cargo], i) => ({ linha: i + 2, nome, cargo }));
  return { linhas: lista, deputados: DEPUTADOS, eleitos: ELEITOS, base: [], decisoes: HISTORICO_VAZIO, fonteCamara: FONTE_CAMARA, ...extra };
}

const unica = (nome: string, cargo: string) => conferirNomes(entrada([[nome, cargo]])).linhas[0];

describe("conferirNomes: atuais", () => {
  test("atual que casa um deputado confere em exercício", () => {
    const l = unica("Ana Lima", ATUAL);
    expect(l.situacao).toBe("Confere: em exercício na Câmara");
    expect(l.classe).toBe("confere");
    expect(l.grupo).toBe(GRUPO_DEPUTADOS_FEDERAIS);
    expect(l.naFonte).toBe("Ana Lima (SP)");
  });

  test("atual reeleito confere como reeleito na lista como atual", () => {
    const l = unica("Bruno Exemplo Costa", ATUAL);
    expect(l.situacao).toBe("Confere: reeleito, na lista como atual");
    expect(l.classe).toBe("confere");
  });

  test("atual fora do deputado.xls não está", () => {
    const l = unica("Zeca Inexistente Tal", ATUAL);
    expect(l.situacao).toBe("Não está no deputado.xls de hoje");
    expect(l.classe).toBe("nao_esta");
    expect(l.naFonte).toBe("");
  });

  test("atual que casa dois deputados vai para conferir homônimo na Câmara", () => {
    const deputados = [...DEPUTADOS, { uf: "AM", nomeParlamentar: "Ana Lima", nomeCivil: "Ana Outra Lima" }];
    const l = conferirNomes(entrada([["Ana Lima", ATUAL]], { deputados })).linhas[0];
    expect(l.situacao).toBe("Conferir: homônimo na Câmara");
    expect(l.classe).toBe("conferir");
    expect(l.naFonte).toBe("Ana Lima (SP) / Ana Lima (AM)");
  });
});

describe("conferirNomes: eleitos", () => {
  test("eleito de primeiro mandato confere", () => {
    const l = unica("Diego Ficticio", ELEITO);
    expect(l.situacao).toBe("Confere: eleito, primeiro mandato");
    expect(l.grupo).toBe(GRUPO_DEPUTADOS_ELEITOS);
    expect(l.naFonte).toBe("Diego Ficticio (BA) · Diego Ficticio Ramos");
  });

  test("eleito com homônimo em exercício na Câmara vai para conferir e não falta", () => {
    const deputados = [
      ...DEPUTADOS,
      { uf: "AL", nomeParlamentar: "Fabio Duplo", nomeCivil: "Fabio Duplo Teixeira" },
      { uf: "AP", nomeParlamentar: "Fabio Teixeira", nomeCivil: "Fabio Duplo Teixeira" },
    ];
    const eleitos = [...ELEITOS, eleito("AL", "Fabio Urna", "Fabio Duplo Teixeira", "Masculino")];
    const r = conferirNomes(entrada([["Fabio Urna", ELEITO]], { deputados, eleitos }));
    expect(r.linhas[0].situacao).toBe("Conferir: homônimo na Câmara");
    expect(r.linhas[0].classe).toBe("conferir");
    const semLinha = conferirNomes(entrada([], { deputados, eleitos }));
    expect(semLinha.faltando.some((f) => f.fonte === "TSE" && f.nome === "Fabio Urna")).toBe(false);
  });

  test("eleito do Senado não confere linha de deputado eleito nem falta", () => {
    const eleitos = [...ELEITOS, { ...eleito("GO", "Gilda Prado", "Gilda Senadora Prado", "Feminino"), casa: "senado" as const }];
    const r = conferirNomes(entrada([["Gilda Prado", ELEITO]], { eleitos }));
    expect(r.linhas[0].situacao).toBe("Não está entre os eleitos do TSE");
    expect(r.faltando.some((f) => f.nome === "Gilda Prado")).toBe(false);
    expect(conferirNomes(entrada([], { eleitos })).faltando.some((f) => f.uf === "GO")).toBe(false);
  });

  test("eleito reeleito diverge", () => {
    const l = unica("Bruno Costa", ELEITO);
    expect(l.situacao).toBe("Divergência: na lista como eleito, mas está em exercício na Câmara");
    expect(l.classe).toBe("divergencia");
  });

  test("eleito homônimo no TSE vai para conferir", () => {
    const l = unica("Elisa Homonima", "Deputada Federal eleita");
    expect(l.situacao).toBe("Conferir: mais de um eleito do TSE com este nome");
    expect(l.classe).toBe("conferir");
    expect(l.naFonte).toBe("Elisa Homonima (PE) · Elisa Homonima Dias / Elisa Homonima (CE) · Elisa Homonima Neves");
  });

  test("eleito com nome completo abreviado confere", () => {
    expect(unica("Diego F. Ramos", ELEITO).situacao).toBe("Confere: eleito, primeiro mandato");
  });

  test("eleito com nome parcial vai para conferir nome parecido", () => {
    const l = unica("Diego Ramos", ELEITO);
    expect(l.situacao).toBe("Conferir: nome parecido no TSE");
    expect(l.naFonte).toBe("Diego Ficticio (BA) · Diego Ficticio Ramos");
  });

  test("eleito fora do TSE não está", () => {
    const l = unica("Zeca Inexistente Tal", ELEITO);
    expect(l.situacao).toBe("Não está entre os eleitos do TSE");
    expect(l.classe).toBe("nao_esta");
  });
});

describe("conferirNomes: grupo pelo cargo, caracteres e repetidas", () => {
  test("cargo em caixa alta e sem acento decide o mesmo grupo", () => {
    const r = conferirNomes(entrada([
      ["Diego Ficticio", "DEPUTADA FEDERAL ELEITA"],
      ["Diego Ficticio Ramos", "deputado federal eleito"],
      ["Ana Lima", "DEPUTADO FEDERAL"],
    ]));
    expect(r.linhas.map((l) => l.grupo)).toEqual([GRUPO_DEPUTADOS_ELEITOS, GRUPO_DEPUTADOS_ELEITOS, GRUPO_DEPUTADOS_FEDERAIS]);
  });

  test("cargo que não é de deputado vai para conferir", () => {
    const l = unica("Ana Lima", "Senadora");
    expect(l.grupo).toBeUndefined();
    expect(l.situacao).toBe("Conferir: cargo fora dos grupos dos deputados");
    expect(l.classe).toBe("conferir");
  });

  test("nome com 51 caracteres fica acima do limite e com 50 não", () => {
    const cinquenta = "Nome Ficticio Comprido ".repeat(2).padEnd(LIMITE_NOME, "x");
    const cinquentaEUm = `${cinquenta}y`;
    expect(cinquenta).toHaveLength(50);
    const r = conferirNomes(entrada([[cinquenta, ATUAL], [cinquentaEUm, ATUAL]]));
    expect(r.linhas.map((l) => [l.caracteres, l.acimaDoLimite])).toEqual([[50, false], [51, true]]);
    expect(r.contagens.acimaDoLimite).toBe(1);
  });

  test("segunda linha com o mesmo nome é repetida", () => {
    const r = conferirNomes(entrada([["Ana Lima", ATUAL], ["ana  lima", ATUAL]]));
    expect(r.linhas[0].situacao).toBe("Confere: em exercício na Câmara");
    expect(r.linhas[1].situacao).toBe("Conferir: repetida na própria lista");
    expect(r.linhas[1].classe).toBe("conferir");
  });
});

describe("conferirNomes: conflito de grupos", () => {
  test("linha com ocorrência em outro grupo e decisão mesma_pessoa mostra Ids e registro do GT", () => {
    const base: ContatoPlanilha[] = [
      { id: "101", nome: "Ana Lima", grupo: "Senadores" },
      { id: "102", nome: "Ana Lima", grupo: GRUPO_DEPUTADOS_FEDERAIS },
    ];
    const decisoes = registrar(HISTORICO_VAZIO, "Ana Lima", [], {
      tipo: "mesma_pessoa", data: "2026-11-19", quem: "GT", observacao: "", validacao: "validado",
      convidaPor: GRUPO_DEPUTADOS_FEDERAIS, grupos: ["Senadores", GRUPO_DEPUTADOS_FEDERAIS],
    });
    const r = conferirNomes(entrada([["Ana Lima", ATUAL], ["Diego Ficticio", ELEITO]], { base, decisoes }));
    expect(r.linhas[0].ocorrencias).toEqual([{ id: "101", grupo: "Senadores" }, { id: "102", grupo: GRUPO_DEPUTADOS_FEDERAIS }]);
    expect(r.linhas[0].registroGt.startsWith("Decisão do GT (")).toBe(true);
    expect(r.linhas[1].ocorrencias).toEqual([]);
    expect(r.linhas[1].registroGt).toBe("");
    expect(r.contagens.emOutroGrupo).toBe(1);
  });

  test("linha com cargo fora dos grupos procura a base pelo grupo dos Deputados Federais", () => {
    const base: ContatoPlanilha[] = [{ id: "102", nome: "Ana Lima", grupo: GRUPO_DEPUTADOS_FEDERAIS }];
    const r = conferirNomes(entrada([["Ana Lima", "Senadora"]], { base }));
    expect(r.linhas[0].ocorrencias).toEqual([{ id: "102", grupo: GRUPO_DEPUTADOS_FEDERAIS }]);
    expect(r.contagens.emOutroGrupo).toBe(0);
  });

  test("decisões não lidas: aviso só em quem tem ocorrência", () => {
    const base: ContatoPlanilha[] = [{ id: "102", nome: "Ana Lima", grupo: GRUPO_DEPUTADOS_FEDERAIS }];
    const r = conferirNomes(entrada([["Ana Lima", ATUAL], ["Diego Ficticio", ELEITO]], { base, decisoes: null }));
    expect(r.linhas.map((l) => l.registroGt)).toEqual(["registro de decisões não lido", ""]);
  });
});

describe("conferirNomes: faltando e contagens", () => {
  test("faltando traz o deputado e o eleito de primeiro mandato não casados e não traz o reeleito", () => {
    const r = conferirNomes(entrada([["Ana Lima", ATUAL], ["Elisa Homonima", ELEITO]]));
    expect(r.faltando).toEqual([
      { nome: "Bruno Costa", uf: "RJ", cargoEsperado: "Deputado Federal", grupoEsperado: GRUPO_DEPUTADOS_FEDERAIS, fonte: FONTE_CAMARA },
      { nome: "Carla Souza", uf: "MG", cargoEsperado: "Deputada Federal", grupoEsperado: GRUPO_DEPUTADOS_FEDERAIS, fonte: FONTE_CAMARA },
      { nome: "Diego Ficticio", uf: "BA", cargoEsperado: "Deputado Federal eleito", grupoEsperado: GRUPO_DEPUTADOS_ELEITOS, fonte: "TSE" },
    ]);
    expect(r.contagens.faltandoPorFonte).toEqual([[FONTE_CAMARA, 2], ["TSE", 1]]);
  });

  test("eleito sem gênero falta nas duas formas do cargo", () => {
    const r = conferirNomes(entrada([["Elisa Homonima Dias", ELEITO]]));
    const neves = r.faltando.find((f) => f.uf === "CE");
    expect(neves?.cargoEsperado).toBe("Deputado(a) Federal eleito(a)");
    expect(r.faltando.some((f) => f.uf === "PE")).toBe(false);
  });

  test("eleito reeleito não falta mesmo sem nenhuma linha", () => {
    const r = conferirNomes(entrada([]));
    expect(r.faltando.filter((f) => f.fonte === "TSE").map((f) => f.uf)).toEqual(["BA", "PE", "CE"]);
  });

  test("contagens por situação e por grupo", () => {
    const r = conferirNomes(entrada([["Ana Lima", ATUAL], ["Diego Ficticio", ELEITO], ["Zeca Inexistente Tal", ATUAL], ["Ana Lima", "Senadora"]]));
    expect(r.contagens.linhas).toBe(4);
    expect(r.contagens.porSituacao).toEqual([
      ["Confere: em exercício na Câmara", 1],
      ["Confere: eleito, primeiro mandato", 1],
      ["Não está no deputado.xls de hoje", 1],
      ["Conferir: repetida na própria lista", 1],
    ]);
    expect(r.contagens.porGrupo).toEqual([[GRUPO_DEPUTADOS_FEDERAIS, 2], [GRUPO_DEPUTADOS_ELEITOS, 1], ["Cargo fora dos grupos dos deputados", 1]]);
  });
});

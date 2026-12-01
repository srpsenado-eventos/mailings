import { describe, expect, test } from "vitest";
import * as XLSX from "xlsx";
import {
  ColunaNomeComNomesError, ERRO_LEVA_IDS_CAMARA, linhasComNome, recusaDaOrigemNaLevaIds, TEXTO_LEVA_IDS,
} from "@/lib/convidados/leva-ids";
import { lerLista, lerListaPadrao } from "@/lib/convidados/lista";
import { gerarConferencia, gerarImportacao } from "@/lib/convidados/saida";
import { tratarLista } from "@/lib/convidados/tratar";
import { TITULO_COLUNA_REGISTRO_GT } from "@/lib/convidados/registro-gt";
import { ColunaFaltanteError } from "@/lib/planilha";
import type { LinhaLista, Valores } from "@/lib/convidados/tipos";
import { montarListaPadrao, montarModeloProdasen } from "./fixtures/convidados/montar";
import { montarPlanilhaDaCamara } from "./fixtures/convidados/montar-camara";

const VAZIO: Valores = {
  NOME: "", TRATAMENTO: "", ENDERECAMENTO: "", CARGO: "", CEP: "", LOGRADOURO: "", NUMERO: "", COMPLEMENTO: "", BAIRRO: "", CIDADE: "", UF: "",
};
const linhaDe = (linha: number, valores: Partial<Valores>): LinhaLista => ({ linha, valores: { ...VAZIO, ...valores }, orgao: "" });

const ENDERECO = {
  CARGO: "Diretor", TRATAMENTO: "Senhor", ENDERECAMENTO: "Ao Senhor",
  CEP: "70165900", LOGRADOURO: "Avenida Exemplo", NUMERO: "100", COMPLEMENTO: "", BAIRRO: "Asa Sul", CIDADE: "Brasília", UF: "DF",
};
const GRUPO = "Convidados Exemplo";

describe("guarda contra nome na coluna de IDs", () => {
  test('linhasComNome acusa todo valor sem dígito, inclusive "Maria", e aceita "D-0001" e "123"', () => {
    const linhas = [linhaDe(9, { NOME: "D-0001" }), linhaDe(10, { NOME: " Maria Silva " }), linhaDe(11, { NOME: "123" }), linhaDe(12, { NOME: "Maria" }), linhaDe(13, { NOME: "José Conceição" })];
    expect(linhasComNome(linhas)).toEqual([10, 12, 13]);
  });
  test("linhasComNome acusa nome com título, apóstrofo ou hífen e ignora vazio", () => {
    const linhas = [
      linhaDe(9, { NOME: "Dr. Pessoa Fictícia" }), linhaDe(10, { NOME: "Maria D'Exemplo" }),
      linhaDe(11, { NOME: "Ana-Paula Exemplo" }), linhaDe(12, { NOME: "1234" }), linhaDe(13, { NOME: "  " }),
    ];
    expect(linhasComNome(linhas)).toEqual([9, 10, 11]);
  });
  test("mensagem do erro traz a contagem e as linhas, sem o valor", () => {
    const erro = new ColunaNomeComNomesError([10, 13]);
    expect(erro.message.startsWith("A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17)")).toBe(true);
    expect(erro.message).toContain("2 linha(s)");
    expect(erro.message).toContain("10");
    expect(erro.message).toContain("13");
    expect(erro.message).not.toContain("Maria");
    expect(erro.linhas).toEqual([10, 13]);
  });
});

describe("planilha do site da Câmara na leva de IDs", () => {
  test("a origem camara é recusada com a mensagem de §17", () => {
    const lida = lerLista(montarPlanilhaDaCamara([{ nomeParlamentar: "Pedro Exemplo" }]), { colunaDeId: true });
    expect(lida.origem).toBe("camara");
    expect(recusaDaOrigemNaLevaIds(lida.origem)).toBe(ERRO_LEVA_IDS_CAMARA);
    expect(ERRO_LEVA_IDS_CAMARA).toBe(
      "A leva de IDs não recebe a planilha do site da Câmara (nome junto de endereço; spec 2026-11-08 §17).",
    );
  });
  test("a origem padrao passa", () => {
    expect(recusaDaOrigemNaLevaIds("padrao")).toBeUndefined();
  });
});

describe("tratarLista na leva de IDs", () => {
  test("tratarLista semNomes grava o ID como veio e não procura duplicidade", () => {
    const r = tratarLista({
      linhas: [linhaDe(9, { ...ENDERECO, NOME: " D-0001 " })],
      grupo: GRUPO,
      base: [{ id: "999", nome: "D-0001", grupo: GRUPO }],
      enderecos: [],
      semNomes: true,
    });
    const l = r.linhas[0];
    expect(r.semNomes).toBe(true);
    expect(l.gravado.NOME).toBe("D-0001");
    expect(l.situacao).toBe("novo");
    expect(l.ocorrencias).toEqual([]);
    expect(l.conferirDuplicidade).toEqual([]);
    expect(l.referencia).toBe("");
    expect(l.registroGt).toBe("");
    expect(l.achados.filter((a) => a.campo === "NOME")).toEqual([]);
    expect(l.entraNoArquivo).toBe(true);
  });
  test("ID longo não ganha achado de limite de nome", () => {
    const id = "ID-".padEnd(60, "0");
    const r = tratarLista({ linhas: [linhaDe(9, { ...ENDERECO, NOME: id })], grupo: GRUPO, base: [], enderecos: [], semNomes: true });
    expect(r.linhas[0].gravado.NOME).toBe(id);
    expect(r.linhas[0].achados).toEqual([]);
  });
  test("tratarLista semNomes aplica regra A e bairro da Câmara", () => {
    const r = tratarLista({
      linhas: [linhaDe(9, { ...ENDERECO, NOME: "D-0002", CEP: "70160900", NUMERO: "Lote 3 Casa 12", BAIRRO: "" })],
      grupo: GRUPO, base: [], enderecos: [], semNomes: true,
    });
    const g = r.linhas[0].gravado;
    expect(g.NUMERO).toBe("S/N");
    expect(g.COMPLEMENTO).toMatch(/3.*12/);
    expect(g.BAIRRO).toBe("Zona Cívico-Administrativa");
  });
  test("ID repetido é repetida", () => {
    const r = tratarLista({
      linhas: [linhaDe(9, { ...ENDERECO, NOME: "D-0003" }), linhaDe(10, { ...ENDERECO, NOME: "D-0003 " })],
      grupo: GRUPO, base: [], enderecos: [], semNomes: true,
    });
    expect(r.linhas.map((l) => l.situacao)).toEqual(["novo", "repetida"]);
    expect(r.linhas[1].repeteLinha).toBe(9);
    expect(r.contagens.repetidas).toBe(1);
    const motivo = r.linhas[1].achados.find((a) => a.tipo === "repetida")?.motivo ?? "";
    expect(motivo.startsWith("Mesmo ID da linha 9.")).toBe(true);
  });
  test("sem a leva de IDs a linha repetida continua dizendo Mesmo nome", () => {
    const r = tratarLista({
      linhas: [linhaDe(9, { ...ENDERECO, NOME: "Pessoa Fictícia Exemplo" }), linhaDe(10, { ...ENDERECO, NOME: "Pessoa Fictícia Exemplo" })],
      grupo: GRUPO, base: [], enderecos: [],
    });
    const motivo = r.linhas[1].achados.find((a) => a.tipo === "repetida")?.motivo ?? "";
    expect(motivo.startsWith("Mesmo nome da linha 9.")).toBe(true);
  });
  test("sem a opção a rodada diz semNomes falso", () => {
    const r = tratarLista({ linhas: [linhaDe(9, { ...ENDERECO, NOME: "D-0004" })], grupo: GRUPO, base: [], enderecos: [] });
    expect(r.semNomes).toBe(false);
  });
});

const meta = { listaNome: "Lista IDs.xlsx", primeiraLinha: 9, ultimaLinha: 10, baseNome: "—", enderecosNome: "—", referencias: [], geradoEm: "30/11/2026 10:00", comando: "comando", origem: "padrao" as const, aba: "Lista de Convidados" };

function rodadaDeIds() {
  return tratarLista({
    linhas: [linhaDe(9, { ...ENDERECO, NOME: "D-0010" }), linhaDe(10, { ...ENDERECO, NOME: "D-0011", CEP: "123" })],
    grupo: GRUPO, base: [], enderecos: [], semNomes: true,
  });
}

describe("saída da leva de IDs", () => {
  test("conferência semNomes não tem a coluna de registro do GT e o Resumo diz a leva", async () => {
    const wb = XLSX.read(await gerarConferencia(rodadaDeIds(), meta), { type: "array" });
    const sim = XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Simulacao"], { header: 1, defval: "" });
    expect(sim[0]).not.toContain(TITULO_COLUNA_REGISTRO_GT);
    expect(sim[0]).not.toContain("Já no Contatos (Id · grupo)");
    expect(sim[0]).not.toContain("Referência (Câmara / TSE)");
    expect(sim[0][sim[0].length - 1]).toBe("Trecho que não coube");
    expect(sim[1]).toHaveLength(sim[0].length);
    const rev = XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Revisoes"], { header: 1, defval: "" });
    expect(rev[0]).not.toContain(TITULO_COLUNA_REGISTRO_GT);
    expect(rev[0][rev[0].length - 1]).toBe("Decisão (preencher)");
    expect(rev.length).toBeGreaterThan(1);
    expect(rev[1]).toHaveLength(rev[0].length);
    const resumo = XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Resumo"], { header: 1, defval: "" });
    expect(resumo.some((l) => l.includes(TEXTO_LEVA_IDS))).toBe(true);
  });
  test("conferência sem a opção mantém as colunas de duplicidade e não fala da leva", async () => {
    const r = tratarLista({ linhas: [linhaDe(9, { ...ENDERECO, NOME: "Pessoa Fictícia Exemplo" })], grupo: GRUPO, base: [], enderecos: [] });
    const wb = XLSX.read(await gerarConferencia(r, meta), { type: "array" });
    const sim = XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Simulacao"], { header: 1, defval: "" });
    expect(sim[0]).toContain(TITULO_COLUNA_REGISTRO_GT);
    const resumo = XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Resumo"], { header: 1, defval: "" });
    expect(resumo.some((l) => l.includes(TEXTO_LEVA_IDS))).toBe(false);
  });
  test("importação semNomes leva o ID na coluna Nome", async () => {
    const wb = XLSX.read(await gerarImportacao(rodadaDeIds(), await montarModeloProdasen()), { type: "array" });
    const m = XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Contatos"], { header: 1, defval: "" });
    expect(m[1][0]).toBe("D-0010");
  });
});

const RESTO = ["Órgão Fictício", "Diretor", "70165900", "Avenida Exemplo", "100", "", "Asa Sul", "Brasília", "DF"];
const CAB_RESTO = ["ÓRGÃO", "CARGO DO CONVIDADO", "CEP", "LOGRADOURO", "NÚMERO", "COMPLEMENTO", "BAIRRO", "CIDADE", "UF"];

/** Lista com a coluna NOME COMPLETO antes da coluna do código, como o modelo Padrão com o código acrescentado. */
function listaComNomeECodigo(nomes: readonly string[]): ArrayBuffer {
  const cab = ["NOME COMPLETO DO CONVIDADO/ NOME POLÍTICO", "Código Convidado", ...CAB_RESTO];
  const dados = nomes.map((nome, i) => [nome, String(1001 + i), ...RESTO]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[], cab, ...dados]), "Lista de Convidados");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

function listaComCodigo(): ArrayBuffer {
  const cab = ["Código Convidado", ...CAB_RESTO];
  const dados = [["D-0020", ...RESTO]];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[], cab, ...dados]), "Lista de Convidados");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("leitura da coluna de ID", () => {
  test('lê "Código Convidado" como coluna do ID com colunaDeId', () => {
    const lida = lerLista(listaComCodigo(), { protocoloOpcional: true, colunaDeId: true });
    expect(lida.origem).toBe("padrao");
    expect(lida.linhas).toHaveLength(1);
    expect(lida.linhas[0].linha).toBe(3);
    expect(lida.linhas[0].valores.NOME).toBe("D-0020");
    expect(lida.linhas[0].valores.CEP).toBe("70165900");
    expect(lida.linhas[0].valores.TRATAMENTO).toBe("");
  });
  test("sem colunaDeId a planilha com Código Convidado continua ColunaFaltanteError", () => {
    expect(() => lerLista(listaComCodigo(), { protocoloOpcional: true })).toThrow(ColunaFaltanteError);
  });
  test("com as duas colunas, o código vence e a coluna de nome vazia passa", () => {
    const lida = lerLista(listaComNomeECodigo(["", ""]), { protocoloOpcional: true, colunaDeId: true });
    expect(lida.linhas.map((l) => l.valores.NOME)).toEqual(["1001", "1002"]);
  });
  test("com as duas colunas, nome preenchido para a leitura com contagem e linhas, sem o valor", () => {
    const buf = listaComNomeECodigo(["", "Pessoa Fictícia Exemplo", "Outra Pessoa Fictícia"]);
    expect(() => lerLista(buf, { protocoloOpcional: true, colunaDeId: true })).toThrow(ColunaNomeComNomesError);
    try {
      lerLista(buf, { protocoloOpcional: true, colunaDeId: true });
      expect.unreachable();
    } catch (e) {
      const erro = e as ColunaNomeComNomesError;
      expect(erro.message.startsWith("A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17)")).toBe(true);
      expect(erro.message).toContain("2 linha(s)");
      expect(erro.linhas).toEqual([4, 5]);
      expect(erro.message).not.toContain("Fictícia");
    }
  });
  test("com colunaDeId a coluna NOME COMPLETO de sempre continua aceita", () => {
    const linhas = lerListaPadrao(montarListaPadrao([{ ...ENDERECO, NOME: "D-0030" }]), { colunaDeId: true });
    expect(linhas[0].valores.NOME).toBe("D-0030");
  });
});

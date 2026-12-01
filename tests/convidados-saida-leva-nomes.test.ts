import { describe, expect, test } from "vitest";
import ExcelJS from "exceljs";
import { TITULO_COLUNA_REGISTRO_GT } from "@/lib/convidados/registro-gt";
import type { ConferenciaNomes, LinhaConferidaNome } from "@/lib/convidados/leva-nomes";
import { CORES } from "@/lib/convidados/saida-estilo";
import { gerarConferenciaNomes, nomeConferenciaNomes, type MetaNomes } from "@/lib/convidados/saida-leva-nomes";

const META: MetaNomes = {
  listaNome: "Lista Exemplo.xlsx",
  aba: "Lista de Convidados",
  baseNome: "BASE GRUPOS POSSE - 20 NOV 2026.xlsx",
  referencias: ["deputado.xls de 30/11/2026", "Eleitos TSE de 09/11/2026"],
  decisoes: ".fiscal/decisoes.json",
  geradoEm: "30/11/2026",
  comando: "npm run convidados -- lista.xlsx --leva nomes",
};

const linha = (parcial: Partial<LinhaConferidaNome>): LinhaConferidaNome => ({
  linha: 2, nome: "Ana Exemplo", cargo: "Deputada Federal", grupo: "Deputados Federais", caracteres: 11, acimaDoLimite: false,
  situacao: "Confere: em exercício na Câmara", classe: "confere", naFonte: "Ana Exemplo (SP)", ocorrencias: [], registroGt: "", ...parcial,
});

const CONFERENCIA: ConferenciaNomes = {
  linhas: [
    linha({}),
    linha({
      linha: 3, nome: "Bia Exemplo", grupo: undefined, situacao: "Conferir: cargo fora dos grupos dos deputados", classe: "conferir",
      acimaDoLimite: true, caracteres: 51, ocorrencias: [{ id: "77", grupo: "Outro Grupo" } as LinhaConferidaNome["ocorrencias"][number]],
    }),
    linha({ linha: 4, nome: "Caio Exemplo", situacao: "Não está no deputado.xls de hoje", classe: "nao_esta" }),
    linha({ linha: 5, nome: "Davi Exemplo", situacao: "Divergência: na lista como eleito, mas está em exercício na Câmara", classe: "divergencia" }),
  ],
  faltando: [{ nome: "Eva Exemplo", uf: "MG", cargoEsperado: "Deputada Federal", grupoEsperado: "Deputados Federais", fonte: "deputado.xls de 30/11/2026" }],
  contagens: {
    linhas: 4, porSituacao: [["Confere: em exercício na Câmara", 1]], porGrupo: [["Deputados Federais", 3]], acimaDoLimite: 1, emOutroGrupo: 1,
    faltandoPorFonte: [["deputado.xls de 30/11/2026", 1]],
  },
};

const ler = async (): Promise<ExcelJS.Workbook> => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await gerarConferenciaNomes(CONFERENCIA, META));
  return wb;
};

describe("planilha da conferência de nomes", () => {
  test("nomeConferenciaNomes monta o nome do arquivo", () => {
    expect(nomeConferenciaNomes("Deputados Federais", "30NOV2026")).toBe("Conferencia de nomes - Deputados Federais - 30NOV2026.xlsx");
  });

  test("grava as três abas na ordem", async () => {
    expect((await ler()).worksheets.map((w) => w.name)).toEqual(["Resumo", "Lista", "Faltando"]);
  });

  test("a aba Lista tem o cabeçalho da spec e uma linha por linha conferida", async () => {
    const ws = (await ler()).getWorksheet("Lista")!;
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([
      "Linha na lista", "Nome", "Cargo", "Grupo pelo cargo", "Caracteres", "Acima de 50", "Situação", "Na fonte", "Já no Contatos (Id · grupo)", TITULO_COLUNA_REGISTRO_GT,
    ]);
    expect(ws.rowCount).toBe(5);
    expect(ws.getRow(2).getCell(2).value).toBe("Ana Exemplo");
    expect(ws.getRow(3).getCell(4).value).toBe("Cargo fora dos grupos dos deputados");
    expect(ws.getRow(3).getCell(6).value).toBe("Sim");
    expect(ws.getRow(3).getCell(9).value).toBe("Id 77 · Outro Grupo");
  });

  test("pinta a Situação pela classe", async () => {
    const ws = (await ler()).getWorksheet("Lista")!;
    const cor = (n: number) => (ws.getRow(n).getCell(7).fill as ExcelJS.FillPattern).fgColor?.argb;
    expect(cor(2)).toBe(CORES.verde);
    expect(cor(3)).toBe(CORES.amarelo);
    expect(cor(4)).toBe(CORES.laranja);
    expect(cor(5)).toBe(CORES.laranja);
  });

  test("a aba Faltando traz as colunas da spec e o faltante", async () => {
    const ws = (await ler()).getWorksheet("Faltando")!;
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual(["Nome na fonte", "UF", "Cargo esperado", "Grupo esperado", "Fonte"]);
    expect(ws.getRow(2).getCell(1).value).toBe("Eva Exemplo");
  });
});

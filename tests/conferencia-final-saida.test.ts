import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { gerarPlanilhaConferencia, nomeArquivoConferencia } from "../lib/conferencia-final/saida";
import type { ConferenciaFinal } from "../lib/conferencia-final/tipos";

const conferencia: ConferenciaFinal = {
  id: "Senadores#2026-12-02T18:05:00.000Z",
  grupo: "Senadores",
  em: "2026-12-02T18:05:00.000Z",
  fontes: [{ url: "https://fonte.example.gov.br/senadores", lidaEm: "2026-12-02T18:05:00.000Z" }],
  planilha: { nome: "senadores.xlsx", contatosLidos: 3, contatosDoGrupo: 2 },
  conferidoPor: "Fulano de Tal",
  contagens: {
    conferidos: 2, confirmados: 1, grafiaDiferente: 0, foraDoCargo: 1, naoVerificados: 0, naoAchados: 0,
    excluidos: 0, naFonteSemContato: 1, cepInexistente: 1,
  },
  pessoas: [
    { nome: "Fulano de Tal", cargo: "Senador", id: "1", resultado: "Confirmado no cargo", cep: "CEP inexistente" },
    { nome: "Beltrana", cargo: "Senadora", id: "2", resultado: "Fora do cargo", cep: "Sem CEP no endereço" },
  ],
  naFonteSemContato: [{ nome: "Ciclana", cargo: "Senadora" }],
};

describe("nomeArquivoConferencia", () => {
  it("usa data e hora de Brasília, mês em maiúsculas", () => {
    expect(nomeArquivoConferencia("Senadores", new Date("2026-12-02T18:05:00Z"))).toBe("Conferencia final - Senadores - 02DEZ2026 15h05.xlsx");
  });
});

describe("gerarPlanilhaConferencia", () => {
  it("tem as abas Resumo e Pessoas e a coluna CEP com o número só aqui", async () => {
    const buffer = await gerarPlanilhaConferencia(conferencia, ["70050906", undefined]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Resumo", "Pessoas"]);
    const pessoas = wb.getWorksheet("Pessoas")!;
    const cabecalho = (pessoas.getRow(1).values as unknown[]).slice(1);
    expect(cabecalho).toEqual(["Nome", "Cargo", "Id", "Nome na fonte", "UF", "Resultado", "Motivo", "CEP nos Correios", "CEP"]);
    expect(pessoas.getRow(2).getCell(9).value).toBe("70050906");
    expect(pessoas.getRow(2).getCell(8).value).toBe("CEP inexistente");
    expect(pessoas.getRow(3).getCell(6).fill).toMatchObject({ fgColor: { argb: "FFFFC7CE" } });
    const textoResumo = JSON.stringify(wb.getWorksheet("Resumo")!.getSheetValues());
    expect(textoResumo).toContain("CEP inexistente");
    expect(textoResumo).toContain("02/12/2026 às 15:05");
  });
});

import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { lerEleitosDeputadosTse } from "@/lib/convidados/tse";

function planilha(abas: Record<string, unknown[][]>): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const [nome, linhas] of Object.entries(abas)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(linhas), nome);
  const saida = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return saida;
}

const CAB_0911 = ["UF", "Nome de urna", "Nome completo", "Partido", "Situação"];

describe("lerEleitosDeputadosTse", () => {
  it("lê o layout de 09/11 pela aba Eleitos", () => {
    const buf = planilha({
      Eleitos: [
        CAB_0911,
        ["SP", "Fulano Teste", "Fulano de Tal Teste", "PXX", "Eleito"],
        ["MG", "Beltrana Teste", "Beltrana da Silva Teste", "PYY", "Eleita por QP"],
      ],
    });
    const r = lerEleitosDeputadosTse(buf);
    expect(r).toHaveLength(2);
    expect(r?.[0]).toMatchObject({
      casa: "camara", uf: "SP", nomeUrna: "Fulano Teste", nomeCompleto: "Fulano de Tal Teste",
      partido: "PXX", situacaoTse: "Eleito", statusMandato: "",
    });
    expect(r?.[1].uf).toBe("MG");
  });

  it("lê o gênero quando a planilha tem a coluna", () => {
    const buf = planilha({ Eleitos: [[...CAB_0911, "Gênero"], ["SP", "Fulano Teste", "Fulano de Tal Teste", "PXX", "Eleito", "Feminino"]] });
    expect(lerEleitosDeputadosTse(buf)?.[0].genero).toBe("Feminino");
  });

  it("descarta linha sem UF de duas letras", () => {
    const buf = planilha({
      Eleitos: [
        CAB_0911,
        ["SP", "Fulano Teste", "Fulano de Tal Teste", "PXX", "Eleito"],
        ["", "Sem Uf", "Sem Uf Completo", "PXX", "Eleito"],
        ["Total", "", "Resumo", "", ""],
        ["RJ", "Sem Nome", "", "PXX", "Eleito"],
      ],
    });
    expect(lerEleitosDeputadosTse(buf)).toHaveLength(1);
  });

  it("lê o layout que lerPlanilhaEleicao já reconhece", () => {
    const buf = planilha({
      Eleitos: [
        ["UF", "Nome de urna", "Nome completo", "Partido", "Situação (TSE)", "Status do mandato"],
        ["BA", "Ciclano Teste", "Ciclano Teste Completo", "PXX", "Eleito", "Primeiro mandato"],
      ],
    });
    const r = lerEleitosDeputadosTse(buf);
    expect(r).toHaveLength(1);
    expect(r?.[0]).toMatchObject({ casa: "camara", uf: "BA", statusMandato: "Primeiro mandato" });
  });

  it("devolve undefined para planilha de outra coisa", () => {
    expect(lerEleitosDeputadosTse(planilha({ Outra: [["A", "B"], ["1", "2"]] }))).toBeUndefined();
  });
});

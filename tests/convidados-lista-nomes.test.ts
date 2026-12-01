import { describe, expect, test } from "vitest";
import * as XLSX from "xlsx";
import { ListaComDadoPessoalError, lerListaDeNomes } from "@/lib/convidados/lista-nomes";
import { ColunaFaltanteError } from "@/lib/planilha";

const MENSAGEM = "A lista de nomes não pode trazer endereço, telefone ou e-mail (spec 2026-11-08 §17). Separe esses dados na planilha com IDs.";

/** Monta uma planilha fictícia: `antes` linhas em branco, o cabeçalho e os dados. */
function montar(cabecalho: string[], dados: string[][], antes = 0): ArrayBuffer {
  const matriz = [...Array.from({ length: antes }, () => [] as string[]), cabecalho, ...dados];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(matriz), "Lista de Convidados");
  const saida = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return saida;
}

describe("lerListaDeNomes", () => {
  test("lê nome e cargo e numera pela linha da planilha", () => {
    const { linhas, aba } = lerListaDeNomes(montar(["Nome", "Cargo"], [["Ana Exemplo", "Diretora"], ["Beto Fictício", "Chefe"], ["Caio Teste", "Analista"]], 2));
    expect(aba).toBe("Lista de Convidados");
    expect(linhas.map((l) => l.linha)).toEqual([4, 5, 6]);
    expect(linhas[0]).toEqual({ linha: 4, nome: "Ana Exemplo", cargo: "Diretora" });
  });
  test("ignora linha com Nome vazio sem renumerar as seguintes", () => {
    const { linhas } = lerListaDeNomes(montar(["Nome", "Cargo"], [["Ana Exemplo", "Diretora"], ["", "Chefe"], ["Caio Teste", "Analista"]]));
    expect(linhas.map((l) => l.linha)).toEqual([2, 4]);
  });
  test("para com ListaComDadoPessoalError quando CEP tem valor", () => {
    const buf = montar(["Nome", "Cargo", "CEP"], [["Ana Exemplo", "Diretora", "70000000"]]);
    expect(() => lerListaDeNomes(buf)).toThrow(ListaComDadoPessoalError);
    expect(() => lerListaDeNomes(buf)).toThrow(MENSAGEM);
    try {
      lerListaDeNomes(buf);
    } catch (e) {
      expect((e as ListaComDadoPessoalError).colunas).toEqual(["CEP"]);
    }
  });
  test("aceita colunas de endereço presentes e vazias", () => {
    const { linhas } = lerListaDeNomes(montar(["Nome", "Cargo", "CEP", "Logradouro", "Telefone", "E-mail"], [["Ana Exemplo", "Diretora", "", "", " ", ""]]));
    expect(linhas).toHaveLength(1);
  });
  test("para quando TELEFONE ou E-MAIL têm valor", () => {
    const buf = montar(["Nome", "Cargo", "Telefone", "E-mail"], [["Ana Exemplo", "Diretora", "000", "a@exemplo.test"]]);
    try {
      lerListaDeNomes(buf);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ListaComDadoPessoalError);
      expect((e as ListaComDadoPessoalError).colunas).toEqual(["Telefone", "E-mail"]);
    }
  });
  test("sem coluna de cargo lança ColunaFaltanteError", () => {
    expect(() => lerListaDeNomes(montar(["Nome", "Outra"], [["Ana Exemplo", "x"]]))).toThrow(ColunaFaltanteError);
  });
});

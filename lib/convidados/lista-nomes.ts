import * as XLSX from "xlsx";
import { normalizarTexto } from "@/lib/normalize";
import { ColunaFaltanteError } from "@/lib/planilha";
import { abasParaLer } from "./lista";

/** Quantas linhas, do topo de cada aba, são varridas à procura do cabeçalho. */
const LINHAS_PROCURADAS = 30;

/** Colunas de dado pessoal (normalizadas): a lista de nomes nunca pode trazê-las preenchidas. */
const COLUNAS_PESSOAIS: readonly string[] = ["logradouro", "numero", "complemento", "bairro", "cep", "telefone", "e-mail", "email"];

const MENSAGEM = "A lista de nomes não pode trazer endereço, telefone ou e-mail (spec 2026-11-08 §17). Separe esses dados na planilha com IDs.";

export interface LinhaDeNome {
  linha: number;
  nome: string;
  cargo: string;
}

export class ListaComDadoPessoalError extends Error {
  constructor(public colunas: string[]) {
    super(MENSAGEM);
    this.name = "ListaComDadoPessoalError";
  }
}

const texto = (v: unknown): string => String(v ?? "").trim();

function acharCabecalho(matriz: unknown[][]): number {
  const limite = Math.min(matriz.length, LINHAS_PROCURADAS);
  for (let i = 0; i < limite; i++) {
    const celulas = matriz[i].map((c) => normalizarTexto(texto(c)));
    if (celulas.some((c) => c.startsWith("nome")) && celulas.some((c) => c.includes("cargo"))) return i;
  }
  return -1;
}

/** Lê a "leva de nomes" (só Nome e Cargo); recusa coluna de endereço, telefone ou e-mail com valor. */
export function lerListaDeNomes(buffer: ArrayBuffer): { aba: string; linhas: LinhaDeNome[] } {
  const wb = XLSX.read(buffer, { type: "array" });
  for (const aba of abasParaLer(wb.SheetNames)) {
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba], { header: 1, defval: "", raw: false, range: 0 });
    const posicao = acharCabecalho(matriz);
    if (posicao < 0) continue;

    const rotulos = matriz[posicao].map(texto);
    const cabecalho = rotulos.map((r) => normalizarTexto(r));
    const colunaNome = cabecalho.findIndex((c) => c.startsWith("nome"));
    const colunaCargo = cabecalho.findIndex((c) => c.includes("cargo"));
    const dados = matriz.slice(posicao + 1);

    const preenchidas = rotulos.filter(
      (_, i) => COLUNAS_PESSOAIS.includes(cabecalho[i]) && dados.some((celulas) => texto(celulas[i]) !== ""),
    );
    if (preenchidas.length > 0) throw new ListaComDadoPessoalError(preenchidas);

    const linhas: LinhaDeNome[] = [];
    dados.forEach((celulas, i) => {
      const nome = texto(celulas[colunaNome]);
      if (!nome) return;
      linhas.push({ linha: posicao + 2 + i, nome, cargo: texto(celulas[colunaCargo]) });
    });
    return { aba, linhas };
  }
  throw new ColunaFaltanteError(["NOME", "CARGO"]);
}

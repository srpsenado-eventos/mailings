import * as XLSX from "xlsx";
import { normalizarTexto } from "@/lib/normalize";
import { ColunaFaltanteError } from "@/lib/planilha";
import { abasParaLer } from "./lista";

/** Quantas linhas, do topo de cada aba, são varridas à procura do cabeçalho. */
const LINHAS_PROCURADAS = 30;

/** Rótulos de dado pessoal (normalizados), casados por inclusão: a lista de nomes nunca pode trazê-los preenchidos. */
const TRECHOS_PESSOAIS: readonly string[] = [
  "endereco", "logradouro", "complemento", "bairro", "telefone", "celular", "e-mail", "email", "correio eletronico",
];
/** Casados como palavra inteira ("cep" não casa "recepção"). */
const PALAVRAS_PESSOAIS: readonly string[] = ["cep", "fone"];
/** Casados pelo começo do rótulo ("Número", "Número/Lote"). */
const INICIOS_PESSOAIS: readonly string[] = ["numero"];

/** O rótulo normalizado é de endereço, telefone ou e-mail ("Endereçamento", protocolo, não é). */
function ehColunaPessoal(rotulo: string): boolean {
  if (rotulo === "") return false;
  const palavras = rotulo.split(/[^\p{L}\p{Nd}]+/u);
  return (
    TRECHOS_PESSOAIS.some((t) => rotulo.includes(t)) ||
    PALAVRAS_PESSOAIS.some((p) => palavras.includes(p)) ||
    INICIOS_PESSOAIS.some((p) => rotulo.startsWith(p))
  );
}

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

type Matriz = unknown[][];

function matrizDaAba(wb: XLSX.WorkBook, aba: string): Matriz {
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba], { header: 1, defval: "", raw: false, range: 0 });
}

/** Rótulos das colunas pessoais com valor abaixo da linha `posicao`; nunca as de nome e cargo. */
function pessoaisPreenchidas(matriz: Matriz, posicao: number): string[] {
  const rotulos = matriz[posicao].map(texto);
  const cabecalho = rotulos.map((r) => normalizarTexto(r));
  const dados = matriz.slice(posicao + 1);
  return rotulos.filter(
    (_, i) =>
      !cabecalho[i].startsWith("nome") && !cabecalho[i].includes("cargo") && ehColunaPessoal(cabecalho[i]) &&
      dados.some((celulas) => texto(celulas[i]) !== ""),
  );
}

/** Linha de cabeçalho da aba para a guarda: a de Nome e Cargo, ou a primeira, no topo, com rótulo pessoal. */
function cabecalhoDaGuarda(matriz: Matriz): number {
  const comNome = acharCabecalho(matriz);
  if (comNome >= 0) return comNome;
  const limite = Math.min(matriz.length, LINHAS_PROCURADAS);
  for (let i = 0; i < limite; i++) {
    if (matriz[i].some((c) => ehColunaPessoal(normalizarTexto(texto(c))))) return i;
  }
  return -1;
}

/** A guarda vale em toda aba lida: coluna pessoal preenchida em qualquer uma delas para a leitura. */
function exigirSemDadoPessoal(wb: XLSX.WorkBook, abas: readonly string[]): void {
  const preenchidas = abas.flatMap((aba) => {
    const matriz = matrizDaAba(wb, aba);
    const posicao = cabecalhoDaGuarda(matriz);
    return posicao < 0 ? [] : pessoaisPreenchidas(matriz, posicao);
  });
  if (preenchidas.length > 0) throw new ListaComDadoPessoalError(preenchidas);
}

/** Lê a "leva de nomes" (só Nome e Cargo); recusa coluna de endereço, telefone ou e-mail com valor, em qualquer aba. */
export function lerListaDeNomes(buffer: ArrayBuffer): { aba: string; linhas: LinhaDeNome[] } {
  const wb = XLSX.read(buffer, { type: "array" });
  const abas = abasParaLer(wb.SheetNames);
  exigirSemDadoPessoal(wb, abas);
  for (const aba of abas) {
    const matriz = matrizDaAba(wb, aba);
    const posicao = acharCabecalho(matriz);
    if (posicao < 0) continue;

    const cabecalho = matriz[posicao].map((c) => normalizarTexto(texto(c)));
    const colunaNome = cabecalho.findIndex((c) => c.startsWith("nome"));
    const colunaCargo = cabecalho.findIndex((c) => c.includes("cargo"));
    const dados = matriz.slice(posicao + 1);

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

import * as XLSX from "xlsx";
import { normalizarTexto } from "@/lib/normalize";
import { ColunaFaltanteError } from "@/lib/planilha";
import { abaDaListaDaCamara, lerListaDaCamara } from "./camara";
import { ColunaNomeComNomesError } from "./leva-ids";
import { CAMPOS_MODELO, type CampoModelo, type LinhaLista, type Valores } from "./tipos";

/** Quantas linhas, do topo de cada aba, são varridas à procura do cabeçalho. */
const LINHAS_PROCURADAS = 30;
const PREFIXO_NOME = "nome completo";
const ROTULO_NOME = "NOME COMPLETO DO CONVIDADO/ NOME POLÍTICO";

/** Cabeçalho normalizado de cada campo do modelo; `NOME` casa por prefixo. */
const COLUNA_DO_CAMPO: Readonly<Record<CampoModelo, string>> = {
  NOME: PREFIXO_NOME,
  TRATAMENTO: "tratamento",
  ENDERECAMENTO: "enderecamento",
  CARGO: "cargo do convidado",
  CEP: "cep",
  LOGRADOURO: "logradouro",
  NUMERO: "numero",
  COMPLEMENTO: "complemento",
  BAIRRO: "bairro",
  CIDADE: "cidade",
  UF: "uf",
};

const texto = (v: unknown): string => String(v ?? "").trim();

const PREFIXO_CODIGO = "codigo";
/** Qualquer coluna "nome…" (nome completo, nome político) na leva de IDs. */
const PREFIXO_COLUNA_NOME = "nome";

const ehColunaDeId = (celula: string): boolean => celula.startsWith(PREFIXO_CODIGO) || celula === "id";

/** Com `colunaDeId` (leva de IDs, spec 2026-11-08 §17.3), "Código Convidado" ou "Id" também valem como a coluna NOME. */
function ehColunaDoNome(celula: string, colunaDeId: boolean): boolean {
  return celula.startsWith(PREFIXO_NOME) || (colunaDeId && ehColunaDeId(celula));
}

/** Com `colunaDeId`, a coluna do ID vence a "nome…" quando as duas existem (§17.3). */
function indiceDoCampo(cabecalho: string[], campo: CampoModelo, colunaDeId = false): number {
  if (campo !== "NOME") return cabecalho.indexOf(COLUNA_DO_CAMPO[campo]);
  const doId = colunaDeId ? cabecalho.findIndex(ehColunaDeId) : -1;
  return doId >= 0 ? doId : cabecalho.findIndex((c) => ehColunaDoNome(c, colunaDeId));
}

/**
 * Leva de IDs com coluna de ID e coluna "nome…" juntas: toda coluna "nome…" tem que estar vazia.
 * O erro diz só quantas linhas e quais, nunca o valor.
 */
function exigirColunaDeNomeVazia(cabecalho: string[], dados: unknown[][], primeiraLinha: number): void {
  if (cabecalho.findIndex(ehColunaDeId) < 0) return;
  const colunasNome = cabecalho.flatMap((c, i) => (c.startsWith(PREFIXO_COLUNA_NOME) ? [i] : []));
  if (colunasNome.length === 0) return;
  const temNome = (celulas: unknown[]): boolean => colunasNome.some((i) => texto(celulas[i]) !== "");
  const comValor = dados.flatMap((celulas, i) => (temNome(celulas) ? [primeiraLinha + i] : []));
  if (comValor.length > 0) throw new ColunaNomeComNomesError(comValor);
}

function acharCabecalho(matriz: unknown[][], colunaDeId: boolean): number {
  const limite = Math.min(matriz.length, LINHAS_PROCURADAS);
  for (let i = 0; i < limite; i++) {
    const celulas = matriz[i].map((c) => normalizarTexto(texto(c)));
    if (celulas.some((c) => ehColunaDoNome(c, colunaDeId)) && celulas.includes("cep")) return i;
  }
  return -1;
}

export interface ListaLida {
  linhas: LinhaLista[];
  aba: string;
}

const ABA_DA_LISTA = "lista de convidados";
const PREFIXO_ORIENTACOES = "orientac";

/** A aba "Lista de Convidados" primeiro, depois as demais na ordem do arquivo; aba de orientações nunca. */
export function abasParaLer(nomes: readonly string[]): string[] {
  const normalizada = (n: string): string => normalizarTexto(n.trim());
  const daLista = nomes.filter((n) => normalizada(n) === ABA_DA_LISTA);
  const demais = nomes.filter((n) => normalizada(n) !== ABA_DA_LISTA && !normalizada(n).startsWith(PREFIXO_ORIENTACOES));
  return [...daLista, ...demais];
}

/**
 * Com `protocoloOpcional`, TRATAMENTO e ENDERECAMENTO podem faltar: a coluna ausente vale "" em toda linha (spec 2026-11-08 §16.3).
 * Com `colunaDeId`, a coluna do ID ("Código Convidado" ou "Id") faz as vezes da coluna NOME (leva de IDs, §17.3).
 */
export interface OpcoesLeitura {
  protocoloOpcional?: boolean;
  colunaDeId?: boolean;
}

const COLUNAS_DE_PROTOCOLO: readonly CampoModelo[] = ["TRATAMENTO", "ENDERECAMENTO"];

function colunasObrigatorias(opcoes: OpcoesLeitura): readonly CampoModelo[] {
  if (!opcoes.protocoloOpcional) return CAMPOS_MODELO;
  return CAMPOS_MODELO.filter((c) => !COLUNAS_DE_PROTOCOLO.includes(c));
}

export function lerListaPadrao(buffer: ArrayBuffer, opcoes: OpcoesLeitura = {}): LinhaLista[] {
  return lerListaPadraoComAba(buffer, opcoes).linhas;
}

export function lerListaPadraoComAba(buffer: ArrayBuffer, opcoes: OpcoesLeitura = {}): ListaLida {
  const wb = XLSX.read(buffer, { type: "array" });
  for (const nomeAba of abasParaLer(wb.SheetNames)) {
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nomeAba], { header: 1, defval: "", raw: false, range: 0 });
    const colunaDeId = opcoes.colunaDeId ?? false;
    const posicao = acharCabecalho(matriz, colunaDeId);
    if (posicao < 0) continue;

    const cabecalho = matriz[posicao].map((c) => normalizarTexto(texto(c)));
    const faltantes = colunasObrigatorias(opcoes).filter((c) => indiceDoCampo(cabecalho, c, colunaDeId) < 0).map((c) =>
      c === "NOME" ? ROTULO_NOME : c,
    );
    if (faltantes.length > 0) throw new ColunaFaltanteError(faltantes);
    if (colunaDeId) exigirColunaDeNomeVazia(cabecalho, matriz.slice(posicao + 1), posicao + 2);

    const colunaOrgao = cabecalho.indexOf("orgao");
    const linhas: LinhaLista[] = [];
    matriz.slice(posicao + 1).forEach((celulas, i) => {
      const valores = Object.fromEntries(
        CAMPOS_MODELO.map((c) => {
          const indice = indiceDoCampo(cabecalho, c, colunaDeId);
          return [c, indice < 0 ? "" : texto(celulas[indice])];
        }),
      ) as Valores;
      if (!valores.NOME) return;
      linhas.push({
        linha: posicao + 2 + i,
        valores,
        orgao: colunaOrgao >= 0 ? texto(celulas[colunaOrgao]) : "",
      });
    });
    return { linhas, aba: nomeAba };
  }
  throw new ColunaFaltanteError([ROTULO_NOME, "CEP"]);
}

export type OrigemLista = "padrao" | "camara";

export interface ListaDeEntrada {
  origem: OrigemLista;
  aba: string;
  linhas: LinhaLista[];
}

/** Reconhece pelas colunas se a lista é a planilha do site da Câmara; senão lê como modelo Padrão (`opcoes` só valem no Padrão). */
export function lerLista(buffer: ArrayBuffer, opcoes: OpcoesLeitura = {}): ListaDeEntrada {
  const abaCamara = abaDaListaDaCamara(buffer);
  if (abaCamara !== undefined) return { origem: "camara", aba: abaCamara, linhas: lerListaDaCamara(buffer) };
  const { linhas, aba } = lerListaPadraoComAba(buffer, opcoes);
  return { origem: "padrao", aba, linhas };
}

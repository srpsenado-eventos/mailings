import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { armazemDecisoesEmArquivo } from "../lib/armazem-decisoes";
import type { Leva } from "../lib/convidados/comando";
import type { ReferenciasEleicao } from "../lib/convidados/duplicidade";
import { maisRecente, nomeDaPastaDaRodada } from "../lib/convidados/rodada-nomes";
import type { HistoricoDecisoes } from "../lib/decisoes";
import { ColunaFaltanteError } from "../lib/planilha";
import { lerPlanilhaEleicao, PlanilhaEleicaoDesconhecidaError } from "../lib/planilha-eleitos";
import type { DeputadoAtual, EleitoPlanilha, GovernadorPlanilha } from "../lib/types";

/** I/O compartilhado pelo comando `npm run convidados` e pelas duas levas (spec 2026-11-08 §16 e §17). */

const PASTA_BASES = "Bases de comparação -PLANILHAS CONTATOS";
export const NOME_MODELO = "Modelo_Importacao_Contatos_PRODASEN.xlsx";

export interface Opcoes {
  lista: string;
  grupo: string;
  base?: string;
  enderecos?: string;
  eleitos: string;
  saida: string;
  modelo?: string;
  preencherProtocolo: boolean;
  camara?: string;
  decisoes: string;
  leva?: Leva;
}

export class FalhaDeUso extends Error {}

/** Arquivo de entrada com colunas faltando (ou recusado pela leva); a mensagem já diz qual arquivo. */
export class FalhaDeLeitura extends Error {}

export const PREFIXO_TEMPORARIO_DO_EXCEL = "~$";
const TAMANHO_DO_MOTIVO = 80;

export function lerBuffer(caminho: string): ArrayBuffer {
  const b = readFileSync(caminho);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

export function baseMaisRecente(raiz: string, prefixo: string, rotulo: string): string {
  const pasta = join(raiz, PASTA_BASES);
  const nome = existsSync(pasta) ? maisRecente(readdirSync(pasta), prefixo) : undefined;
  if (!nome) throw new Error(`${rotulo} não encontrada em "${pasta}" (prefixo "${prefixo}"). Informe o caminho com a opção correspondente.`);
  return join(pasta, nome);
}

export function exigirArquivo(caminho: string, rotulo: string): string {
  if (!existsSync(caminho)) throw new Error(`${rotulo} não encontrado: ${caminho}`);
  return caminho;
}

/** Planilhas `.xlsx`/`.xls` da pasta, sem o arquivo de trava do Excel aberto ("~$Planilha.xlsx"). */
export function planilhasDaPasta(pasta: string): string[] {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta).filter(
    (nome) => [".xlsx", ".xls"].some((ext) => nome.toLowerCase().endsWith(ext)) && !nome.startsWith(PREFIXO_TEMPORARIO_DO_EXCEL),
  );
}

/** `arquivosDeputados`: caminhos das planilhas do site da Câmara (tipo `atuais`) achadas na pasta. */
export interface ReferenciasLidas {
  referencias: ReferenciasEleicao;
  nomes: string[];
  arquivosDeputados: string[];
}

export function lerReferencias(pasta: string): ReferenciasLidas {
  const deputados: DeputadoAtual[] = [];
  const eleitos: EleitoPlanilha[] = [];
  const governadores: GovernadorPlanilha[] = [];
  const nomes: string[] = [];
  const arquivosDeputados: string[] = [];
  for (const nome of planilhasDaPasta(pasta)) {
    const caminho = join(pasta, nome);
    try {
      const arquivo = lerPlanilhaEleicao(lerBuffer(caminho));
      if (arquivo.tipo === "atuais") {
        deputados.push(...arquivo.deputados);
        arquivosDeputados.push(caminho);
      } else if (arquivo.tipo === "governo") governadores.push(...arquivo.governadores.eleitos);
      else eleitos.push(...arquivo.eleitos);
      nomes.push(nome);
    } catch (e) {
      if (e instanceof PlanilhaEleicaoDesconhecidaError || e instanceof ColunaFaltanteError) continue;
      // Arquivo que a leitura de planilha não consegue abrir: a rodada segue sem ele.
      console.log(`Referência ignorada: ${nome} (${motivoCurto(e)})`);
    }
  }
  return { referencias: { deputados, eleitos, governadores }, nomes, arquivosDeputados };
}

/** Primeira linha da mensagem do erro, curta; a mensagem da leitura de planilha é técnica, sem dado da planilha. */
export function motivoCurto(e: unknown): string {
  const mensagem = (e instanceof Error ? e.message : String(e)).split(/\r?\n/)[0].trim();
  if (mensagem === "") return "não foi possível ler a planilha";
  return mensagem.length > TAMANHO_DO_MOTIVO ? `${mensagem.slice(0, TAMANHO_DO_MOTIVO)}…` : mensagem;
}

/** Lê um arquivo de entrada e troca a falta de colunas por uma mensagem que diz qual arquivo. */
export function lerOuFalhar<T>(ler: () => T, rotulo: string): T {
  try {
    return ler();
  } catch (e) {
    if (e instanceof ColunaFaltanteError) throw new FalhaDeLeitura(`${rotulo} não reconhecida: ${e.message}`);
    throw e;
  }
}

/** A planilha de `--camara` tem que ser a dos deputados em exercício do site (tipo `atuais`); outra planilha é erro claro. */
export function lerDeputadosDoSite(caminho: string): DeputadoAtual[] {
  const rotulo = "Planilha da Câmara";
  try {
    const arquivo = lerPlanilhaEleicao(lerBuffer(caminho));
    if (arquivo.tipo === "atuais") return arquivo.deputados;
    throw new FalhaDeLeitura(`${rotulo} não reconhecida: ${basename(caminho)} não traz as colunas dos deputados em exercício do site.`);
  } catch (e) {
    if (e instanceof ColunaFaltanteError || e instanceof PlanilhaEleicaoDesconhecidaError) {
      throw new FalhaDeLeitura(`${rotulo} não reconhecida: ${e.message}`);
    }
    throw e;
  }
}

/**
 * Arquivo ausente, ilegível (`DecisoesIlegiveisError`) ou com outro erro de leitura vira aviso e `null`:
 * a coluna do GT diz "registro de decisões não lido" e a rodada segue (§16.6).
 */
export async function lerDecisoes(caminho: string): Promise<HistoricoDecisoes | null> {
  const aviso = (motivo: string): null => {
    console.log(`Aviso: registro de decisões não lido (${motivo})`);
    return null;
  };
  if (!existsSync(caminho)) return aviso(`arquivo não encontrado: ${basename(caminho)}`);
  try {
    return await armazemDecisoesEmArquivo(caminho).ler();
  } catch (e) {
    return aviso(motivoCurto(e));
  }
}

/** Planilha do site da Câmara usada nas divergências: a de `--camara` ou, sem a opção, a única reconhecida em `--eleitos`. */
export interface FonteDaCamara {
  caminho: string;
  deputados: readonly DeputadoAtual[];
}

/** `planilhas` conta as planilhas do site com deputados; `fonte` só existe quando é exatamente uma. */
export interface PlanilhasDaCamara {
  planilhas: number;
  fonte?: FonteDaCamara;
}

export function planilhasDaCamara(camara: string | undefined, raiz: string, lidas: ReferenciasLidas): PlanilhasDaCamara {
  if (camara !== undefined) {
    const caminho = exigirArquivo(resolve(raiz, camara), "Planilha da Câmara");
    const deputados = lerDeputadosDoSite(caminho);
    return deputados.length > 0 ? { planilhas: 1, fonte: { caminho, deputados } } : { planilhas: 0 };
  }
  const { arquivosDeputados, referencias } = lidas;
  if (arquivosDeputados.length !== 1 || referencias.deputados.length === 0) return { planilhas: arquivosDeputados.length };
  return { planilhas: 1, fonte: { caminho: arquivosDeputados[0], deputados: referencias.deputados } };
}

export interface ArquivoDeSaida {
  nome: string;
  buffer: ArrayBuffer;
}

/** Cria a pasta da rodada (nunca sobrescreve a de outra rodada do dia) e grava os arquivos nela. */
export function gravarArquivos(saida: string, sufixo: string, arquivos: readonly ArquivoDeSaida[]): string {
  mkdirSync(saida, { recursive: true });
  const pasta = join(saida, nomeDaPastaDaRodada(sufixo, readdirSync(saida)));
  mkdirSync(pasta);
  for (const a of arquivos) writeFileSync(join(pasta, a.nome), Buffer.from(a.buffer));
  return pasta;
}

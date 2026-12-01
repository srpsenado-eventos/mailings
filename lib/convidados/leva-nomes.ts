import { GRUPO_DEPUTADOS_ELEITOS, GRUPO_DEPUTADOS_FEDERAIS } from "@/data/grupos-posse";
import type { HistoricoDecisoes } from "@/lib/decisoes";
import { deputadosEmExercicio, nomesComAbreviacao } from "@/lib/eleitos-casamento";
import { pontuarPessoa } from "@/lib/match";
import { normalizarNome, normalizarTexto } from "@/lib/normalize";
import type { ContatoPlanilha, DeputadoAtual, EleitoPlanilha } from "@/lib/types";
import { casaDeputado, generoDoSexo } from "./divergencias";
import { indexarBase, mesmoGrupo, repetidasNaLista, situacaoNaBase, type IndiceBase } from "./duplicidade";
import type { LinhaDeNome } from "./lista-nomes";
import { textoDoRegistroGt } from "./registro-gt";
import type { Ocorrencia } from "./tipos";

/**
 * Primeira leva (nomes) dos deputados (spec 2026-11-08 §17.2): identidade contra o deputado.xls do
 * dia (atuais) e os eleitos do TSE (eleitos), grupo certo pela Ata 14, limite de 50 caracteres e
 * conflito de grupos já mapeado na base e no registro do GT. Função pura; sem UF na lista, não há
 * desempate por estado.
 */

export const LIMITE_NOME = 50;

export type ClasseSituacao = "confere" | "nao_esta" | "divergencia" | "conferir";

export interface LinhaConferidaNome {
  linha: number;
  nome: string;
  cargo: string;
  grupo: string | undefined;
  caracteres: number;
  acimaDoLimite: boolean;
  situacao: string;
  classe: ClasseSituacao;
  naFonte: string;
  ocorrencias: Ocorrencia[];
  registroGt: string;
}

export interface Faltante {
  nome: string;
  uf: string;
  cargoEsperado: string;
  grupoEsperado: string;
  fonte: string;
}

/** `fonteCamara`: "deputado.xls de DD/MM/AAAA". `decisoes === null`: registro não lido. */
export interface EntradaNomes {
  linhas: readonly LinhaDeNome[];
  deputados: readonly DeputadoAtual[];
  eleitos: readonly EleitoPlanilha[];
  base: readonly ContatoPlanilha[];
  decisoes: HistoricoDecisoes | null;
  fonteCamara: string;
}

export interface ConferenciaNomes {
  linhas: LinhaConferidaNome[];
  faltando: Faltante[];
  contagens: {
    linhas: number;
    porSituacao: [string, number][];
    porGrupo: [string, number][];
    acimaDoLimite: number;
    emOutroGrupo: number;
    faltandoPorFonte: [string, number][];
  };
}

export const SITUACAO = {
  emExercicio: "Confere: em exercício na Câmara",
  reeleitoComoAtual: "Confere: reeleito, na lista como atual",
  primeiroMandato: "Confere: eleito, primeiro mandato",
  foraDaCamara: "Não está no deputado.xls de hoje",
  foraDoTse: "Não está entre os eleitos do TSE",
  reeleitoComoEleito: "Divergência: na lista como eleito, mas está em exercício na Câmara",
  homonimoCamara: "Conferir: homônimo na Câmara",
  homonimoTse: "Conferir: mais de um eleito do TSE com este nome",
  parecidoTse: "Conferir: nome parecido no TSE",
  repetida: "Conferir: repetida na própria lista",
  cargoFora: "Conferir: cargo fora dos grupos dos deputados",
} as const;

/** Rótulo do grupo, nas contagens, da linha cujo cargo não é de deputado. */
export const ROTULO_SEM_GRUPO = "Cargo fora dos grupos dos deputados";
export const FONTE_TSE = "TSE";
const SEPARADOR_FONTES = " / ";

/** Grupo pelo Cargo: "deputad" e "federal", com "eleit" vai para os eleitos. */
export function grupoDoCargo(cargo: string): string | undefined {
  const c = normalizarTexto(cargo);
  if (!c.includes("deputad") || !c.includes("federal")) return undefined;
  return c.includes("eleit") ? GRUPO_DEPUTADOS_ELEITOS : GRUPO_DEPUTADOS_FEDERAIS;
}

export function classeDaSituacao(situacao: string): ClasseSituacao {
  if (situacao.startsWith("Confere")) return "confere";
  if (situacao.startsWith("Divergência")) return "divergencia";
  if (situacao.startsWith("Não está")) return "nao_esta";
  return "conferir";
}

type TipoTse = "firme" | "parcial" | "nenhum";

interface CasamentoTse {
  tipo: TipoTse;
  indices: number[];
}

/** Nome de urna ou completo igual; senão, completo por abreviação; senão, parcial (`pontuarPessoa >= 1`). */
export function casarComTse(nome: string, eleitos: readonly EleitoPlanilha[]): CasamentoTse {
  const alvo = normalizarNome(nome);
  const todos = eleitos.map((_, i) => i);
  const exatos = todos.filter((i) => alvo !== "" && (normalizarNome(eleitos[i].nomeUrna) === alvo || normalizarNome(eleitos[i].nomeCompleto) === alvo));
  if (exatos.length > 0) return { tipo: "firme", indices: exatos };
  const abreviados = todos.filter((i) => alvo !== "" && nomesComAbreviacao(nome, eleitos[i].nomeCompleto));
  if (abreviados.length > 0) return { tipo: "firme", indices: abreviados };
  const parciais = todos.filter((i) => pontuarPessoa(nome, eleitos[i].nomeUrna) >= 1 || pontuarPessoa(nome, eleitos[i].nomeCompleto) >= 1);
  return parciais.length > 0 ? { tipo: "parcial", indices: parciais } : { tipo: "nenhum", indices: [] };
}

const textoDeputado = (d: DeputadoAtual): string => `${d.nomeParlamentar} (${d.uf})`;
const textoEleito = (e: EleitoPlanilha): string => `${e.nomeUrna} (${e.uf}) · ${e.nomeCompleto}`;

interface Identidade {
  situacao: string;
  naFonte: string;
  deputados: number[];
  eleitos: number[];
}

/** Eleito do TSE: primeiro mandato, reeleito (um só deputado em exercício é a pessoa) ou homônimo na Câmara. */
type MandatoTse = "primeiro" | "reeleito" | "homonimo";

const SITUACAO_DO_ELEITO: Readonly<Record<MandatoTse, string>> = {
  primeiro: SITUACAO.primeiroMandato,
  reeleito: SITUACAO.reeleitoComoEleito,
  homonimo: SITUACAO.homonimoCamara,
};

interface Referencias {
  deputados: readonly DeputadoAtual[];
  eleitos: readonly EleitoPlanilha[];
  /** Por eleito do TSE: em exercício na Câmara (Ata 14): nenhum deputado, um só, ou mais de um (homônimo). */
  mandato: readonly MandatoTse[];
  /** Deputados (índices) que são um eleito reeleito. */
  deputadosReeleitos: ReadonlySet<number>;
}

function identidadeAtual(nome: string, ref: Referencias): Identidade {
  const deps = ref.deputados.flatMap((d, j) => (casaDeputado(nome, d) ? [j] : []));
  const naFonte = deps.map((j) => textoDeputado(ref.deputados[j])).join(SEPARADOR_FONTES);
  const base = { naFonte, deputados: deps, eleitos: [] };
  if (deps.length === 0) return { ...base, situacao: SITUACAO.foraDaCamara };
  if (deps.length > 1) return { ...base, situacao: SITUACAO.homonimoCamara };
  return { ...base, situacao: ref.deputadosReeleitos.has(deps[0]) ? SITUACAO.reeleitoComoAtual : SITUACAO.emExercicio };
}

function identidadeEleito(nome: string, ref: Referencias): Identidade {
  const { tipo, indices } = casarComTse(nome, ref.eleitos);
  const naFonte = indices.map((i) => textoEleito(ref.eleitos[i])).join(SEPARADOR_FONTES);
  if (tipo === "nenhum") return { situacao: SITUACAO.foraDoTse, naFonte, deputados: [], eleitos: [] };
  if (tipo === "parcial") return { situacao: SITUACAO.parecidoTse, naFonte, deputados: [], eleitos: [] };
  const base = { naFonte, deputados: [], eleitos: indices };
  if (indices.length > 1) return { ...base, situacao: SITUACAO.homonimoTse };
  return { ...base, situacao: SITUACAO_DO_ELEITO[ref.mandato[indices[0]]] };
}

function referencias(deputados: readonly DeputadoAtual[], eleitos: readonly EleitoPlanilha[]): Referencias {
  const emExercicio = eleitos.map((e) => deputadosEmExercicio(e, deputados));
  const mandato = emExercicio.map((ds): MandatoTse => (ds.length === 0 ? "primeiro" : ds.length === 1 ? "reeleito" : "homonimo"));
  const deputadosReeleitos = new Set(
    emExercicio.flatMap((ds) => (ds.length === 1 ? [deputados.indexOf(ds[0])] : [])).filter((j) => j >= 0),
  );
  return { deputados, eleitos, mandato, deputadosReeleitos };
}

interface Conferida {
  linha: LinhaConferidaNome;
  identidade: Identidade;
}

function conferirLinha(l: LinhaDeNome, repetida: boolean, ref: Referencias, indice: IndiceBase, decisoes: HistoricoDecisoes | null): Conferida {
  const grupo = grupoDoCargo(l.cargo);
  const identidade = grupo === GRUPO_DEPUTADOS_ELEITOS ? identidadeEleito(l.nome, ref) : identidadeAtual(l.nome, ref);
  const situacao = repetida ? SITUACAO.repetida : grupo === undefined ? SITUACAO.cargoFora : identidade.situacao;
  const grupoDaBase = grupo ?? GRUPO_DEPUTADOS_FEDERAIS;
  const { ocorrencias } = situacaoNaBase(l.nome, grupoDaBase, indice);
  const caracteres = Array.from(l.nome).length;
  return {
    identidade: grupo === undefined ? { ...identidade, deputados: [], eleitos: [] } : identidade,
    linha: {
      linha: l.linha,
      nome: l.nome,
      cargo: l.cargo,
      grupo,
      caracteres,
      acimaDoLimite: caracteres > LIMITE_NOME,
      situacao,
      classe: classeDaSituacao(situacao),
      naFonte: grupo === undefined ? "" : identidade.naFonte,
      ocorrencias,
      registroGt: textoDoRegistroGt({ nome: l.nome, ocorrencias, grupoEscolhido: grupoDaBase, historico: decisoes }),
    },
  };
}

/**
 * Deputado que nenhuma linha de atual casou e eleito de primeiro mandato que nenhuma linha de eleito
 * casou (homônimo conta como casado: a linha já está em "Conferir"). Eleito reeleito ou homônimo na
 * Câmara nunca falta:
 * se ausente como atual, o lado da Câmara já o aponta.
 */
function faltantes(conferidas: readonly Conferida[], ref: Referencias, fonteCamara: string): Faltante[] {
  const deputadosCasados = new Set(conferidas.filter((c) => c.linha.grupo === GRUPO_DEPUTADOS_FEDERAIS).flatMap((c) => c.identidade.deputados));
  const eleitosCasados = new Set(conferidas.filter((c) => c.linha.grupo === GRUPO_DEPUTADOS_ELEITOS).flatMap((c) => c.identidade.eleitos));
  const daCamara = ref.deputados.flatMap((d, j): Faltante[] => (deputadosCasados.has(j) ? [] : [{
    nome: d.nomeParlamentar, uf: d.uf, cargoEsperado: cargoAtual(generoDoSexo(d.sexo)), grupoEsperado: GRUPO_DEPUTADOS_FEDERAIS, fonte: fonteCamara,
  }]));
  const doTse = ref.eleitos.flatMap((e, i): Faltante[] => (ref.mandato[i] !== "primeiro" || eleitosCasados.has(i) ? [] : [{
    nome: e.nomeUrna || e.nomeCompleto, uf: e.uf, cargoEsperado: cargoEleito(generoDoSexo(e.genero)), grupoEsperado: GRUPO_DEPUTADOS_ELEITOS, fonte: FONTE_TSE,
  }]));
  return [...daCamara, ...doTse];
}

function cargoAtual(genero: "f" | "m" | undefined): string {
  if (genero === "f") return "Deputada Federal";
  if (genero === "m") return "Deputado Federal";
  return "Deputado(a) Federal";
}

function cargoEleito(genero: "f" | "m" | undefined): string {
  if (genero === "f") return "Deputada Federal eleita";
  if (genero === "m") return "Deputado Federal eleito";
  return "Deputado(a) Federal eleito(a)";
}

/** Contagem por valor, da maior para a menor; empate na ordem da primeira aparição. */
function contar(valores: readonly string[]): [string, number][] {
  const mapa = valores.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>());
  return [...mapa].sort((a, b) => b[1] - a[1]);
}

export function conferirNomes(entrada: EntradaNomes): ConferenciaNomes {
  // A pasta de eleitos também traz o Senado: só os eleitos da Câmara entram na leva dos deputados.
  const ref = referencias(entrada.deputados, entrada.eleitos.filter((e) => e.casa === "camara"));
  const indice = indexarBase(entrada.base);
  const repetidas = repetidasNaLista(entrada.linhas.map((l) => l.nome));
  const conferidas = entrada.linhas.map((l, k) => conferirLinha(l, repetidas[k] !== undefined, ref, indice, entrada.decisoes));
  const linhas = conferidas.map((c) => c.linha);
  const faltando = faltantes(conferidas, ref, entrada.fonteCamara);
  const emOutroGrupo = linhas.filter((l) => l.ocorrencias.some((o) => !mesmoGrupo(o.grupo, l.grupo ?? GRUPO_DEPUTADOS_FEDERAIS))).length;
  return {
    linhas,
    faltando,
    contagens: {
      linhas: linhas.length,
      porSituacao: contar(linhas.map((l) => l.situacao)),
      porGrupo: contar(linhas.map((l) => l.grupo ?? ROTULO_SEM_GRUPO)),
      acimaDoLimite: linhas.filter((l) => l.acimaDoLimite).length,
      emOutroGrupo,
      faltandoPorFonte: contar(faltando.map((f) => f.fonte)),
    },
  };
}

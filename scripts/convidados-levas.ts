import { statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { GRUPO_DEPUTADOS_FEDERAIS } from "../data/grupos-posse";
import {
  formatarData,
  formatarDataHora,
  grupoConhecido,
  linhasDasContagens,
  MOTIVO_MAIS_DE_UMA_PLANILHA_DA_CAMARA,
  MOTIVO_SEM_PLANILHA_DA_CAMARA,
  textoDasDecisoes,
  textoDaOrigem,
  textoDoComando,
  textoDoProtocolo,
} from "../lib/convidados/comando";
import { mesmoGrupo } from "../lib/convidados/grupo";
import { ColunaNomeComNomesError, linhasComNome, recusaDaOrigemNaLevaIds, TEXTO_LEVA_IDS } from "../lib/convidados/leva-ids";
import { type ConferenciaNomes, conferirNomes } from "../lib/convidados/leva-nomes";
import { lerLista } from "../lib/convidados/lista";
import { lerListaDeNomes, ListaComDadoPessoalError } from "../lib/convidados/lista-nomes";
import { nomeConferencia, nomeImportacao, sufixoDaData } from "../lib/convidados/rodada-nomes";
import { gerarConferencia, gerarImportacao } from "../lib/convidados/saida";
import { gerarConferenciaNomes, type MetaNomes, nomeConferenciaNomes } from "../lib/convidados/saida-leva-nomes";
import type { MetaRodada } from "../lib/convidados/tipos";
import { tratarLista } from "../lib/convidados/tratar";
import { lerEleitosDeputadosTse } from "../lib/convidados/tse";
import { ColunaFaltanteError, lerPlanilha } from "../lib/planilha";
import { lerPlanilhaEleicao, PlanilhaEleicaoDesconhecidaError } from "../lib/planilha-eleitos";
import type { EleitoPlanilha } from "../lib/types";
import {
  baseMaisRecente,
  exigirArquivo,
  FalhaDeLeitura,
  FalhaDeUso,
  type FonteDaCamara,
  gravarArquivos,
  lerBuffer,
  lerDecisoes,
  lerOuFalhar,
  lerReferencias,
  motivoCurto,
  NOME_MODELO,
  type Opcoes,
  planilhasDaCamara,
  planilhasDaPasta,
} from "./convidados-comum";

/** As duas levas do comando (spec 2026-11-08 §17): nomes (só Nome e Cargo) e IDs (modelo Padrão com ID no lugar do nome). */

export const ERRO_LEVA_NOMES_SO_DEPUTADOS = "A leva de nomes, por ora, só cobre os deputados (spec §17.2)";
const ERRO_SEM_ELEITOS_TSE = "Nenhuma planilha de deputados eleitos do TSE em --eleitos; a leva de nomes precisa dela.";
const AVISO_NAO_LIDA = "não lida (leva de IDs)";

/** "<arquivo> de DD/MM/AAAA", pela data de modificação do arquivo. */
function comData(caminho: string): string {
  return `${basename(caminho)} de ${formatarData(statSync(caminho).mtime)}`;
}

/** Troca as recusas das guardas de §17 (dado pessoal na lista de nomes, nome na coluna de IDs) por erro de leitura. */
function comoFalhaDeLeitura<T>(ler: () => T): T {
  try {
    return ler();
  } catch (e) {
    if (e instanceof ListaComDadoPessoalError || e instanceof ColunaNomeComNomesError) throw new FalhaDeLeitura(e.message);
    throw e;
  }
}

/** O `deputado.xls` do dia: o de `--camara` ou o único reconhecido em `--eleitos` (mesma regra de §16.5). */
function fonteDaCamara(opcoes: Opcoes, raiz: string): FonteDaCamara {
  const { planilhas, fonte } = planilhasDaCamara(opcoes.camara, raiz, lerReferencias(resolve(raiz, opcoes.eleitos)));
  if (fonte !== undefined) return fonte;
  throw new FalhaDeUso(`Leva de nomes: ${planilhas > 1 ? MOTIVO_MAIS_DE_UMA_PLANILHA_DA_CAMARA : MOTIVO_SEM_PLANILHA_DA_CAMARA}`);
}

/**
 * Eleitos do TSE para a Câmara no arquivo, ou `undefined`. Arquivo que o leitor do app reconhece como outro tipo
 * (deputados em exercício, Senado, governadores) fica de fora: o layout de 09/11 também tem a aba "Eleitos".
 */
function eleitosDaCamaraNoArquivo(buffer: ArrayBuffer): EleitoPlanilha[] | undefined {
  try {
    if (lerPlanilhaEleicao(buffer).tipo !== "camara") return undefined;
  } catch (e) {
    if (!(e instanceof PlanilhaEleicaoDesconhecidaError || e instanceof ColunaFaltanteError)) throw e;
  }
  return lerEleitosDeputadosTse(buffer);
}

interface EleitosTse {
  caminho: string;
  eleitos: EleitoPlanilha[];
}

/** Exatamente uma planilha de deputados eleitos do TSE em `--eleitos`. */
function eleitosDoTse(pasta: string): EleitosTse {
  const achados: EleitosTse[] = [];
  for (const nome of planilhasDaPasta(pasta)) {
    const caminho = join(pasta, nome);
    try {
      const eleitos = eleitosDaCamaraNoArquivo(lerBuffer(caminho));
      if (eleitos !== undefined) achados.push({ caminho, eleitos });
    } catch (e) {
      console.log(`Referência ignorada: ${nome} (${motivoCurto(e)})`);
    }
  }
  if (achados.length > 1) {
    const nomes = achados.map((a) => `"${basename(a.caminho)}"`).join(", ");
    throw new FalhaDeUso(`Mais de uma planilha de deputados eleitos do TSE em --eleitos (${nomes}); deixe só uma.`);
  }
  if (achados.length === 0) throw new FalhaDeUso(ERRO_SEM_ELEITOS_TSE);
  return achados[0];
}

function imprimirLevaNomes(c: ConferenciaNomes, meta: MetaNomes, pasta: string, arquivo: string): void {
  console.log(`Lista: ${meta.listaNome} (aba '${meta.aba}', ${c.contagens.linhas} linhas)`);
  console.log(`Leva: nomes · Base: ${meta.baseNome}`);
  console.log(`Referências: ${meta.referencias.join(", ")}`);
  console.log(meta.decisoes);
  console.log("");
  for (const [rotulo, n] of c.contagens.porSituacao) console.log(`${rotulo}: ${n}`);
  for (const [grupo, n] of c.contagens.porGrupo) console.log(`Grupo pelo cargo, ${grupo}: ${n}`);
  console.log(`Acima de 50 caracteres: ${c.contagens.acimaDoLimite}`);
  console.log(`Em outro grupo da base: ${c.contagens.emOutroGrupo}`);
  for (const [fonte, n] of c.contagens.faltandoPorFonte) console.log(`Faltando, ${fonte}: ${n}`);
  console.log("");
  console.log(`Gravado em ${pasta}:`);
  console.log(arquivo);
}

/** Primeira leva (§17.2): grava só a `Conferencia de nomes …`, sem importação. */
export async function executarLevaNomes(opcoes: Opcoes): Promise<void> {
  if (!mesmoGrupo(opcoes.grupo, GRUPO_DEPUTADOS_FEDERAIS)) throw new FalhaDeUso(ERRO_LEVA_NOMES_SO_DEPUTADOS);
  const raiz = process.cwd();
  const caminhoLista = exigirArquivo(resolve(raiz, opcoes.lista), "Lista");
  const caminhoBase = exigirArquivo(
    opcoes.base ? resolve(raiz, opcoes.base) : baseMaisRecente(raiz, "BASE GRUPOS POSSE", "Base de grupos"), "Base de grupos",
  );
  const lida = comoFalhaDeLeitura(() => lerOuFalhar(() => lerListaDeNomes(lerBuffer(caminhoLista)), "Lista de nomes"));
  const base = lerOuFalhar(() => lerPlanilha(lerBuffer(caminhoBase)), "Base do Contatos");
  const camara = fonteDaCamara(opcoes, raiz);
  const tse = eleitosDoTse(resolve(raiz, opcoes.eleitos));
  const caminhoDecisoes = resolve(raiz, opcoes.decisoes);
  const decisoes = await lerDecisoes(caminhoDecisoes);

  const conferencia = conferirNomes({
    linhas: lida.linhas, deputados: camara.deputados, eleitos: tse.eleitos, base, decisoes,
    fonteCamara: `deputado.xls de ${formatarData(statSync(camara.caminho).mtime)}`,
  });
  const agora = new Date();
  const sufixo = sufixoDaData(agora);
  const listaNome = basename(caminhoLista);
  const meta: MetaNomes = {
    listaNome,
    aba: lida.aba,
    baseNome: basename(caminhoBase),
    referencias: [comData(camara.caminho), comData(tse.caminho)],
    decisoes: textoDasDecisoes(decisoes, basename(caminhoDecisoes)),
    geradoEm: formatarDataHora(agora),
    comando: textoDoComando({
      lista: listaNome, grupo: opcoes.grupo, preencherProtocolo: false, leva: "nomes",
      ...(opcoes.camara !== undefined ? { camara: basename(opcoes.camara) } : {}),
    }),
  };
  const nome = nomeConferenciaNomes(opcoes.grupo, sufixo);
  const pasta = gravarArquivos(resolve(raiz, opcoes.saida), sufixo, [{ nome, buffer: await gerarConferenciaNomes(conferencia, meta) }]);
  imprimirLevaNomes(conferencia, meta, pasta, nome);
}

/** Segunda leva (§17.3): modelo Padrão com ID no NOME; sem base, endereços, registro do GT nem divergências. */
export async function executarLevaIds(opcoes: Opcoes): Promise<void> {
  const raiz = process.cwd();
  const saida = resolve(raiz, opcoes.saida);
  const caminhoLista = exigirArquivo(resolve(raiz, opcoes.lista), "Lista");
  const caminhoModelo = exigirArquivo(resolve(raiz, opcoes.modelo ?? join(saida, NOME_MODELO)), "Modelo de importação");
  const lida = comoFalhaDeLeitura(() =>
    lerOuFalhar(() => lerLista(lerBuffer(caminhoLista), { protocoloOpcional: opcoes.preencherProtocolo, colunaDeId: true }), "Lista"),
  );
  const recusa = recusaDaOrigemNaLevaIds(lida.origem);
  if (recusa !== undefined) throw new FalhaDeLeitura(recusa);
  const comNome = linhasComNome(lida.linhas);
  // Guarda antes de gravar qualquer arquivo: a mensagem diz só quantas linhas e quais, nunca o valor.
  if (comNome.length > 0) throw new FalhaDeLeitura(new ColunaNomeComNomesError(comNome).message);
  if (!grupoConhecido(opcoes.grupo, [])) console.log(`Aviso: o grupo "${opcoes.grupo}" não está entre os grupos da Posse.`);

  const rodada = tratarLista({
    linhas: lida.linhas, grupo: opcoes.grupo, base: [], enderecos: [], preencherProtocolo: opcoes.preencherProtocolo, semNomes: true,
  });
  const agora = new Date();
  const sufixo = sufixoDaData(agora);
  const listaNome = basename(caminhoLista);
  const meta: MetaRodada = {
    listaNome,
    primeiraLinha: lida.linhas.length > 0 ? lida.linhas[0].linha : 0,
    ultimaLinha: lida.linhas.length > 0 ? lida.linhas[lida.linhas.length - 1].linha : 0,
    baseNome: AVISO_NAO_LIDA,
    enderecosNome: AVISO_NAO_LIDA,
    referencias: [],
    geradoEm: formatarDataHora(agora),
    comando: textoDoComando({ lista: listaNome, grupo: opcoes.grupo, preencherProtocolo: opcoes.preencherProtocolo, leva: "ids" }),
    origem: lida.origem,
    aba: lida.aba,
  };
  const arquivos = [
    { nome: nomeImportacao(opcoes.grupo, sufixo), buffer: await gerarImportacao(rodada, lerBuffer(caminhoModelo)) },
    { nome: nomeConferencia(sufixo), buffer: await gerarConferencia(rodada, meta) },
  ];
  const pasta = gravarArquivos(saida, sufixo, arquivos);

  console.log(`Lista: ${listaNome} (${rodada.contagens.linhas} linhas)`);
  console.log(textoDaOrigem(lida));
  console.log(`Grupo: ${opcoes.grupo}`);
  console.log(TEXTO_LEVA_IDS);
  console.log(textoDoProtocolo(opcoes.preencherProtocolo));
  console.log("");
  for (const linha of linhasDasContagens(rodada.contagens)) console.log(linha);
  console.log("");
  console.log(`Gravado em ${pasta}:`);
  for (const a of arquivos) console.log(a.nome);
}

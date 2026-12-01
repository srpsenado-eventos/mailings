import { readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { CAMINHO_DECISOES_PADRAO } from "../lib/armazem-decisoes";
import {
  formatarData,
  formatarDataHora,
  grupoConhecido,
  lerLeva,
  linhasDasContagens,
  MOTIVO_SEM_PLANILHA_DA_CAMARA,
  motivoSemDivergencias,
  opcoesIgnoradas,
  textoDaOrigem,
  textoDasContagensDeDivergencias,
  textoDasDecisoes,
  textoDoComando,
  textoDoProtocolo,
} from "../lib/convidados/comando";
import { compararComSite } from "../lib/convidados/divergencias";
import type { ReferenciasEleicao } from "../lib/convidados/duplicidade";
import { lerLista, type ListaDeEntrada } from "../lib/convidados/lista";
import { nomeConferencia, nomeDivergencias, nomeImportacao, sufixoDaData } from "../lib/convidados/rodada-nomes";
import { gerarConferencia, gerarImportacao } from "../lib/convidados/saida";
import { gerarDivergencias } from "../lib/convidados/saida-divergencias";
import type { MetaRodada, Rodada } from "../lib/convidados/tipos";
import { tratarLista } from "../lib/convidados/tratar";
import type { HistoricoDecisoes } from "../lib/decisoes";
import { lerPlanilha } from "../lib/planilha";
import { lerPlanilhaEnderecos } from "../lib/planilha-enderecos";
import type { ContatoPlanilha, EnderecoEstruturado } from "../lib/types";
import {
  type ArquivoDeSaida,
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
  NOME_MODELO,
  type Opcoes,
  planilhasDaCamara,
  type PlanilhasDaCamara,
} from "./convidados-comum";
import { executarLevaIds, executarLevaNomes } from "./convidados-levas";

const ELEITOS_PADRAO = "../GT Posse/Eleitos 2026";
const SAIDA_PADRAO = "../GT Posse/Contatos/Tratamento - Lista de Convidados";

const USO = [
  `Uso: npm run convidados -- "<lista.xlsx | deputado.xls da Câmara>" --grupo "<rótulo do grupo>"`,
  "  [--base <xlsx>] [--enderecos <xlsx>] [--eleitos <pasta>] [--saida <pasta>] [--modelo <xlsx>]",
  "  [--preencher-protocolo]   preenche Tratamento e Endereçamento vazios pela regra (só depois do aval do GT)",
  "  [--camara <deputado.xls>] planilha do site da Câmara do dia, para a planilha de divergências (Deputados Federais)",
  `  [--decisoes <json>]       registro de decisões do GT (padrão: ${CAMINHO_DECISOES_PADRAO})`,
  "  [--leva nomes|ids]        leva de nomes (só Nome e Cargo) ou de IDs (modelo Padrão com ID no lugar do nome), spec §17",
].join("\n");

function lerLevaOuFalhar(valor: string | undefined): Opcoes["leva"] {
  try {
    return lerLeva(valor);
  } catch (e) {
    throw new FalhaDeUso(e instanceof Error ? e.message : String(e));
  }
}

function lerArgumentos(argv: string[]): Opcoes {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      grupo: { type: "string" },
      base: { type: "string" },
      enderecos: { type: "string" },
      eleitos: { type: "string" },
      saida: { type: "string" },
      modelo: { type: "string" },
      "preencher-protocolo": { type: "boolean" },
      camara: { type: "string" },
      decisoes: { type: "string" },
      leva: { type: "string" },
    },
  });
  const lista = positionals[0];
  if (!lista || !values.grupo) throw new FalhaDeUso(USO);
  return {
    lista,
    grupo: values.grupo,
    base: values.base,
    enderecos: values.enderecos,
    eleitos: values.eleitos ?? ELEITOS_PADRAO,
    saida: values.saida ?? SAIDA_PADRAO,
    modelo: values.modelo,
    preencherProtocolo: values["preencher-protocolo"] ?? false,
    camara: values.camara,
    decisoes: values.decisoes ?? CAMINHO_DECISOES_PADRAO,
    leva: lerLevaOuFalhar(values.leva),
  };
}

interface Caminhos {
  lista: string;
  base: string;
  enderecos: string;
  modelo: string;
  saida: string;
  decisoes: string;
}

function resolverCaminhos(opcoes: Opcoes, raiz: string): Caminhos {
  const saida = resolve(raiz, opcoes.saida);
  return {
    lista: exigirArquivo(resolve(raiz, opcoes.lista), "Lista"),
    base: exigirArquivo(opcoes.base ? resolve(raiz, opcoes.base) : baseMaisRecente(raiz, "BASE GRUPOS POSSE", "Base de grupos"), "Base de grupos"),
    enderecos: exigirArquivo(opcoes.enderecos ? resolve(raiz, opcoes.enderecos) : baseMaisRecente(raiz, "BASE ENDERECO", "Base de endereços"), "Base de endereços"),
    modelo: exigirArquivo(resolve(raiz, opcoes.modelo ?? join(saida, NOME_MODELO)), "Modelo de importação"),
    saida,
    decisoes: resolve(raiz, opcoes.decisoes),
  };
}

interface Entradas {
  lida: ListaDeEntrada;
  base: ContatoPlanilha[];
  enderecos: EnderecoEstruturado[];
  referencias: ReferenciasEleicao;
  nomesRef: string[];
  camara: PlanilhasDaCamara;
  decisoes: HistoricoDecisoes | null;
}

async function lerEntradas(opcoes: Opcoes, raiz: string, caminhos: Caminhos): Promise<Entradas> {
  const lida = lerOuFalhar(() => lerLista(lerBuffer(caminhos.lista), { protocoloOpcional: opcoes.preencherProtocolo }), "Lista");
  const lidas = lerReferencias(resolve(raiz, opcoes.eleitos));
  // A lista da Câmara é a própria referência dos deputados em exercício: "Consta na lista da Câmara" não se calcula.
  const referencias = lida.origem === "camara" ? { ...lidas.referencias, deputados: [] } : lidas.referencias;
  const base = lerOuFalhar(() => lerPlanilha(lerBuffer(caminhos.base)), "Base do Contatos");
  const enderecos = lerOuFalhar(() => lerPlanilhaEnderecos(lerBuffer(caminhos.enderecos)), "Base de endereços");
  const camara = planilhasDaCamara(opcoes.camara, raiz, lidas);
  const decisoes = await lerDecisoes(caminhos.decisoes);
  return { lida, base, enderecos, referencias, nomesRef: lidas.nomes, camara, decisoes };
}

type Divergencias =
  | { gerada: true; nome: string; buffer: ArrayBuffer; resumo: string }
  | { gerada: false; motivo: string };

interface ContextoDivergencias {
  listaNome: string;
  grupo: string;
  sufixo: string;
}

async function montarDivergencias(rodada: Rodada, fonte: FonteDaCamara, ctx: ContextoDivergencias): Promise<Divergencias> {
  const arquivoCamara = basename(fonte.caminho);
  const dataCamara = formatarData(statSync(fonte.caminho).mtime);
  const d = compararComSite(rodada.linhas, fonte.deputados);
  const buffer = await gerarDivergencias(d, { listaNome: ctx.listaNome, arquivoCamara, dataCamara, grupo: ctx.grupo });
  const resumo = `Divergências com o site da Câmara (${arquivoCamara}, ${dataCamara}): ${textoDasContagensDeDivergencias(d.contagens)}`;
  return { gerada: true, nome: nomeDivergencias(ctx.sufixo), buffer, resumo };
}

/** Gera a planilha de divergências só para "Deputados Federais", lista do modelo Padrão e uma única planilha do site (§16.5). */
async function divergenciasDaRodada(rodada: Rodada, entradas: Entradas, ctx: ContextoDivergencias): Promise<Divergencias> {
  const { planilhas, fonte } = entradas.camara;
  const motivo = motivoSemDivergencias(ctx.grupo, entradas.lida.origem, planilhas);
  if (motivo !== undefined || fonte === undefined) return { gerada: false, motivo: motivo ?? MOTIVO_SEM_PLANILHA_DA_CAMARA };
  return montarDivergencias(rodada, fonte, ctx);
}

function imprimirCabecalho(opcoes: Opcoes, entradas: Entradas, rodada: Rodada, meta: MetaRodada, caminhoDecisoes: string): void {
  console.log(`Lista: ${meta.listaNome} (${rodada.contagens.linhas} linhas)`);
  console.log(textoDaOrigem(entradas.lida));
  console.log(`Grupo: ${opcoes.grupo}`);
  console.log(textoDoProtocolo(opcoes.preencherProtocolo));
  console.log(`Base: ${meta.baseNome}`);
  console.log(`Endereços: ${meta.enderecosNome}`);
  console.log(`Referências: ${entradas.nomesRef.length > 0 ? entradas.nomesRef.join(", ") : "nenhuma"}`);
  console.log(textoDasDecisoes(entradas.decisoes, basename(caminhoDecisoes)));
}

function imprimirRelatorio(rodada: Rodada, divergencias: Divergencias, pasta: string, nomes: readonly string[]): void {
  console.log("");
  for (const linha of linhasDasContagens(rodada.contagens)) console.log(linha);
  console.log("");
  console.log(divergencias.gerada ? divergencias.resumo : `Planilha de divergências: não gerada (${divergencias.motivo})`);
  console.log("");
  console.log(`Gravado em ${pasta}:`);
  for (const nome of nomes) console.log(nome);
}

async function executar(opcoes: Opcoes): Promise<void> {
  const raiz = process.cwd();
  const caminhos = resolverCaminhos(opcoes, raiz);
  const entradas = await lerEntradas(opcoes, raiz, caminhos);
  if (!grupoConhecido(opcoes.grupo, entradas.base)) {
    console.log(`Aviso: o grupo "${opcoes.grupo}" não está entre os grupos da Posse nem na base; toda pessoa já cadastrada sairá como "em outro grupo".`);
  }
  const rodada = tratarLista({
    linhas: entradas.lida.linhas, grupo: opcoes.grupo, base: entradas.base, enderecos: entradas.enderecos,
    referencias: entradas.referencias, preencherProtocolo: opcoes.preencherProtocolo, decisoes: entradas.decisoes,
  });

  const agora = new Date();
  const sufixo = sufixoDaData(agora);
  const listaNome = basename(caminhos.lista);
  const divergencias = await divergenciasDaRodada(rodada, entradas, { listaNome, grupo: opcoes.grupo, sufixo });
  const linhas = entradas.lida.linhas;
  const meta: MetaRodada = {
    listaNome,
    primeiraLinha: linhas.length > 0 ? linhas[0].linha : 0,
    ultimaLinha: linhas.length > 0 ? linhas[linhas.length - 1].linha : 0,
    baseNome: basename(caminhos.base),
    enderecosNome: basename(caminhos.enderecos),
    referencias: entradas.nomesRef,
    geradoEm: formatarDataHora(agora),
    origem: entradas.lida.origem,
    aba: entradas.lida.aba,
    comando: textoDoComando({
      lista: listaNome, grupo: opcoes.grupo, preencherProtocolo: opcoes.preencherProtocolo,
      ...(opcoes.camara !== undefined ? { camara: basename(opcoes.camara) } : {}),
    }),
    divergencias: divergencias.gerada ? divergencias.nome : `não gerada: ${divergencias.motivo}`,
  };
  const arquivos: ArquivoDeSaida[] = [
    { nome: nomeImportacao(opcoes.grupo, sufixo), buffer: await gerarImportacao(rodada, lerBuffer(caminhos.modelo)) },
    { nome: nomeConferencia(sufixo), buffer: await gerarConferencia(rodada, meta) },
    ...(divergencias.gerada ? [{ nome: divergencias.nome, buffer: divergencias.buffer }] : []),
  ];
  const pasta = gravarArquivos(caminhos.saida, sufixo, arquivos);

  imprimirCabecalho(opcoes, entradas, rodada, meta, caminhos.decisoes);
  imprimirRelatorio(rodada, divergencias, pasta, arquivos.map((a) => a.nome));
}

/** Sem `--leva`, a rodada de §16; com ela, a leva pedida, depois de avisar as opções que ela não usa (§17). */
async function despachar(opcoes: Opcoes): Promise<void> {
  if (opcoes.leva === undefined) return executar(opcoes);
  const nomeDaLeva = opcoes.leva === "nomes" ? "leva de nomes" : "leva de IDs";
  for (const opcao of opcoesIgnoradas(opcoes.leva, opcoes)) console.log(`Aviso: ${opcao} não se aplica à ${nomeDaLeva}; ignorada.`);
  return opcoes.leva === "nomes" ? executarLevaNomes(opcoes) : executarLevaIds(opcoes);
}

async function principal(): Promise<number> {
  try {
    await despachar(lerArgumentos(process.argv.slice(2)));
    return 0;
  } catch (e) {
    if (e instanceof FalhaDeUso) {
      console.error(e.message);
      return 2;
    }
    if (e instanceof FalhaDeLeitura) {
      console.error(e.message);
      return 1;
    }
    console.error(e instanceof Error ? e.message : String(e));
    return 1;
  }
}

principal().then((codigo) => {
  process.exitCode = codigo;
});

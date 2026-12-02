import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { analisar, type Dependencias } from "../lib/analise";
import {
  acrescentarConferencia,
  armazemConferenciasPadrao,
  CAMINHO_CONFERENCIAS_PADRAO,
  ConferenciasIlegiveisError,
} from "../lib/armazem-conferencias";
import { resolverGrupoEFonte } from "../lib/catalogo";
import { consultaViaCep } from "../lib/conferencia-final/cep";
import { conferirGrupo, GrupoDesconhecidoError, GrupoSemContatosError, GrupoSemFonteError } from "../lib/conferencia-final/executar";
import { gerarPlanilhaConferencia, nomeArquivoConferencia } from "../lib/conferencia-final/saida";
import { abrirSessao } from "../lib/navegador";
import { lerPlanilha } from "../lib/planilha";
import { comRepeticao, RASPADORES_PADRAO, rasparFonte } from "../lib/raspagem";

const PASTA_SAIDA = "Consultas especificas - Oficial";

const USO = [
  `Uso: npm run conferencia-final -- "<planilha.xlsx>" --grupo "<rótulo do grupo>"`,
  "  [--por <texto>]               quem conferiu",
  "  [--observacao <texto>]        observação livre",
  "  [--excluir-cargo <trecho>]    exclui da conferência o contato cujo cargo contém o trecho (repetível)",
].join("\n");

class FalhaDeUso extends Error {}

interface Opcoes {
  planilha: string;
  grupo: string;
  por?: string;
  observacao?: string;
  excluirCargo: string[];
}

function lerArgumentos(argv: string[]): Opcoes {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      grupo: { type: "string" },
      por: { type: "string" },
      observacao: { type: "string" },
      "excluir-cargo": { type: "string", multiple: true },
    },
  });
  const planilha = positionals[0];
  if (!planilha || !values.grupo) throw new FalhaDeUso(USO);
  return { planilha, grupo: values.grupo, por: values.por, observacao: values.observacao, excluirCargo: values["excluir-cargo"] ?? [] };
}

async function executar(opcoes: Opcoes): Promise<void> {
  const raiz = process.cwd();
  const caminho = resolve(raiz, opcoes.planilha);
  const bruto = readFileSync(caminho);
  const contatos = lerPlanilha(bruto.buffer.slice(bruto.byteOffset, bruto.byteOffset + bruto.byteLength) as ArrayBuffer);

  // O registro é lido antes de conferir: ilegível para aqui, sem gravar nada (spec §5).
  const armazem = armazemConferenciasPadrao();
  let historico;
  try {
    historico = await armazem.ler();
  } catch (e) {
    if (e instanceof ConferenciasIlegiveisError || e instanceof SyntaxError) {
      throw new FalhaDeLeitura(`O arquivo ${CAMINHO_CONFERENCIAS_PADRAO.replace(/\\/g, "/")} não pôde ser lido; nada foi gravado.`);
    }
    throw e;
  }

  const sessao = abrirSessao();
  let resultado;
  try {
    const depsAnalise: Dependencias = {
      resolverFonte: (grupo) => resolverGrupoEFonte(grupo),
      raspar: comRepeticao((fonte) => rasparFonte(fonte, { ...RASPADORES_PADRAO, porJanela: (url, o) => sessao.raspar(url, o) })),
      // Composição pela IA não é fonte oficial; sem memória de leitura (spec §4).
      extrairComposicao: async () => [],
    };
    resultado = await conferirGrupo(
      {
        arquivoNome: basename(caminho),
        contatos,
        grupo: opcoes.grupo,
        ...(opcoes.por ? { conferidoPor: opcoes.por } : {}),
        ...(opcoes.observacao ? { observacao: opcoes.observacao } : {}),
        excluirCargo: opcoes.excluirCargo,
      },
      { analisar, depsAnalise, consultarCep: consultaViaCep, agora: () => new Date() },
    );
  } finally {
    await sessao.fechar();
  }

  const { conferencia, ceps } = resultado;
  await armazem.gravar(acrescentarConferencia(historico, conferencia));

  const pasta = resolve(raiz, PASTA_SAIDA);
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, nomeArquivoConferencia(conferencia.grupo, new Date(conferencia.em)));
  writeFileSync(arquivo, await gerarPlanilhaConferencia(conferencia, ceps));

  const k = conferencia.contagens;
  console.log(`Grupo: ${conferencia.grupo}`);
  console.log(`Contatos do grupo: ${conferencia.planilha.contatosDoGrupo} de ${conferencia.planilha.contatosLidos} lidos`);
  console.log(
    `Conferidos ${k.conferidos} · confirmados ${k.confirmados} · grafia diferente ${k.grafiaDiferente} · fora do cargo ${k.foraDoCargo}` +
      ` · não verificados ${k.naoVerificados} · não achados ${k.naoAchados} · excluídos ${k.excluidos}`,
  );
  console.log(`Na fonte sem contato no grupo: ${k.naFonteSemContato} · CEP inexistente: ${k.cepInexistente}`);
  console.log(`Registro: ${CAMINHO_CONFERENCIAS_PADRAO}`);
  console.log(`Planilha: ${arquivo}`);
}

class FalhaDeLeitura extends Error {}

async function principal(): Promise<number> {
  try {
    await executar(lerArgumentos(process.argv.slice(2)));
    return 0;
  } catch (e) {
    if (e instanceof GrupoSemFonteError || e instanceof GrupoDesconhecidoError) {
      console.error(e.message);
      return e.codigo;
    }
    if (e instanceof FalhaDeUso) {
      console.error(e.message);
      return 1;
    }
    if (e instanceof FalhaDeLeitura || e instanceof GrupoSemContatosError) {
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

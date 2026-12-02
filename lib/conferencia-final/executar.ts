// Conferência final: junta a leitura da varredura, a classificação e a conferência do CEP
// (spec 2026-12-01 §3, §4 e §4.1). Sem entrada e saída de arquivo: tudo injetado.

import { modoDoGrupo } from "../agrupador";
import type { analisar, Dependencias } from "../analise";
import { mesmoGrupo } from "../convidados/grupo";
import type { ContatoPlanilha, ResultadoContato, ResultadoGrupo } from "../types";
import { cepDoEndereco, conferirCeps, type ConsultaCep } from "./cep";
import { classificarContato, contarConferencia, naFonteSemContato } from "./classificar";
import type { ConferenciaFinal, PessoaConferida, PessoaNaFonte } from "./tipos";

export interface EntradaConferencia {
  arquivoNome: string;
  contatos: ContatoPlanilha[];
  grupo: string;
  conferidoPor?: string;
  observacao?: string;
  excluirCargo: string[];
}

export class GrupoSemFonteError extends Error {
  readonly codigo = 2;
  constructor(grupo: string, modo: string) {
    super(`A conferência final usa a fonte oficial do catálogo; o grupo ${grupo} não tem fonte de página (modo ${modo}).`);
    this.name = "GrupoSemFonteError";
  }
}

export class GrupoSemContatosError extends Error {
  constructor(grupo: string, arquivoNome: string) {
    super(`Nenhum contato da planilha ${arquivoNome} pertence ao grupo ${grupo}.`);
    this.name = "GrupoSemContatosError";
  }
}

export interface DependenciasConferencia {
  analisar: typeof analisar;
  depsAnalise: Dependencias;
  consultarCep: ConsultaCep;
  agora: () => Date;
}

/** Contatos cujo rótulo de grupo (segmentos separados por `;`) casa com o grupo conferido. */
export function contatosDoGrupo(contatos: readonly ContatoPlanilha[], grupo: string): ContatoPlanilha[] {
  return contatos.filter((c) =>
    c.grupo.split(";").some((segmento) => segmento.trim() !== "" && mesmoGrupo(segmento.trim(), grupo)),
  );
}

interface ContatoDoGrupo {
  r: ResultadoContato;
  g: ResultadoGrupo;
}

function contatosAnalisados(grupos: readonly ResultadoGrupo[]): ContatoDoGrupo[] {
  return grupos.flatMap((g) => g.contatos.map((r) => ({ r, g })));
}

function fontesLidas(grupos: readonly ResultadoGrupo[], lidaEm: string): { url: string; lidaEm: string }[] {
  const urls = new Set<string>();
  for (const g of grupos) {
    if (g.fonteUrl && !g.semFonte && !g.fonteInacessivel) urls.add(g.fonteUrl);
    for (const r of g.contatos) {
      if (r.fonteUrl && !r.leituraDe && g.fonteUrl !== r.fonteUrl && !g.fonteInacessivel) urls.add(r.fonteUrl);
    }
  }
  return [...urls].map((url) => ({ url, lidaEm }));
}

function semDuplicar(pessoas: readonly PessoaNaFonte[]): PessoaNaFonte[] {
  const vistos = new Set<string>();
  return pessoas.filter((p) => {
    const chave = `${p.nome}|${p.cargo ?? ""}`;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

/**
 * Confere um grupo contra a fonte oficial. Só presença e grafia do nome entram no resultado; o CEP
 * vai em coluna à parte. Devolve os CEPs à parte (só para a planilha de arquivo): o registro nunca
 * os guarda.
 */
export async function conferirGrupo(
  e: EntradaConferencia,
  deps: DependenciasConferencia,
): Promise<{ conferencia: ConferenciaFinal; ceps: (string | undefined)[] }> {
  const modo = modoDoGrupo(e.grupo);
  if (modo !== "fonte") throw new GrupoSemFonteError(e.grupo, modo);

  const doGrupo = contatosDoGrupo(e.contatos, e.grupo);
  if (doGrupo.length === 0) throw new GrupoSemContatosError(e.grupo, e.arquivoNome);

  const em = deps.agora();
  const analise = await deps.analisar(e.arquivoNome, doGrupo, deps.depsAnalise);
  const analisados = contatosAnalisados(analise.grupos);

  const ceps = analisados.map(({ r }) => (r.contato.endereco ? cepDoEndereco(r.contato.endereco) : undefined));
  const situacoes = await conferirCeps(ceps, deps.consultarCep);
  const pessoas: PessoaConferida[] = analisados.map(({ r, g }, i) => ({
    ...classificarContato(r, g, e.excluirCargo),
    cep: situacoes[i],
  }));
  const naFonte = semDuplicar(analise.grupos.flatMap((g) => naFonteSemContato(g)));

  const emIso = em.toISOString();
  const conferencia: ConferenciaFinal = {
    id: `${e.grupo}#${emIso}`,
    grupo: e.grupo,
    em: emIso,
    fontes: fontesLidas(analise.grupos, emIso),
    planilha: { nome: e.arquivoNome, contatosLidos: e.contatos.length, contatosDoGrupo: doGrupo.length },
    ...(e.conferidoPor ? { conferidoPor: e.conferidoPor } : {}),
    ...(e.observacao ? { observacao: e.observacao } : {}),
    contagens: contarConferencia(pessoas, naFonte),
    pessoas,
    naFonteSemContato: naFonte,
  };
  return { conferencia, ceps };
}

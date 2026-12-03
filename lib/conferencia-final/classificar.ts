import { normalizarTexto } from "../normalize";
import type { ResultadoContato, ResultadoGrupo } from "../types";
import type { ContagensConferencia, PessoaConferida, PessoaNaFonte, ResultadoConferencia } from "./tipos";

const MOTIVO_SEM_FONTE_CONTATO = "sem fonte cadastrada para este contato";
const MOTIVO_NAO_VERIFICADO = "fonte não lida ou contato não casado com a leitura";

function motivoDoGrupo(g: ResultadoGrupo): string | undefined {
  if (g.fonteInacessivel) return g.erroFonte ?? "fonte inacessível";
  if (g.semFonte) return "grupo sem fonte cadastrada";
  if (g.mudouFormato) return "composição da fonte mudou de formato";
  return undefined;
}

function pessoaBase(r: ResultadoContato, resultado: ResultadoConferencia, motivo?: string): PessoaConferida {
  const { contato } = r;
  return {
    nome: contato.nome,
    cargo: contato.cargo ?? "",
    ...(contato.id ? { id: contato.id } : {}),
    resultado,
    ...(motivo ? { motivo } : {}),
  };
}

function cargoExcluido(cargo: string, excluirCargo: readonly string[]): boolean {
  const alvo = normalizarTexto(cargo);
  if (!alvo) return false;
  return excluirCargo.some((trecho) => {
    const t = normalizarTexto(trecho);
    return t !== "" && alvo.includes(t);
  });
}

/** Classifica um contato na ordem da spec 2026-12-01 §4. Função pura. */
export function classificarContato(r: ResultadoContato, g: ResultadoGrupo, excluirCargo: readonly string[]): PessoaConferida {
  const cargo = r.contato.cargo ?? "";
  if (cargoExcluido(cargo, excluirCargo)) {
    return pessoaBase(r, "Excluído da conferência", `Cargo ${cargo}: excluído ao rodar (--excluir-cargo)`);
  }
  if (r.possivelSaida) return pessoaBase(r, "Fora do cargo");

  const motivoGrupo = motivoDoGrupo(g);
  if (motivoGrupo) return pessoaBase(r, "Não verificado", motivoGrupo);

  if (r.camposDivergentes.some((c) => c.campo === "fonte")) {
    return pessoaBase(r, "Não achado na fonte", MOTIVO_SEM_FONTE_CONTATO);
  }

  // Leitura parcial (spec 2026-12-01 §4): o contato que casou com a página lida continua
  // "Confirmado no cargo" (a presença está provada); o que não casou (indeterminado) e não tem
  // `possivelSaida` sai "Não verificado", com `erroFonte` como motivo. Nunca vira "Fora do cargo".
  // A comparação de nome de coerência (Dr./Dra., prefixo, limite) é regra de escrita, não a
  // página: não prova presença nem dá o nome na fonte.
  if (r.semaforo === "indeterminado") return pessoaBase(r, "Não verificado", g.erroFonte ?? MOTIVO_NAO_VERIFICADO);
  const nome = r.comparacoes.find((c) => c.campo === "nome" && c.origemValor !== "coerencia");
  if (!nome || (nome.situacao !== "confere" && nome.situacao !== "divergente")) {
    return pessoaBase(r, "Não verificado", g.erroFonte ?? MOTIVO_NAO_VERIFICADO);
  }
  const nomeNaFonte = nome.valorEsperado ? { nomeNaFonte: nome.valorEsperado } : {};
  const resultado: ResultadoConferencia = nome.situacao === "divergente" ? "Grafia diferente da fonte" : "Confirmado no cargo";
  return { ...pessoaBase(r, resultado), ...nomeNaFonte };
}

export function contarConferencia(pessoas: readonly PessoaConferida[], naFonte: readonly PessoaNaFonte[]): ContagensConferencia {
  const total = (resultado: ResultadoConferencia): number => pessoas.filter((p) => p.resultado === resultado).length;
  const excluidos = total("Excluído da conferência");
  return {
    conferidos: pessoas.length - excluidos,
    confirmados: total("Confirmado no cargo"),
    grafiaDiferente: total("Grafia diferente da fonte"),
    foraDoCargo: total("Fora do cargo"),
    naoVerificados: total("Não verificado"),
    naoAchados: total("Não achado na fonte"),
    excluidos,
    naFonteSemContato: naFonte.length,
    cepInexistente: pessoas.filter((p) => p.cep === "CEP inexistente").length,
  };
}

/** Pessoas da composição oficial com cargo que nenhum contato casou (`novos` do grupo). */
export function naFonteSemContato(g: ResultadoGrupo): PessoaNaFonte[] {
  return g.novos.filter((p) => p.cargo).map((p) => ({ nome: p.nome, ...(p.cargo ? { cargo: p.cargo } : {}) }));
}

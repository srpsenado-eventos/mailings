import { acrescentarConferencia, ConferenciasIlegiveisError, type ArmazemConferencias } from "../armazem-conferencias";
import type { ConferenciaFinal } from "./tipos";

/** O registro de conferências existe e não pôde ser lido: o comando para sem conferir nem gravar. */
export class ConferenciasNaoLidasError extends Error {
  constructor(caminho: string) {
    super(`O arquivo ${caminho} não pôde ser lido; nada foi gravado.`);
    this.name = "ConferenciasNaoLidasError";
  }
}

export interface ConferenciaComCeps {
  conferencia: ConferenciaFinal;
  ceps: (string | undefined)[];
}

/**
 * Etapa "ler o registro, conferir, gravar" do comando (spec 2026-12-01 §5): o registro é lido antes
 * de conferir; ilegível, para aqui sem chamar `conferir` e sem gravar. Só acrescenta.
 */
export async function conferirERegistrar(
  armazem: ArmazemConferencias,
  conferir: () => Promise<ConferenciaComCeps>,
  caminhoParaMensagem: string,
): Promise<ConferenciaComCeps> {
  let historico;
  try {
    historico = await armazem.ler();
  } catch (e) {
    if (e instanceof ConferenciasIlegiveisError || e instanceof SyntaxError) throw new ConferenciasNaoLidasError(caminhoParaMensagem);
    throw e;
  }
  const resultado = await conferir();
  await armazem.gravar(acrescentarConferencia(historico, resultado.conferencia));
  return resultado;
}

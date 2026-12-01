import type { LinhaLista } from "./tipos";

/** Leva de IDs (spec 2026-11-08 §17.3): a coluna NOME traz um código, nunca o nome da pessoa. */
export const TEXTO_LEVA_IDS = "Leva: IDs (sem nomes; duplicidade conferida na leva de nomes)";

const PREFIXO_ERRO = "A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17)";
const SO_LETRAS = /^\p{L}+$/u;

function pareceNomeDePessoa(valor: string): boolean {
  const palavras = valor.trim().split(/\s+/).filter((p) => p !== "");
  return palavras.length >= 2 && palavras.every((p) => SO_LETRAS.test(p));
}

/** Números de linha cujo NOME parece nome de pessoa: duas ou mais palavras, todas só de letras. */
export function linhasComNome(linhas: readonly LinhaLista[]): number[] {
  return linhas.filter((l) => pareceNomeDePessoa(l.valores.NOME)).map((l) => l.linha);
}

/** A mensagem diz quantas linhas e quais, nunca o valor (pode ser nome de pessoa). */
export class ColunaNomeComNomesError extends Error {
  readonly linhas: number[];
  constructor(linhas: readonly number[]) {
    super(`${PREFIXO_ERRO}: ${linhas.length} linha(s) (linha ${linhas.join(", ")})`);
    this.name = "ColunaNomeComNomesError";
    this.linhas = [...linhas];
  }
}

/** Como `repetidasNaLista`, mas pelo ID exato aparado: código não passa pela normalização de nome. */
export function idsRepetidosNaLista(ids: readonly string[]): (number | undefined)[] {
  const primeira = new Map<string, number>();
  return ids.map((id, indice) => {
    const chave = id.trim();
    if (chave === "") return undefined;
    const anterior = primeira.get(chave);
    if (anterior !== undefined) return anterior;
    primeira.set(chave, indice);
    return undefined;
  });
}

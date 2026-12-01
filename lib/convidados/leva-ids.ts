import type { OrigemLista } from "./lista";
import type { LinhaLista } from "./tipos";

/** Leva de IDs (spec 2026-11-08 §17.3): a coluna NOME traz um código, nunca o nome da pessoa. */
export const TEXTO_LEVA_IDS = "Leva: IDs (sem nomes; duplicidade conferida na leva de nomes)";

export const PREFIXO_ERRO_IDS = "A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17)";
export const ERRO_LEVA_IDS_CAMARA =
  "A leva de IDs não recebe a planilha do site da Câmara (nome junto de endereço; spec 2026-11-08 §17).";
const TEM_DIGITO = /\p{Nd}/u;

/** Os códigos reais são numéricos, 4 dígitos (conferido em 30/11): valor sem nenhum dígito é tratado como nome. */
function pareceNomeDePessoa(valor: string): boolean {
  const aparado = valor.trim();
  return aparado !== "" && !TEM_DIGITO.test(aparado);
}

/** Números de linha cujo NOME parece nome de pessoa: valor preenchido sem nenhum dígito. */
export function linhasComNome(linhas: readonly LinhaLista[]): number[] {
  return linhas.filter((l) => pareceNomeDePessoa(l.valores.NOME)).map((l) => l.linha);
}

/** A mensagem diz quantas linhas e quais, nunca o valor (pode ser nome de pessoa). */
export class ColunaNomeComNomesError extends Error {
  readonly linhas: number[];
  constructor(linhas: readonly number[]) {
    super(`${PREFIXO_ERRO_IDS}: ${linhas.length} linha(s) (linha ${linhas.join(", ")})`);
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

/** A planilha do site da Câmara traz nome junto de endereço: nunca entra na leva de IDs. Devolve o motivo da recusa. */
export function recusaDaOrigemNaLevaIds(origem: OrigemLista): string | undefined {
  return origem === "camara" ? ERRO_LEVA_IDS_CAMARA : undefined;
}

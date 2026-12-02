import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ehArquivoAusente, gravarArquivoAtomico } from "@/lib/armazem";
import { CAMINHO_CONFERENCIAS_BLOB, type ClienteBlob } from "@/lib/armazem-blob";
import type { ConferenciaFinal, HistoricoConferencias } from "@/lib/conferencia-final/tipos";

/**
 * Onde vivem as conferências finais (spec 2026-12-01 §5): `.fiscal/conferencias-finais.json`, fora
 * do git, e a cópia publicada no Blob, só para leitura na web. Só nomes, cargos e resultados.
 */
export interface ArmazemConferencias {
  /** Ausente vira `HISTORICO_CONFERENCIAS_VAZIO`. Lança `ConferenciasIlegiveisError` se não serve. */
  ler(): Promise<HistoricoConferencias>;
  gravar(h: HistoricoConferencias): Promise<void>;
}

export { CAMINHO_CONFERENCIAS_BLOB };

/** Caminho relativo à raiz do projeto. A pasta está no .gitignore. */
export const CAMINHO_CONFERENCIAS_PADRAO = join(".fiscal", "conferencias-finais.json");

export const HISTORICO_CONFERENCIAS_VAZIO: HistoricoConferencias = { versao: 1, conferencias: [] };

/** O arquivo existe, mas não é um histórico de conferências. */
export class ConferenciasIlegiveisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConferenciasIlegiveisError";
  }
}

function objeto(v: unknown): Record<string, unknown> | undefined {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

/** Confere a estrutura de topo: versão 1 e conferências com `id`, `grupo`, `em` e `pessoas`. */
export function validarConferencias(valor: unknown): HistoricoConferencias {
  const o = objeto(valor);
  if (!o) throw new ConferenciasIlegiveisError("conferências: o conteúdo não é um objeto");
  if (o.versao !== 1) throw new ConferenciasIlegiveisError("conferências: versão desconhecida");
  if (!Array.isArray(o.conferencias)) throw new ConferenciasIlegiveisError("conferências: sem a lista de conferências");
  for (const [i, c] of o.conferencias.entries()) {
    const co = objeto(c);
    const ok = co !== undefined && typeof co.id === "string" && typeof co.grupo === "string"
      && typeof co.em === "string" && Array.isArray(co.pessoas);
    // Só a posição: nada de nome de pessoa na mensagem.
    if (!ok) throw new ConferenciasIlegiveisError(`conferências: conferência ${i + 1} sem id, grupo, em ou pessoas`);
  }
  return o as unknown as HistoricoConferencias;
}

/** Novo histórico com a conferência no fim; as anteriores nunca são substituídas. */
export function acrescentarConferencia(h: HistoricoConferencias, c: ConferenciaFinal): HistoricoConferencias {
  return { versao: 1, conferencias: [...h.conferencias, c] };
}

function historicoDoTexto(texto: string): HistoricoConferencias {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new ConferenciasIlegiveisError("conferências não são JSON válido");
  }
  return validarConferencias(json);
}

export function armazemConferenciasEmArquivo(
  caminho: string = join(process.cwd(), CAMINHO_CONFERENCIAS_PADRAO),
): ArmazemConferencias {
  return {
    async ler() {
      let texto: string;
      try {
        texto = await readFile(caminho, "utf8");
      } catch (err) {
        if (ehArquivoAusente(err)) return HISTORICO_CONFERENCIAS_VAZIO;
        throw err;
      }
      return historicoDoTexto(texto);
    },
    async gravar(h) {
      await gravarArquivoAtomico(caminho, JSON.stringify(h, null, 2));
    },
  };
}

export function armazemConferenciasEmMemoria(
  inicial: HistoricoConferencias = HISTORICO_CONFERENCIAS_VAZIO,
): ArmazemConferencias {
  let atual = inicial;
  return {
    ler: async () => atual,
    gravar: async (h) => {
      atual = h;
    },
  };
}

/** Cópia publicada (modo web). Ausente vira vazio; erro do cliente sobe como está. */
export function armazemConferenciasEmBlob(cliente: ClienteBlob): ArmazemConferencias {
  return {
    async ler() {
      const texto = await cliente.ler(CAMINHO_CONFERENCIAS_BLOB);
      return texto === undefined ? HISTORICO_CONFERENCIAS_VAZIO : historicoDoTexto(texto);
    },
    async gravar(h) {
      await cliente.gravar(CAMINHO_CONFERENCIAS_BLOB, JSON.stringify(h));
    },
  };
}

/** O armazém do app local: sempre arquivo na raiz do projeto. A web lê pelo Blob em outra tarefa. */
export function armazemConferenciasPadrao(): ArmazemConferencias {
  return armazemConferenciasEmArquivo();
}

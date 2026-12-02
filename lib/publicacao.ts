import { RetratoIlegivelError, type Armazem } from "@/lib/armazem";
import { armazemEmBlob, type ClienteBlob } from "@/lib/armazem-blob";
import { armazemConferenciasEmBlob, ConferenciasIlegiveisError, type ArmazemConferencias } from "@/lib/armazem-conferencias";
import { armazemDecisoesEmBlob, DecisoesIlegiveisError, type ArmazemDecisoes } from "@/lib/armazem-decisoes";
import { enxugarParaPublicar } from "@/lib/publicar";

export interface FontesDaPublicacao {
  retrato: Armazem;
  decisoes: ArmazemDecisoes;
  conferencias: ArmazemConferencias;
  cliente: ClienteBlob;
  agora: () => Date;
}

export interface RespostaPublicacao {
  status: number;
  corpo: { ok: boolean; message?: string; publicadoEm?: string };
}

const falha = (status: number, message: string): RespostaPublicacao => ({ status, corpo: { ok: false, message } });

/**
 * Publica o retrato, as decisões e as conferências no Blob (spec 2026-10-02 §6.3, 2026-10-30
 * §4.1.2 e 2026-12-01 §5). Tudo é lido antes de gravar qualquer coisa: arquivo ilegível responde
 * 422 sem tocar o Blob. Erro que não é de leitura sobe para a rota, que registra só o motivo.
 */
export async function publicarNaWeb(f: FontesDaPublicacao): Promise<RespostaPublicacao> {
  try {
    const retrato = await f.retrato.lerRetrato();
    if (!retrato) return falha(400, "Não há varredura para publicar.");
    const decisoes = await f.decisoes.ler();
    const conferencias = await f.conferencias.ler();
    const publicadoEm = f.agora().toISOString();
    // O retrato primeiro: é o que a web mostra. Se as decisões falharem depois, a web fica com o
    // retrato novo e as decisões da publicação anterior, e publicar de novo acerta as duas.
    await armazemEmBlob(f.cliente).gravarRetrato(enxugarParaPublicar(retrato, publicadoEm));
    await armazemDecisoesEmBlob(f.cliente).gravar(decisoes);
    await armazemConferenciasEmBlob(f.cliente).gravar(conferencias);
    return { status: 200, corpo: { ok: true, publicadoEm } };
  } catch (err) {
    if (err instanceof RetratoIlegivelError) return falha(422, "O retrato local não pôde ser lido.");
    if (err instanceof DecisoesIlegiveisError) {
      return falha(422, "O arquivo .fiscal/decisoes.json não pôde ser lido; nada foi publicado. Restaure o arquivo .fiscal/decisoes.json ou renomeie-o para começar vazio.");
    }
    if (err instanceof ConferenciasIlegiveisError) return falha(422, "O arquivo .fiscal/conferencias-finais.json não pôde ser lido; nada foi publicado.");
    throw err;
  }
}

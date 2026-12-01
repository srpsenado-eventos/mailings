import * as XLSX from "xlsx";
import { normalizarTexto } from "@/lib/normalize";
import { ColunaFaltanteError } from "@/lib/planilha";
import { lerPlanilhaEleicao, PlanilhaEleicaoDesconhecidaError } from "@/lib/planilha-eleitos";
import type { EleitoPlanilha } from "@/lib/types";

/**
 * Eleitos do TSE para a Câmara em dois layouts: o que `lerPlanilhaEleicao` já reconhece
 * e o de 09/11 (aba "Eleitos" com "Situação" no lugar de "Situação (TSE)" e sem "Status do mandato").
 * Devolve `undefined` quando o arquivo não é de deputados eleitos em nenhum dos dois.
 */
const UF_DUAS_LETRAS = /^[A-Z]{2}$/;

const texto = (v: unknown): string => String(v ?? "").trim();

function lerPeloLeitorDoApp(buffer: ArrayBuffer): EleitoPlanilha[] | undefined {
  try {
    const arquivo = lerPlanilhaEleicao(buffer);
    return arquivo.tipo === "camara" ? arquivo.eleitos : undefined;
  } catch (erro: unknown) {
    if (erro instanceof PlanilhaEleicaoDesconhecidaError || erro instanceof ColunaFaltanteError) return undefined;
    throw erro;
  }
}

/** Valor da primeira coluna cujo cabeçalho normalizado bate com um dos nomes. */
function campo(linha: Readonly<Record<string, unknown>>, nomes: readonly string[]): string {
  const chave = Object.keys(linha).find((k) => nomes.includes(normalizarTexto(k)));
  return chave === undefined ? "" : texto(linha[chave]);
}

function lerLayout0911(buffer: ArrayBuffer): EleitoPlanilha[] | undefined {
  const wb = XLSX.read(buffer, { type: "array" });
  const nomeAba = wb.SheetNames.find((n) => normalizarTexto(n) === "eleitos");
  if (nomeAba === undefined) return undefined;
  const brutas = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[nomeAba], { defval: "" });
  const cabecalho = new Set(Object.keys(brutas[0] ?? {}).map(normalizarTexto));
  if (!["uf", "nome de urna", "nome completo"].every((c) => cabecalho.has(c))) return undefined;
  return brutas
    .map((r) => ({
      uf: campo(r, ["uf"]),
      nomeUrna: campo(r, ["nome de urna"]),
      nomeCompleto: campo(r, ["nome completo"]),
      partido: campo(r, ["partido"]),
      situacaoTse: campo(r, ["situacao"]),
      genero: campo(r, ["genero", "sexo"]),
    }))
    .filter((l) => UF_DUAS_LETRAS.test(l.uf) && l.nomeCompleto !== "")
    .map((l): EleitoPlanilha => ({
      casa: "camara", uf: l.uf, nomeUrna: l.nomeUrna, nomeCompleto: l.nomeCompleto,
      partido: l.partido, situacaoTse: l.situacaoTse, statusMandato: "",
      ...(l.genero !== "" ? { genero: l.genero } : {}),
    }));
}

export function lerEleitosDeputadosTse(buffer: ArrayBuffer): EleitoPlanilha[] | undefined {
  return lerPeloLeitorDoApp(buffer) ?? lerLayout0911(buffer);
}

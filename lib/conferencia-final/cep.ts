// Conferência do CEP no ViaCEP (spec 2026-12-01 §4.1). Só o CEP sai daqui; nada do endereço.

import type { SituacaoCep } from "./tipos";

export type ConsultaCep = (cep: string) => Promise<unknown>;

// Bordas: um número de 9 dígitos ou mais (telefone, por exemplo) nunca vira CEP.
const PADRAO_CEP = /(?<!\d)\d{2}\.?\d{3}-?\d{3}(?!\d)/g;
const TEMPO_LIMITE_MS = 10_000;
const PAUSA_PADRAO_MS = 150;

export function cepDoEndereco(endereco: string): string | undefined {
  const achados = endereco.match(PADRAO_CEP);
  if (!achados || achados.length === 0) return undefined;
  return achados[achados.length - 1].replace(/\D/g, "");
}

export const consultaViaCep: ConsultaCep = async (cep) => {
  const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
  });
  const texto = await resposta.text();
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    throw new Error(`ViaCEP respondeu algo que não é JSON (HTTP ${resposta.status})`);
  }
};

function situacaoDaResposta(resposta: unknown): SituacaoCep {
  if (typeof resposta !== "object" || resposta === null) return "Não verificado";
  const corpo = resposta as Record<string, unknown>;
  if (corpo.erro === true || corpo.erro === "true") return "CEP inexistente";
  if ("cep" in corpo) return "Confere";
  return "Não verificado";
}

const esperar = (ms: number) =>
  ms > 0 ? new Promise<void>((ok) => setTimeout(ok, ms)) : Promise.resolve();

export async function conferirCeps(
  ceps: readonly (string | undefined)[],
  consultar: ConsultaCep,
  pausaMs: number = PAUSA_PADRAO_MS,
): Promise<SituacaoCep[]> {
  const porCep = new Map<string, SituacaoCep>();
  for (const cep of ceps) {
    if (cep === undefined || porCep.has(cep)) continue;
    if (porCep.size > 0) await esperar(pausaMs);
    try {
      porCep.set(cep, situacaoDaResposta(await consultar(cep)));
    } catch {
      porCep.set(cep, "Não verificado");
    }
  }
  return ceps.map((cep) => (cep === undefined ? "Sem CEP no endereço" : (porCep.get(cep) ?? "Não verificado")));
}

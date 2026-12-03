import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ConferenciasIlegiveisError, HISTORICO_CONFERENCIAS_VAZIO, acrescentarConferencia,
  armazemConferenciasEmArquivo, armazemConferenciasEmBlob, armazemConferenciasEmMemoria, validarConferencias,
} from "@/lib/armazem-conferencias";
import { CAMINHO_CONFERENCIAS_BLOB, type ClienteBlob } from "@/lib/armazem-blob";
import type { ConferenciaFinal, HistoricoConferencias } from "@/lib/conferencia-final/tipos";

function conferencia(id: string): ConferenciaFinal {
  return {
    id, grupo: "Grupo de Teste", em: "2026-12-02T10:00:00.000Z",
    fontes: [{ url: "https://exemplo.gov.br/lista", lidaEm: "2026-12-02T09:00:00.000Z" }],
    planilha: { nome: "base.xlsx", contatosLidos: 2, contatosDoGrupo: 1 },
    contagens: {
      conferidos: 1, confirmados: 1, grafiaDiferente: 0, foraDoCargo: 0, naoVerificados: 0,
      naoAchados: 0, excluidos: 0, naFonteSemContato: 0, cepInexistente: 0,
    },
    pessoas: [{ nome: "Fulano de Tal", cargo: "Cargo", resultado: "Confirmado no cargo", cep: "Confere" }],
    naFonteSemContato: [],
  };
}

const pastas: string[] = [];
afterEach(async () => {
  await Promise.all(pastas.splice(0).map((p) => rm(p, { recursive: true, force: true })));
});
async function pastaTemp(): Promise<string> {
  const p = await mkdtemp(join(tmpdir(), "conf-"));
  pastas.push(p);
  return p;
}

describe("armazém das conferências finais", () => {
  it("arquivo ausente lê vazio", async () => {
    const dir = await pastaTemp();
    const h = await armazemConferenciasEmArquivo(join(dir, "nada.json")).ler();
    expect(h).toEqual(HISTORICO_CONFERENCIAS_VAZIO);
  });

  it("JSON inválido ou versao diferente lança ConferenciasIlegiveisError", async () => {
    const dir = await pastaTemp();
    const caminho = join(dir, "c.json");
    await writeFile(caminho, "{ quebrado", "utf8");
    await expect(armazemConferenciasEmArquivo(caminho).ler()).rejects.toBeInstanceOf(ConferenciasIlegiveisError);
    await writeFile(caminho, JSON.stringify({ versao: 2, conferencias: [] }), "utf8");
    await expect(armazemConferenciasEmArquivo(caminho).ler()).rejects.toBeInstanceOf(ConferenciasIlegiveisError);
    expect(() => validarConferencias({ versao: 1, conferencias: [{ id: "a" }] })).toThrow(ConferenciasIlegiveisError);
  });

  it("acrescentar mantém as anteriores", () => {
    const h1 = acrescentarConferencia(HISTORICO_CONFERENCIAS_VAZIO, conferencia("a"));
    const h2 = acrescentarConferencia(h1, conferencia("b"));
    expect(h2.conferencias.map((c) => c.id)).toEqual(["a", "b"]);
    expect(h1.conferencias).toHaveLength(1);
    expect(HISTORICO_CONFERENCIAS_VAZIO.conferencias).toHaveLength(0);
  });

  it("gravar e ler em arquivo temporário preserva tudo", async () => {
    const dir = await pastaTemp();
    const armazem = armazemConferenciasEmArquivo(join(dir, "c.json"));
    const h: HistoricoConferencias = acrescentarConferencia(HISTORICO_CONFERENCIAS_VAZIO, conferencia("a"));
    await armazem.gravar(h);
    expect(await armazem.ler()).toEqual(h);
  });

  it("memória e Blob gravam e leem", async () => {
    const h = acrescentarConferencia(HISTORICO_CONFERENCIAS_VAZIO, conferencia("a"));
    const mem = armazemConferenciasEmMemoria();
    await mem.gravar(h);
    expect(await mem.ler()).toEqual(h);

    const guardado = new Map<string, string>();
    const cliente: ClienteBlob = {
      ler: async (c) => guardado.get(c),
      gravar: async (c, t) => { guardado.set(c, t); },
    };
    const blob = armazemConferenciasEmBlob(cliente);
    expect(await blob.ler()).toEqual(HISTORICO_CONFERENCIAS_VAZIO);
    await blob.gravar(h);
    expect(guardado.has(CAMINHO_CONFERENCIAS_BLOB)).toBe(true);
    expect(await blob.ler()).toEqual(h);
  });

  it("o JSON gravado não contém CEP de 8 dígitos nem @", async () => {
    const dir = await pastaTemp();
    const caminho = join(dir, "c.json");
    await armazemConferenciasEmArquivo(caminho).gravar(acrescentarConferencia(HISTORICO_CONFERENCIAS_VAZIO, conferencia("a")));
    const texto = await readFile(caminho, "utf8");
    expect(texto).not.toMatch(/\d{8}/);
    expect(texto).not.toContain("@");
  });
});

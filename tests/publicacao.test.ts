import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { armazemEmMemoria } from "@/lib/armazem";
import type { ClienteBlob } from "@/lib/armazem-blob";
import { armazemConferenciasEmArquivo, armazemConferenciasEmMemoria } from "@/lib/armazem-conferencias";
import { armazemDecisoesEmMemoria } from "@/lib/armazem-decisoes";
import { publicarNaWeb } from "@/lib/publicacao";
import type { Retrato } from "@/lib/types";

const retrato = {
  arquivoNome: "c.xlsx",
  grupos: [],
  resumo: { total: 0 },
  sugestoesCadastro: [],
  geradoEm: "2026-12-02T14:20:22.969Z",
} as unknown as Retrato;

function clienteFalso(): ClienteBlob & { gravar: ReturnType<typeof vi.fn> } {
  return { ler: vi.fn(async () => undefined), gravar: vi.fn(async () => undefined) };
}

describe("publicarNaWeb", () => {
  let pasta: string;
  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), "fiscal-publicacao-"));
  });
  afterEach(async () => {
    await rm(pasta, { recursive: true, force: true });
  });

  test("arquivo de conferências ilegível responde 422 e não grava nada no Blob", async () => {
    // Arrange
    const caminho = join(pasta, "conferencias-finais.json");
    await writeFile(caminho, "{ quebrado", "utf8");
    const cliente = clienteFalso();
    // Act
    const r = await publicarNaWeb({
      retrato: armazemEmMemoria(retrato),
      decisoes: armazemDecisoesEmMemoria(),
      conferencias: armazemConferenciasEmArquivo(caminho),
      cliente,
      agora: () => new Date("2026-12-02T18:00:00Z"),
    });
    // Assert
    expect(r.status).toBe(422);
    expect(r.corpo).toEqual({ ok: false, message: "O arquivo .fiscal/conferencias-finais.json não pôde ser lido; nada foi publicado." });
    expect(cliente.gravar).not.toHaveBeenCalled();
    expect(await readFile(caminho, "utf8")).toBe("{ quebrado");
  });

  test("tudo legível grava retrato, decisões e conferências, nessa ordem", async () => {
    const cliente = clienteFalso();
    const r = await publicarNaWeb({
      retrato: armazemEmMemoria(retrato),
      decisoes: armazemDecisoesEmMemoria(),
      conferencias: armazemConferenciasEmMemoria(),
      cliente,
      agora: () => new Date("2026-12-02T18:00:00Z"),
    });
    expect(r).toEqual({ status: 200, corpo: { ok: true, publicadoEm: "2026-12-02T18:00:00.000Z" } });
    expect(cliente.gravar.mock.calls.map((c) => c[0])).toEqual([
      "retratos/retrato.json", "retratos/decisoes.json", "retratos/conferencias-finais.json",
    ]);
  });

  test("sem retrato responde 400 e não grava nada", async () => {
    const cliente = clienteFalso();
    const r = await publicarNaWeb({
      retrato: armazemEmMemoria(),
      decisoes: armazemDecisoesEmMemoria(),
      conferencias: armazemConferenciasEmMemoria(),
      cliente,
      agora: () => new Date(),
    });
    expect(r.status).toBe(400);
    expect(cliente.gravar).not.toHaveBeenCalled();
  });
});

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { armazemConferenciasEmArquivo, armazemConferenciasEmMemoria } from "@/lib/armazem-conferencias";
import { ConferenciasNaoLidasError, conferirERegistrar } from "@/lib/conferencia-final/registrar";
import type { ConferenciaFinal } from "@/lib/conferencia-final/tipos";

const conferencia = {
  id: "Senadores#2026-12-02T18:00:00.000Z", grupo: "Senadores", em: "2026-12-02T18:00:00.000Z", pessoas: [],
} as unknown as ConferenciaFinal;

describe("conferirERegistrar", () => {
  let pasta: string;
  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), "fiscal-registrar-"));
  });
  afterEach(async () => {
    await rm(pasta, { recursive: true, force: true });
  });

  test("registro ilegível para antes de conferir e não grava nada", async () => {
    // Arrange
    const caminho = join(pasta, "conferencias-finais.json");
    await writeFile(caminho, "{ quebrado", "utf8");
    const conferir = vi.fn(async () => ({ conferencia, ceps: [] }));
    // Act
    const falha = await conferirERegistrar(armazemConferenciasEmArquivo(caminho), conferir, ".fiscal/conferencias-finais.json").catch((e: unknown) => e);
    // Assert
    expect(falha).toBeInstanceOf(ConferenciasNaoLidasError);
    expect((falha as Error).message).toBe("O arquivo .fiscal/conferencias-finais.json não pôde ser lido; nada foi gravado.");
    expect(conferir).not.toHaveBeenCalled();
    expect(await readFile(caminho, "utf8")).toBe("{ quebrado");
  });

  test("registro legível confere e acrescenta a conferência no fim", async () => {
    const armazem = armazemConferenciasEmMemoria();
    const r = await conferirERegistrar(armazem, async () => ({ conferencia, ceps: ["70160900"] }), "x");
    expect(r.ceps).toEqual(["70160900"]);
    expect((await armazem.ler()).conferencias.map((c) => c.id)).toEqual([conferencia.id]);
  });
});

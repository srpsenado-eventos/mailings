import { describe, expect, test } from "vitest";
import type { ConferenciaFinal, HistoricoConferencias } from "@/lib/conferencia-final/tipos";
import { conferenciasPorGrupo, linhaDaConferencia, textoDaPlanilhaConferida, textoDataHoraConferencia } from "@/lib/painel-conferencias";

function conferencia(id: string, grupo: string, em: string, confirmados = 3, conferidos = 4): ConferenciaFinal {
  return {
    id, grupo, em, fontes: [], planilha: { nome: "p.xlsx", contatosLidos: conferidos, contatosDoGrupo: conferidos },
    contagens: { conferidos, confirmados, grafiaDiferente: 0, foraDoCargo: 0, naoVerificados: 0, naoAchados: 0, excluidos: 0, naFonteSemContato: 0, cepInexistente: 0 },
    pessoas: [], naFonteSemContato: [],
  };
}
const historico = (...c: ConferenciaFinal[]): HistoricoConferencias => ({ versao: 1, conferencias: c });

describe("painel-conferencias", () => {
  test("linha usa a conferência mais nova", () => {
    const h = historico(
      conferencia("a", "Ministros do STF", "2026-12-01T15:00:00.000Z", 1, 4),
      conferencia("b", "Ministros do STF", "2026-12-02T15:00:00.000Z", 3, 4),
    );
    expect(linhaDaConferencia("Ministros do STF", h)?.texto).toContain("3 de 4 confirmados");
  });
  test("grupo sem conferência não ganha linha", () => {
    expect(linhaDaConferencia("Senadores", historico(conferencia("a", "Ministros do STF", "2026-12-01T15:00:00.000Z")))).toBeUndefined();
  });
  test("texto no formato da spec, em Brasília", () => {
    const l = linhaDaConferencia("Ministros do STF", historico(conferencia("a", "Ministros do STF", "2026-12-02T17:05:00.000Z")));
    expect(l).toEqual({ texto: "Conferência final: 02/12 às 14:05 · 3 de 4 confirmados", href: "/conferencias#ministros-do-stf" });
  });
  test("anteriores ordenadas da mais nova para a mais antiga", () => {
    const h = historico(
      conferencia("a", "Ministros do STF", "2026-11-30T15:00:00.000Z"),
      conferencia("c", "Ministros do STF", "2026-12-02T15:00:00.000Z"),
      conferencia("b", "Ministros do STF", "2026-12-01T15:00:00.000Z"),
    );
    const [g] = conferenciasPorGrupo(h);
    expect(g.maisRecente.id).toBe("c");
    expect(g.anteriores.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("textoDataHoraConferencia", () => {
  test("meia-noite em Brasília sai 00:00, nunca 24:00", () => {
    expect(textoDataHoraConferencia("2026-12-02T03:00:00.000Z")).toBe("02/12 às 00:00");
  });
});

describe("textoDaPlanilhaConferida", () => {
  test("diz quantos do grupo entre os contatos lidos, nessa ordem", () => {
    expect(textoDaPlanilhaConferida({ nome: "base.xlsx", contatosLidos: 320, contatosDoGrupo: 81 })).toBe("81 do grupo de 320 contatos lidos");
  });
});

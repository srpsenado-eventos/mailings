// Planilha de arquivo da conferência final (spec 2026-12-01 §6): abas Resumo e Pessoas. Fica na
// máquina; é a única saída que traz o número do CEP (spec §4.1).

import ExcelJS from "exceljs";
import { grupoNoNomeDeArquivo } from "../convidados/rodada-nomes";
import type { ConferenciaFinal, ResultadoConferencia } from "./tipos";

const FUSO = "America/Sao_Paulo";
const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"] as const;

const COR_DO_RESULTADO: Record<ResultadoConferencia, string> = {
  "Confirmado no cargo": "FFC6EFCE",
  "Grafia diferente da fonte": "FFFFEB9C",
  "Fora do cargo": "FFFFC7CE",
  "Não achado na fonte": "FFFFC7CE",
  "Não verificado": "FFD9D9D9",
  "Excluído da conferência": "FFD9D9D9",
};

interface PartesDaData {
  dia: string;
  mes: number;
  ano: string;
  hora: string;
  minuto: string;
}

/** Data e hora de Brasília, qualquer que seja o fuso da máquina. */
function partesEmBrasilia(d: Date): PartesDaData {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const pega = (tipo: string): string => partes.find((p) => p.type === tipo)?.value ?? "";
  return { dia: pega("day"), mes: Number(pega("month")), ano: pega("year"), hora: pega("hour"), minuto: pega("minute") };
}

export function nomeArquivoConferencia(grupo: string, em: Date): string {
  const p = partesEmBrasilia(em);
  return `Conferencia final - ${grupoNoNomeDeArquivo(grupo)} - ${p.dia}${MESES[p.mes - 1]}${p.ano} ${p.hora}h${p.minuto}.xlsx`;
}

function dataHoraLegivel(iso: string): string {
  const p = partesEmBrasilia(new Date(iso));
  return `${p.dia}/${String(p.mes).padStart(2, "0")}/${p.ano} às ${p.hora}:${p.minuto}`;
}

function abaResumo(wb: ExcelJS.Workbook, c: ConferenciaFinal): void {
  const ws = wb.addWorksheet("Resumo");
  const k = c.contagens;
  const linhas: [string, string | number][] = [
    ["Grupo", c.grupo],
    ["Conferência", dataHoraLegivel(c.em)],
    ["Planilha", c.planilha.nome],
    ["Contatos lidos na planilha", c.planilha.contatosLidos],
    ["Contatos do grupo", c.planilha.contatosDoGrupo],
    ["Conferido por", c.conferidoPor ?? ""],
    ["Observação", c.observacao ?? ""],
    ...c.fontes.map((f, i): [string, string] => [`Fonte ${i + 1}`, `${f.url} (lida em ${dataHoraLegivel(f.lidaEm)})`]),
    ["Conferidos", k.conferidos],
    ["Confirmados no cargo", k.confirmados],
    ["Grafia diferente da fonte", k.grafiaDiferente],
    ["Fora do cargo", k.foraDoCargo],
    ["Não verificados", k.naoVerificados],
    ["Não achados na fonte", k.naoAchados],
    ["Excluídos da conferência", k.excluidos],
    ["Na fonte sem contato no grupo", k.naFonteSemContato],
    ["CEP inexistente", k.cepInexistente],
  ];
  ws.columns = [{ width: 34 }, { width: 90 }];
  for (const [rotulo, valor] of linhas) {
    const linha = ws.addRow([rotulo, valor]);
    linha.getCell(1).font = { bold: true };
  }
}

function abaPessoas(wb: ExcelJS.Workbook, c: ConferenciaFinal, ceps: readonly (string | undefined)[]): void {
  const ws = wb.addWorksheet("Pessoas");
  ws.columns = [
    { header: "Nome", width: 38 }, { header: "Cargo", width: 34 }, { header: "Id", width: 12 },
    { header: "Nome na fonte", width: 38 }, { header: "UF", width: 6 }, { header: "Resultado", width: 28 },
    { header: "Motivo", width: 50 }, { header: "CEP nos Correios", width: 22 }, { header: "CEP", width: 12 },
  ];
  ws.getRow(1).font = { bold: true };
  c.pessoas.forEach((p, i) => {
    const linha = ws.addRow([
      p.nome, p.cargo, p.id ?? "", p.nomeNaFonte ?? "", p.uf ?? "", p.resultado, p.motivo ?? "", p.cep ?? "", ceps[i] ?? "",
    ]);
    linha.getCell(6).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COR_DO_RESULTADO[p.resultado] } };
  });
  if (c.naFonteSemContato.length > 0) {
    ws.addRow([]);
    ws.addRow(["Na fonte sem contato no grupo"]).font = { bold: true };
    for (const n of c.naFonteSemContato) ws.addRow([n.nome, n.cargo ?? ""]);
  }
}

export async function gerarPlanilhaConferencia(c: ConferenciaFinal, ceps: readonly (string | undefined)[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  abaResumo(wb, c);
  abaPessoas(wb, c, ceps);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

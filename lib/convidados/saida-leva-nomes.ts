import ExcelJS from "exceljs";
import { ROTULO_SEM_GRUPO, type ClasseSituacao, type ConferenciaNomes, type Faltante, type LinhaConferidaNome } from "./leva-nomes";
import { TITULO_COLUNA_REGISTRO_GT } from "./registro-gt";
import { grupoNoNomeDeArquivo } from "./rodada-nomes";
import { textoOcorrencias } from "./saida";
import { cabecalhoAzul, CORES, FONTE, fonteDasCelulas, larguras, paraArrayBuffer, preencher } from "./saida-estilo";

/** Planilha da primeira leva (nomes) dos deputados (spec 2026-11-08 §17.2): Resumo, Lista e Faltando. */

export function nomeConferenciaNomes(grupo: string, sufixo: string): string {
  return `Conferencia de nomes - ${grupoNoNomeDeArquivo(grupo)} - ${sufixo}.xlsx`;
}

export interface MetaNomes {
  listaNome: string;
  aba: string;
  baseNome: string;
  referencias: string[];
  decisoes: string;
  geradoEm: string;
  comando: string;
}

const COLUNAS_LISTA = [
  "Linha na lista", "Nome", "Cargo", "Grupo pelo cargo", "Caracteres", "Acima de 50", "Situação", "Na fonte", "Já no Contatos (Id · grupo)", TITULO_COLUNA_REGISTRO_GT,
] as const;
const COLUNA_SITUACAO = 7;
const COLUNAS_FALTANDO = ["Nome na fonte", "UF", "Cargo esperado", "Grupo esperado", "Fonte"] as const;

const COR_DA_CLASSE: Record<ClasseSituacao, string> = {
  confere: CORES.verde,
  nao_esta: CORES.laranja,
  divergencia: CORES.laranja,
  conferir: CORES.amarelo,
};

function valoresDaLinha(l: LinhaConferidaNome): (string | number)[] {
  return [
    l.linha, l.nome, l.cargo, l.grupo ?? ROTULO_SEM_GRUPO, l.caracteres, l.acimaDoLimite ? "Sim" : "", l.situacao, l.naFonte,
    textoOcorrencias({ ocorrencias: l.ocorrencias, conferirDuplicidade: [] }), l.registroGt,
  ];
}

function abaLista(wb: ExcelJS.Workbook, linhas: readonly LinhaConferidaNome[]): void {
  const ws = wb.addWorksheet("Lista");
  ws.addRow([...COLUNAS_LISTA]);
  linhas.forEach((l) => {
    const row = ws.addRow(valoresDaLinha(l));
    preencher(row.getCell(COLUNA_SITUACAO), COR_DA_CLASSE[l.classe]);
  });
  fonteDasCelulas(ws);
  cabecalhoAzul(ws);
  larguras(ws, [10, 34, 26, 30, 11, 11, 46, 40, 36, 60]);
  ws.views = [{ state: "frozen", xSplit: 2, ySplit: 1, topLeftCell: "C2" }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUNAS_LISTA.length } };
}

function abaFaltando(wb: ExcelJS.Workbook, faltando: readonly Faltante[]): void {
  const ws = wb.addWorksheet("Faltando");
  ws.addRow([...COLUNAS_FALTANDO]);
  faltando.forEach((f) => ws.addRow([f.nome, f.uf, f.cargoEsperado, f.grupoEsperado, f.fonte]));
  fonteDasCelulas(ws);
  cabecalhoAzul(ws);
  larguras(ws, [36, 6, 26, 40, 34]);
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

function abaResumo(wb: ExcelJS.Workbook, c: ConferenciaNomes, meta: MetaNomes): void {
  const ws = wb.addWorksheet("Resumo");
  const titulo = ws.addRow(["Conferência de nomes (leva de nomes)"]);
  const cabecalhos: ExcelJS.Row[] = [];
  const secao = (nome: string, pares: readonly (readonly [string, string | number])[]): void => {
    ws.addRow([]);
    cabecalhos.push(ws.addRow([nome, "Qtd"]));
    pares.forEach((p) => ws.addRow([...p]));
  };
  const entrada: [string, string][] = [
    ["Lista", meta.listaNome],
    ["Aba lida", meta.aba],
    ["Base do Contatos", meta.baseNome],
    ...meta.referencias.map((r, i): [string, string] => [i === 0 ? "Referências" : "", r]),
    ["Registro de decisões", meta.decisoes],
    ["Gerado em", meta.geradoEm],
    ["Comando", meta.comando],
  ];
  entrada.forEach((p) => ws.addRow(p));
  secao("Linhas na lista", [["Total", c.contagens.linhas]]);
  secao("Situação", c.contagens.porSituacao);
  secao("Grupo pelo cargo", c.contagens.porGrupo);
  secao("Outras contagens", [
    ["Acima de 50 caracteres", c.contagens.acimaDoLimite],
    ["Em outro grupo da base", c.contagens.emOutroGrupo],
  ]);
  secao("Faltando, por fonte", c.contagens.faltandoPorFonte);
  ws.eachRow((row) => {
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: FONTE, size: 10 };
      cell.alignment = { vertical: "top", wrapText: true };
    });
  });
  titulo.getCell(1).font = { name: FONTE, size: 12, bold: true };
  cabecalhos.forEach((r) => r.eachCell((cell) => { cell.font = { name: FONTE, size: 10, bold: true }; }));
  larguras(ws, [70, 90]);
}

export async function gerarConferenciaNomes(c: ConferenciaNomes, meta: MetaNomes): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  abaResumo(wb, c, meta);
  abaLista(wb, c.linhas);
  abaFaltando(wb, c.faltando);
  return paraArrayBuffer(await wb.xlsx.writeBuffer());
}

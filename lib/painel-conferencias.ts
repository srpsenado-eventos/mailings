import { mesmoGrupo } from "@/lib/convidados/grupo";
import type { ConferenciaFinal, HistoricoConferencias, ResultadoConferencia } from "@/lib/conferencia-final/tipos";
import { normalizarTexto } from "@/lib/normalize";

export interface ConferenciasDoGrupo {
  grupo: string;
  maisRecente: ConferenciaFinal;
  /** Da mais nova para a mais antiga. */
  anteriores: ConferenciaFinal[];
}

const NOVA_PRIMEIRO = (a: ConferenciaFinal, b: ConferenciaFinal) => new Date(b.em).getTime() - new Date(a.em).getTime();

/** Agrupa as conferências pelo grupo (forma equivalente do Contatos), os grupos pela conferência mais recente. */
export function conferenciasPorGrupo(h: HistoricoConferencias): ConferenciasDoGrupo[] {
  const montados: ConferenciaFinal[][] = [];
  for (const c of [...h.conferencias].sort(NOVA_PRIMEIRO)) {
    const lista = montados.find((l) => mesmoGrupo(l[0].grupo, c.grupo));
    if (lista) lista.push(c);
    else montados.push([c]);
  }
  return montados.map(([maisRecente, ...anteriores]) => ({ grupo: maisRecente.grupo, maisRecente, anteriores }));
}

const FORMATO = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  timeZone: "America/Sao_Paulo",
});

/** "02/12 às 14:30", no fuso de Brasília. */
export function textoDataHoraConferencia(iso: string): string {
  const partes = FORMATO.formatToParts(new Date(iso));
  const p = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((x) => x.type === tipo)?.value ?? "";
  return `${p("day")}/${p("month")} às ${p("hour")}:${p("minute")}`;
}

/** Âncora do grupo em /conferencias. */
export function slugDoGrupo(grupo: string): string {
  return normalizarTexto(grupo).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Linha do cabeçalho do grupo no painel; sem conferência do grupo, `undefined`. */
export function linhaDaConferencia(grupo: string, h: HistoricoConferencias): { texto: string; href: string } | undefined {
  const c = h.conferencias.filter((x) => mesmoGrupo(x.grupo, grupo)).sort(NOVA_PRIMEIRO)[0];
  if (!c) return undefined;
  return {
    texto: `Conferência final: ${textoDataHoraConferencia(c.em)} · ${c.contagens.confirmados} de ${c.contagens.conferidos} confirmados`,
    href: `/conferencias#${slugDoGrupo(c.grupo)}`,
  };
}

/** Classes Tailwind (as mesmas das etiquetas do painel) por resultado. */
export const COR_DO_RESULTADO: Record<ResultadoConferencia, string> = {
  "Confirmado no cargo": "bg-ok-fundo text-ok",
  "Grafia diferente da fonte": "bg-atencao-fundo text-atencao",
  "Fora do cargo": "bg-ruim-fundo text-ruim",
  "Não achado na fonte": "bg-ruim-fundo text-ruim",
  "Não verificado": "bg-neutro-fundo text-cinza",
  "Excluído da conferência": "bg-neutro-fundo text-cinza",
};

/** "81 do grupo de 320 contatos lidos": contatos do grupo conferido entre os lidos da planilha. */
export function textoDaPlanilhaConferida(p: ConferenciaFinal["planilha"]): string {
  return `${p.contatosDoGrupo} do grupo de ${p.contatosLidos} contatos lidos`;
}

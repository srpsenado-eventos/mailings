// Tipos da conferência final antes da gráfica (spec 2026-12-01). Nunca guardam telefone, e-mail,
// rede social nem endereço.

export type ResultadoConferencia =
  | "Confirmado no cargo"
  | "Grafia diferente da fonte"
  | "Fora do cargo"
  | "Não verificado"
  | "Não achado na fonte"
  | "Excluído da conferência";

export type SituacaoCep = "Confere" | "CEP inexistente" | "Sem CEP no endereço" | "Não verificado";

export interface PessoaConferida {
  nome: string;
  cargo: string;
  id?: string;
  nomeNaFonte?: string;
  uf?: string;
  resultado: ResultadoConferencia;
  motivo?: string;
  cep?: SituacaoCep;
}

export interface PessoaNaFonte {
  nome: string;
  cargo?: string;
}

export interface ContagensConferencia {
  conferidos: number;
  confirmados: number;
  grafiaDiferente: number;
  foraDoCargo: number;
  naoVerificados: number;
  naoAchados: number;
  excluidos: number;
  naFonteSemContato: number;
  cepInexistente: number;
}

export interface ConferenciaFinal {
  id: string;
  grupo: string;
  em: string;
  fontes: { url: string; lidaEm: string }[];
  planilha: { nome: string; contatosLidos: number; contatosDoGrupo: number };
  conferidoPor?: string;
  observacao?: string;
  contagens: ContagensConferencia;
  pessoas: PessoaConferida[];
  naFonteSemContato: PessoaNaFonte[];
}

export interface HistoricoConferencias {
  versao: 1;
  conferencias: ConferenciaFinal[];
}

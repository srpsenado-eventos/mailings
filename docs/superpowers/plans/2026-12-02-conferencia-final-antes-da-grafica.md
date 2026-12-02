# Conferência final antes da gráfica: plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development. Passos com caixa (`- [ ]`).

**Objetivo:** comando `npm run conferencia-final` que confere um grupo contra a fonte oficial do catálogo, confere os CEPs no ViaCEP, grava o registro em `.fiscal/conferencias-finais.json` e uma planilha de arquivo, e mostra as conferências no painel, em `/conferencias` e na web.

**Arquitetura:** funções puras em `lib/conferencia-final/` (classificar o resultado de `analisar`, extrair e conferir CEP, montar o registro, montar a planilha); armazém próprio em `lib/armazem-conferencias.ts`, no molde de `lib/armazem-decisoes.ts`; script `scripts/conferencia-final.ts` com as mesmas dependências da rota `/api/analise`, sem IA e sem memória; publicação junto com as decisões; página `/conferencias` e linha no cabeçalho do grupo do painel.

**Stack:** Next.js 15, TypeScript, Vitest, tsx, exceljs, xlsx.

**Spec:** `docs/superpowers/specs/2026-12-01-conferencia-final-antes-da-grafica-design.md` (com o adendo §4.1 de 02/12). Quem executa lê a spec inteira.

## Restrições globais

- Branch `feat/conferencia-final-01-12`. npm; nunca commitar `pnpm-lock.yaml` nem `pnpm-workspace.yaml`.
- Nenhum nome, telefone, e-mail ou endereço em `console.*`, teste, fixture versionado ou commit. Testes usam nomes fictícios ("Fulano de Tal").
- `lib/` puro e imutável; sem `any`; nomes em português; arquivos abaixo de 800 linhas.
- Textos de resultado, exatos: "Confirmado no cargo", "Grafia diferente da fonte", "Fora do cargo", "Não verificado", "Não achado na fonte", "Excluído da conferência".
- Textos do CEP, exatos: "Confere", "CEP inexistente", "Sem CEP no endereço", "Não verificado".
- Motivo da exclusão: `Cargo <cargo>: excluído ao rodar (--excluir-cargo)`. Motivo do contato sem fonte: `sem fonte cadastrada para este contato`.
- Recusa de grupo não `fonte`: `A conferência final usa a fonte oficial do catálogo; o grupo <g> não tem fonte de página (modo <m>).`, saída 2.
- Arquivo ilegível: `O arquivo .fiscal/conferencias-finais.json não pôde ser lido; nada foi gravado.`
- Só o número do CEP vai ao ViaCEP (`https://viacep.com.br/ws/<8 dígitos>/json/`). Registro e Blob nunca levam CEP, telefone, e-mail, rede social nem endereço.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão

1. Fonte que falha ou lê parcial: ninguém sai "Fora do cargo" (regra de ouro). Coberto na Tarefa 1.
2. ViaCEP fora do ar ou devolvendo HTML: "Não verificado", nunca "CEP inexistente". Coberto na Tarefa 2.
3. Endereço com dois CEPs (texto com outro número de 8 dígitos): vale o último. Coberto na Tarefa 2.
4. Arquivo de conferências ilegível: nada é gravado por cima, e a publicação responde 422. Coberto nas Tarefas 3 e 5.
5. Grupo do Contatos com rótulo combinado ("Senadores; Outro grupo"): o contato entra pela comparação segmento a segmento (`mesmoGrupo`). Coberto na Tarefa 4.

---

### Task 1 (tarefa): classificar o resultado da conferência

**Arquivos:**
- Criar: `lib/conferencia-final/tipos.ts`, `lib/conferencia-final/classificar.ts`
- Teste: `tests/conferencia-final-classificar.test.ts`

**Interfaces produzidas** (`tipos.ts`):
```ts
export type ResultadoConferencia = "Confirmado no cargo" | "Grafia diferente da fonte" | "Fora do cargo" | "Não verificado" | "Não achado na fonte" | "Excluído da conferência";
export type SituacaoCep = "Confere" | "CEP inexistente" | "Sem CEP no endereço" | "Não verificado";
export interface PessoaConferida { nome: string; cargo: string; id?: string; nomeNaFonte?: string; uf?: string; resultado: ResultadoConferencia; motivo?: string; cep?: SituacaoCep }
export interface PessoaNaFonte { nome: string; cargo?: string }
export interface ContagensConferencia { conferidos: number; confirmados: number; grafiaDiferente: number; foraDoCargo: number; naoVerificados: number; naoAchados: number; excluidos: number; naFonteSemContato: number; cepInexistente: number }
export interface ConferenciaFinal { id: string; grupo: string; em: string; fontes: { url: string; lidaEm: string }[]; planilha: { nome: string; contatosLidos: number; contatosDoGrupo: number }; conferidoPor?: string; observacao?: string; contagens: ContagensConferencia; pessoas: PessoaConferida[]; naFonteSemContato: PessoaNaFonte[] }
export interface HistoricoConferencias { versao: 1; conferencias: ConferenciaFinal[] }
```
`classificar.ts`:
- `export function classificarContato(r: ResultadoContato, g: ResultadoGrupo, excluirCargo: readonly string[]): PessoaConferida` segue a ordem da spec §4: exclusão (trecho comparado por `normalizarTexto`), `possivelSaida`, não verificado (`g.fonteInacessivel`, `g.semFonte`, `g.mudouFormato`, `g.erroFonte` com leitura parcial, comparação `nome` `nao_verificado`, ou contato não casado sem `possivelSaida`), grafia (`nome` `divergente`, `nomeNaFonte` = `valorEsperado`), confirmado. Contato com campo `fonte` em `camposDivergentes` dá "Não achado na fonte" com o motivo da spec. `id` vem de `contato.id` quando houver. `nomeNaFonte` dos confirmados é o `valorEsperado` do nome, quando houver.
- `export function contarConferencia(pessoas: readonly PessoaConferida[], naFonte: readonly PessoaNaFonte[]): ContagensConferencia`. `conferidos` exclui os excluídos.
- `export function naFonteSemContato(g: ResultadoGrupo): PessoaNaFonte[]` traz `g.novos` com cargo.

- [ ] **Passo 1: testes que falham**, com `ResultadoGrupo` e `ResultadoContato` montados à mão:
  - `classifica confirmado, grafia, fora do cargo e excluído` (critério 1 da spec): quatro contatos, um com cargo "Presidente do Congresso Nacional" e `excluirCargo: ["presidente"]` → "Excluído da conferência", motivo `Cargo Presidente do Congresso Nacional: excluído ao rodar (--excluir-cargo)`.
  - `fonte inacessível deixa todos não verificados e nenhum fora do cargo` (critério 2), com `erroFonte` como motivo.
  - `leitura parcial nunca vira fora do cargo`.
  - `acento diferente da fonte sai grafia diferente com o nome da fonte` (critério 3).
  - `contato sem fonte cadastrada sai não achado na fonte`.
  - `contagens somam por resultado e conferidos não contam excluídos`.
- [ ] **Passo 2:** `npx vitest run tests/conferencia-final-classificar.test.ts`. Esperado: FALHA (módulo ausente).
- [ ] **Passo 3:** implementar `tipos.ts` e `classificar.ts`.
- [ ] **Passo 4:** rodar de novo. Esperado: PASSA.
- [ ] **Passo 5:** commit `feat: classificação da conferência final (spec 2026-12-01 §4)`.

### Task 2 (tarefa): CEP no ViaCEP

**Arquivos:** criar `lib/conferencia-final/cep.ts`; teste `tests/conferencia-final-cep.test.ts`.

**Interfaces:**
- `export function cepDoEndereco(endereco: string): string | undefined`: o último `\d{2}\.?\d{3}-?\d{3}` do texto, só dígitos (8).
- `export type ConsultaCep = (cep: string) => Promise<unknown>` (JSON do ViaCEP).
- `export const consultaViaCep: ConsultaCep`: `fetch` com tempo-limite de 10 s; corpo que não é JSON lança erro.
- `export async function conferirCeps(ceps: readonly (string | undefined)[], consultar: ConsultaCep, pausaMs?: number): Promise<SituacaoCep[]>`: uma consulta por CEP distinto, na ordem, com pausa (padrão 150 ms); `{ erro: true }` ou `{ erro: "true" }` → "CEP inexistente"; objeto com `cep` → "Confere"; `undefined` → "Sem CEP no endereço"; exceção ou resposta sem `cep` nem `erro` → "Não verificado".

- [ ] **Passo 1: testes que falham**: `extrai o último CEP do endereço` (texto com "Bloco 12345678" antes do CEP real), `aceita CEP com ponto e traço`, `sem CEP devolve undefined`, `CEP inexistente pela resposta erro true e "true"`, `falha da consulta é não verificado, nunca inexistente`, `consulta uma vez por CEP repetido`, `consulta recebe só os 8 dígitos` (o espião confere que cada argumento casa `/^\d{8}$/`).
- [ ] **Passo 2:** rodar; FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar; PASSA.
- [ ] **Passo 5:** commit `feat: conferência do CEP no ViaCEP (spec 2026-12-01 §4.1)`.

### Task 3 (tarefa): armazém das conferências

**Arquivos:** criar `lib/armazem-conferencias.ts`; modificar `lib/armazem-blob.ts` (constante); teste `tests/armazem-conferencias.test.ts`.

**Interfaces:**
- `export const CAMINHO_CONFERENCIAS_BLOB = "retratos/conferencias-finais.json"` (em `lib/armazem-blob.ts`, ao lado de `CAMINHO_DECISOES_BLOB`).
- `export const CAMINHO_CONFERENCIAS_PADRAO = join(".fiscal", "conferencias-finais.json")`; `HISTORICO_CONFERENCIAS_VAZIO`; `class ConferenciasIlegiveisError` com a mensagem da spec §5.
- `export interface ArmazemConferencias { ler(): Promise<HistoricoConferencias>; gravar(h: HistoricoConferencias): Promise<void> }`, com `armazemConferenciasEmArquivo(caminho?)`, `armazemConferenciasEmMemoria(inicial?)`, `armazemConferenciasEmBlob(cliente)` e `armazemConferenciasPadrao()`, no molde de `lib/armazem-decisoes.ts` (ausente = vazio; escrita atômica com `gravarArquivoAtomico`, indentada).
- `export function validarConferencias(valor: unknown): HistoricoConferencias`: exige `versao: 1` e `conferencias` em lista com `id`, `grupo`, `em` e `pessoas`; senão, `ConferenciasIlegiveisError`.
- `export function acrescentarConferencia(h: HistoricoConferencias, c: ConferenciaFinal): HistoricoConferencias`: novo objeto, nunca substitui.

- [ ] **Passo 1: testes que falham**: `arquivo ausente lê vazio`, `JSON inválido ou versao diferente lança ConferenciasIlegiveisError`, `acrescentar mantém as anteriores` (critério 5), `gravar e ler em arquivo temporário preserva tudo`, `o JSON gravado não contém CEP de 8 dígitos nem @`.
- [ ] **Passo 2:** rodar; FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar; PASSA.
- [ ] **Passo 5:** commit `feat: registro das conferências finais em arquivo e Blob (spec 2026-12-01 §5)`.

### Task 4 (tarefa): o comando

**Arquivos:**
- Criar: `lib/conferencia-final/executar.ts`, `lib/conferencia-final/saida.ts`, `scripts/conferencia-final.ts`
- Modificar: `package.json` (`"conferencia-final": "tsx scripts/conferencia-final.ts"`)
- Teste: `tests/conferencia-final-executar.test.ts`, `tests/conferencia-final-saida.test.ts`

**Interfaces:**
- `export interface EntradaConferencia { arquivoNome: string; contatos: ContatoPlanilha[]; grupo: string; conferidoPor?: string; observacao?: string; excluirCargo: string[] }`
- `export class GrupoSemFonteError extends Error { codigo = 2 }` com a mensagem da spec §3.
- `export function contatosDoGrupo(contatos: readonly ContatoPlanilha[], grupo: string): ContatoPlanilha[]`: algum segmento do rótulo (separado por `;`) casa com `mesmoGrupo` (`lib/convidados/grupo.ts`).
- `export async function conferirGrupo(e: EntradaConferencia, deps: { analisar: typeof analisar; depsAnalise: Dependencias; consultarCep: ConsultaCep; agora: () => Date }): Promise<{ conferencia: ConferenciaFinal; ceps: (string | undefined)[] }>`: recusa com `GrupoSemFonteError` quando `modoDoGrupo(grupo) !== "fonte"`; chama `analisar` só com os contatos do grupo e as `depsAnalise` recebidas (o script passa `extrairComposicao: async () => []` e nenhum `leiturasAnteriores`); classifica (Tarefa 1); confere os CEPs (Tarefa 2) e põe a situação em cada pessoa; monta `fontes` com `g.fonteUrl` e as individuais lidas, `lidaEm` = `agora()`; `id` = `${grupo}#${em}`. Devolve os CEPs à parte, só para a planilha.
- `saida.ts`: `export function nomeArquivoConferencia(grupo: string, em: Date): string` → `Conferencia final - <grupo> - <DDMMMAAAA HHhMM>.xlsx` (mês em maiúsculas sem ponto, horário de Brasília, como `sufixoDaData` em `lib/convidados/rodada-nomes.ts`); `export async function gerarPlanilhaConferencia(c: ConferenciaFinal, ceps: (string | undefined)[]): Promise<Buffer>` com abas Resumo e Pessoas (colunas Nome, Cargo, Id, Nome na fonte, UF, Resultado, Motivo, CEP nos Correios, CEP), resultado colorido como na spec §7.
- Script: `parseArgs` com `--grupo` (obrigatório), `--por`, `--observacao`, `--excluir-cargo` (`multiple: true`); lê a planilha com `lerPlanilha`; lê o armazém **antes** de conferir (ilegível: mensagem da spec e saída 1, nada gravado); sessão `abrirSessao()` fechada no `finally`; `raspar: comRepeticao((f) => rasparFonte(f, { ...RASPADORES_PADRAO, porJanela: (u, o) => sessao.raspar(u, o) }))`; grava com `acrescentarConferencia`; grava a planilha em `Consultas especificas - Oficial/`; imprime só contagens e os dois caminhos. `GrupoSemFonteError` sai com código 2.

- [ ] **Passo 1: testes que falham** (`analisar` real com `resolverFonte` e `raspar` falsos, ou `analisar` falso devolvendo `ResultadoAnalise` montado):
  - `grupo lista ou neutro recusa com GrupoSemFonteError código 2` (critério 4), usando um grupo `lista` e um `neutro` de `data/grupos-posse.ts`.
  - `só os contatos do grupo entram, inclusive com rótulo combinado`, e `planilha.contatosLidos` e `contatosDoGrupo` corretos.
  - `CEP inexistente não muda o resultado da pessoa e conta no cabeçalho` (critério 7.1).
  - `nenhum CEP, telefone ou e-mail na conferência devolvida` (JSON sem `/\d{5}-?\d{3}/` vindo do endereço e sem `@`).
  - `nomeArquivoConferencia` para 2026-12-02T18:05Z sai `Conferencia final - Senadores - 02DEZ2026 15h05.xlsx`.
  - `planilha tem as abas Resumo e Pessoas e a coluna CEP` (lida de volta com exceljs).
- [ ] **Passo 2:** rodar; FALHA.
- [ ] **Passo 3:** implementar `executar.ts`, `saida.ts`, o script e o `package.json`.
- [ ] **Passo 4:** rodar os testes; PASSA. `npm run conferencia-final` sem argumentos imprime o uso e sai 1.
- [ ] **Passo 5:** commit `feat: comando conferencia-final (spec 2026-12-01 §3, §4 e §6)`.

### Task 5 (tarefa): publicação, `/conferencias` e linha no painel

**Arquivos:**
- Criar: `lib/painel-conferencias.ts`, `app/conferencias/page.tsx`, `components/conferencias.tsx`
- Modificar: `app/api/publicar/route.ts`, `app/carregar-retrato.tsx` (carga das conferências, como `carregarDecisoes`), `app/page.tsx`, `components/painel.tsx` (cabeçalho do grupo), link para `/conferencias` onde hoje há o de `/repetidos`
- Teste: `tests/painel-conferencias.test.ts`

**Interfaces:**
- `export function conferenciasPorGrupo(h: HistoricoConferencias): { grupo: string; maisRecente: ConferenciaFinal; anteriores: ConferenciaFinal[] }[]`: anteriores da mais nova para a mais antiga.
- `export function linhaDaConferencia(grupo: string, h: HistoricoConferencias): { texto: string; href: string } | undefined`: casa o grupo do painel por `mesmoGrupo`; texto `Conferência final: DD/MM às HH:MM · N de M confirmados` (Brasília; N = confirmados, M = conferidos); `href` = `/conferencias#<slug do grupo>`; sem conferência, `undefined`.
- `export const COR_DO_RESULTADO: Record<ResultadoConferencia, string>`: verde, amarelo, vermelho (fora do cargo e não achado), cinza (não verificado e excluído), com as classes Tailwind já usadas no painel.
- Publicar: lê as conferências junto com as decisões, antes de gravar; `ConferenciasIlegiveisError` → 422 `O arquivo .fiscal/conferencias-finais.json não pôde ser lido; nada foi publicado.`; grava com `armazemConferenciasEmBlob` depois das decisões.
- `/conferencias` (local e web, atrás da senha no web): por grupo, a mais recente aberta (cabeçalho com data, fontes, planilha, quem conferiu, observação, contagens, a contagem de CEP inexistente; tabela de pessoas com a coluna "CEP nos Correios"; "Na fonte sem contato no grupo") e as anteriores em `<details>` recolhidos.

- [ ] **Passo 1: testes que falham**: `linha usa a conferência mais nova` (critério 5), `grupo sem conferência não ganha linha`, `texto no formato da spec`, `anteriores ordenadas da mais nova para a mais antiga`.
- [ ] **Passo 2:** rodar; FALHA.
- [ ] **Passo 3:** implementar o módulo, a rota, o carregador, a página, o componente e a linha no cabeçalho.
- [ ] **Passo 4:** `npm test`, `npm run typecheck` e `npm run build`; tudo verde.
- [ ] **Passo 5:** commit `feat: conferências finais no painel, em /conferencias e na web (spec 2026-12-01 §7)`.

### Task 6 (tarefa): documentação

**Arquivos:** modificar `CLAUDE.md`.

- [ ] **Passo 1:** linha nova na tabela de specs (2026-12-01, conferência final com o adendo do CEP), item no "Estado do projeto", a segunda exceção à regra "o retrato é a única persistência" (`.fiscal/conferencias-finais.json`), o ViaCEP como única consulta externa da conferência (só o CEP), `lib/conferencia-final/` e `scripts/conferencia-final.ts` no layout.
- [ ] **Passo 2:** commit `docs: conferência final no CLAUDE.md`.

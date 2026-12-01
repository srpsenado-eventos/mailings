# Duas levas (nomes sem endereço, endereço com IDs) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O comando `npm run convidados` ganha `--leva nomes` (identidade, caracteres e conflito de grupos, sem endereço) e `--leva ids` (importação do PRODASEN com o ID na coluna Nome, sem nomes), sem mudar o comportamento sem `--leva`.

**Architecture:** Funções puras novas em `lib/convidados/` (leitor da lista de nomes, leitor do TSE, conferência de nomes, guarda de IDs, saída da leva de nomes); `tratarLista` ganha o modo sem nomes; `scripts/convidados.ts` só escolhe o caminho pela opção e faz o I/O. A lógica do script avulso `comparar-tse.ts` da skill passa para `lib/convidados/leva-nomes.ts`.

**Tech Stack:** TypeScript, SheetJS (`xlsx`) para ler, `exceljs` para gravar, Vitest, `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-08-tratamento-lista-de-convidados-design.md` §17 (adendo de 30/11). Ler também §16.5 e §16.6, que a leva de nomes reaproveita.

## Global Constraints

- Nenhum nome, endereço, telefone ou e-mail real em teste, fixture, log ou stdout; fixtures fictícias montadas no próprio teste com `XLSX.utils.aoa_to_sheet`.
- `lib/` só funções puras, imutáveis, sem `any`; I/O só em `scripts/convidados.ts`.
- Sem `--leva`, as rodadas de §16 ficam idênticas: toda a suíte atual de `tests/convidados-*.test.ts` continua verde sem alteração de expectativa.
- Mensagens fixas (copiar literal): `"A lista de nomes não pode trazer endereço, telefone ou e-mail (spec 2026-11-08 §17). Separe esses dados na planilha com IDs."` e `"A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17)"`.
- Situações da leva de nomes (copiar literal): `"Confere: em exercício na Câmara"`, `"Confere: reeleito, na lista como atual"`, `"Confere: eleito, primeiro mandato"`, `"Não está no deputado.xls de hoje"`, `"Não está entre os eleitos do TSE"`, `"Divergência: na lista como eleito, mas está em exercício na Câmara"`, `"Conferir: homônimo na Câmara"`, `"Conferir: mais de um eleito do TSE com este nome"`, `"Conferir: nome parecido no TSE"`, `"Conferir: repetida na própria lista"`, `"Conferir: cargo fora dos grupos dos deputados"`.
- Limite do nome: 50 caracteres, contando espaços, sobre o nome como veio (sem `trim` interno).
- Arquivos de `lib/` abaixo de 400 linhas; `scripts/convidados.ts` abaixo de 800.
- Commits em português, formato `feat:`/`test:`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Lista de nomes no modelo Padrão completo (colunas de endereço presentes, todas vazias): tem de rodar, não parar. Teste na Task 1.
- Cargo com caixa e acento variados ("DEPUTADA FEDERAL ELEITA", "deputado federal eleito"): grupo decidido igual. Teste na Task 3.
- Linha de nomes com célula Nome vazia no meio da planilha: ignorada, sem quebrar a numeração das linhas seguintes. Teste na Task 1.
- ID numérico puro ("123") ou com hífen ("D-0001") na leva de IDs: aceito pela guarda; "Maria" sozinho (uma palavra) também é aceito. Teste na Task 5.
- `--leva` com valor inválido ("nome", "id"): erro de uso com a mensagem de uso, sem gravar. Teste na Task 6 (helper puro).

---

### Task 1: Leitor da lista de nomes com a guarda de dado pessoal

**Files:**
- Create: `lib/convidados/lista-nomes.ts`
- Test: `tests/convidados-lista-nomes.test.ts`

**Interfaces:**
- Produces:
  - `interface LinhaDeNome { linha: number; nome: string; cargo: string }`
  - `class ListaComDadoPessoalError extends Error` (mensagem fixa de Global Constraints; propriedade `colunas: string[]` com os cabeçalhos preenchidos encontrados)
  - `function lerListaDeNomes(buffer: ArrayBuffer): { aba: string; linhas: LinhaDeNome[] }`

Cabeçalho: nas 30 primeiras linhas, linha com uma célula que, normalizada (`normalizarTexto`), começa por `"nome"` e outra que contém `"cargo"`. Abas: "Lista de Convidados" primeiro, orientações nunca (reaproveitar a ordem de `abasParaLer` de `lista.ts`, exportando-a). Colunas pessoais (normalizadas): `logradouro`, `numero`, `complemento`, `bairro`, `cep`, `telefone`, `e-mail`/`email`. Sem aba reconhecida: `ColunaFaltanteError(["NOME", "CARGO"])`.

- [ ] **Step 1: Testes que falham**: `lê nome e cargo e numera pela linha da planilha` (cabeçalho na linha 3, dados nas 4 a 6 → `linha` 4, 5, 6); `ignora linha com Nome vazio sem renumerar as seguintes`; `para com ListaComDadoPessoalError quando CEP tem valor` (expect `colunas` igual `["CEP"]` e mensagem literal); `aceita colunas de endereço presentes e vazias`; `para quando TELEFONE ou E-MAIL têm valor`; `sem coluna de cargo lança ColunaFaltanteError`.
- [ ] **Step 2:** `npx vitest run tests/convidados-lista-nomes.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `lerListaDeNomes` em `lib/convidados/lista-nomes.ts`; exportar `abasParaLer` de `lista.ts` sem mudar seu comportamento.
- [ ] **Step 4:** mesmo comando → PASS; `npx vitest run tests/convidados-lista.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: leitor da lista de nomes com guarda de endereço (spec 2026-11-08 §17.2)`.

### Task 2: Leitor dos eleitos do TSE nos dois layouts

**Files:**
- Create: `lib/convidados/tse.ts`
- Test: `tests/convidados-tse.test.ts`

**Interfaces:**
- Consumes: `lerPlanilhaEleicao` (`lib/planilha-eleitos.ts`), `EleitoPlanilha` (`lib/types.ts`).
- Produces: `function lerEleitosDeputadosTse(buffer: ArrayBuffer): EleitoPlanilha[] | undefined` — só os eleitos da Câmara (`casa: "camara"`); `undefined` quando o arquivo não é de deputados eleitos em nenhum dos dois layouts.

Ordem: tenta `lerPlanilhaEleicao` (tipo de eleitos com `casa === "camara"`); se lançar `PlanilhaEleicaoDesconhecidaError` ou não for de deputados, tenta o layout de 09/11: aba "Eleitos", colunas `UF`, `Nome de urna`, `Nome completo`, `Partido`, `Situação`, linhas com UF de duas letras maiúsculas e Nome completo não vazio, mapeadas como em `comparar-tse.ts` (`situacaoTse` = Situação, `statusMandato` = ""), mais `genero` quando houver coluna "Gênero" ou "Sexo".

- [ ] **Step 1: Testes que falham**: `lê o layout de 09/11 pela aba Eleitos` (2 linhas fictícias → 2 eleitos com `casa: "camara"`, `nomeUrna`, `nomeCompleto`, `uf`); `descarta linha sem UF de duas letras`; `devolve undefined para planilha de outra coisa`.
- [ ] **Step 2:** `npx vitest run tests/convidados-tse.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: eleitos do TSE no layout de 09/11 para a leva de nomes`.

### Task 3: Conferência de nomes (identidade, caracteres, conflito, faltando)

**Files:**
- Create: `lib/convidados/leva-nomes.ts`
- Test: `tests/convidados-leva-nomes.test.ts`

**Interfaces:**
- Consumes: `LinhaDeNome` (Task 1); `casaDeputado` (`divergencias.ts`); `deputadosEmExercicio`, `nomesComAbreviacao` (`lib/eleitos-casamento.ts`); `pontuarPessoa` (`lib/match.ts`); `indexarBase`, `situacaoNaBase` (`duplicidade.ts`); `textoDoRegistroGt` (`registro-gt.ts`); `GRUPO_DEPUTADOS_FEDERAIS`, `GRUPO_DEPUTADOS_ELEITOS` (`data/grupos-posse.ts`).
- Produces:
  - `type ClasseSituacao = "confere" | "nao_esta" | "divergencia" | "conferir"`
  - `interface LinhaConferidaNome { linha: number; nome: string; cargo: string; grupo: string | undefined; caracteres: number; acimaDoLimite: boolean; situacao: string; classe: ClasseSituacao; naFonte: string; ocorrencias: Ocorrencia[]; registroGt: string }`
  - `interface Faltante { nome: string; uf: string; cargoEsperado: string; grupoEsperado: string; fonte: string }`
  - `interface EntradaNomes { linhas: readonly LinhaDeNome[]; deputados: readonly DeputadoAtual[]; eleitos: readonly EleitoPlanilha[]; base: readonly ContatoPlanilha[]; decisoes: HistoricoDecisoes | null; fonteCamara: string }` (`fonteCamara` = `"deputado.xls de DD/MM/AAAA"`)
  - `interface ConferenciaNomes { linhas: LinhaConferidaNome[]; faltando: Faltante[]; contagens: { linhas: number; porSituacao: [string, number][]; porGrupo: [string, number][]; acimaDoLimite: number; emOutroGrupo: number; faltandoPorFonte: [string, number][] } }`
  - `function conferirNomes(entrada: EntradaNomes): ConferenciaNomes`
  - `const LIMITE_NOME = 50`

Regras: as de spec §17.2, com os textos de Global Constraints. Grupo pelo Cargo (normalizado): contém `"deputad"` e `"federal"`; com `"eleit"` → `GRUPO_DEPUTADOS_ELEITOS`, senão `GRUPO_DEPUTADOS_FEDERAIS`; fora disso `undefined` e situação "Conferir: cargo fora dos grupos dos deputados". Reeleito = eleito do TSE com `deputadosEmExercicio(...).length === 1`. `naFonte`: `"<nome parlamentar> (<UF>)"` na Câmara ou `"<nome de urna> (<UF>) · <nome completo>"` no TSE, vários separados por `" / "`. `ocorrencias` e `registroGt` via `situacaoNaBase(nome, grupo ?? GRUPO_DEPUTADOS_FEDERAIS, indice)` e `textoDoRegistroGt`. `emOutroGrupo` = linhas com alguma ocorrência fora do grupo da linha (`mesmoGrupo`). Faltando: deputado do `deputado.xls` que nenhuma linha de atual casou (cargo esperado pelo `generoDoSexo` da Câmara: "Deputado Federal"/"Deputada Federal"/"Deputado(a) Federal"); eleito do TSE não reeleito que nenhuma linha de eleito casou ("Deputado Federal eleito"/"Deputada Federal eleita" pelo `genero`, senão "Deputado(a) Federal eleito(a)"), fonte `"TSE"`; eleito reeleito não entra em Faltando.

- [ ] **Step 1: Testes que falham** (dados fictícios: 3 deputados na Câmara, 4 eleitos no TSE, dois deles homônimos em UFs diferentes, um eleito que é deputado em exercício):
  - `atual que casa um deputado confere em exercício`; `atual reeleito confere como reeleito na lista como atual`; `atual fora do deputado.xls não está`;
  - `eleito de primeiro mandato confere`; `eleito reeleito diverge`; `eleito homônimo no TSE vai para conferir`; `eleito com nome parcial vai para conferir nome parecido`; `eleito fora do TSE não está`;
  - `cargo em caixa alta e sem acento decide o mesmo grupo`; `cargo que não é de deputado vai para conferir`;
  - `nome com 51 caracteres fica acima do limite e com 50 não`;
  - `segunda linha com o mesmo nome é repetida`;
  - `linha com ocorrência em outro grupo e decisão mesma_pessoa mostra Ids e registro do GT` (expect `registroGt` começando por `"Decisão do GT ("` e `emOutroGrupo === 1`);
  - `faltando traz o deputado e o eleito de primeiro mandato não casados e não traz o reeleito`.
- [ ] **Step 2:** `npx vitest run tests/convidados-leva-nomes.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `conferirNomes`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: conferência de nomes dos deputados, atuais e eleitos (spec 2026-11-08 §17.2)`.

### Task 4: Planilha da leva de nomes

**Files:**
- Create: `lib/convidados/saida-leva-nomes.ts`
- Modify: `lib/convidados/rodada-nomes.ts` (nome do arquivo)
- Test: `tests/convidados-saida-leva-nomes.test.ts`

**Interfaces:**
- Consumes: `ConferenciaNomes`, `ClasseSituacao` (Task 3); `CORES`, `cabecalhoAzul`, `fonteDasCelulas`, `larguras`, `preencher`, `paraArrayBuffer` (`saida-estilo.ts`); `TITULO_COLUNA_REGISTRO_GT`.
- Produces:
  - `function nomeConferenciaNomes(grupo: string, sufixo: string): string` → `"Conferencia de nomes - <grupoNoNomeDeArquivo(grupo)> - <sufixo>.xlsx"`
  - `interface MetaNomes { listaNome: string; aba: string; baseNome: string; referencias: string[]; decisoes: string; geradoEm: string; comando: string }`
  - `async function gerarConferenciaNomes(c: ConferenciaNomes, meta: MetaNomes): Promise<ArrayBuffer>`

Abas e colunas exatamente as de spec §17.2 (Resumo; Lista: "Linha na lista", "Nome", "Cargo", "Grupo pelo cargo", "Caracteres", "Acima de 50", "Situação", "Na fonte", "Já no Contatos (Id · grupo)", `TITULO_COLUNA_REGISTRO_GT`; Faltando: "Nome na fonte", "UF", "Cargo esperado", "Grupo esperado", "Fonte"). Cor da célula Situação pela `classe`: confere verde, nao_esta e divergencia laranja, conferir amarelo. "Acima de 50": "Sim" ou "".

- [ ] **Step 1: Testes que falham**: `grava as três abas na ordem`; `a aba Lista tem o cabeçalho da spec e uma linha por linha conferida`; `pinta a Situação pela classe` (ler de volta com `exceljs` e conferir `fill.fgColor.argb`); `nomeConferenciaNomes monta o nome do arquivo`.
- [ ] **Step 2:** `npx vitest run tests/convidados-saida-leva-nomes.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: planilha da conferência de nomes`.

### Task 5: Leva de IDs no tratamento e na saída

**Files:**
- Create: `lib/convidados/leva-ids.ts`
- Modify: `lib/convidados/tratar.ts` (`EntradaTratamento`, `tratarLista`), `lib/convidados/tipos.ts` (`Rodada.semNomes`), `lib/convidados/saida.ts` (colunas e linha do Resumo)
- Test: `tests/convidados-leva-ids.test.ts`

**Interfaces:**
- Produces:
  - `function linhasComNome(linhas: readonly LinhaLista[]): number[]` — números de linha (campo `linha`) cujo NOME parece nome de pessoa: depois de `trim`, duas ou mais palavras separadas por espaço, todas só de letras (com acento) — regex sobre cada palavra `/^\p{L}+$/u`.
  - `class ColunaNomeComNomesError extends Error` com `linhas: number[]`; mensagem: `"A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17): <N> linha(s) (linha <a>, <b>…)"`, sem os valores.
  - `EntradaTratamento.semNomes?: boolean` (padrão `false`); `Rodada.semNomes: boolean`.
  - `const TEXTO_LEVA_IDS = "Leva: IDs (sem nomes; duplicidade conferida na leva de nomes)"`.

Com `semNomes`: NOME é gravado como veio (sem curadoria de nome, sem limite de 50, sem achado de nome); não há duplicidade contra a base, endereço novo, referência Câmara/TSE nem registro do GT (`ocorrencias`, `conferirDuplicidade` vazios, `referencia` e `registroGt` ""); repetição pelo NOME exato aparado (mesmo ID) → `"repetida"`; demais campos com a curadoria de hoje. `gerarConferencia` com `rodada.semNomes`: Simulacao e Revisoes sem as colunas "Já no Contatos (Id · grupo)", "Conferir duplicidade", referência e Registro do GT; Resumo com a linha `TEXTO_LEVA_IDS`. `gerarImportacao` não muda.

- [ ] **Step 1: Testes que falham**: `linhasComNome acusa "Maria Silva" e aceita "D-0001", "123" e "Maria"`; `mensagem do erro traz a contagem e as linhas, sem o valor`; `tratarLista semNomes grava o ID como veio e não procura duplicidade` (base com um contato de mesmo texto que o ID → situação `"novo"`, `ocorrencias` vazio); `tratarLista semNomes aplica regra A e bairro da Câmara` (Número "Lote 3" → "S/N" e Complemento; CEP 70160900 → Bairro "Zona Cívico-Administrativa"); `ID repetido é repetida`; `conferência semNomes não tem a coluna de registro do GT e o Resumo diz a leva`; `importação semNomes leva o ID na coluna Nome`.
- [ ] **Step 2:** `npx vitest run tests/convidados-leva-ids.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run tests/convidados-leva-ids.test.ts tests/convidados-tratar.test.ts tests/convidados-saida.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat: leva de IDs, importação sem nomes (spec 2026-11-08 §17.3)`.

### Task 6: Opção `--leva` no comando

**Files:**
- Modify: `lib/convidados/comando.ts`, `scripts/convidados.ts`
- Test: `tests/convidados-comando.test.ts`

**Interfaces:**
- Consumes: Tasks 1 a 5.
- Produces (em `comando.ts`):
  - `type Leva = "nomes" | "ids"`
  - `function lerLeva(valor: string | undefined): Leva | undefined` — `undefined` para ausente; lança `Error("--leva aceita só 'nomes' ou 'ids'")` para outro valor.
  - `function opcoesIgnoradas(leva: Leva, o: { enderecos?: string; modelo?: string; preencherProtocolo: boolean; base?: string; camara?: string }): string[]` — nomes das opções passadas que não se aplicam (nomes: `--enderecos`, `--modelo`, `--preencher-protocolo`; ids: `--base`, `--enderecos`, `--camara`).
  - `OpcoesDoComando.leva?: Leva`; `textoDoComando` acrescenta `--leva <valor>` logo depois do grupo.

No script: `--leva nomes` → `lerListaDeNomes`; exige `--grupo` igual a "Deputados Federais" ou apelido (`mesmoGrupo`), senão erro de uso "A leva de nomes, por ora, só cobre os deputados (spec §17.2)"; lê `--base`, decisões, `deputado.xls` (`--camara` ou o de `--eleitos`, com a mesma regra de exatamente um) e os eleitos do TSE da pasta `--eleitos` (`lerEleitosDeputadosTse` em cada `.xls(x)`; mais de um arquivo de eleitos da Câmara é erro); grava só `Conferencia de nomes …` na subpasta da rodada; console só com contagens. `--leva ids` → `lerLista` (Padrão) → `linhasComNome` (erro antes de gravar) → `tratarLista({ ..., base: [], enderecos: [], semNomes: true })` → importação e conferência. Opções ignoradas: um aviso por opção no console. `ListaComDadoPessoalError` e `ColunaNomeComNomesError` saem como erro de leitura (mensagem, código de saída 1). Se o script passar de 450 linhas, extrair o caminho de cada leva para `scripts/convidados-levas.ts`.

- [ ] **Step 1: Testes que falham**: `lerLeva aceita nomes e ids e recusa outro valor`; `opcoesIgnoradas da leva de nomes lista --enderecos, --modelo e --preencher-protocolo passados`; `opcoesIgnoradas da leva de ids lista --base, --enderecos e --camara passados`; `textoDoComando inclui a leva`.
- [ ] **Step 2:** `npx vitest run tests/convidados-comando.test.ts` → FAIL.
- [ ] **Step 3:** Implementar os helpers e ligar no script.
- [ ] **Step 4:** `npm test` → PASS (suíte inteira); `npm run typecheck` → sem erros.
- [ ] **Step 5: Verificação manual com fixtures fictícias**: gerar no scratchpad uma lista de nomes, um `deputado.xls` e um TSE fictícios com um script `tsx` descartável e rodar `npm run convidados -- "<nomes>.xlsx" --leva nomes --grupo "Deputados Federais" --eleitos "<pasta fictícia>" --base "<base fictícia>" --saida "<scratchpad>"`; esperado: um arquivo `Conferencia de nomes - Deputados Federais - <data>.xlsx`, console só com contagens. Repetir com `--leva ids` sobre uma lista Padrão fictícia com IDs e `--modelo` do repositório de testes (se não houver, um modelo fictício) → `Importacao PRODASEN` com IDs.
- [ ] **Step 6: Commit** `feat: opção --leva no comando convidados (spec 2026-11-08 §17)`.

### Task 7: Fechamento

**Files:**
- Modify: `CLAUDE.md` (estado do projeto: uma entrada do adendo §17; linha 2026-11-30 na tabela de specs)

- [ ] **Step 1:** `npm test`, `npm run typecheck`, `npm run build` → todos verdes.
- [ ] **Step 2:** Atualizar `CLAUDE.md`.
- [ ] **Step 3: Commit** `docs: adendo §17 (duas levas) no estado do projeto`.

(A skill `listas-oficiais-convidados` fica fora do git e é ajustada pelo controlador, fora deste plano: regra nova, rotina em duas levas, `inspecionar-lista.cjs` e retirada de `comparar-tse.ts`.)

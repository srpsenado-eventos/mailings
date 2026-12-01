# Tratamento da lista de convidados: da planilha Padrão ao modelo de importação do PRODASEN

Data: 2026-11-08. Brainstorming com o Clovis em 07 e 08/11; revisão do construtor em 08/11 (§10.9 e §10.10). Feature nova, **fora da fiscalização**: não muda varredura, retrato, vereditos, semáforo nem decisões do GT. Reaproveita regras e dados do Fiscal só para leitura.

## 1. Problema e intenção

Para a Posse Presidencial 2027, os gabinetes e pontos focais vão devolver listas de convidados na planilha `Lista de Convidados _Posse Presidencial 2027 (Padrão).xlsx`, enviada pela Direção. Cada lista precisa virar um arquivo no `Modelo_Importacao_Contatos_PRODASEN.xlsx`, que é o que o Sistema Contatos grava em lote (o grupo é escolhido na hora de subir, dentro do Contatos). Entre uma planilha e outra entra a curadoria: os limites dos Correios (a etiqueta sai do Contatos), o protocolo (tratamento e endereçamento) e a duplicidade com quem já está cadastrado.

Em 31/10 isso foi feito uma vez, por script Python (`GT Posse/Contatos/_script/tratamento_lista_convidados.py`), para Deputados Federais e eleitos. Em 06/10 e 13/10 os endereços da base inteira passaram pela adequação aos Correios, com a planilha "Comparação antes e depois" que o Clovis e a Marina revisaram. Esta spec junta os dois precedentes numa ferramenta repetível: **uma lista entra, dois arquivos saem**, no mesmo formato de conferência que o GT já conhece.

O que não pode acontecer: subir ao Contatos um campo que a etiqueta dos Correios rejeita, cadastrar de novo quem já existe, ou perder informação da lista sem que isso apareça no relatório.

## 2. Decisões do Clovis (07 e 08/11)

1. **Grupo escolhido uma vez, para a lista inteira**, na hora de rodar. Não há sugestão de grupo por contato nem leitura de cargo para isso. O grupo **não vai no arquivo** (o modelo do PRODASEN não tem a coluna; ele é escolhido no Contatos ao subir o lote); na ferramenta serve só como "esperado" da duplicidade.
2. **Duplicidade contra a base do Contatos.** Nome já cadastrado no grupo escolhido: aviso verde, "já era o esperado". Em outro grupo: atenção, "Já cadastrado em Y", com todos os grupos. Quem já está no Contatos **fica fora do arquivo de importação** e vai ao relatório com o Id, para ser incluído no grupo dentro do Contatos (regra de 31/10, confirmada em 08/11).
3. **Câmara e TSE são referência, não Contatos.** As planilhas da Câmara (`deputado.xls`) e dos eleitos do TSE entram como segunda referência, só informativa ("consta na lista da Câmara", "eleito em 2026"); quem só está nelas continua novo e entra no arquivo. Os deputados federais em exercício não estão no Contatos; os eleitos estão (falta endereço).
4. **Tratamento e Endereçamento chegam preenchidos.** O GT preenche os dois antes de rodar. A ferramenta **confere** pela tabela de tratamentos (inclusive o gênero) e **só aponta a divergência**, sem mudar o valor.
5. **Linha que quebra regra dura** (CEP inválido, nome acima de 50, UF inexistente): retorno no formato da adequação dos endereços, com sugestão de adequação. Uma aba de simulação (antes e depois), uma aba já no modelo do PRODASEN depois dos ajustes, uma aba de revisões.
6. **Órgão fica fora.** Não existe no modelo do PRODASEN nem no Contatos. Não confundir órgão com grupo.
7. **Módulo isolado no repositório do Fiscal** ("Resolve. Eu só não queria, nem mesmo em teste, provocar algo em produção com o que está atualmente no fiscal."). Duas portas: comando na pasta e tela só local.
8. **Endereço de quem já está no Contatos** é comparado com o recebido. Contato sem endereço no Contatos que chega com endereço na lista **não é divergência**: é endereço novo a aproveitar (caso dos eleitos). Endereço diferente do cadastrado é revisão.
9. **Formato de saída aprovado em 08/11** sobre o exemplo com dados fictícios em `GT Posse/Contatos/Tratamento - Lista de Convidados/_exemplo/` (dois arquivos: conferência com cinco abas e importação no modelo). O exemplo é a referência visual desta spec.
10. Ordem das portas: "o que achar mais seguro de fazer com qualidade" → decisão minha em §8.3: comando primeiro, tela depois.
11. **Universo da duplicidade é a `BASE GRUPOS POSSE`** (08/11): "O correto não é usar a base inteira. A base inteira é só para ter referência do endereço, pois é o relatório que temos. O correto, para duplicidade, é considerar a base do GRUPOS POSSE, que são os grupos que, de fato, serão convidados." A `BASE ENDERECO` entra só em §6.2.

Regras herdadas que continuam valendo: sem PII em log, console ou IA; nada escrito no Contatos pelo app; regra de ouro do "possível saída" não é tocada (esta feature não produz veredito de fiscalização).

## 3. Fluxo

1. O gabinete devolve a lista no modelo Padrão. O GT acrescenta as colunas **TRATAMENTO** e **ENDERECAMENTO** e as preenche.
2. O GT roda a ferramenta indicando a lista e o grupo (um dos 28 de `data/grupos-posse.ts`, ou outro rótulo digitado).
3. A ferramenta lê a lista, a base do Contatos e as listas de referência, aplica a curadoria e grava dois arquivos na pasta da rodada.
4. O GT revisa a aba Revisoes, ajusta o que for o caso (na lista ou direto no Contatos) e sobe o arquivo de importação no Contatos escolhendo o grupo. Quem já estava cadastrado é incluído no grupo à mão.
5. Se a lista for corrigida, roda de novo; a saída anterior não é sobrescrita (a pasta leva a data e, havendo duas rodadas no dia, um sufixo `-2`, `-3`).

## 4. Entrada

### 4.1 A lista

Arquivo `.xlsx` no modelo Padrão: aba "Lista de Convidados", cabeçalho na linha 8, dados a partir da 9. Colunas reconhecidas **pelo nome normalizado** (`normalizarTexto`), não pela posição nem pela aba:

| Coluna da lista | Campo do modelo PRODASEN | Observação |
|---|---|---|
| NOME COMPLETO DO CONVIDADO/ NOME POLÍTICO | NOME | A lista não trava o tamanho; a ferramenta confere os 50 |
| ÓRGÃO | — | Lido e ignorado; não entra em nenhuma saída |
| CARGO DO CONVIDADO | CARGO | Pode vir vazio (convidado sem cargo) |
| CEP | CEP | 8 dígitos |
| LOGRADOURO | LOGRADOURO | 50 |
| NÚMERO | NUMERO | 6 |
| COMPLEMENTO | COMPLEMENTO | 30 |
| BAIRRO | BAIRRO | 30 |
| CIDADE | CIDADE | 30 |
| UF | UF | 2, da lista de 27 |
| TRATAMENTO (acrescentada pelo GT) | TRATAMENTO | Obrigatória em toda linha |
| ENDERECAMENTO (acrescentada pelo GT) | ENDERECAMENTO | Obrigatória em toda linha |

FOTO e SITE_OFICIAL saem em branco, como em 31/10.

Linha sem nome é ignorada (é o fim da lista ou a linha de exemplo apagada). Coluna obrigatória ausente no cabeçalho é erro claro (`ColunaFaltanteError`, nome da coluna na mensagem), sem tentar adivinhar. TRATAMENTO ou ENDERECAMENTO vazio numa linha é REVISAR (a linha fica fora do arquivo até ser preenchida, porque o modelo exige os dois).

### 4.2 A base do Contatos

Comando: a planilha `BASE GRUPOS POSSE - <data>.xlsx` mais recente pela data no nome, em `Bases de comparação -PLANILHAS CONTATOS/`, lida por `lerPlanilha` (`lib/planilha.ts`), e a `BASE ENDERECO - <data>.xlsx` mais recente, lida por `lib/planilha-enderecos.ts`, **só** para o endereço de quem já existe (§6.2), nunca para dizer quem existe (§6.1). Tela: a base do retrato (`retrato.grupos[].contatos[].contato` e `baseEnderecos`). Nos dois casos a base é só leitura.

### 4.3 Listas de referência

Comando: `GT Posse/Eleitos 2026/` (as planilhas de eleitos e a dos deputados em exercício, gerada ou `deputado.xls`, pelo leitor `lerPlanilhaEleicao` de `lib/planilha-eleitos.ts`, que reconhece pelas colunas). Tela: `retrato.eleicao`. Ausência das listas não impede a rodada: a coluna "Referência" sai vazia e o Resumo avisa.

## 5. Curadoria dos campos

Toda alteração feita pela ferramenta fica registrada na coluna "Regras aplicadas" da Simulacao, e o valor recebido nunca se perde (coluna RECEBIDO). Três marcas, herdadas da adequação de 06/10: **alterado** (a ferramenta mudou com segurança, amarelo), **VALIDAR** (mudou por inferência, azul), **REVISAR** (não resolveu sozinha, laranja).

### 5.1 Limites dos Correios (leiaute PPN)

Nome 50, Logradouro 50, Número 6, Complemento 30, Bairro 30, Cidade 30, UF 2, CEP 8. Constantes num só lugar (`lib/convidados/limites.ts`), com `LIMITE_NUMERO` importado de `lib/endereco.ts` para não divergir do Fiscal.

### 5.2 Logradouro e Complemento acima do limite

Porte das regras de `_script/correios_regras.py` e `rodada2_posse.py`, na ordem e só até caber:

- Expressões compostas do DF primeiro (Setor de Administração Federal Sul = SAFS, Setor de Autarquias Sul = SAS, Setor de Embaixadas Sul = SES, Setor Hoteleiro Sul = SHS, Setor Comercial Norte/Sul = SCN/SCS, Setor Bancário Norte/Sul = SBN/SBS).
- Palavras: Quadra = Qd, Bloco = Bl, Conjunto = Cj, Lote = Lt, Edifício = Ed, Avenida = Av, Alameda = Al, Rodovia = Rod, Travessa = Tv, Estrada = Estr, Condomínio = Cond, Residencial = Res, Gabinete = Gab, Pavimento = Pav, Parque = Pq; Senado Federal = Senado; por último Praça = Pç. Sem ponto (padrão da rodada 2).
- Nível 2, só quando o nível 1 não basta para o Complemento: Sala = Sl, andar = And, Pavimento = Pav, Térreo = Ter, sem "de/do/da".
- Pedaço de andar (1º Pav, 6º andar) só fica no Complemento, nunca no Logradouro.
- O que ainda não couber depois de tudo vai para a coluna "Trecho que não coube" e a linha é REVISAR. A ferramenta nunca descarta trecho em silêncio.

### 5.3 Número

- Endereço "do DF" para estas regras: UF = DF, ou UF vazia com Cidade = Brasília/BSB (a UF vazia continua REVISAR).
- Vazio em endereço do DF: `S/N`. Se o Logradouro traz Lote, Casa ou Chácara ("Quadra 5 Conjunto B Lote 12"), o trecho sai do Logradouro e vai ao Complemento abreviado (`Lt 12`), pela mesma regra A abaixo; o Logradouro fica com o resto. Vazio fora do DF: `S/N` só quando o logradouro já traz "S/N" ou "sem número"; senão REVISAR ("número não informado").
- Acima de 6 com Lote, Casa, Chácara ou Bloco (**regra A dos Correios**, orientação do GT): Número vira `S/N` e o trecho vai ao Complemento abreviado (Lt, Cs, Ch, Bl), respeitando o limite de 30 (senão, REVISAR). Esta regra é a da memória do projeto e **difere** do que `lib/ajuste-numero.ts` faz hoje em `/prodasen` (abrevia dentro do Número); `/prodasen` não é alterado por esta spec.
- Acima de 6 sem marca conhecida: REVISAR.

### 5.4 CEP

- Só dígitos, 8. Pontos e traços são removidos (alterado).
- 7 dígitos com UF = SP: zero à esquerda, VALIDAR. Nas demais UFs: REVISAR.
- Letras, tamanho diferente de 8 depois da limpeza, ou faixa incompatível com a UF (tabela `FAIXAS_CEP` do script, portada): REVISAR, valor como veio. A faixa só gera aviso; a ferramenta não troca a UF nem o CEP.

### 5.5 Bairro, Cidade, UF

- Acima do limite: abreviações do script (`DE_PARA_BAIRRO`, "Setor de Adm. Federal Sul"); se não couber, REVISAR.
- Bairro do DF canônico ("Zona Cívico-Administrativa") como no script.
- UF fora das 27: REVISAR. Cidade vazia: REVISAR.

### 5.6 Nome

- Espaços dobrados e nas pontas são limpos (alterado). Caixa alta integral vira forma com iniciais maiúsculas e conectivos minúsculos (de, da, do, das, dos, e), marcado alterado; o GT confere.
- Título no início do nome é removido (alterado): só a lista própria de `lib/convidados/nome.ts` (Dr., Dra., Exmo., Exma., Sr., Sra., SE Sr., SE Sra., S.E.). **Não** se usa `removerTratamentos` de `lib/normalize.ts` aqui: ela tira também cargos e patentes ("Senador", "Ministro", "General de Exército"), e a patente e o prefixo "Ministro(a)"/"Presidente" fazem parte do nome pelas regras do GT (spec 2026-10-30). Patente fica no nome; se o nome passar de 50, `ABREV_PATENTES` do script entra na sugestão (último item desta seção).
- Acima de 50: **REVISAR, com sugestão** (primeiro a patente abreviada por `ABREV_PATENTES`, se houver; depois a forma sem os nomes do meio, mantendo o primeiro e os dois últimos; sempre com a contagem de caracteres). A ferramenta **nunca corta nome sozinha**; o valor gravado é o recebido.

### 5.7 Cargo

- Livre, como veio, só limpeza de espaços. Vazio é permitido (convidado sem cargo). Não há limite do Correios para o cargo; o Contatos aceita o texto.

### 5.8 Tratamento e Endereçamento

- Obrigatórios em toda linha (§4.1).
- Quando o cargo tem regra na tabela (`resolverRegra` de `lib/tratamento.ts`, com gênero por `contatoEhFeminino` a partir do tratamento, do endereçamento e do cargo recebidos), os dois valores são conferidos exatamente como o Fiscal faz (`comparacoesProtocolo`: tratamento pela `formaNominal` da primeira linha do endereçamento da tabela, endereçamento pela primeira linha). Divergência é REVISAR, com a forma da tabela **no gênero da pessoa** como sugestão (ex.: "Senhora" e "A Sua Excelência a Senhora"); o valor gravado é o recebido. A tabela v02 é a fonte da verdade: para Senador e Deputado Federal ela diz "Senhor(a)" e "A Sua Excelência o(a) Senhor(a)", então "Excelentíssimo Senhor" num parlamentar sai REVISAR, como já sai no painel do Fiscal. Cargo sem regra (`sem_regra`) ou vazio: nada a conferir, sem aviso.
- Exceção local, passada no parâmetro `excecoes` de `resolverRegra` sem tocar `data/cargos-tratamento.ts`: "Deputado Federal" e "Deputada Federal" casam "Senador / Deputado Federal (sem cargo)" (hoje empatam entre as duas variantes e caem em `sem_regra`; as duas têm as mesmas formas de tratamento e endereçamento, então a escolha é segura). Sem isso o cargo mais comum das listas não seria conferido.
- Incoerência de gênero entre os três campos (tratamento masculino com cargo feminino) é apontada mesmo sem regra na tabela, reaproveitando `comparacoesCoerencia`.

## 6. Duplicidade e referências

### 6.1 Contra a base do Contatos

- Chave: `normalizarNome` (sem acento, sem tratamento, minúsculas), a mesma do Fiscal.
- Universo: **só a `BASE GRUPOS POSSE`** (decisão do Clovis, 08/11): são os grupos que de fato serão convidados; quem está no Contatos só num grupo fora da Posse não conta como duplicidade e entra no arquivo normalmente. A `BASE ENDERECO` (base inteira) **não** entra na duplicidade: ela serve só como referência de endereço de quem já existe (§6.2), porque é o relatório de endereços de que o GT dispõe.
- Nome igual em um ou mais contatos da base: **"Já no Contatos"**, com os Ids e os grupos. Se um dos grupos é o escolhido: situação "Já no Contatos: no grupo escolhido" (verde, "era o esperado"). Senão: "Já no Contatos: incluir no grupo" (atenção). Nos dois casos a linha **não entra no arquivo de importação**.
- Nome parcial (todos os tokens de um lado contidos no outro, na ordem, com 2 ou mais tokens significativos de cada lado): **"Conferir duplicidade"**, com o candidato (Id e grupo). A linha **entra** no arquivo (é tratada como nova), porque a ferramenta não decide identidade; o aviso vai à Revisoes.
- Homônimos (dois contatos da base com o mesmo nome normalizado em grupos diferentes) saem todos na coluna, separados por " · ".
- Comparação de grupo por `grupoEquivalente` + `normalizarTexto` (`lib/decisoes.ts`), para "Deputado Federal - Posse Presidencial 2027" casar "Deputados Federais".

### 6.2 Endereço de quem já está no Contatos

Para cada "Já no Contatos", a ferramenta reúne **todos os endereços de todos os Ids** da pessoa na base de endereços (`lib/planilha-enderecos.ts`; a mesma pessoa tem um Id por grupo) e compara cada um, campo a campo, com o recebido depois da curadoria (comparação por `normalizarTexto`, CEP só dígitos):

- Nenhum endereço cadastrado em nenhum Id: **"Endereço novo para contato já cadastrado"**, tipo próprio na Revisoes, sem cor de alerta (é a aproveitar, não divergência).
- O recebido é igual a algum dos cadastrados: nada.
- Diferente de todos: **"Endereço diferente do cadastrado"**, REVISAR, **uma linha por pessoa** na Revisoes, com o recebido e os cadastrados (o prioritário primeiro, quando houver; os demais separados por " · ").

### 6.3 Repetida na própria lista

Mesmo `normalizarNome` duas vezes na lista: a primeira ocorrência segue o fluxo normal; as demais saem "Repetida na própria lista", fora do arquivo, apontando a linha da primeira. Se os endereços diferem, a Revisoes mostra os dois.

### 6.4 Referência Câmara e TSE

Só anotação na coluna "Referência (Câmara / TSE)": "Consta na lista da Câmara (deputado em exercício)", "Eleito(a) em 2026: <cargo> por <UF> (TSE)". Casamento por `normalizarNome` contra nome parlamentar, nome civil e nome de urna; nunca muda a situação da linha.

## 7. Saída

Pasta da rodada: `GT Posse/Contatos/Tratamento - Lista de Convidados/<DDMMMAAAA>/` (ex.: `08NOV2026`), criada se não existir; segunda rodada no mesmo dia usa `08NOV2026-2`. Nada é sobrescrito.

### 7.1 `Importacao PRODASEN - <grupo> - <DDMMMAAAA>.xlsx`

Cópia do `Modelo_Importacao_Contatos_PRODASEN.xlsx` (lido da pasta `Tratamento - Lista de Convidados/`; na implementação o arquivo é reconstruído a partir do cabeçalho do modelo real, não copiado, ver §14 (a)), aba "Contatos", cabeçalho intacto, **sem coluna extra**, preenchida a partir da linha 2 com as linhas de situação "Novo: importar" (inclusive as REVISAR e VALIDAR, com o valor gravado), FOTO e SITE_OFICIAL vazios. O grupo entra só no nome do arquivo, cortado em 40 caracteres e sem acento.

### 7.2 `Conferencia - Lista de Convidados - <DDMMMAAAA>.xlsx`

Cinco abas, no formato do exemplo aprovado:

- **Resumo**: lista recebida (nome do arquivo e intervalo de linhas), grupo escolhido, base do Contatos e de endereços usadas (nome do arquivo), listas de referência encontradas, data e hora da rodada, comando ou tela; contagens: linhas na lista, "Novo: importar" (e dentre elas: com campo alterado, com VALIDAR, com REVISAR), "Já no Contatos" (no grupo escolhido / em outro grupo), "Repetida na própria lista", "Endereço novo para contato já cadastrado"; e o bloco "Como ler" com a legenda das cores.
- **Simulacao**: uma linha por linha da lista. Colunas: Linha na lista, Situação, e para cada um dos 11 campos do modelo duas colunas, `<CAMPO> RECEBIDO` e `<CAMPO> GRAVADO`; depois Campos alterados, Regras aplicadas, Revisão / validação, Trecho que não coube, Já no Contatos (Id · grupo), Referência (Câmara / TSE). Cores: amarelo no GRAVADO alterado; azul no VALIDAR; laranja na revisão REVISAR ou ATENÇÃO; verde no "no grupo escolhido"; linha inteira cinza quando não entra no arquivo. Painel congelado nas duas primeiras colunas, filtro automático.
- **Modelo PRODASEN**: as mesmas 13 colunas e as mesmas linhas do arquivo de importação, para conferir sem abrir o outro arquivo.
- **Revisoes**: só o que pede ação humana, **um achado por linha**: Linha na lista, Nome, Tipo (Validar; Revisar; Já no Contatos: outro grupo; Já no Contatos: grupo escolhido; Endereço novo para contato já cadastrado; Endereço diferente do cadastrado; Repetida na lista; Conferir duplicidade), Campo, Valor recebido, Sugestão da ferramenta, Motivo, Decisão (em branco, para o GT preencher). Cor por tipo como na Simulacao.
- **Regras**: as regras desta spec em linguagem do GT, na ordem em que são aplicadas, geradas do mesmo código que as aplica (uma lista de `{ titulo, texto }` exportada pelo módulo), para a aba nunca descrever regra que o código não tem.

Fonte Arial 10, cabeçalho azul escuro com texto branco, como nas planilhas de outubro. A `xlsx` 0.18.5 instalada **não grava** preenchimento nem fonte (medido em 08/11 pelo revisor), e as cores fazem parte do formato aprovado: a gravação dos dois arquivos usa **`exceljs`**, dependência nova registrada por esta spec, restrita a `lib/convidados/saida.ts`. O `exceljs` também preserva, ao copiar o modelo do PRODASEN, o cabeçalho, o formato de texto e a validação de dados da coluna UF, que a `xlsx` perde (na implementação o `exceljs` não lê o modelo real e o arquivo é reconstruído reproduzindo esses itens, ver §14 (a)). A leitura das planilhas continua pela `xlsx`, como no resto do projeto.

## 8. Arquitetura

### 8.1 Módulo isolado

`lib/convidados/` no repositório do Fiscal, funções puras, sem JSX, sem `window`, sem acesso a disco (a leitura e a gravação ficam nas portas):

- `lista.ts`: lê a lista Padrão de um `ArrayBuffer` e devolve `LinhaLista[]` (ou lança `ColunaFaltanteError`).
- `limites.ts`, `abreviacoes.ts`, `cep.ts`, `numero.ts`, `nome.ts`: regras de curadoria por campo, cada uma `(valorRecebido, contexto) → { valor, regras[], revisao? }`.
- `protocolo.ts`: conferência de tratamento e endereçamento pela tabela (chama `lib/tratamento.ts`).
- `duplicidade.ts`: casamento contra a base do Contatos, endereço de quem já existe, repetidas, referência Câmara/TSE.
- `tratar.ts`: orquestra, `tratarLista({ linhas, grupo, base, enderecos, eleicao? }) → Rodada` (todas as linhas com situação, recebido, gravado, regras, revisões, duplicidade e referência).
- `saida.ts`: `gerarImportacao(rodada, modeloBuffer)` e `gerarConferencia(rodada, meta)`, devolvendo `ArrayBuffer`.
- `regras-texto.ts`: a lista `{ titulo, texto }` da aba Regras.

Reaproveita só para leitura: `lib/normalize.ts`, `lib/planilha.ts`, `lib/planilha-enderecos.ts`, `lib/planilha-eleitos.ts`, `lib/tratamento.ts` (`resolverRegra`, `expandirFormas`, `contatoEhFeminino`, `comparacoesCoerencia`), `LIMITE_NUMERO` de `lib/endereco.ts`, `grupoEquivalente` de `lib/decisoes.ts`, `data/grupos-posse.ts`, `data/tratamentos.ts`. **Nenhum arquivo existente de `lib/`, `data/`, `app/` ou `components/` é alterado**, com uma exceção permitida: exportar uma função que já existe e ainda não é exportada, sem mudar seu corpo.

### 8.2 Portas

- **Comando** (etapa 1): `npm run convidados -- "<caminho da lista>" --grupo "<rótulo do grupo>"`, script em `scripts/convidados.ts` rodado por `tsx` (dependência de desenvolvimento nova, registrada aqui) ou, se o construtor preferir não adicionar dependência, `scripts/convidados.mjs` compilado de `lib/` pelo `tsc` num passo do próprio script. Opções: `--base <xlsx>`, `--enderecos <xlsx>`, `--eleitos <pasta>`, `--saida <pasta>` para fugir dos padrões do §4. Sai com código 1 e a mensagem da coluna faltante quando a lista não é reconhecida. Imprime só contagens, nomes de arquivo e o caminho da saída; **nunca um nome de convidado**.
- **Tela** (etapa 2): `/convidados`, só local (`modoDoApp() === "web"` responde 404, como `/nova-varredura` e `/prodasen`). Passo 1: escolher a lista (arrastar e soltar, como a Nova varredura); passo 2: escolher o grupo (lista dos 28 de `data/grupos-posse.ts`, com `rotuloDaOpcaoDeGrupo`, mais "Outro" com texto livre); passo 3: botão "Tratar", que chama `POST /api/convidados` (só local, 404 em web, mesma proteção de origem de `/api/publicar`) com a lista já lida no navegador como JSON e devolve os dois arquivos para download, mais o Resumo na tela. A base e as referências vêm do retrato. Nada é gravado em `.fiscal/`.

### 8.3 Ordem (decisão minha)

Etapa 1 primeiro, inteira: módulo, testes, comando, e uma ou duas listas reais tratadas por ele. Etapa 2 só depois disso, em plano próprio, com as regras já assentadas. Motivo: as primeiras listas vão ajustar regras; ajustar função pura com teste é barato, ajustar tela sobre regra que muda é retrabalho, e a tela é o único ponto onde se mexe no Fiscal.

### 8.4 Teste de isolamento

Critério de aceite da arquitetura: apagar `lib/convidados/`, `scripts/convidados.*`, `app/convidados/`, `app/api/convidados/` e `tests/convidados-*.test.ts` deixa o Fiscal igual (build, typecheck e a suíte atual verdes, sem outro arquivo tocado). A suíte atual (72 arquivos, 1968 testes em 06/11) passa sem nenhuma alteração.

## 9. Metas, não-metas e anti-metas

**Metas:** nenhum campo acima do limite dos Correios no arquivo sem aviso; ninguém já cadastrado no arquivo; toda alteração visível com antes e depois e a regra; o GT consegue decidir pela aba Revisoes sem abrir a lista original.

**Não-metas (agora):** órgão; grupo dentro do arquivo; escrever no Contatos ou no Posse; conferência de CEP nos Correios (Fase 2 da Camada D, bloqueada); download de planilha por grupo no Fiscal (próxima conversa); lista fora do modelo Padrão; substituir `/prodasen`.

**Anti-metas:** a ferramenta decidir identidade de pessoa (nome parcial nunca vira "já cadastrado"); cortar nome; descartar trecho de endereço em silêncio; qualquer efeito na varredura, no retrato, no semáforo ou nas decisões do GT; nome de convidado em log, console ou IA.

## 10. Decisões minhas (o Clovis pode derrubar)

1. Linha REVISAR **entra** no arquivo com o valor como veio (nome acima de 50, CEP com letras, UF inválida); só TRATAMENTO/ENDERECAMENTO vazios e as repetidas/já cadastradas ficam fora. Alternativa: tirar toda REVISAR do arquivo.
2. Nome em caixa alta integral é convertido (§5.6). Alternativa: só avisar.
3. "Conferir duplicidade" por nome parcial trata a linha como nova e avisa.
4. Pasta por rodada com sufixo `-2` no mesmo dia; nada sobrescrito.
5. Grupo no nome do arquivo de importação, como em 31/10.
6. Faixa de CEP incompatível com a UF só avisa.
7. `exceljs` para gravar os dois arquivos, só em `saida.ts` (§7.2).
8. `tsx` como executor do comando (ou compilação pelo `tsc`), à escolha do construtor, sem adicionar nada ao bundle do Next.
9. ~~Pergunta aberta~~ **Respondida pelo Clovis em 08/11 (§6.1):** o universo de "Já no Contatos" é só a `BASE GRUPOS POSSE`; a `BASE ENDERECO` é só referência de endereço. Minha proposta de combinar as duas foi derrubada.
10. Título do nome por lista própria (§5.6), patente fica; Lote/Casa/Chácara do Logradouro vai ao Complemento quando o Número está vazio no DF (§5.3); endereço de quem já existe comparado com todos os Ids, uma linha por pessoa (§6.2); exceção local de "Deputado Federal" na tabela (§5.8).

## 11. O que fica para o construtor

- Nomes dos tipos e das funções internas; divisão exata dos arquivos dentro de `lib/convidados/`.
- Tabela de abreviações: portar as do script Python como estão, inclusive `DE_PARA_BAIRRO`; `ABREV_PATENTES` só entra na sugestão de nome acima de 50 (§5.6).
- Forma da sugestão de nome curto (§5.6), desde que nunca grave o nome cortado.
- Layout da tela (etapa 2) seguindo `/nova-varredura` e `/prodasen`.
- Fixtures: listas fictícias em `tests/fixtures/convidados/` (sem nome real), cobrindo os 11 casos do exemplo aprovado mais colunas faltantes e lista vazia.

## 12. Critérios de aceite

1. Rodar o comando sobre o exemplo `_exemplo` reconstruído como lista Padrão reproduz as situações, cores e contagens do exemplo aprovado em 08/11.
2. Lista sem a coluna ENDERECAMENTO: código 1 e mensagem com o nome da coluna; nenhum arquivo gravado.
3. Convidado já na base em outro grupo: fora do arquivo, "Já no Contatos: incluir no grupo", Id e grupo na Simulacao e na Revisoes.
4. Convidado já na base no grupo escolhido: fora do arquivo, verde, "era o esperado".
5. Eleito do TSE já na base sem endereço, com endereço na lista: "Endereço novo para contato já cadastrado", sem cor de alerta.
6. Logradouro de 71 caracteres do DF sai abreviado em até 50 pela ordem do §5.2, amarelo, com a regra escrita.
7. "Lote 12 Casa 3" no Número: Número `S/N`, Complemento `Lt 12 Cs 3`.
8. CEP `1310100` com UF SP: `01310100`, azul, VALIDAR. O mesmo CEP com UF RJ: REVISAR, valor mantido.
9. "Senadora" com "Excelentíssimo Senhor" e "A Sua Excelência o Senhor": REVISAR nas duas colunas, sugestões "Senhora" e "A Sua Excelência a Senhora" (tabela v02 no gênero da pessoa), valor mantido. "Deputado Federal" com "Senhor" e "A Sua Excelência o Senhor": nada a revisar.
10. Nome de 59 caracteres: REVISAR com sugestão e contagem; o arquivo leva os 59.
11. O arquivo de importação abre no Excel com o cabeçalho idêntico ao do modelo e nenhuma coluna a mais.
12. Nenhum nome de convidado em `console.*`, no stdout do comando além do caminho dos arquivos, nem em teste.
13. Suíte atual intacta; teste de isolamento do §8.4.

## 13. Testes

`tests/convidados-lista.test.ts` (leitura e colunas), `tests/convidados-campos.test.ts` (cada regra do §5, AAA, nomes em português), `tests/convidados-duplicidade.test.ts` (§6), `tests/convidados-saida.test.ts` (estrutura das abas e do arquivo de importação, lidos de volta pela `xlsx`), `tests/convidados-tratar.test.ts` (os 11 casos do exemplo de ponta a ponta). Sem internet, sem disco fora de fixtures, sem nome real. Cobertura mínima 80% no módulo.

## 14. Adendo de 08/11 (implementação)

O que a etapa 1 implementou de modo diferente do texto acima, ou decidiu onde o texto deixava em aberto. Quando este adendo e as seções anteriores discordam, vale o adendo.

(a) **O arquivo de importação não é cópia do modelo.** O `exceljs` 4.4 não lê o `Modelo_Importacao_Contatos_PRODASEN.xlsx` real: ele foi gravado pelo OpenXML SDK com o prefixo de namespace `x:`, que o `exceljs` não reconhece. `gerarImportacao` (`lib/convidados/saida.ts`) valida o cabeçalho do modelo real com a `xlsx` (que lê o arquivo) e reconstrói o arquivo com o `exceljs`, reproduzindo o que o modelo tem: aba "Contatos", cabeçalho em negrito branco sobre `0F6CBD`, as larguras das colunas, o painel congelado na primeira linha, 500 linhas em formato texto e a validação de lista de UF em K2:K500. Risco: se o importador do Contatos exigir algo do arquivo além disso, a falha aparece lá, não aqui. Recomendação: a primeira importação real com um lote pequeno.

(b) **Abreviação só até caber (§5.2).** A linha 10 do exemplo aprovado mostrava "SAS Qd 3 Bl C Ed Sede da Associação" no Logradouro e "5º And Sl 512" no Complemento. Pela regra da própria spec (cada passo só enquanto o valor passa do limite), o Logradouro sai "SAS Quadra 3 Bloco C Edifício Sede da Associação" (o primeiro passo já basta para caber em 50) e o Complemento, que já cabia em 30, não muda. O arquivo real difere do exemplo nesse ponto, e a regra prevalece.

(c) **Bairro acima de 30 (§5.5)** é abreviado pelo de-para dos Correios e pelos mesmos passos do Logradouro e, se não couber, fica REVISAR com o valor abreviado; nunca é cortado.

(d) **Gênero antes do padrão da tabela (§5.8).** O marcador de gênero do padrão da tabela ("Senhor(a)", "o(a)") é resolvido no gênero da pessoa antes de expandir as formas aceitas, para que o gênero oposto divirja, como pede a decisão 4 do Clovis.

(e) **Endereço de quem já existe (§6.2)** só é comparado quando a lista trouxe algum campo de endereço; linha sem endereço não gera "Endereço novo" nem "Endereço diferente".

(f) **Correções da revisão final da branch:**
- Lote, Casa e Chácara do Logradouro (§5.3) só vão ao Complemento quando seguidos de identificador com dígito ou de uma letra maiúscula isolada ("Lote 12", "Casa 3", "Casa B", "Lt 5/6"); seguidos de nome ("Casa Civil", "Casa de Apoio", "Chácara Santa Luzia") ficam no Logradouro. Todas as ocorrências saem ("Quadra 5 Lote 12 Casa 3" dá Logradouro "Quadra 5" e Complemento "Lt 12 Cs 3"). A mesma exigência vale para a marca no início do Número acima de 6 (regra A).
- A revisão "Complemento acima de 30 depois da regra A" é descartada quando o encaixe seguinte faz o Complemento caber sem trecho de fora.
- O nível 2 do Complemento (§5.2) ignora caixa: "SALA" e "ANDAR" também são abreviados. A sigla sai toda em maiúscula quando a palavra está toda em maiúscula ("SL"), com a inicial maiúscula quando só a inicial está ("Sl"), e no nível 2 a palavra minúscula mantém a sigla como está ("5º andar" dá "5º And").
- Títulos seguidos no início do nome (§5.6) saem todos ("Exma. Sra. Maria" dá "Maria"), com a regra registrando os removidos.
- Tratamento ou Endereçamento vazio fica só com o achado de campo obrigatório, sem o achado da tabela no mesmo campo.
- Na comparação do endereço de quem já existe (§6.2), Número vazio e "S/N" são o mesmo.
- O comando ignora, na pasta de eleitos, o arquivo de trava do Excel (`~$...`) e qualquer arquivo que a leitura de planilha não abra (linha "Referência ignorada: <arquivo> (<motivo>)"), diz qual base não foi reconhecida e avisa quando o grupo não está entre os 28 da Posse nem na base.

## 15. Adendo de 09/11 (orientações do Clovis depois do piloto)

Decisões do Clovis em 09/11, depois de rodar o comando sobre a lista piloto dos deputados eleitos e de comparar com a planilha que ele montou à mão no modelo do PRODASEN para os deputados em exercício. Quando este adendo e as seções anteriores discordam, vale o adendo.

### 15.1 "Dr." e "Dra." só saem do nome no STM

A regra do GT de retirar "Dr." e "Dra." vale **só para o grupo "Ministros do STM"**. Em qualquer outro grupo o nome vai como está na lista ou no site, com o "Dr." quando houver (10 deputados em exercício e 9 eleitos o trazem no nome parlamentar). Exmo., Exma., Sr., Sra., SE Sr. e SE Sra. continuam saindo em todo grupo: são tratamento, nunca nome. A regra "Título no nome" da aba Regras passa a dizer isso. A curadoria do nome recebe o grupo escolhido ao rodar; o grupo casa por `mesmoGrupo` (rótulo normalizado).

### 15.2 A planilha do site da Câmara é entrada direta para "Deputados Federais"

Para os deputados em exercício a lista não vem de ponto focal: vem do próprio site da Câmara (`deputado.xls`, o mesmo arquivo que a Nova varredura aceita no passo 3). O comando passa a aceitá-la como lista, reconhecida **pelas colunas** "Nome Parlamentar", "Titular/Suplente/Efetivado" e "Nome Civil" (as mesmas marcas de `lib/planilha-eleitos.ts`), em qualquer aba, e monta o arquivo do PRODASEN sem passar pelo modelo Padrão. O mapeamento é o que o Clovis fez à mão em 09/11 (513 linhas, conferido coluna a coluna), com a regra A no Número:

| Campo do PRODASEN | Origem na planilha da Câmara |
|---|---|
| NOME | "Nome Parlamentar", como está no site (caixa mista, "Dr." incluído) |
| TRATAMENTO | "Senhor" ou "Senhora", pelo gênero da coluna "Tratamento" da Câmara ("Exmo. Senhor Deputado" / "Exma. Senhora Deputada") |
| ENDERECAMENTO | "A Sua Excelência o Senhor" / "A Sua Excelência a Senhora", pelo mesmo gênero |
| CARGO | "Deputado Federal" / "Deputada Federal", pelo mesmo gênero |
| CEP | o CEP da coluna "Endereço (complemento)" ("Brasília - DF - CEP 70160-900"), só dígitos; sem CEP legível, vazio, e a regra do CEP marca REVISAR |
| LOGRADOURO | "Praça dos Três Poderes" |
| NUMERO | `S/N` (regra A dos Correios: "Anexo 4" tem 7 caracteres e o limite é 6) |
| COMPLEMENTO | "Anexo <Anexo>, Gabinete <Gabinete>" ("Anexo 4, Gabinete 414"); Anexo "0" segue a regra geral ("Anexo 0, Gabinete 20"), sem caso especial |
| BAIRRO, CIDADE, UF | "Zona Cívico-Administrativa", "Brasília", "DF" |

Entram **todos** os deputados em exercício: titulares, efetivados e suplentes em exercício (487 + 19 + 7 em 09/11). Gênero que a coluna "Tratamento" não decide deixa TRATAMENTO e ENDERECAMENTO vazios e CARGO "Deputado Federal": a linha cai em "Fora do arquivo: Tratamento ou Endereçamento vazio", como qualquer lista. A linha na Simulacao e na Revisoes é a linha da planilha da Câmara (cabeçalho na 1, dados da 2).

O resto do fluxo não muda: a curadoria dos campos (§5) roda sobre os valores montados, a duplicidade é só contra a `BASE GRUPOS POSSE` (§6.1), a saída são os mesmos dois arquivos (§7). Duas diferenças: a referência "Consta na lista da Câmara" não é calculada quando a própria lista é a da Câmara (a referência do TSE continua: diz quem foi reeleito ou eleito para outro cargo em 2026); e o Resumo diz "planilha do site da Câmara (deputados em exercício), linhas 2 a N" no lugar de "aba 'Lista de Convidados'". A aba Regras ganha a regra "Lista da Câmara (deputados em exercício)" com o mapeamento acima. Nada do que a Câmara publica além dessas colunas (telefone, e-mail, aniversário, fax) vai para as saídas.

Comando: `npm run convidados -- "<deputado.xls>" --grupo "Deputados Federais"`. O grupo continua sendo o escolhido ao rodar; a ferramenta não o força.

### 15.3 O leitor do modelo Padrão prefere a aba "Lista de Convidados"

Defeito achado em 09/11: o modelo Padrão real traz a aba "Orientações de preenchimento" **antes** da aba "Lista de Convidados", com uma tabela de exemplo de mesmo cabeçalho, e o leitor ficava na primeira aba com o cabeçalho (falhava com "Colunas obrigatórias ausentes: TRATAMENTO, ENDERECAMENTO", ou, com as colunas nas duas abas, leria os dois exemplos fictícios no lugar da lista). Regra nova: a aba cujo nome normalizado é "lista de convidados" é lida primeiro; só na falta dela vale a primeira aba com o cabeçalho, e uma aba cujo nome começa com "orientac" nunca é lida. O Resumo passa a dizer o nome da aba lida.

### 15.4 Critérios de aceite do adendo

1. Nome "Dr. Fulano Exemplo" no grupo "Deputados Federais" sai "Dr. Fulano Exemplo", sem regra aplicada; no grupo "Ministros do STM" sai "Fulano Exemplo" com "Nome: título removido (Dr.)". "Exma. Sra. Maria Exemplo" sai "Maria Exemplo" nos dois grupos.
2. Planilha com as colunas da Câmara (fixture fictícia, 3 linhas: homem no Anexo 4, mulher no Anexo 3, Anexo 0): três linhas "Novo: importar" com NUMERO `S/N`, COMPLEMENTO "Anexo 4, Gabinete 414" / "Anexo 3, Gabinete 531" / "Anexo 0, Gabinete 20", CEP "70160900", LOGRADOURO "Praça dos Três Poderes", BAIRRO "Zona Cívico-Administrativa", CIDADE "Brasília", UF "DF", tratamento e cargo no gênero; nenhum achado de protocolo; coluna Referência sem "Consta na lista da Câmara".
3. Linha da Câmara cuja coluna "Tratamento" não decide o gênero fica fora do arquivo, "Tratamento ou Endereçamento vazio".
4. Rodar o comando sobre o `deputado.xls` real de 09/11 com `--grupo "Deputados Federais"` produz 513 linhas, todas "Novo: importar", sem REVISAR nem VALIDAR, e o arquivo de importação igual, coluna a coluna, à planilha manual do Clovis, exceto NUMERO/COMPLEMENTO (regra A) e CEP (70160900 em todas).
5. Modelo Padrão com a aba "Orientações de preenchimento" antes da "Lista de Convidados", as duas com o cabeçalho: o leitor lê a lista, não o exemplo; sem a aba "Lista de Convidados", lê a primeira aba com o cabeçalho que não seja de orientações.
6. Suíte verde, `npm run typecheck` e `npm run build` limpos; nenhum nome real em teste, log ou stdout.

## 16. Adendo de 25/11 (primeira lista oficial: a da Câmara, dois grupos e sem protocolo)

Decisões do Clovis em 25/11, ao receber a primeira lista oficial de um órgão (`Lista de Deputados convidados final.xlsx`, da Câmara dos Deputados): 720 linhas no modelo Padrão, com dois grupos no mesmo arquivo (516 deputados em exercício e 204 eleitos, separados só pela coluna CARGO), **sem** as colunas TRATAMENTO e ENDERECAMENTO, e com o endereço da Câmara escrito de um jeito diferente do fixado em §15.2 para a planilha do site. As respostas vieram a perguntas feitas uma a uma, com opções, antes de qualquer código. Quando este adendo e as seções anteriores discordam, vale o adendo.

### 16.1 Pastas oficiais e saída por grupo

As listas recebidas ficam em `../GT Posse/Contatos/Oficial/Listas oficiais enviadas/` e nunca são editadas; o trabalho é sobre cópia. A saída de cada rodada vai para `../GT Posse/Contatos/Oficial/Listas Tratadas - Contatos/<grupo>/<DDMMMAAAA[-n]>/`, uma pasta por grupo do Contatos, com o nome do grupo escrito como `grupoNoNomeDeArquivo` já escreve nos arquivos (sem acento nem caracteres proibidos). O comando não muda o padrão de `--saida`; a pasta do grupo é passada em `--saida`, e `--modelo` aponta o modelo real em `../GT Posse/Contatos/Tratamento - Lista de Convidados/`. As bases são as de data mais recente em `Oficial/` (`POSSE 2027 - CONTATOS - ATUALIZADO <data>.xlsx` e `BASE ENDERECO - CONTATOS - ATUALIZADO PRODASEN - <data>.xlsx`), passadas em `--base` e `--enderecos`. As rodadas antigas em `Tratamento - Lista de Convidados/<data>/` ficam onde estão.

### 16.2 Lista com mais de um grupo

A ferramenta continua recebendo **um grupo por rodada**. Quando a lista traz mais de um grupo e a divisão casa grupos que o Fiscal já conhece como distintos (aqui: CARGO com "eleito"/"eleita" é "Deputado Federal eleitos - Posse Presidencial 2027"; os demais são "Deputados Federais"), a lista é dividida **fora do comando**, em um arquivo por grupo, mantendo o cabeçalho e as abas do modelo Padrão, e cada arquivo roda numa rodada própria. A divisão é feita por script da skill `listas-oficiais-convidados` (`scripts/dividir-lista.cjs`), reproduzível e sem listar nomes, e registrada no relatório. Quando a divisão não casa grupos conhecidos, ou um pedaço da lista não tem grupo claro, a pergunta vai ao Clovis antes de dividir; a ferramenta nunca inventa o grupo.

### 16.3 Tratamento e endereçamento preenchidos pela ferramenta, com aval antes de gravar

Hoje o módulo só confere (§5.8). Passa a **preencher** os dois campos quando vêm vazios, mas só com a opção explícita `--preencher-protocolo`; sem ela nada muda (coluna ausente continua `ColunaFaltanteError`, campo vazio continua "Fora do arquivo"). A opção é a forma de "sempre questionar antes de gravar" (decisão do Clovis): a rodada só roda com ela depois que o Clovis viu a regra que vai ser aplicada e disse sim, e isso é passo da rotina da skill, não da ferramenta.

Com a opção:

- O leitor do modelo Padrão aceita a falta de TRATAMENTO e ENDERECAMENTO (as duas ou uma); a coluna ausente vale como vazia em toda linha. As demais colunas continuam obrigatórias.
- Em cada linha, campo **vazio** é preenchido pela regra; campo **preenchido** nunca é alterado, só conferido como hoje.
- **Grupo de eleitos** (o grupo escolhido ao rodar é um dos `GRUPOS_DE_ELEITOS` de `lib/protocolo-fixo.ts`, por `mesmoGrupo`): TRATAMENTO "Senhor" / "Senhora" e ENDERECAMENTO "Ao Senhor" / "À Senhora" (protocolo fixo dos eleitos, 19/11). O CARGO fica como veio ("Deputado Federal eleito" / "Deputada Federal eleita", como o Contatos já faz nos senadores eleitos: "Senador eleito" / "Senadora eleita").
- **Demais grupos**: regra da tabela de tratamentos v02 para o cargo (`resolverRegra` com as exceções do app e as da lista de convidados, §5.8): TRATAMENTO é a forma nominal da primeira linha do endereçamento e ENDERECAMENTO é a primeira linha, as duas no gênero da pessoa (`formaNoGenero`). Para "Deputado Federal" / "Deputada Federal": "Senhor" / "Senhora" e "A Sua Excelência o Senhor" / "a Senhora", o mesmo que §15.2 já grava para a planilha do site.
- **Gênero** pelo CARGO (`contatoEhFeminino` sobre o cargo, já que tratamento e endereçamento estão vazios): "Deputada Federal eleita" é feminino, "Deputado Federal eleito" masculino. Cargo que não decide o gênero deixa os dois campos vazios; nunca "Senhor" por padrão.
- Cargo **sem regra** na tabela e fora dos grupos de eleitos deixa os dois campos vazios. Nos dois casos (sem regra, sem gênero) a linha segue como hoje, "Fora do arquivo: Tratamento ou Endereçamento vazio", e o achado REVISAR diz o motivo ("Cargo sem regra na tabela de tratamentos" ou "Cargo não decide o gênero").
- O preenchimento é campo **alterado** (RECEBIDO vazio, GRAVADO preenchido, amarelo na Simulacao), com a regra "Tratamento preenchido pela regra: eleitos (19/11)" ou "Tratamento preenchido pela regra: tabela v02 para 'Deputada Federal'", e a mesma para o endereçamento. Não é VALIDAR: o Clovis escolheu a opção sem a marca.
- O Resumo ganha a linha "Tratamento ou Endereçamento preenchidos pela ferramenta" (quantas linhas); o cabeçalho do Resumo diz se a opção estava ligada. A regra "Tratamento e Endereçamento" da aba Regras passa a descrever os dois modos.

### 16.4 Endereço como veio; o bairro da Câmara pelo CEP

O endereço entra **como o órgão mandou**: "Câmara dos Deputados, Praça dos Três Poderes", Complemento "Anexo IV - Nº andar - Gab. N" com algarismo romano, Bairro vazio. A ferramenta não reescreve para o modelo de §15.2; normaliza só o que ultrapassa os limites dos Correios (§5), como já faz.

Uma completação, decidida pelo Clovis em 25/11 "considerando ser esse, de fato, o bairro correto conforme o CEP": linha com BAIRRO vazio, CEP `70160900` (o da Câmara, Praça dos Três Poderes), UF DF e Cidade Brasília recebe BAIRRO "Zona Cívico-Administrativa", como campo alterado (amarelo), com a regra "Bairro preenchido pelo CEP 70160-900 (Praça dos Três Poderes)". Fora dessa condição exata, Bairro vazio continua REVISAR. A condição é pelo CEP, não pelo texto do logradouro: é o CEP que define o bairro.

Decisão minha (16.8): Número "s/n" em qualquer caixa é gravado "S/N", a forma que o Contatos e as rodadas dos Correios já usam, como campo alterado com a regra "Número S/N em caixa alta". A comparação de endereço com a base já tratava as duas formas como iguais.

### 16.5 Planilha de divergências com o site da Câmara (só "Deputados Federais")

Pedido do Clovis para o dia da confecção dos convites, por enquanto só para o grupo "Deputados Federais": uma planilha com a lista original e a indicação de quem permanece, quem saiu e quem entrou em relação ao `deputado.xls` do site da Câmara naquele dia. A lista da Câmara continua sendo a fonte do endereço e dos demais dados de quem casa.

**Quando é gerada.** Na rodada em que o grupo escolhido é "Deputados Federais" (por `mesmoGrupo`), a lista é do modelo Padrão (origem `padrao`; a planilha do site como lista não gera, porque seria comparar a planilha com ela mesma) e há uma planilha do site da Câmara disponível: a indicada em `--camara <deputado.xls>` (opção nova, para apontar o arquivo do dia sem mexer na pasta de referências) ou, sem a opção, a reconhecida em `--eleitos` (tipo `atuais` de `lib/planilha-eleitos.ts`, como hoje). Sem nenhuma das duas, a rodada segue sem a planilha e o Resumo diz isso. A rodada pode ser repetida no dia dos convites só para refazer esta planilha, com o `deputado.xls` recém-baixado.

**Arquivo.** `Divergencias Camara - Deputados Federais - <DDMMMAAAA>.xlsx`, na mesma pasta da rodada, com três abas:

- **Lista original**: as linhas da lista, na ordem, com "Linha na lista" e os campos do modelo (NOME a UF) nos valores **gravados**, isto é, já normalizados pela curadoria desta rodada (inclusive protocolo preenchido e bairro da Câmara). É a lista "conforme veio, mas já normalizada" que o Clovis pediu.
- **Divergencias**: as mesmas linhas e colunas, mais a coluna "Situação no site da Câmara (<arquivo>, <data>)" com "Permanece" ou "Saiu", e as colunas do site para quem casou (Nome parlamentar, Nome civil, UF, Partido, Titular/Suplente/Efetivado). Depois das linhas da lista, uma linha para cada deputado do site que não casou ninguém, "Entrou", com NOME = nome parlamentar como no site, CARGO "Deputado Federal" / "Deputada Federal" pelo sexo da planilha da Câmara, TRATAMENTO e ENDERECAMENTO no gênero (como §15.2) e o endereço montado pelo mapeamento de §15.2 (Praça dos Três Poderes, S/N, "Anexo N, Gabinete NNN", 70160900, Zona Cívico-Administrativa, Brasília, DF), que é o único endereço que o site informa. "Permanece" verde, "Saiu" laranja, "Entrou" azul, "Conferir" amarelo.
- **Resumo** (decisão minha, 16.8): lista, arquivo da Câmara e sua data (data de modificação do arquivo, porque o `deputado.xls` não traz data dentro), contagens por situação e a explicação do casamento.

**Casamento** (reaproveita a regra de `deputadosEmExercicio`, spec 2026-10-30 §4.3.2, adaptada porque a lista traz um só nome e nenhuma UF da pessoa): a linha casa o deputado quando o nome da lista, por `normalizarNome`, é igual ao nome parlamentar ou ao nome civil do site (qualquer UF); senão, quando casa o nome civil por `nomesComAbreviacao`. Linha que casa mais de um deputado, ou deputado casado por mais de uma linha, é "Conferir" (homônimo), nas duas pontas. "Permanece" é a linha que casou um deputado; "Saiu" é a linha que não casou nenhum; "Entrou" é o deputado que nenhuma linha casou. Nada disso muda a situação da linha na rodada nem o arquivo de importação: é planilha de conferência.

### 16.6 Registro do GT por linha (regra do Clovis de 19/11)

Toda planilha de contatos entregue traz, por linha, o que já está registrado sobre duplicidade e grupo do convite. A Simulacao ganha a coluna "Registro do GT (duplicidade / grupo do convite)", logo depois de "Já no Contatos (Id · grupo)", e a Revisoes ganha a mesma coluna; a planilha de divergências de 16.5 também a traz. O texto é montado por função pura a partir de `.fiscal/decisoes.json` (lido pelo comando com `--decisoes <json>`, padrão `.fiscal/decisoes.json`; arquivo ausente ou ilegível faz a coluna dizer "registro de decisões não lido" e a rodada segue):

- Pessoa com ocorrências na base: os grupos e Ids já vêm na coluna ao lado; aqui entram os casos da pessoa (`casosDaPessoa` pelo nome normalizado e pelos grupos das ocorrências mais o grupo escolhido), a decisão vigente de cada um (`vigente`: tipo em texto, grupo do convite, data, "validado" ou "a validar", observação) e as pendências de bloqueio (`quadroDeBloqueio` com os grupos atuais da pessoa na base). Em mais de um grupo sem decisão: "Em mais de um grupo · sem decisão registrada".
- Pessoa nova, sem ocorrência: "sem decisão registrada" só quando há caso com o nome dela (decisão antiga de pessoa que saiu da base); senão vazio.

O arquivo de importação (modelo do PRODASEN) não muda: a coluna é só das planilhas de conferência.

### 16.7 Critérios de aceite do adendo

1. Modelo Padrão **sem** TRATAMENTO e ENDERECAMENTO: sem `--preencher-protocolo`, `ColunaFaltanteError` com os dois nomes (como hoje); com a opção, as linhas são lidas com os dois campos vazios.
2. Com a opção, grupo "Deputado Federal eleitos - Posse Presidencial 2027": "Deputado Federal eleito" sai "Senhor" / "Ao Senhor", "Deputada Federal eleita" sai "Senhora" / "À Senhora", os dois campos em `camposAlterados`, regra "…eleitos (19/11)", CARGO inalterado. Grupo "Deputados Federais": "Deputada Federal" sai "Senhora" / "A Sua Excelência a Senhora", regra "…tabela v02 para 'Deputada Federal'". Cargo "Assessor Especial" (sem regra) fica vazio, fora do arquivo, com o motivo "Cargo sem regra na tabela de tratamentos". Linha que já traz "Excelentíssimo Senhor" não é alterada e continua REVISAR pela tabela.
3. Bairro vazio com CEP "70160-900", DF, Brasília: BAIRRO "Zona Cívico-Administrativa", alterado, com a regra do CEP; o mesmo com CEP "70165900" fica vazio e REVISAR "Bairro vazio". Número "s/n" sai "S/N", alterado.
4. Planilha de divergências (fixture fictícia: lista Padrão com 3 nomes e `deputado.xls` fictício com 3 deputados, 2 em comum, um deles pelo nome civil com abreviação): aba "Lista original" com 3 linhas nos valores gravados; aba "Divergencias" com 2 "Permanece", 1 "Saiu" e 1 linha "Entrou" com o endereço de §15.2 e o protocolo no gênero; homônimo (dois deputados com o mesmo nome parlamentar) sai "Conferir". Não é gerada quando a lista é a planilha do site, quando o grupo não é "Deputados Federais" ou quando não há planilha da Câmara, e o Resumo diz o motivo.
5. Coluna "Registro do GT": pessoa com decisão `mesma_pessoa` vigente mostra "Decisão do GT (DD/MM/AAAA, validado): mesma pessoa · convite pelo grupo X · Pendente de bloqueio no Posse" (texto das pendências por `textoDasPendencias`); pessoa em dois grupos sem caso mostra "Em mais de um grupo · sem decisão registrada"; arquivo de decisões ausente mostra "registro de decisões não lido" em toda linha com ocorrência.
6. Rodar o comando sobre a lista real dividida em dois arquivos, com `--preencher-protocolo`, as bases de 21/11 e o `deputado.xls` do dia: as contagens do Resumo fecham com a inspeção da skill (516 e 204 linhas; 518 bairros preenchidos no total das duas rodadas), nenhum REVISAR por bairro vazio ou por tratamento vazio nas linhas da Câmara, e a planilha de divergências é gerada só na rodada dos atuais.
7. Suíte verde, `npm run typecheck` e `npm run build` limpos; nenhum nome real em teste, log ou stdout; nenhum arquivo do GT no git.

### 16.8 Decisões minhas (o Clovis pode derrubar)

- Número "s/n" vira "S/N" (caixa), como alterado.
- A planilha de divergências tem a aba Resumo além das duas pedidas, e a data do `deputado.xls` é a de modificação do arquivo.
- A opção para o arquivo do site chama-se `--camara`; sem ela vale a planilha reconhecida em `--eleitos`.
- O nome da pasta por grupo em "Listas Tratadas - Contatos" é o rótulo do grupo como `grupoNoNomeDeArquivo` o escreve.
- A coluna "Registro do GT" entra também na aba Revisoes e na planilha de divergências, não só na Simulacao.
- O CARGO dos eleitos fica como a lista traz ("Deputado Federal eleito"), por analogia com os senadores eleitos já cadastrados; o Fiscal compara cargo por papel e "eleito" não contradiz "Deputado Federal".
- Coluna "Registro do GT" (16.6), três leituras da revisão de 25/11: pessoa já cadastrada em um só grupo e sem caso também recebe "sem decisão registrada" (regra do Clovis de 19/11: toda linha diz o que há registrado; só quem está em mais de um grupo ganha o prefixo "Em mais de um grupo"); pessoa nova (sem ocorrência na base) cujo caso registrado cruza o grupo escolhido mostra a decisão inteira, não só "sem decisão registrada" (é o caso do eleito que o GT já julgou contra outro grupo); arquivo de decisões ausente conta como não lido ("registro de decisões não lido"), igual ao ilegível, para um caminho errado em `--decisoes` não passar em silêncio.
- Planilha de divergências (16.5): linha "Repetida na própria lista" não entra no casamento com o site (a repetição já está apontada na rodada; a primeira linha é a que casa); a abreviação do nome civil só é tentada quando a linha não casou ninguém pelo nome exato; com mais de uma planilha de deputados em exercício em `--eleitos`, o comando avisa e exige `--camara`.

## 17. Adendo de 30/11 (duas levas: nomes sem endereço, endereço sem nomes)

Decisões do Clovis em 30/11, ao receber as novas planilhas de autoridades, em respostas a perguntas feitas uma a uma. O motivo: **nenhum endereço pessoal de autoridade fica ligado ao nome dentro do Fiscal**. Quando este adendo e as seções anteriores discordam, vale o adendo.

### 17.1 O que muda

O tratamento de uma lista passa a ser feito em **duas levas, com dois arquivos que o Fiscal nunca junta**:

1. **Primeira leva: nomes.** Planilha só com **Nome e Cargo** (sem UF, sem ID, sem endereço, telefone ou e-mail). Serve para três coisas, e só para elas:
   - **identidade:** a pessoa é quem a planilha diz que é (nos deputados: está no `deputado.xls` do dia, se atual; está entre os eleitos do TSE, se eleito; está no grupo certo pela Ata 14);
   - **caracteres:** o nome cabe no limite de 50 dos Correios;
   - **conflito de grupos:** o que já está mapeado (ocorrências na `BASE GRUPOS POSSE` com os Ids, decisão vigente do GT, grupo do convite, pendência de bloqueio no Posse, Ata 14), como §16.6.
   O Fiscal deixa de comparar a grafia do nome com o site e de propor nome nesta leva.
2. **Segunda leva: IDs.** Planilha no modelo Padrão com **todas as colunas do PRODASEN**, mas com um **ID no lugar do nome**, na coluna NOME. É dela, e só dela, que sai a `Importacao PRODASEN`, com o ID na coluna Nome. O GT troca o ID pelo nome fora do Fiscal, antes de subir ao PRODASEN. A chave entre ID e nome nunca entra no Fiscal.

A regra vale também para os deputados, cujo endereço é o funcional da Câmara (público): duas levas, como os demais (decisão do Clovis, 30/11). A exceção do endereço funcional público fica registrada na skill para outros grupos que vierem a precisar dela, mas não muda este fluxo.

O que §16 já fixou continua valendo, cada parte na leva a que pertence: protocolo pela regra com aval (`--preencher-protocolo`), endereço como veio, bairro da Câmara pelo CEP, "S/N", regra A e limites dos Correios vão para a segunda leva; registro do GT por linha e conferência com o `deputado.xls` vão para a primeira.

### 17.2 Primeira leva (`--leva nomes`)

**Entrada.** Planilha `.xlsx` com uma aba cujo cabeçalho tem uma coluna que começa por "nome" e uma que contém "cargo" (procurado nas 30 primeiras linhas, como o modelo Padrão; a aba "Lista de Convidados" primeiro, a de orientações nunca). Outras colunas são ignoradas, **exceto** as de dado pessoal de contato: se o cabeçalho tiver LOGRADOURO, NÚMERO, COMPLEMENTO, BAIRRO, CEP, TELEFONE ou E-MAIL **com algum valor preenchido**, o comando para sem ler a lista e diz: "A lista de nomes não pode trazer endereço, telefone ou e-mail (spec 2026-11-08 §17). Separe esses dados na planilha com IDs." Coluna presente e vazia em todas as linhas é aceita.

**Grupos dos deputados.** A primeira leva dos deputados recebe a lista **inteira**, com atuais e eleitos no mesmo arquivo (é o Cargo que separa, e o cruzamento entre os dois grupos é justamente o que se quer conferir). O grupo de cada linha vem do Cargo: com "eleito"/"eleita" é "Deputado Federal eleitos - Posse Presidencial 2027"; os demais, "Deputados Federais". Cargo que não é de deputado (fora de "Deputado(a) Federal", com ou sem "eleito(a)") é "Conferir: cargo fora dos grupos dos deputados". Nesta leva `--grupo` é "Deputados Federais" (ou o apelido) e cobre os dois grupos; outros grupos ganham a primeira leva quando a lista deles chegar (adendo próprio).

**Identidade** (sem UF; reaproveita as regras já usadas em §16.5 e no script `comparar-tse.ts` da skill, que passa a viver em `lib/convidados/`):

- **Atual** (cargo sem "eleito"): casa o deputado do `deputado.xls` do dia por `casaDeputado` (nome parlamentar ou civil igual, em qualquer UF; senão, nome civil por abreviação). Um deputado: "Confere: em exercício na Câmara". Nenhum: "Não está no deputado.xls de hoje". Mais de um: "Conferir: homônimo na Câmara".
- **Eleito** (cargo com "eleito"): casa o eleito do TSE pelo nome de urna ou completo, iguais por `normalizarNome`; sem isso, nome completo por `nomesComAbreviacao`. Mais de um eleito: "Conferir: mais de um eleito do TSE com este nome" (sem UF, não há desempate). Nenhum firme e algum parcial (`pontuarPessoa >= 1`): "Conferir: nome parecido no TSE". Nenhum: "Não está entre os eleitos do TSE". Um eleito de primeiro mandato: "Confere: eleito, primeiro mandato".
- **Grupo certo (Ata 14):** eleito do TSE em exercício na Câmara hoje (`deputadosEmExercicio`) é reeleito e pertence a "Deputados Federais". Linha de eleito que casou um eleito reeleito: "Divergência: na lista como eleito, mas está em exercício na Câmara". Linha de atual cujo deputado foi reeleito: "Confere: reeleito, na lista como atual".
- **Repetida:** a mesma pessoa (mesmo nome normalizado) em mais de uma linha: "Conferir: repetida na própria lista" a partir da segunda.
- **Faltando:** cada deputado do `deputado.xls` que nenhuma linha de atual casou e cada eleito do TSE de primeiro mandato que nenhuma linha de eleito casou vira uma linha na aba "Faltando", com o nome como na fonte, o cargo esperado no gênero e a fonte ("deputado.xls de DD/MM/AAAA" ou "TSE"). Eleito reeleito ausente da lista não é falta quando o deputado está na lista como atual.

**Caracteres.** Número de caracteres do nome como veio (espaços contam) e a marca "Acima de 50" quando passa. O Fiscal não corta nem propõe nome menor.

**Conflito de grupos.** Por linha, as ocorrências na base com Ids e a coluna "Registro do GT" de §16.6, com o grupo da linha (o que o Cargo decidiu) no lugar do grupo escolhido.

**Entradas.** A lista (posicional), `--leva nomes`, `--grupo`, `--base` (duplicidade), `--eleitos` (pasta com o TSE e o `deputado.xls`) e `--camara` (o `deputado.xls` do dia, como §16.5), `--decisoes` e `--saida`. `--enderecos`, `--modelo` e `--preencher-protocolo` não se aplicam e, se vierem, o comando avisa e ignora. O TSE é lido no layout reconhecido por `lib/planilha-eleitos.ts` e também no layout de 09/11 (aba "Eleitos", colunas UF, Nome de urna, Nome completo, Partido, Situação), que hoje só o script da skill lê.

**Saída.** `Conferencia de nomes - <grupo> - <DDMMMAAAA>.xlsx` na subpasta da rodada, sem arquivo de importação, com:

- **Resumo:** lista, bases e referências usadas (com data), contagens por situação, por grupo pelo Cargo, acima de 50 caracteres, em outro grupo da base, e quantos faltam por fonte.
- **Lista:** Linha na lista, Nome, Cargo, Grupo pelo cargo, Caracteres, Acima de 50, Situação (cor: verde "Confere", laranja "Não está"/"Divergência", amarelo "Conferir"), Na fonte (nome e UF na Câmara ou no TSE), Já no Contatos (Id · grupo), Registro do GT.
- **Faltando:** Nome na fonte, UF, Cargo esperado, Grupo esperado, Fonte.

No console, só contagens.

### 17.3 Segunda leva (`--leva ids`)

**Entrada.** Modelo Padrão, como hoje, com o ID na coluna "NOME COMPLETO DO CONVIDADO/ NOME POLÍTICO". Uma rodada por grupo (`--grupo`), como §16.2. Guarda contra nome: se algum valor da coluna NOME parecer nome de pessoa (valor sem nenhum dígito é tratado como nome, como "Maria Silva" ou "Maria"; os códigos reais são numéricos, 4 dígitos, conferido em 30/11), o comando para sem gravar nada e diz quantas linhas e quais números de linha, sem mostrar o valor: "A coluna Nome deve trazer IDs nesta leva (spec 2026-11-08 §17)".

**O que faz:** a curadoria de §5 e §16 em todos os campos, **menos o nome**: protocolo (conferido, ou preenchido com `--preencher-protocolo` depois do aval), limites dos Correios, regra A, "S/N", bairro da Câmara pelo CEP, CEP, cidade e UF. O ID é gravado como veio, sem curadoria de nome nem limite de 50.

**O que não faz:** não procura duplicidade (não há nome), não lê `--base` nem `--enderecos` (endereço de quem já existe), não monta "Registro do GT", não gera a planilha de divergências da Câmara. Toda linha com protocolo segue para a importação; as situações "Já no Contatos" não existem nesta leva, e o mesmo ID repetido é "Repetida na própria lista".

**Saída.** `Importacao PRODASEN - <grupo> - <data>.xlsx` (modelo do PRODASEN, ID na coluna Nome) e `Conferencia - Lista de Convidados - <data>.xlsx` com Resumo, Simulacao, Modelo PRODASEN, Revisoes e Regras, como hoje, sem as colunas de duplicidade e registro do GT; o Resumo diz "Leva: IDs (sem nomes; duplicidade conferida na leva de nomes)".

### 17.4 Sem `--leva`

O comando sem `--leva` continua como até 25/11 (nome e endereço juntos), para não quebrar as rodadas antigas, mas a skill deixa de usá-lo nas listas oficiais. Decisão minha (17.7).

### 17.5 Skill `listas-oficiais-convidados`

- Regra nova em "O que nunca muda": o Fiscal não recebe nem analisa planilha com nome junto de endereço pessoal; endereço funcional público (Câmara, Senado, tribunais, ministérios) é exceção, mas os deputados seguem as duas levas. Lista que chegar com nome e endereço juntos não é rodada: o Clovis separa antes.
- Rotina em duas levas no passo a passo, com os comandos de cada uma.
- `inspecionar-lista.cjs` acusa, sem listar valores, lista com coluna de nome e alguma coluna de endereço, telefone ou e-mail preenchida, e diz em qual das duas levas o arquivo se encaixa.
- O script `comparar-tse.ts` sai da skill: a lógica passa ao comando (17.2).

### 17.6 Critérios de aceite

1. Lista de nomes (fixture fictícia) com uma coluna CEP preenchida em uma linha: o comando para com a mensagem de 17.2 e não grava arquivo. Com a coluna CEP vazia em todas as linhas, roda.
2. Fixture de nomes com `deputado.xls` e TSE fictícios: atual que casa um deputado sai "Confere: em exercício na Câmara"; atual fora do `deputado.xls` sai "Não está no deputado.xls de hoje"; eleito de primeiro mandato sai "Confere: eleito, primeiro mandato"; eleito reeleito sai "Divergência: na lista como eleito, mas está em exercício na Câmara"; dois eleitos do TSE com o mesmo nome em UFs diferentes saem "Conferir: mais de um eleito do TSE com este nome"; nome com 51 caracteres sai "Acima de 50". A aba Faltando traz o deputado do `deputado.xls` e o eleito de primeiro mandato que nenhuma linha casou.
3. Linha de nomes com ocorrência em outro grupo da base e decisão `mesma_pessoa` vigente mostra os Ids e o texto do Registro do GT de §16.7 item 5.
4. Lista de IDs com uma linha "Maria Silva" na coluna NOME: o comando para, diz "1 linha (linha N)" e não grava. Com IDs ("D-0001"), gera a importação com o ID na coluna Nome, sem colunas de duplicidade, e com o protocolo, a regra A e o bairro da Câmara como §16.
5. Sem `--leva`, as rodadas de §16 continuam iguais (testes de §16 verdes).
6. Nenhum nome ou endereço real em teste, log ou stdout; nenhum arquivo do GT no git; suíte verde, `npm run typecheck` e `npm run build` limpos.

### 17.7 Decisões minhas (o Clovis pode derrubar)

- A opção chama-se `--leva nomes` / `--leva ids`; sem `--leva`, o comportamento de §16 fica, para não quebrar rodadas antigas.
- A primeira leva dos deputados recebe a lista inteira (atuais e eleitos juntos) e o grupo de cada linha vem do Cargo, porque o cruzamento entre os dois grupos (Ata 14, faltas) é o objetivo da leva.
- A guarda da segunda leva reconhece nome assim: valor sem nenhum dígito é tratado como nome (os códigos reais são numéricos, 4 dígitos, conferido em 30/11). Nome com título, apóstrofo, hífen ou de uma palavra só para o comando; "D-0001" e "1234" passam.
- Coluna de endereço presente mas vazia não bloqueia a primeira leva (o modelo Padrão sempre traz as colunas).
- O mesmo ID repetido na segunda leva é "Repetida na própria lista" e fica fora da importação.
- O cargo esperado na aba Faltando sai no gênero da fonte ("Deputada Federal" pelo Tratamento da Câmara; no TSE, nas duas formas quando o gênero não vier).

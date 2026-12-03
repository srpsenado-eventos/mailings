# Conferência final antes da gráfica (registro oficial por grupo)

Data: 2026-12-01. Decisões do Clovis em 01/12, em respostas a perguntas feitas uma a uma. Quando esta spec e as anteriores discordam, vale esta, só no que ela trata.

## 1. Intenção

Antes de mandar cada grupo para a gráfica, o GT faz uma **última conferência oficial**, grupo por grupo: todas as pessoas do grupo, como estão no Contatos naquele momento, são conferidas contra a fonte oficial do catálogo, e o Fiscal **guarda o registro** com a data e a hora, a fonte lida, cada pessoa e o resultado. É a prova de que o grupo foi conferido antes da impressão. Começa pelos Senadores (conferência rápida feita em 01/12: 80 de 80 em exercício, o Presidente excluído).

## 2. Decisões do Clovis (01/12)

1. O registro fica **dentro do app**: aparece no painel e vai para a web com o "Publicar na web".
2. A conferência é disparada por **comando** (`npm run conferencia-final`), rodado na máquina local, não por botão.
3. O app guarda **todas** as conferências de cada grupo (histórico); o painel mostra a mais recente e dá acesso às anteriores.
4. Conteúdo do registro (aprovado como proposto):
   - **cabeçalho:** grupo, data e hora (Brasília), fonte oficial consultada (URL do catálogo, com data e hora da leitura), planilha usada e número de contatos, quem conferiu (texto livre), observação (texto livre), contagens (conferidos, confirmados, grafia diferente, fora do cargo, não verificados, não achados, excluídos; e quem está na fonte sem contato no grupo);
   - **por pessoa, todas:** nome como no Contatos, cargo, Id, nome como na fonte (com UF quando a fonte informa) e o resultado: "Confirmado no cargo", "Grafia diferente da fonte", "Fora do cargo", "Não verificado", "Não achado na fonte" ou "Excluído da conferência" (com o motivo).
   - **painel:** linha "Conferência final: DD/MM às HH:MM · N de N confirmados" por grupo, que abre a lista e as anteriores. Na web os nomes aparecem como já aparecem no painel; telefone, e-mail e endereço nunca entram.
5. A conferência usa **a mesma leitura da varredura** (Camada 1 do grupo), não um conferidor por grupo, e vale para todos os grupos com fonte.

## 3. Entrada

- A planilha do grupo exportada do Contatos, no layout da base (`Nome`, `Cargo`, `Grupo`, `Id` quando houver…), lida por `lerPlanilha` (`lib/planilha.ts`); a pasta de trabalho é `Consultas especificas - Oficial/` na raiz do projeto (`*.xlsx` já está no `.gitignore`).
- `--grupo "<rótulo>"`: o grupo conferido, rótulo do agrupador (`data/grupos-posse.ts`) ou do catálogo. Entram na conferência só os contatos cujo campo Grupo contém o grupo (`mesmoGrupo`, segmento a segmento); os demais da planilha são ignorados e contados no cabeçalho.
- Só grupos de modo `fonte`. Grupo `lista` ou `neutro` (eleitos, Deputados Federais, convidados) recusa com a mensagem "A conferência final usa a fonte oficial do catálogo; o grupo <g> não tem fonte de página (modo <m>)." e código de saída 2.
- Grupo que não está no agrupador nem no catálogo recusa, antes de ler qualquer página, com a mensagem "O grupo <g> não é um grupo do agrupador da Posse nem do catálogo de fontes." e código de saída 2.
- Planilha sem nenhum contato do grupo para com a mensagem "Nenhum contato da planilha <arquivo> pertence ao grupo <g>." e código de saída 1, sem gravar nada.
- Opcionais: `--por "<texto>"` (quem conferiu), `--observacao "<texto>"`, `--excluir-cargo "<trecho>"` (repetível: contato cujo Cargo contém o trecho, sem caixa e sem acento, sai "Excluído da conferência" com o motivo `"Cargo <cargo>: excluído ao rodar (--excluir-cargo)"`; caso do Presidente do Congresso nos Senadores).

## 4. A conferência

- Roda `analisar` (`lib/analise.ts`) só com os contatos do grupo, com as dependências da varredura (catálogo, `rasparFonte` com `comRepeticao`, sessão do Chrome com janela quando o grupo tem fonte `"janela"`, fechada no `finally`), **sem a Camada 2** (`extrairComposicao` devolve `[]`: composição pela IA não é fonte oficial) e **sem memória de leitura** (`leiturasAnteriores` ausente: a conferência oficial lê a página hoje; página que falha fica "Não verificado", nunca reaproveitada).
- Não grava o retrato, não toca as decisões nem o semáforo do painel.
- Resultado por contato (`ResultadoContato`), nesta ordem:
  1. excluído por `--excluir-cargo` → "Excluído da conferência";
  2. `possivelSaida` → "Fora do cargo" (no Senado, a página "em exercício" não traz a pessoa; se a pessoa está na página de fora de exercício, o motivo dela vai junto, quando a leitura o trouxer);
  3. fonte não lida, grupo indeterminado, leitura parcial, leitura suspeita, campo de nome `nao_verificado` → "Não verificado", com `erroFonte` como motivo;
  4. casou com a fonte e a comparação de nome é `divergente` → "Grafia diferente da fonte", com o nome da fonte;
  5. casou com a fonte → "Confirmado no cargo".
  Cargo, tratamento, endereçamento e endereço **não** entram no resultado (a conferência é de presença e grafia do nome). Contato sem fonte cadastrada (grupo com individuais, UF sem página) → "Não achado na fonte" com o motivo "sem fonte cadastrada para este contato".
- "Na fonte sem contato no grupo": as pessoas da composição oficial com cargo que nenhum contato casou (`novos` do grupo), só nome e cargo como na fonte.
- Regra de ouro preservada: página ilegível nunca vira "Fora do cargo".

## 4.1 CEP nos Correios (adendo de 02/12)

Decisões do Clovis em 02/12, depois das etiquetas recusadas pelo PRODASEN ("CEP-003: O CEP … não foi encontrado") para dois governadores (68900-000, Macapá; 78050-970, Cuiabá). Na conferência dos 11 grupos de 02/12 apareceu um terceiro, 70050-906 (Ministros de Estado).

- **Só na conferência final.** A varredura (Camada D) e o tratamento das listas oficiais não mudam; a Fase 2 da spec de 2026-10-01 segue pendente fora daqui.
- **Só se o CEP existe.** Não compara logradouro, cidade nem UF, e não sugere CEP.
- **Fonte: ViaCEP** (`https://viacep.com.br/ws/<8 dígitos>/json/`, base dos Correios, com os CEPs de grande usuário). Só o número do CEP sai da máquina; nome, rua e número nunca. Uma consulta por CEP distinto, com pausa curta entre elas; `fetch` injetado, sem internet nos testes.
- **CEP de onde:** o último `NNNNN-NNN` (ou 8 dígitos seguidos) da coluna Endereço da planilha do grupo.
- **Resultado em coluna à parte**, que não muda o resultado da pessoa nem as contagens de §2: "Confere", "CEP inexistente" (resposta `{"erro": true}`), "Sem CEP no endereço" ou "Não verificado" (ViaCEP fora do ar, tempo esgotado ou resposta ilegível; nunca vira "inexistente"). O cabeçalho ganha a contagem "CEP inexistente: N".
- **Na web e no registro** vai só essa situação, sem o CEP e sem o endereço. O número do CEP inexistente aparece só na planilha de arquivo (aba Pessoas, coluna "CEP"), que fica na máquina.

## 5. Registro

- Arquivo `.fiscal/conferencias-finais.json` (fora do git, escrita atômica como `lib/armazem.ts`), `{ "versao": 1, "conferencias": [...] }`, só acrescentado, nunca reescrito pela varredura. Cada conferência: `id` (grupo + data e hora ISO), `grupo`, `em` (ISO), `fontes` (URLs lidas e a hora da leitura), `planilha` (nome do arquivo, contatos lidos, contatos do grupo), `conferidoPor`, `observacao`, `contagens`, `pessoas` (nome, cargo, id, nomeNaFonte, uf, resultado, motivo) e `naFonteSemContato` (nome, cargo). Nenhum telefone, e-mail, rede social ou endereço.
- É a segunda exceção à regra "o retrato é a única persistência" (a primeira é `.fiscal/decisoes.json`), registrada aqui e no CLAUDE.md.
- Arquivo ilegível: o comando para antes de conferir ("O arquivo .fiscal/conferencias-finais.json não pôde ser lido; nada foi gravado."), nunca sobrescreve.

## 6. Saída do comando

- No console, só contagens e o caminho do arquivo; nenhum nome.
- O registro gravado e uma planilha `Conferencia final - <grupo> - <DDMMMAAAA HHhMM>.xlsx` em `Consultas especificas - Oficial/` (abas Resumo e Pessoas), para o GT arquivar.

## 7. Painel e web

- Página `/conferencias` (local e web): os grupos com conferência, cada um com a mais recente aberta (cabeçalho e tabela de pessoas, resultado colorido: verde confirmado, amarelo grafia diferente, vermelho fora do cargo e não achado, cinza não verificado e excluído) e as anteriores recolhidas, da mais nova para a mais antiga.
- No painel, no cabeçalho de cada grupo com conferência, a linha "Conferência final: DD/MM às HH:MM · N de M confirmados" com link para o grupo em `/conferencias`. Grupo sem conferência não ganha linha.
- "Publicar na web" leva o arquivo ao Blob em `retratos/conferencias-finais.json` (mesmo cliente das decisões); arquivo ausente publica lista vazia; ilegível faz `/api/publicar` responder 422 sem publicar, como as decisões. A web só lê.

## 8. Critérios de aceite

1. Planilha fictícia de 4 contatos do grupo Senadores e fonte fictícia com 3 deles: 3 "Confirmado no cargo" e 1 "Fora do cargo"; com `--excluir-cargo "Presidente"`, o contato de cargo "Presidente do Congresso Nacional" sai "Excluído da conferência".
2. Fonte que falha: todos "Não verificado", nenhum "Fora do cargo".
3. Nome com acento diferente da fonte: "Grafia diferente da fonte" com o nome da fonte.
4. Grupo `lista` ou `neutro`: recusa com código 2.
5. Duas conferências do mesmo grupo: as duas no arquivo; `/conferencias` mostra a mais nova aberta e a outra recolhida; a linha do painel usa a mais nova.
6. Arquivo ilegível: o comando para sem gravar; `/api/publicar` responde 422.
7. Nenhum telefone, e-mail ou endereço no arquivo, no Blob ou no HTML; nenhum nome no console.
7.1. CEP: com o ViaCEP simulado, CEP com `{"erro": true}` sai "CEP inexistente" sem mudar o resultado da pessoa; falha da consulta sai "Não verificado"; endereço sem CEP sai "Sem CEP no endereço"; o registro e a web não trazem o número do CEP; só CEPs saem na consulta.
8. Suíte verde, `npm run typecheck` e `npm run build` limpos.
9. Depois do deploy: conferência oficial dos Senadores rodada pelo comando, gravada, publicada e conferida na web.

## 9. Decisões minhas (o Clovis pode derrubar)

- Sem IA e sem memória de leitura na conferência oficial: só a página lida na hora vale.
- `--excluir-cargo` por trecho do cargo, com o motivo automático; o motivo humano vai em `--observacao`.
- A planilha de arquivo para o GT sai junto, em `Consultas especificas - Oficial/`.
- O primeiro registro oficial dos Senadores é o que o comando gravar depois do deploy (a conferência rápida de 01/12 às 15h34 foi feita por script avulso e não é importada; o resultado dela está na conversa e na memória).
- Página `/conferencias` em vez de expandir o painel principal, para não pesar a tela.

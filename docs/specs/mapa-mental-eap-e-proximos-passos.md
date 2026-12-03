# SDD — Mapa mental: levar para a EAP, exportação e próximos passos

> **Status:** E0, E1 e E2 implementados na 1.66.0 (02/12/2026, ADR-119), com D1, D2, D3 e D8
> decididos conforme a recomendação. E3 a E11 continuam como propostas.
> Criado em 01/12/2026, com base na conversa de revisão do Mapa mental (1.65.0).
>
> **Depende de:** [`mapa-mental-ia.md`](mapa-mental-ia.md), fases 1, 2 e 3 (geração, conexões de IA,
> edição, triagem), implementadas na 1.65.0, e de [`wbs.md`](wbs.md) (EAP).
>
> **Marcações:** **D#** = decisão em aberto (seção 14); **VERIFICAR** = ponto técnico que precisa
> ser conferido no código antes de implementar.

---

## 1. Contexto e objetivo

O cliente usa o mapa mental assim: a IA monta o mapa, a equipe **analisa as tarefas, separa as que
fazem sentido das que não serão implementadas**, e "do mapa mental é que se cria a EAP" (mensagem
do cliente de 01/12/2026). Hoje o Operum cobre a geração, a edição e a triagem (✓ entra, ✗
descartado), mas **termina aí**: a equipe remonta a EAP na mão e não consegue tirar o mapa do
sistema.

**Objetivo:** fechar o ciclo **mapa → triagem → EAP**, dar saída ao mapa (exportação) e tornar o
mapa confiável e colaborativo (fontes, versões, notas), sem que a IA crie ou altere a EAP sozinha.

**Fora de escopo em todos os épicos:** a IA criar, alterar ou excluir EAP, sprints ou cards sem uma
confirmação explícita do usuário.

## 2. Situação atual (1.65.0)

| Tem | Não tem |
|---|---|
| Geração por pedido livre e por fontes do projeto (documentos aprovados, atas); conexões de IA em ordem de uso com reserva; seletor de modelo | Nenhuma saída do mapa: exportação, EAP |
| Editor: texto, criar, excluir, arrastar, desfazer, ações de IA por ramo e no mapa inteiro | Versões salvas e aprovação do mapa |
| Triagem ✓ / ✗ com progresso e "ocultar descartados" | Quem decidiu, quando e por quê |
| Citações `[F1]` nos tópicos | Nome da fonte visível, abrir a fonte |
| Fontes: cadastro, Termo, Escopo, Canvas, Lições, riscos, atas | PDFs e arquivos, links, texto colado |
| — | MCP, chat que só responde, notas e comentários por tópico |

## 3. Visão geral dos épicos e prioridade

| ID | Épico | Valor | Esforço | Depende de | Versão sugerida |
|---|---|---|---|---|---|
| **E0** | **IDs estáveis de tópico** (pré-requisito técnico) | Alto (habilita E1, E3, E4, E6, E7) | M | — | 1.66.0 |
| **E1** | **Levar para a EAP** (inclui ordem e mescla) | **Muito alto** | G | E0 | 1.66.0 |
| **E2** | **Exportação** (Markdown, PNG/SVG, PDF, Xmind) | Alto | M | — | 1.66.0 |
| E3 | Triagem com rastro (quem, quando, motivo) | Médio-alto | P | E0 | 1.67.0 (implementado) |
| E4 | Citações e fontes clicáveis | Médio-alto | M | E0 | 1.67.0 (implementado) |
| E5 | Mais fontes: PDFs, arquivos, links, texto colado | Médio | G | — | 1.69.0; links na 1.73.0 (implementado) |
| E6 | Versões e aprovação do mapa | Médio | M | E0 | 1.66.0 (implementado) |
| E7 | Notas, comentários e atribuição por tópico | Médio | M | E0 | 1.70.0 (implementado) |
| E8 | MCP do mapa mental (+ fila de pedidos, opcional) | Médio (uso sem chave de API) | M | E0 | 1.71.0 (implementado, sem fila) |
| E9 | Chat com o mapa (fase 4 do SDD anterior) | Médio | G | E4 | 1.72.0 (implementado) |
| E10 | Qualidade e operação (E2E, desempenho, toque, custo, retentativa) | Alto (contínuo) | M | — | em paralelo |
| E11 | Acabamentos (busca, recolher tudo, idioma, cores, apresentação) | Baixo-médio | P | — | quando sobrar |

Esforço: P = poucos dias, M = cerca de uma semana, G = mais de uma semana. Cada versão MINOR segue
as regras de versionamento do projeto (um incremento por entrega, `CHANGELOG.md`, arquitetura e
decisões atualizadas na mesma PR).

---

## 4. E0 — IDs estáveis de tópico (pré-requisito)

**Problema.** A fonte de verdade do mapa é o Markdown (`MapaMental.markdown`), e os ids dos
tópicos são **posicionais** ("0.2.1"): mudam quando alguém insere ou move algo. O editor usa ids
estáveis só durante a sessão. Sem um id que sobreviva entre sessões não dá para guardar quem
decidiu o quê (E3), levar para a EAP sem duplicar (E1), comentar um tópico (E7), nem comparar
versões (E6).

**Opções**
- **A (recomendada, D3):** nova coluna `MapaMental.arvore Json` com a árvore canônica
  (`{ id, texto, refs, situacao, filhos[] }`, ids estáveis `cuid`), e o Markdown passa a ser
  **derivado** dela (exportação e prompts da IA). Migration: o Markdown atual é interpretado e
  cada nó recebe um id. A IA continua falando Markdown; o servidor converte e preserva os ids
  dos tópicos que sobreviverem à ação.
- **B:** manter o Markdown e anotar o id em cada linha (`- texto {#abc123}`). Mais simples de
  migrar, mas polui o texto que vai à IA e exige filtrar as anotações.

**Regras (A)**
- Ações da IA que reescrevem um ramo recebem o ramo com os ids e devolvem Markdown; o servidor
  casa os tópicos por texto e posição para **preservar o id** dos que continuam e criar ids
  novos para os novos. Tópicos descartados na triagem mantêm o id.
- `salvarMapa` passa a receber a árvore (não o Markdown), com a mesma checagem de `versao`
  (`updatedAt`).
- O Markdown continua sendo gerado e gravado junto (coluna existente), para exportar e para
  compatibilidade; a leitura prefere `arvore`.

**Aceite:** salvar, recarregar e reordenar mantém os ids; migrar mapas existentes não perde
texto, citações nem marcas de triagem; testes de round-trip (árvore ↔ Markdown).

---

## 5. E1 — Levar para a EAP

> **Implementado (1.66.0).** Diferenças em relação ao texto abaixo: a prévia e a aplicação são
> *server actions* (`previaEapMapaAction`, `levarMapaParaEapAction`), não rotas REST; a ordem
> entre fases novas é ajustada com ↑↓ (sem arrastar); o ponto "VERIFICAR" da descrição do card
> foi resolvido (a sincronização usa `properties.description` do nó).

### 5.1 O que é

Botão **"Levar para a EAP"** no mapa. Abre uma **prévia** do que vai ser criado; ao confirmar, o
sistema cria na EAP os itens do mapa que a equipe aprovou. A IA não participa dessa etapa.

### 5.2 Como a EAP do Operum funciona (fatos conferidos)

- **1 EAP por projeto**, árvore em `WbsNode` (`order` Int é a fonte de verdade; `code` é
  **derivado** e recalculado no servidor por `syncCodes` a cada mudança estrutural).
- Estrutura: **raiz = projeto ("1"); nível 2 = fases (cada fase vira uma `Sprint`); nível 3 em
  diante = itens, e as folhas viram `Card` na coluna "A Fazer"** da sprint da fase
  (`sincronizarEapComSprint`, `services/wbsService.ts`). O nome da sprint é "código título".
- Limites: **5.000 nós** e **20 níveis** (`WBS_LIMITS`, `lib/validation/wbsSchemas.ts`).
- Concorrência otimista por `serverVersion` da raiz; mutações em `$transaction`; ações auditadas.
- Já existe um padrão de "acrescentar fases à EAP" em transação:
  `syncMacrofasesComEapInTransaction`. A importação do mapa deve seguir esse modelo.
- **Consequência:** levar o mapa para a EAP **cria sprints e cards reais**. Por isso a prévia e a
  confirmação são obrigatórias.

### 5.3 Mapeamento mapa → EAP

| No mapa | Na EAP |
|---|---|
| Raiz (tema central) | Projeto (raiz da EAP). **Não** cria nó novo. |
| Ramos principais (nível 1) | **Fases** (nível 2) → cada uma gera uma sprint (**D1**) |
| Níveis 2 em diante | Itens da EAP (nível 3+); folhas viram **cards** |
| Tópicos mais fundos que o "nível máximo" escolhido | **Checklist na descrição do card** (D2, recomendada) ou omitidos |
| Texto do tópico | Título do nó, **sem** citações `[Fn]` e sem as marcas ✓/✗ |

### 5.4 Quais tópicos entram

- **Marcar um ramo como "entra" leva o que está abaixo** dele, menos o que for descartado (mesma
  herança do descarte). Ajuste da 1.66.0, depois de o uso mostrar que marcar só o ramo não levava nada.
- Padrão: só os marcados **"entra no projeto"**. Opção na prévia: **incluir também os ainda não
  analisados**. **Descartados nunca entram**, nem os descendentes de um descartado.
- Um tópico "entra" cujo ramo-pai não foi marcado leva o pai junto **como estrutura** (aparece na
  prévia com a etiqueta "estrutura"), para a hierarquia ficar válida.
- Ramo principal sem nenhum tópico aprovado abaixo dele **não** cria fase vazia (avisa na prévia).

### 5.5 Ordem, mescla e inserção (o caso "já tenho 1.1 a 1.5")

O código ("1.6") não é gravado por nós: vem da **posição entre os irmãos**. Logo, o que se decide
é a posição de cada item.

1. **Padrão: no fim, na ordem do mapa.** EAP com 1.1 a 1.5 e três ramos novos → viram **1.6, 1.7,
   1.8**; os itens de cada ramo seguem a ordem do mapa (1.6.1, 1.6.2…). Os códigos existentes não
   mudam.
2. **Mescla com o que já existe.** Compara o título do ramo com as fases existentes (sem
   diferenciar maiúsculas, acentos e espaços; normalização única compartilhada). Se achar, a prévia
   mostra "já existe como 1.2: os itens novos entram dentro dele" e os itens entram **depois dos
   que já estão lá** (1.2.4, 1.2.5…). Item de mesmo título dentro dele é **ignorado** (idempotência:
   levar o mesmo mapa duas vezes não duplica).
3. **Inserir no meio (opcional).** Cada fase nova tem o seletor **"Inserir"**: "no fim" (padrão) ou
   "depois de 1.3". Os seguintes são **renumerados**; a prévia diz quantos. Os dados acompanham o
   item (card, tempo e linha da Planilha de Custos são ligados ao nó, não ao número; o nome da
   sprint e o prefixo do card se atualizam). Pode ficar desatualizado o que foi **escrito à mão**
   citando o código (ex.: uma ata que diz "item 1.4"): aviso na prévia.
4. **Reordenar antes de confirmar.** Os ramos novos podem ser arrastados na prévia.

### 5.6 Prévia (UI)

Painel (modal grande ou gaveta) com:

- Opções: incluir só aprovados / também não analisados; **nível máximo** (padrão: todos);
  tratamento dos tópicos mais fundos (D2).
- Árvore da prévia com, para cada item: ação (`nova fase → sprint`, `card`, `estrutura`, `já existe
  como 1.2`, `ignorado`), caixa para desmarcar e, nas fases novas, o seletor "Inserir".
- Resumo: "3 fases, 9 cards novos, 1 ignorado, 0 renumerados" e avisos (limite de nós, renumeração,
  texto longo cortado).
- Botões **Cancelar** e **Levar para a EAP**. Durante o envio, desabilita (sem envio duplicado).
- Depois: aviso "9 cards criados em 3 sprints" com link para a EAP e para o quadro.
- Acessibilidade: árvore com `role="tree"`, foco visível, `prefers-reduced-motion`; reusar
  `GlassButton`, `GlassCard`, `Select` e `Switch`.

### 5.7 Serviço e contrato

- **Cálculo do plano no servidor** (função pura, testável): `montarPlanoEap({ mapa, opcoes, eapAtual })`
  devolve a lista de operações (`criar-fase`, `criar-item`, `mesclar-em`, `ignorar`) com a posição
  final de cada uma. A prévia chama o **mesmo cálculo** (`POST .../mapas-mentais/:id/eap/previa`),
  para o que o usuário vê ser exatamente o que será feito.
- **Aplicação:** `POST .../mapas-mentais/:id/eap` com o plano resumido (opções e exclusões do
  usuário) e o `serverVersion` da EAP. O servidor **recalcula** o plano (nunca confia no plano
  vindo do cliente), valida e aplica numa única `$transaction`: cria os `WbsNode` com `order`,
  roda `syncCodes`, `bumpVersion` e, no fim, `sincronizarEapComSprint` (cria sprints e cards).
- **Conflito:** se a EAP mudou desde a prévia (`serverVersion` diferente), responde 409 e a tela
  refaz a prévia.
- **Limites:** recusa se passar de 5.000 nós ou 20 níveis, com a mensagem de quantos faltam.
- **Permissão:** a mesma exigida para editar a EAP (hoje: `projeto:editar`, `planilha:orcado` e
  `planilha:realizado-todos`, ver `app/projetos/[projetoId]/wbs/page.tsx`) mais `documentos:ver`.
  O botão só aparece para quem pode.
- **Auditoria:** `MAPA_MENTAL_PARA_EAP` em `AuditLog` (quem, mapa, quantos itens por tipo), e um
  registro por nó criado como o `insertChild` já faz.
- **Rastro no mapa:** com E0, cada tópico levado guarda `eapNodeId` e a data; o mapa mostra
  "↗ na EAP" no tópico, e uma segunda importação ignora os já levados (alternativa à comparação
  só por título).
- **Descrição do card:** **VERIFICAR** como `sincronizarEapComSprint` cria o card (título,
  descrição, responsáveis). Se a descrição não vier do nó, gravar o checklist em
  `WbsNode.properties` e estender a sincronização, ou preencher o card logo após a criação.
- **Custos:** os itens chegam sem tempo e sem valor; a equipe preenche na Planilha de Custos.

### 5.8 Casos de borda

EAP vazia (só a raiz), EAP com o mesmo título em mais de um lugar (usa o primeiro e avisa), mapa
sem nenhum tópico aprovado (botão desabilitado com a explicação), título vazio ou longo demais
(500 caracteres, limite do nó), tópico com o mesmo título duas vezes na mesma pasta (mantém os
dois, com aviso), mapa editado depois da prévia (a aplicação recalcula), duas pessoas levando ao
mesmo tempo (a segunda recebe 409), e queda no meio (a transação desfaz tudo).

### 5.9 Testes e aceite

- Unitários de `montarPlanoEap`: fim, mescla, inserção no meio com renumeração, normalização de
  título, nível máximo, checklist, só aprovados, estrutura, idempotência.
- Serviço com banco simulado: transação, conflito 409, limites, auditoria.
- Integração com a sincronização (cria sprint e cards na ordem dos códigos).
- Componente: prévia, exclusões, seletor "Inserir", aviso de renumeração.
- **Aceite:** com uma EAP 1.1 a 1.5, levar um mapa com 3 ramos novos gera 1.6 a 1.8 sem alterar
  1.1 a 1.5; levar de novo não duplica; os cards aparecem em "A Fazer", na ordem dos códigos.

---

## 6. E2 — Exportação

> **Implementado (1.66.0).** O PDF usa a impressão do navegador ("Salvar como PDF"), com a página
> no tamanho do mapa. A reimportação de Markdown (E11) ainda não existe.

| Formato | Como | Observações |
|---|---|---|
| **Markdown** | Gerado da árvore (`arvoreParaMarkdown`) | Opção de incluir ou não as marcas `[x]`/`[-]` e as citações |
| **PNG / SVG** | Serializa o mapa já desenhado (nós em HTML e ligações em SVG) para um SVG autônomo; PNG a partir dele num `canvas` | Respeita "ocultar descartados"; fundo claro ou escuro; escala 1x/2x. **VERIFICAR** fontes embutidas |
| **PDF** | Página única com o SVG, ou `react-to-print` (já é dependência) | Tamanho ajustado ao mapa; tema claro |
| **Xmind** | Arquivo `.xmind` (zip com `content.json`, `metadata.json`, `manifest.json`) | Para o cliente que já usa Xmind; sem estilos avançados |

- Botão **Exportar** na barra do topo, com menu dos formatos. Tudo gerado **no navegador** (sem
  enviar o mapa a nenhum serviço).
- Respeita permissões de leitura (quem vê o mapa exporta).
- Nome do arquivo: título do mapa saneado + data.
- **Aceite:** o arquivo `.xmind` abre no Xmind com a mesma hierarquia; o PNG de um mapa de 100
  tópicos sai legível; o Markdown reimportado (E11) gera o mesmo mapa.

---

## 7. E3 — Triagem com rastro

> **Implementado na 1.67.0** (ADR-121): motivo ao descartar, autor e data, resumo por ramo exportável. Pendente: filtros "só aprovados" e "não analisados" (há "ocultar descartados") e motivo opcional ao aceitar na tela.
> Também na 1.67.0: busca no mapa (E11), pinça no toque (E10) e histórico para quem só visualiza.

Hoje a triagem é só uma marca. Com E0:

- Por tópico: `situacao`, `decididoPorId`, `decididoEm` e **motivo** (texto curto, obrigatório ao
  descartar, opcional ao aceitar).
- UI: ao descartar, pede o motivo (campo curto no próprio painel de ações); o tópico mostra quem
  decidiu e quando ao passar o mouse; **filtro** "só aprovados", "só descartados", "ainda não
  analisados".
- **Visão de resumo** da triagem (por ramo): aprovados, descartados, pendentes, com a lista dos
  descartados e os motivos (exportável, é o material da reunião da equipe).
- Tabela `MapaMentalTopicoMeta` (ou campos na árvore JSON, D3). Reabrir um descartado limpa a
  decisão e guarda no histórico.
- **Aceite:** descartar exige motivo; o resumo bate com a árvore; a exportação inclui os motivos.

## 8. E4 — Citações e fontes clicáveis

> **Implementado na 1.67.0** (D9, opção 3): ícone no tópico, painel de fontes com contagem, link e aviso de fonte alterada ou removida. Pendente: trecho exato citado (v2).

- O "F1" deixa de ser opaco. Opções (**D9**, recomendada a 3):
  1. etiqueta com **nome curto** do documento ("Termo", "Ata 3");
  2. etiquetas **só sob demanda** (botão "Mostrar fontes" na barra do topo);
  3. **ícone discreto** por padrão, com nome completo ao passar o mouse e **clique que abre um
     painel** com o título, a versão do documento e um link para abrir o documento no Operum.
- **Trecho exato (v2):** pedir à IA que cite com uma **frase curta de origem** (`[F2: "prazo de 90
  dias"]`), guardar a frase e, ao clicar, abrir o documento destacando o trecho (busca simples no
  texto). Só vale para fontes estruturadas do Operum.
- O painel de fontes do mapa lista todas as usadas, com a contagem de tópicos de cada uma e a
  indicação de fonte **removida ou alterada** desde a geração (avisa que o mapa pode estar
  defasado).
- **Aceite:** clicar numa citação abre o painel certo; uma fonte alterada depois da geração é
  sinalizada.

## 9. E5 — Mais fontes

> **Implementado na 1.69.0** (ADR-122): PDFs de Pesquisas (com envio na própria tela) e texto colado. Links da web entraram na 1.73.0 (ADR-127). Fora: OCR.

- **PDFs e arquivos do projeto** (`ArquivoProjeto`, categoria Pesquisas e uploads novos): extrair
  o texto **no servidor** (`pdfjs-dist` já é dependência) e guardar em cache (texto extraído por
  arquivo e versão). Limites: tamanho do arquivo e do texto por fonte; PDFs escaneados sem texto
  são recusados com mensagem (OCR fora de escopo).
- **Texto colado** como fonte avulsa do mapa (não vira documento do projeto).
- **Link** (página web): baixar no servidor com a mesma proteção SSRF do `mcp-server/src/download.ts`
  (lista de hosts, sem redes internas, limite de tamanho e tempo). **D10:** vale a pena? Risco
  maior que o ganho; deixar para o fim.
- A tela de fontes mostra o tamanho de cada uma e o limite total (150 mil caracteres hoje), e
  avisa quando algo foi cortado.
- **Privacidade:** arquivos de Pesquisas podem ter dados pessoais; a lista de exclusões
  (Avaliação de R.H., Stakeholders, Capa, EAP) continua valendo e deve ser revisada para cada
  categoria nova.

## 10. E6 — Versões e aprovação do mapa

> **Implementado na 1.66.0** (ADR-120): histórico com autor, origem e resumo das mudanças, versão com nome e aprovação, pré-visualização e restauração. Também na 1.66.0, fora deste SDD: formatos, paletas, cor e negrito por tópico.

- Tabela `MapaMentalVersao` (mapaId, número, árvore/Markdown, autor, data, origem: `geracao`,
  `edicao`, `acao-ia`, `restauracao`, `mcp`). Snapshot **na geração**, em cada ação de IA aplicada,
  na primeira edição depois de uma pausa e por botão **"Salvar versão"** (com um nome curto).
- **Histórico** na tela (lista com data, autor e origem), **comparação** simples (tópicos
  adicionados, removidos e alterados) e **restaurar** (cria uma versão nova; nunca apaga).
- **Aprovação** opcional, no padrão dos documentos do Operum (`PENDING`/`APPROVED`): o gerente
  aprova uma versão do mapa. **D4:** só um mapa aprovado pode ser levado à EAP? Recomendação:
  **não obrigar** na primeira entrega; mostrar a situação e deixar a regra para uma configuração
  do projeto.
- Retenção: limite de versões por mapa (ex.: 100), com poda das automáticas mais antigas.
- **Aceite:** restaurar uma versão antiga recupera árvore, citações e triagem; o histórico mostra
  quem fez cada mudança.

## 11. E7 — Notas, comentários e atribuição por tópico

> **Implementado na 1.70.0** (ADR-123): comentários em tabela própria.

- **Nota** curta por tópico (aparece como um ícone no tópico; edição no painel de ações).
- **Comentários** por tópico, com menção de membros do projeto, reaproveitando o padrão do
  `Comment` dos cards (**VERIFICAR** se dá para generalizar o modelo ou se é melhor uma tabela
  própria) e notificações do sistema.
- **Atribuição** do tópico a um membro (responsável pela análise), com filtro "meus tópicos".
- Em E1, a nota do tópico pode ir para a descrição do card.
- **Aceite:** comentar e mencionar notifica; a nota sobrevive a regenerar o ramo (id estável).

## 12. E8 — MCP do mapa mental (e fila de pedidos)

> **Implementado na 1.71.0** (ADR-125): as ferramentas abaixo, com `project_id` junto de `mapa_id`. A fila de pedidos (D6) não foi feita.

**Objetivo:** usar o Mapa mental pelo cliente MCP do usuário (Claude Desktop, Claude Code, ChatGPT),
com a assinatura dele e **sem chave de API** no Operum.

**Como funciona hoje o MCP** (ver `architecture.md`, seção mcp-server): servidor remoto, sem
estado, que fala **só com o api-gateway** com o token do usuário (PAT ou OAuth). O Mapa mental
vive no app principal (acesso direto ao banco), e as ferramentas atuais não leem os documentos do
projeto. É preciso construir o caminho.

**Ferramentas**
- `operum_list_mapas_mentais(project_id)` e `operum_get_mapa_mental(mapa_id)` (árvore e Markdown,
  com a triagem).
- `operum_get_fontes_do_projeto(project_id, fontes?)`: devolve o texto das fontes já numeradas
  (F1, F2…), com as **mesmas permissões e exclusões** da tela.
- `operum_create_mapa_mental(project_id, markdown, fontes?, titulo?)` e
  `operum_update_mapa_mental(mapa_id, markdown, versao)`, com a mesma checagem de conflito.
- (E1) `operum_preview_levar_para_eap` e `operum_levar_para_eap`, só com confirmação explícita
  (`confirm=true`), como as demais escritas em lote do MCP.
- A descrição das ferramentas traz o **formato do Markdown** do mapa e as regras (como já faz a
  regra de escrita de descrições, `mcp-server/src/writing.ts`).

**Plumbing:** nova rota **interna** no app principal (autenticada pela chave interna do MCP, como
as de `app/api/internal`), roteada pelo gateway; o MCP continua sem falar direto com o banco. O
usuário agindo é o dono do token; as permissões são as de `documentos:ver`/`documentos:editar`.

**Marcação:** mapas criados por MCP entram com `provedor = "mcp"` e aparecem na lista com o selo
**"criado por MCP"** (**D5**).

**Fila de pedidos (opcional, D6).** A caixa de pedido do Operum não consegue acionar o cliente MCP
do usuário (o MCP é iniciado pelo cliente; *sampling* só vale dentro de uma chamada do próprio
cliente). A alternativa é uma **fila**: o pedido escrito na tela fica `AGUARDANDO` (tabela
`MapaMentalPedido`), uma ferramenta `operum_list_pedidos_mapa` entrega os pendentes ao assistente
do usuário, que gera e grava; a tela atualiza sozinha. Depende de o cliente ser acionado ("atenda
os pedidos pendentes") ou de um agente em ciclo; **não é instantâneo**. Recomendação: entregar
**só o MCP** primeiro e decidir a fila depois, com uso real.

**Segurança e privacidade:** os dados do projeto saem para o cliente que o usuário conectou
(como já acontece com tarefas); exclusões obrigatórias (R.H., stakeholders) valem também aqui;
limite de tamanho das fontes por chamada; toda escrita vai para a auditoria com a origem `mcp`.

**Aceite:** pelo Claude Desktop, "monte o mapa do projeto X" lê as fontes, grava o mapa, e ele
aparece na tela com o selo; atualizar com `versao` antiga retorna conflito.

## 13. E9 — Chat com o mapa

> **Implementado na 1.72.0** (ADR-126). Diferença: em vez de dois modos no mesmo campo, **Perguntar** abre a conversa num painel com campo próprio.

Fase 4 do SDD anterior. A caixa embaixo do mapa hoje só **altera** o mapa. Passa a ter dois modos:

- **Perguntar** (só leitura): responde com base no mapa e nas fontes, **citando** (E4) ("de onde
  veio este tópico?", "o que falta cobrir?", "quais riscos ficaram sem ação?"). A resposta aparece
  num painel lateral, com botão **"Adicionar ao mapa"** em cada sugestão.
- **Pedir mudança** (o que existe hoje): com **prévia** das alterações (tópicos que serão
  adicionados, alterados, removidos) e **aplicar ou descartar**, em vez de aplicar direto.
- Histórico da conversa por mapa (curto), em streaming, com a conexão de IA escolhida.
- **Aceite:** perguntar nunca altera o mapa; uma sugestão aplicada entra no desfazer e vira versão
  (E6).

## 14. Decisões em aberto

| ID | Decisão | Recomendação |
|---|---|---|
| **D1** | O ramo principal do mapa vira **fase (sprint)** na EAP? | **Sim**: é a estrutura da EAP do Operum. Alternativa: ramo vira item comum, sem sprint |
| **D2** | Tópicos mais fundos que o nível máximo: **checklist no card** ou omitidos? | **Checklist** (não perde informação) |
| **D3** | Ids estáveis: **JSON canônico** (A) ou Markdown anotado (B)? | **A** |
| **D4** | Só um mapa **aprovado** pode ser levado à EAP? | **Não obrigar** agora; configuração do projeto depois |
| **D5** | Selo "criado por MCP" na lista de mapas? | **Sim** |
| **D6** | MCP **só** ou MCP **mais fila de pedidos**? | **Só MCP** primeiro |
| **D7** | Introduzir **testes de ponta a ponta no navegador** (Playwright)? | **Sim**, começando pelo Mapa mental |
| **D8** | Onde fica "Levar para a EAP"? | Barra do topo do mapa, ao lado de Exportar; desabilitado sem permissão ou sem aprovados |
| **D9** | Citações: nome curto, sob demanda ou ícone com painel? | **Ícone com painel** (3) |
| **D10** | Links (páginas web) como fonte? | **Deixar para o fim** (risco SSRF maior que o ganho) |

## 15. E10 — Qualidade e operação

- **Teste no navegador real (D7).** Hoje a verificação visual é feita por capturas de tela do
  usuário e os testes automáticos são de lógica e componentes (jsdom). Adicionar Playwright com o
  fluxo: abrir o projeto, gerar com o provedor de exemplo, editar, arrastar, triar, levar à EAP,
  exportar. Inclui captura de tela para revisão visual.
- **Desempenho.** O mapa é recalculado e redesenhado inteiro a cada pedaço do streaming. Metas:
  500 tópicos com interação fluida; agrupar as atualizações por `requestAnimationFrame`;
  layout incremental ou memorizado por subárvore; virtualizar fora da tela se preciso. Teste de
  carga com mapas de 500 e 2.000 tópicos.
- **Toque.** Pinça para zoom e arraste com um dedo (pointer events com dois ponteiros); botões de
  ação do tópico com área de toque de 40 px.
- **Custo e limites de IA.** Registrar tokens e custo estimado de cada geração e ação
  (`usage` dos provedores), limite mensal por instituição e aviso ao chegar perto, mais um
  histórico de uso. Hoje só há uma geração por vez por usuário.
- **Retentativa de conexões com falha.** Reteste automático periódico (ex.: a cada 10 min, com
  recuo) das conexões marcadas como falha, para falhas passageiras (limite de uso) voltarem à
  fila sem intervenção. A fila de jobs (BullMQ, já dependência) é candidata.
- **Robustez da IA.** Teste de avaliação com pedidos de exemplo (formato do Markdown, citações,
  idioma, tamanho), para detectar quando uma troca de modelo piora o resultado.
- **Observabilidade.** Métricas de geração (duração, falhas por provedor, trocas de reserva).

## 16. E11 — Acabamentos

> **Implementado na 1.68.0:** busca (1.67.0), recolher e expandir, idioma na geração, apresentação, importar Markdown, duplicar, visão em lista e atalhos na tela; também os filtros e o motivo opcional da E3.

Busca dentro do mapa (destaca e navega), recolher ou expandir tudo e até um nível, escolher o
**idioma** na geração (hoje português), cores e ícones por tópico, **modo apresentação** (percorre
os ramos em tela cheia), importar Markdown (reabrir um arquivo exportado), duplicar um mapa,
visão em **lista/outline** acessível do mapa (também ajuda leitores de tela), atalhos
documentados numa ajuda dentro da tela.

---

## 17. Plano de entrega sugerido

1. **1.66.0 — Fechar o ciclo:** E0 (ids estáveis), E1 (Levar para a EAP) e E2 (exportação). É o
   que o cliente descreveu. Junto, o primeiro teste de ponta a ponta (D7).
2. **1.67.0 — Confiança:** E3 (triagem com rastro) e E4 (citações clicáveis).
3. **1.68.0 — Mais conteúdo e histórico:** E5 (PDFs e arquivos) e E6 (versões e aprovação).
4. **1.69.0 — Colaboração e MCP:** E7 (notas e comentários) e E8 (MCP).
5. **1.70.0 — Chat:** E9.
6. Em paralelo e contínuo: E10; E11 quando sobrar tempo.

Cada entrega atualiza `docs/architecture.md`, `docs/decisions.md` (uma ADR por decisão de peso:
ids estáveis, mapeamento mapa → EAP, MCP do mapa), `CHANGELOG.md` e a versão.

## 18. Riscos

| Risco | Efeito | Mitigação |
|---|---|---|
| Levar à EAP cria sprints e cards em massa por engano | Quadro poluído, difícil de limpar (excluir na EAP reflete nas sprints) | Prévia obrigatória, só acrescenta, idempotência, auditoria, resumo claro antes de confirmar |
| Renumeração ao inserir no meio quebra referências escritas à mão | Atas e textos citando códigos ficam errados | Padrão é o fim; aviso de renumeração na prévia |
| Migrar o mapa para árvore JSON perde algo | Mapas existentes corrompidos | Migration com round-trip testado, mantendo o Markdown gravado |
| Reconciliar ids depois de uma ação de IA | Decisões de triagem e comentários se perdem | Casar por texto e posição; testes com mapas reescritos |
| MCP expõe dados do projeto a um cliente externo | Vazamento de informação | Mesmas permissões e exclusões da tela; auditoria; só o usuário dono do token |
| Mapas grandes ficam lentos | Tela travada | E10: metas e testes de carga |
| Custo de IA sem controle | Conta inesperada | E10: limite e histórico de uso por instituição |

## 19. Referências no código

- Mapa mental: `components/mapaMental/`, `lib/mapaMental/` (`markdown.ts`, `edicao.ts`,
  `layout.ts`, `prompt.ts`), `services/mapaMentalService.ts`, rotas em
  `app/api/projetos/[projetoId]/mapas-mentais/`.
- Conexões de IA: `lib/ia/`, `services/iaConfigService.ts`, `components/admin/ia/`.
- EAP: `services/wbsService.ts` (`insertChild`, `saveTree`, `syncCodes`, `bumpVersion`,
  `syncMacrofasesComEapInTransaction`, `sincronizarEapComSprint`), `lib/validation/wbsSchemas.ts`
  (`WBS_LIMITS`), `app/projetos/[projetoId]/wbs/page.tsx` (permissões).
- MCP: `mcp-server/src/` (`server.ts`, `tools/`, `writing.ts`, `download.ts`), `api-gateway`,
  [`SDD-mcp-oauth.md`](SDD-mcp-oauth.md).
- Decisões anteriores: ADR-117 e ADR-118 em `docs/decisions.md`.

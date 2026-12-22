# SDD — Mapa mental com IA (experiência inspirada no Mapify)

> **Status:** fases 1, 2 e 3 implementadas na 1.65.0 (01/12/2026; decisões em ADR-117 e ADR-118). Fases 4 e 5 são propostas.
>
> **Próximos passos** (levar para a EAP, exportação, triagem com rastro, citações, mais fontes,
> versões, MCP, chat e qualidade): [`mapa-mental-eap-e-proximos-passos.md`](mapa-mental-eap-e-proximos-passos.md).
>
> **Pedido:** o cliente usa o Mapify e quer a mesma experiência dentro do Operum. A IA lê
> as informações e os documentos do projeto e monta um mapa mental. O usuário consulta o
> mapa para montar a EAP **à mão**: a IA não cria nem altera a EAP.
>
> **Uso pelo cliente (01/12/2026):** "O mapa mental ajuda as equipes a saberem (ter um norte)
> das tarefas necessárias para a realização do projeto. Após a criação do mapa mental, as
> equipes analisam as tarefas do mapa mental e separam as que fazem sentido e as que não serão
> implementadas no projeto. Do mapa mental é que se cria a EAP." Por isso o mapa termina em
> tarefas e tem triagem (seção 7.2).
>
> **Requisito do produto:** a camada de IA é *plug and play*: qualquer provedor pode ser
> conectado (Claude, OpenAI, Gemini, Groq, OpenRouter, Ollama local etc.) sem mudar o
> código da funcionalidade.

---

## 1. Referência: como o Mapify faz

Levantamento de 01/12/2026, feito no site oficial, no blog e na API pública (servidor MCP de
código aberto `xmindltd/mapify-mcp-server`). O que não pôde ser confirmado está marcado.

| Etapa | Mapify | Fonte |
|---|---|---|
| Entrada | Uma área de arrastar arquivo e uma caixa de texto. Aceita PDF, Word, PowerPoint, Excel, texto, link, YouTube, áudio e imagem. Vários arquivos podem entrar juntos. | mapify.so/tools/chatpdf, /ask-anything |
| Opções | Idioma; modelo "Instant" ou "Powerful"; "All at once" ou passo a passo; detalhe Concise, Medium ou Detailed; "Template"; "Web Search". | /ask-anything, /tools/chatpdf |
| Resultado | Árvore com raiz central e ramos coloridos que seguem títulos, seções e frases-chave. Cada parte cita a fonte ("Clarify Source" abre a página exata). | /use-cases/education, /ask-anything |
| Depois | Chat embaixo do mapa, que edita o mapa: expandir, resumir, traduzir, reorganizar e regenerar. Edição manual: arrastar, recolher, cor, notas. | blog "New Mapify Chat" (26/06/2026) |
| Saída | Slides, link de compartilhamento, exportação em PNG, PDF, SVG, Markdown e Xmind. | /pricing, /deep-research |
| Uso em projetos | Gerar o mapa a partir do termo de abertura e quebrar em objetivos, escopo, requisitos, cronograma e riscos. Depois, levar para a ferramenta de gestão. | blog "Mind map project planning" (19/08/2026) |

**Não confirmado:** se o mapa aparece crescendo durante a geração, se as edições do chat têm
prévia e desfazer, e quais são os menus de cada ramo. O Operum adota streaming (o mapa cresce
na tela) porque é a forma de não deixar o usuário olhando uma tela parada por 20 a 60 s.

## 2. Escopo por fase

| Fase | Entrega | Status |
|---|---|---|
| **1. Montagem do mapa** | Camada de IA plugável (configuração por ambiente); coleta das fontes do projeto; geração em streaming; desenho do mapa (ramos coloridos, recolher, zoom e arrasto); salvar e listar mapas do projeto. | Implementada (1.65.0) |
| 2. Provedores por instituição | Tela em Administração com as conexões de IA em ordem de uso (chave cifrada, testar, reordenar, outro modelo com a mesma chave), reserva automática se a 1ª falhar e seletor de modelo no Mapa mental. Ambiente por último. | Implementada (1.65.0) |
| 3. Edição | Editar texto, adicionar, excluir e arrastar ramos; desfazer; ações de IA por ramo (expandir, resumir, regenerar). | Implementada (1.65.0) |
| 4. Chat com o mapa | Chat embaixo do mapa, que responde com base nas fontes e propõe mudanças com prévia (aplicar ou descartar). | Proposta |
| 5. Fontes extras e saída | PDFs e arquivos de Pesquisas como fonte; exportar PNG, SVG, PDF, Markdown e Xmind; abrir o mapa ao lado da EAP. | Proposta |

Fora do escopo em todas as fases: a IA criar ou alterar a EAP, sprints ou cards.

## 3. Camada de IA plugável

### 3.1 Contrato

`lib/ia/tipos.ts` define o único contrato que a funcionalidade conhece:

```ts
interface ProvedorIa {
  readonly id: string                 // "anthropic", "openai", …
  readonly modelo: string
  gerarTexto(pedido: PedidoIa): AsyncIterable<string>  // pedaços de texto, em streaming
}
interface PedidoIa { sistema: string; mensagens: MensagemIa[]; maxTokens?: number; temperatura?: number; signal?: AbortSignal }
```

O mapa mental, e qualquer funcionalidade futura de IA, só chama `gerarTexto`. Nenhum código
fora de `lib/ia/` conhece a API de um provedor específico.

### 3.2 Adaptadores

| Adaptador | Protocolo | Cobre |
|---|---|---|
| `anthropic` | Messages API (`/v1/messages`, SSE) | Claude |
| `openai` | Chat Completions compatível (`/chat/completions`, SSE) | OpenAI e qualquer serviço compatível |
| `fake` | Sem rede; devolve um mapa de exemplo | Desenvolvimento e testes (só fora de produção) |

Atalhos (`presets`) apontam o adaptador `openai` para a URL de cada serviço compatível:
`gemini`, `groq`, `openrouter`, `deepseek`, `mistral`, `ollama` e `lmstudio`. Um serviço
compatível que não está na lista funciona com `IA_PROVEDOR=openai` e `IA_BASE_URL`.

Os adaptadores usam `fetch` direto, sem SDKs: nenhuma dependência nova de produção, e um
provedor novo é um arquivo que chama `registrarProvedor(nome, fabrica)` em `lib/ia/registro.ts`.

### 3.3 Configuração (fase 1: ambiente)

| Variável | Exemplo | Obrigatória |
|---|---|---|
| `IA_PROVEDOR` | `anthropic`, `openai`, `gemini`, `ollama`, `fake`… | sim (sem ela, a IA fica desligada) |
| `IA_MODELO` | `claude-sonnet-5-5`, `gpt-5`, `gemini-2.5-pro`, `llama3.1` | sim, exceto `fake` |
| `IA_API_KEY` | chave do provedor | sim, exceto `ollama`, `lmstudio` e `fake` |
| `IA_BASE_URL` | `https://api.openai.com/v1` | não (o preset define) |
| `IA_MAX_TOKENS` | `8000` | não (padrão 8000) |

`resolverConfigIa(tenantId)` (`lib/ia/config.ts`) é o único ponto que lê a configuração. Na
fase 2 ele passa a consultar primeiro a configuração do tenant e depois o ambiente, sem
mudar quem o chama.

### 3.4 Segurança e privacidade

- A chave fica só no servidor (`server-only`); nunca vai ao navegador nem aos logs.
- Os documentos selecionados são enviados ao provedor configurado. A tela de geração avisa
  isso e diz o nome do provedor antes de gerar.
- **Nunca entram como fonte:** Avaliação de R.H. (dados de gestão de pessoas), Registro de
  Stakeholders (contatos pessoais), Capa e a própria EAP.
- O texto dos documentos vai delimitado como dado, e o prompt de sistema diz que instruções
  dentro das fontes não devem ser seguidas (injeção de prompt).
- O mapa gerado é texto não confiável: é desenhado como texto puro, sem HTML nem links ativos.

### 3.5 Conexões de IA por instituição, em ordem de uso (fase 2, ADR-118)

- **Várias conexões, em ordem:** a instituição conecta quantos provedores e modelos quiser.
  Elas ficam numa **ordem de uso**: o Mapa mental usa a 1ª ativa; se ela falhar **antes de
  responder** (chave recusada, limite de uso, fora do ar, modelo inexistente), tenta a 2ª, e
  assim por diante; por último, o padrão do servidor (`gerarComReserva` em `lib/ia/reserva.ts`).
  A tela avisa a troca ("Claude falhou… Usando Gemini…") e o mapa registra quem respondeu. Uma
  falha depois que o texto começou não troca de provedor.
- **Tela:** Projeto → **Inteligência artificial** (`/projetos/:id/inteligencia-artificial`, desde a
  1.78.0/ADR-133: a configuração é de cada projeto), para o administrador e o gerente. Um card com a lista **Ordem de uso**, em **colunas com rótulos de
  tabela** (Ordem, Conexão, Modelo, Chave, Último teste, Ações): a 1ª marcada "Usada primeiro",
  o provedor com o logo, o modelo e a chave (só "Protegida": nem o final dela é exibido) em
  colunas próprias e o último teste só com ícone (✓ verde, ⚠ vermelho ou ○ cinza), que ao ser
  clicado abre o painel com o que houve, uma dica de como corrigir e "Testar de novo". Em cada conexão: arrastar ou ↑↓ para mudar a ordem, testar, editar na própria
  linha ("Salvar e testar"), liga/desliga (desativada sai da ordem) e excluir. Em telas
  estreitas, as colunas viram pares rótulo/valor. O nome automático ("Provedor · modelo") é
  mostrado só como o provedor, porque o modelo tem coluna própria.
  A linha fixa **"+ Adicionar provedor ou modelo"** no fim da lista abre o formulário ali mesmo:
  provedor (com descrição), modelo, chave ou URL, e **Conectar**, que salva e testa numa ação
  só. Se o provedor escolhido já tem chave salva, a linha vira "Outro modelo de …" e usa a mesma
  chave. Sem conexões, o formulário já vem aberto. Provedores não conectados não aparecem como
  se estivessem cadastrados.
- **Modelo explicado:** o modelo é escolhido numa lista do provedor com uma linha sobre cada
  um (o recomendado, o mais capaz, o rápido e barato; `CATALOGO_PROVEDORES[].modelos`) e a
  opção "Outro modelo…" para digitar um nome fora da lista. Serviço próprio e LM Studio só têm
  o campo de texto.
- **Novo modelo com a mesma chave:** uma conexão nova do mesmo provedor pode reaproveitar a
  chave salva de outra (`copiarChaveDe`), sem colar de novo.
- **No Mapa mental:** com mais de uma conexão ativa, a caixa de chat mostra o seletor
  **Modelo de IA** (a 1ª da ordem já escolhida). A escolhida vai na frente da ordem; o mapa
  guarda a conexão em `opcoes.conexaoId` e as ações daquele mapa começam por ela.
- **Chave restrita:** cifrada (AES-256-GCM) em `IaConexao.apiKeyCifrada`, com chave mestra
  `IA_CHAVE_CIFRA` ou derivada de `SESSION_SECRET` (HKDF). **Nunca volta para a tela, nem o
  final dela**: o servidor só informa se há chave salva (`temChave`). Campo em branco mantém a
  chave salva (no mesmo provedor).
- **Conexão com falha não é a primeira opção:** uma conexão cujo último teste falhou, ou que
  falhou numa geração real (marcada na hora por `registrarFalhaConexao`), sai da frente da
  fila: a ordem efetiva (`ordemEfetiva`) usa as que funcionam, depois o padrão do servidor e,
  só por último, as que falharam. A tela mostra a linha levemente avermelhada, o selo "Fora de
  uso" e passa o "Usada primeiro" para a primeira que funciona. A posição configurada não muda:
  ao corrigir (editar e salvar, ou testar com sucesso), a conexão volta ao lugar de antes.
- **Fora da ordem:** conexão desativada, incompleta, sem a chave que o provedor exige, com chave
  ilegível ou URL não liberada.
- **SSRF:** URL própria só para hosts em `IA_HOSTS_PERMITIDOS` (vazio = nenhum), sem usuário ou
  senha na URL, conferida ao salvar e a cada uso.
- **Auditoria:** `IA_CONEXAO_CRIAR`, `IA_CONEXAO_EDITAR`, `IA_CONEXAO_ORDEM` e
  `IA_CONEXAO_EXCLUIR` em `AuditLog`, nunca com a chave.

## 4. Fontes do projeto

`services/mapaMentalFontes.ts` lista e monta as fontes com as permissões de quem pede
(`projeto:ver` e `documentos:ver`):

| Fonte | Origem | Observação |
|---|---|---|
| Cadastro do projeto | `Project` (descrição, justificativa, objetivos, metodologia, produto, premissas, restrições) | sempre disponível |
| Termo de Abertura | versão aprovada de `CHARTER` | |
| Declaração do Escopo | versão aprovada de `ESCOPO` | |
| Canvas | versão aprovada de `CANVAS` | |
| Lições aprendidas | versão aprovada de `LICOES` | |
| Cada risco | versão aprovada de `RISCOS` | uma fonte por risco |
| Cada ata | `Ata` com ações | uma fonte por ata |

Só versões **aprovadas** entram, para o mapa partir do que a equipe validou. O conteúdo JSON é
convertido em texto legível (rótulo e valor, sem HTML, sem URLs de imagem e assinatura). O
total é limitado a 150 mil caracteres; acima disso, as últimas fontes são cortadas e a tela
avisa.

## 5. Geração

1. O usuário escolhe as fontes, o nível de detalhe (Conciso, Médio, Detalhado), o modelo de
   estrutura e, se quiser, uma instrução livre ("foque nas entregas do 2º semestre").
2. `POST /api/projetos/:projetoId/mapas-mentais` (permissão `documentos:editar`) cria o
   registro `MapaMental` com situação `GERANDO` e devolve o texto em streaming
   (`text/plain`), com o id no cabeçalho `X-Mapa-Mental-Id`.
3. A IA responde em **Markdown hierárquico** (`#` raiz, `##` ramos, `###` sub-ramos, listas
   aninhadas abaixo), com citações `[F1]` que apontam para as fontes numeradas.
4. O navegador interpreta o texto a cada pedaço e redesenha o mapa: os ramos aparecem enquanto
   chegam.
5. No fim, o servidor grava o Markdown e muda para `PRONTO`. Se o provedor falhar ou o usuário
   cancelar, grava o que chegou e muda para `ERRO` ou `CANCELADO`, com a mensagem.

Um usuário só pode ter uma geração em andamento por vez (uma geração `GERANDO` com menos de 10
min bloqueia outra).

**Modelos de estrutura:**

| Modelo | Ramos de 1º nível |
|---|---|
| Base para EAP (padrão) | Entregas e fases do projeto, decompostas em pacotes de trabalho |
| Visão geral do projeto | Objetivos, escopo, requisitos, cronograma, riscos, partes interessadas |
| Livre | A IA escolhe a organização que melhor resume as fontes |

## 6. Modelo de dados

```prisma
enum MapaMentalSituacao { GERANDO PRONTO ERRO CANCELADO }

model MapaMental {
  id          String             @id @default(cuid())
  tenantId    String
  projectId   String
  titulo      String             @db.VarChar(300)
  markdown    String             @db.Text   // fonte de verdade do mapa
  situacao    MapaMentalSituacao @default(GERANDO)
  erro        String?            @db.VarChar(1000)
  fontes      Json               // [{ ref: "F1", id, tipo, titulo }]
  opcoes      Json               // { detalhe, estrutura, instrucoes }
  provedor    String             @db.VarChar(60)
  modelo      String             @db.VarChar(200)
  criadoPorId String?
  createdAt   DateTime           @default(now())
  updatedAt   DateTime           @updatedAt
  deletedAt   DateTime?
}
```

O Markdown é a fonte de verdade: é simples de versionar, exportar e reenviar à IA nas fases
de chat e edição. A árvore desenhada é derivada dele (`lib/mapaMental/markdown.ts`).

## 7. Interface (fase 1)

Rota `/projetos/:projetoId/mapa-mental`, item "Mapa mental" no menu do projeto (visível com
`documentos:ver`).

- **Painel lateral:** botão "Novo mapa", lista dos mapas do projeto (título, data, autor,
  situação) e exclusão.
- **Novo mapa:** checklist de fontes agrupadas (marcadas por padrão as fontes principais),
  detalhe, estrutura, instrução, aviso do provedor e botão "Gerar mapa". Durante a geração,
  "Cancelar".
- **Canvas:** raiz no centro, ramos de 1º nível divididos à direita e à esquerda, cada ramo com
  sua cor; recolher e expandir um ramo; zoom (botões e Ctrl + roda) e arrasto; "Ajustar à
  tela". Citações `[F1]` aparecem como etiquetas com o nome da fonte no título.
- **Sem IA configurada:** a tela mostra quais variáveis o administrador precisa definir.
- Respeita `prefers-reduced-motion` (os ramos entram sem animação) e funciona por teclado:
  o botão de cada ramo recolhe e expande; no mapa focado, setas movem, + e − dão zoom e 0
  ajusta à tela.

## 7.1 Edição (fase 3)

- **Selecionar:** clique num tópico. Uma barra aparece acima dele com: Editar texto, Adicionar
  subtópico, Adicionar tópico ao lado, Expandir, Resumir e Regenerar com IA, e Excluir. Na raiz,
  só Editar, Adicionar subtópico e Expandir.
- **Teclado** (atalhos do Xmind): setas escolhem o tópico (↑↓ irmãos, ←→ pai e filhos conforme o
  lado); Tab cria subtópico; Enter cria tópico ao lado; F2 ou espaço editam; Delete exclui;
  Alt+↑↓ troca a ordem; Ctrl+Z desfaz; Ctrl+Shift+Z ou Ctrl+Y refaz; Esc tira a seleção.
- **Mouse:** duplo clique edita; arrastar um tópico e soltar sobre outro o torna o último filho
  dele (nunca dentro de si mesmo); arrastar o fundo move a vista.
- **Ações de IA por ramo:** `POST /api/projetos/:id/mapas-mentais/:mapaId/ramo` recebe o mapa
  como está no editor (salvo ou não), o id posicional do ramo (`0.2.1`) e a ação. A IA recebe o
  caminho do ramo, o ramo atual, o mapa inteiro (para não repetir) e as mesmas fontes da geração,
  com as mesmas referências `[Fn]`. A resposta é uma lista Markdown em streaming:
  - **Expandir:** de 3 a 6 subtópicos novos, anexados ao ramo.
  - **Resumir** e **Regenerar:** o ramo inteiro reescrito, que substitui o atual (mantém o id).
  Os tópicos aparecem enquanto chegam, destacados. No fim, a mudança entra no histórico
  (Ctrl+Z volta); em erro ou cancelamento, o mapa volta ao que era. A rota não grava nada.
- **Salvamento automático:** 1,2 s depois da última mudança, com o status "Alterações não
  salvas", "Salvando…", "Salvo" ou "Erro ao salvar" (com "Tentar de novo"). O salvamento usa a
  versão lida (`updatedAt`): se outra pessoa salvou antes, nada é sobrescrito; a tela mostra
  "Salvo por outra pessoa" e oferece "Recarregar". Sair com alterações pendentes pede
  confirmação do navegador.
- **Formato:** o editor guarda o mapa como Markdown (`lib/mapaMental/edicao.ts`,
  `arvoreParaMarkdown`): `#` raiz, `##` e `###` para os dois primeiros níveis, listas abaixo.
- **Ainda não:** cores e notas por tópico, edição simultânea em tempo real e histórico de
  versões salvas (o desfazer vale só na sessão).

## 7.2 Triagem da equipe

- Cada tópico (menos a raiz) pode ser marcado como **Entra no projeto** (✓, tecla M) ou
  **Descartado** (tecla D), pela barra de ações. A mesma marca de novo volta a "a analisar".
- Descartar um ramo descarta, na prática, tudo abaixo dele: os descendentes aparecem
  esmaecidos e riscados, com ligações tracejadas, e contam como descartados no progresso.
- O cabeçalho do editor mostra "Análise da equipe: X de Y", quantos entram e quantos foram
  descartados, com uma barra de progresso, e o botão **Ocultar descartados**.
- A marca fica no Markdown, no início do texto: `[x]` entra, `[-]` descartado (`[ ]` ou sem
  marca = a analisar). Assim a triagem é salva, versionada e exportada junto com o mapa.
- Nas ações de IA por ramo, o prompt explica as marcas e pede para não sugerir de novo o que foi
  descartado.
- A estrutura "Base para EAP" pede entregas e fases nos primeiros níveis e **tarefas concretas**
  (com verbo) nos últimos, incluindo tarefas usuais que as fontes não citam, sem fonte, para a
  equipe decidir.

## 7.3 Experiência igual à do Mapify (ajuste de 01/12/2026)

O cliente mostrou o resultado do Mapify para um pedido no formato Personagem, Ação, Contexto e
Expectativa (receita de pizza). O que mudou para ficar igual:

- **Entrada:** o campo principal é "O que você quer mapear?", com dica e botão "Usar
  exemplo". Os documentos do projeto passam a ser **contexto opcional** (nenhum marcado por
  padrão): dá para gerar só com o pedido. A organização padrão é "Livre" (segue o pedido).
- **Densidade:** no nível Médio, 5 a 7 ramos, 4 níveis, 2 a 4 filhos, com folhas que explicam o
  porquê ou o como ("Ajuda no crescimento da massa"); tópicos de até 10 palavras.
- **Visual:** tema central escuro; ramos principais em pílula de cor sólida com texto branco;
  tópicos menores pequenos (11,5 px), com fundo claro da cor do ramo; ligação curva do tema aos
  ramos e "colchete" (linha vertical perto do pai, cantos arredondados) nos níveis abaixo;
  espaçamento compacto; fundo liso; zoom no canto superior direito.
- **Barra do assistente** embaixo do mapa: **Mais conciso**, **Adicionar detalhes**,
  **Traduzir para** (português, inglês, espanhol, francês, alemão, italiano) e **Regenerar**,
  que refazem o mapa inteiro, e o campo **"Peça uma mudança no mapa"** (ex.: "separe as tarefas
  por semestre"). A IA recebe o mapa atual, o pedido original e as fontes, devolve o mapa
  completo, e o resultado entra no desfazer. As marcas de triagem são mantidas. Perguntas e
  respostas sobre o mapa (chat que só responde) ficam para a fase 4.

## 7.4 Mapa na tela inteira (ajuste de 01/12/2026)

Pedido do usuário: o mapa deve ocupar a tela toda; o painel lateral "Mapas mentais" ocupava
espaço demais.

- O painel lateral saiu. A lista de mapas virou um **seletor no topo** (título do mapa atual ▾
  → popover com os mapas, data, autor, situação e exclusão) com o botão **Novo mapa** ao lado.
- O cabeçalho do editor virou uma **barra fina flutuante** sobre o mapa: seletor, desfazer e
  refazer, análise da equipe compacta (detalhes no título e escondidos em telas estreitas),
  ocultar descartados, status de salvamento e **Tela cheia**.
- O mapa ocupa a área inteira da página; o zoom foi para o canto inferior direito e o
  "ajustar à tela" desconta a barra do topo e a do assistente.
- **Tela cheia** cobre a janela (inclusive o menu do Operum) e pede tela cheia ao navegador
  para a página inteira, para os menus em portal continuarem aparecendo; Esc sai.
- O formulário de novo mapa ocupa a mesma área, com "Voltar ao mapa".

## 7.5 Novo mapa no padrão do ChatGPT, Claude e Gemini (ajuste de 01/12/2026)

Pedido do usuário: a tela estava branca, chapada e com hierarquia ruim; deve ter um chat
embaixo, sem o aviso de envio, e o botão de gerar na linha do prompt.

- Fundo com tom suave (não branco) e um brilho da cor de destaque no topo.
- No centro: ícone, a pergunta "O que vamos mapear?" em destaque e uma linha de apoio; abaixo,
  quatro **sugestões** em cartões (tarefas para a EAP, visão geral, riscos, exemplo no estilo
  Mapify) que só preenchem o pedido, a organização e os documentos.
- Embaixo, a **caixa de chat** (elemento principal, com sombra): o pedido e, na mesma caixa, a
  linha de controles: pílula **Documentos** (popover com os documentos do projeto e contador),
  **Organização** e **Detalhe** (seletores compactos) e o botão redondo **Gerar** à direita.
  Enter gera; Shift+Enter quebra a linha. A caixa é um `FieldGroup` (foco e hover do Field.css).
- Sem o aviso "Enviado a …" no rodapé.

## 7.6 Histórico lateral recolhível (ajuste de 01/12/2026)

Pedido do usuário: a lista de mapas no topo vira um menu lateral como o do ChatGPT e do Gemini,
que pode ser fechado como o menu do Operum.

- Histórico e mapa ficam **no mesmo card**, separados só por uma linha vertical (como no
  ChatGPT); na tela cheia, o card ocupa a janela sem borda.
- Coluna de 260 px à esquerda: título "Mapas mentais" com o botão de recolher, **Novo mapa** no
  topo e os mapas agrupados por data (Hoje, Ontem, Últimos 7 dias, Últimos 30 dias, Mais
  antigos). O mapa aberto fica destacado; a lixeira aparece ao passar o mouse (sempre visível em
  telas de toque). Situação diferente de pronto aparece como etiqueta.
- Recolhido, o topo do mapa mostra "Abrir a lista de mapas" e "Novo mapa" ao lado do título. A
  escolha fica salva no navegador (`localStorage`), lida com `useSyncExternalStore` para não
  divergir da renderização no servidor.
- Em telas estreitas, o histórico abre por cima do mapa. Na tela cheia, ele continua disponível.
- Substitui o seletor com popover da seção 7.4.

## 8. Testes

- Adaptadores: leitura de SSE da Anthropic e do formato OpenAI com `fetch` simulado, erros
  HTTP com a mensagem do provedor, cancelamento.
- Registro: presets, provedor desconhecido, configuração incompleta.
- Markdown → árvore: títulos, listas aninhadas, texto parcial durante o streaming, citações.
- Layout: lados equilibrados, sem sobreposição entre irmãos, ramos recolhidos.
- Fontes: conversão de JSON em texto, exclusões obrigatórias, limite de tamanho.

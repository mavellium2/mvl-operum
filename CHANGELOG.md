# Changelog

Versionamento semântico (`MAJOR.MINOR.PATCH`). A versão exibida na UI (rodapé da
sidebar e `/sobre`) vem de `package.json` → `NEXT_PUBLIC_APP_VERSION` em `next.config.ts`.

As versões até 1.6.0 foram reconstruídas retroativamente a partir do histórico do git:
1.0.0 marca a entrada em produção na arquitetura de microsserviços, e cada marco de
funcionalidade depois disso é uma versão MINOR.

## [1.78.0] — 2026-12-22

- **Partes interessadas, Empresa/Equipe:** a coluna passa a mostrar o nome do projeto, e não mais o departamento do membro (por exemplo, "ADS, curso"). Externos com empresa cadastrada continuam com a empresa; sem empresa, mostram o projeto. Documentos já salvos que traziam o departamento passam a mostrar o projeto na tela de trabalho; as versões antigas do histórico não são alteradas.
- **Partes interessadas, Telefone/Celular:** a coluna mudou de nome e a digitação deixou de embaralhar o número ("14…" virava "41…", "98…" virava "89…"). O cursor agora acompanha a máscara, no começo, no meio e no fim do número. Isso resolve também o erro "Telefone inválido" ao gravar, que vinha do número digitado fora de ordem.
- **Redefinir a senha de quem está na equipe:** administrador e gerente do projeto ganham **Redefinir senha** no painel de cada pessoa (membro interno ou externo com login), sem depender do e-mail dela. Há gerador de senha e cópia; por padrão a pessoa precisa criar uma nova no próximo acesso. A troca encerra as sessões e revoga os tokens da conta, e fica na auditoria (sem a senha). O gerente não redefine a senha de administrador, do operador da plataforma nem a própria; externo sem login precisa antes de um login.
- **IA, passo a passo da chave:** ao escolher o provedor (Anthropic, OpenAI, Gemini, Groq, OpenRouter, DeepSeek, Mistral, compatível com OpenAI, Ollama e LM Studio), um bloco **Como gerar a chave de API** mostra os passos, o link da página do provedor e os avisos de custo e de segurança.
- **IA por projeto:** a configuração de Inteligência artificial passou da instituição para cada projeto. O menu **Inteligência artificial** fica dentro do projeto (administrador e gerente configuram) e vale só para ele: conexões, ordem de uso, testes e chaves próprios; o padrão do servidor continua como último recurso. O item saiu da Administração e o endereço antigo leva aos projetos. **Atenção:** a migration apaga as conexões de IA cadastradas até agora na instituição (por decisão do usuário), então cada projeto precisa conectar o seu provedor.
- **Segurança das dependências:** `mysql2` 3.25.0 (GHSA-f763-mv98-7rv9, via Prisma), `papaparse` 5.7.1 (GHSA-2m3w-6mh6-8j3w) e `parse5` 8.1.1 (GHSA-wp8c-jm64-5g84, via jsdom) fixados por `overrides` na raiz e nos serviços que usam o Prisma; lockfiles atualizados. Os Dockerfiles que instalam o CLI do Prisma passam a fixar `mysql2` 3.27.0 (antes 3.24.2, apontado pelo Trivy).
- Uma migration (`ia_conexoes_por_projeto`); sem dependências novas.

## [1.77.1] — 2026-12-18

- **Importar projetos:** o pacote deixa de ser recusado com "caminho de arquivo inválido" quando há arquivos fora das pastas previstas (por exemplo, assinaturas) ou com barra dupla no caminho. Se um caminho for mesmo inválido, a mensagem diz qual é.
- **Segurança:** `vite` atualizado para 8.3.7 (alerta crítico GHSA-p4f5-76q4-ffq7, no servidor de desenvolvimento).

## [1.77.0] — 2026-12-11

- **Exportar e importar projetos entre instituições:** nova tela **Exportar e importar** (menu Plataforma, só para o operador da plataforma). Escolha a instituição de origem, marque um ou mais projetos e baixe um pacote `.zip` com tudo que depende deles: equipe e contas, funções e departamentos, partes interessadas, sprints, cards (responsáveis, tags, comentários, tempo, movimentações e anexos), documentos com todas as versões, atas, riscos, EAP, planilha de custos com histórico, mapas mentais (versões, comentários e conversa), arquivos do projeto, logos e assinaturas. Senhas, MFA, tokens e chaves de IA nunca saem.
- **Importação com análise antes de gravar:** na outra instituição, **Analisar pacote** mostra o que será criado e o que será reaproveitado; **Importar** grava tudo numa única transação. Nada é sobrescrito: projeto com nome repetido vira "Nome (importado)". Pessoas casam pelo e-mail; quem não existir recebe uma conta nova como membro, com senha provisória que ninguém conhece e troca obrigatória, e entra por "Esqueci a senha". Funções, departamentos e modelo de EAP faltantes são criados. Cards e sprints excluídos não vão no pacote.
- **Excluir projeto sem travas:** a exclusão deixou de exigir que o projeto esteja vazio. Basta confirmar: o projeto some para todos (exclusão lógica, os dados continuam no banco) e ninguém mais acessa. Saem a verificação de sprints, cards, tempo, atas, documentos e membros e o aviso de bloqueio.
- **Excluir usuário não trava por projeto excluído:** os vínculos de uma conta com projetos já excluídos deixaram de contar (membro, papel, cards, horas, comentários, atas, versões de documentos…). Só o que ainda existe impede a exclusão; os registros dela nos projetos excluídos saem junto com a conta.
- **Dependência nova:** `fflate` (zip em fluxo, sem manter o pacote inteiro na memória). Limite de 1 GB por pacote (`PACOTE_PROJETO_MAX_MB`). Sem migrations.

## [1.76.1] — 2026-12-10

- **Termo de Abertura que não abria:** com certos textos longos, a página caía com "This page couldn't load". A divisão do texto entre as folhas alternava entre dois pontos de corte sem parar. Agora o corte converge e há um limite de passadas. A correção vale para todos os documentos em folha.
- **Erro contido no documento:** se um documento falhar ao ser desenhado, aparece um aviso no lugar dele, com "Tentar novamente", e o menu continua utilizável.

## [1.76.0] — 2026-12-09

- **Permissões pelo gerente:** o gerente passa a ajustar (permitir, negar ou voltar a herdar) as permissões dos membros ativos do projeto dele, na seção "Permissões neste projeto" da tela de Stakeholders. Vale só para o projeto dele e não alcança contas de administradores; as permissões das funções e os ajustes gerais continuam só do administrador. Cada ajuste é auditado com a marca "por gerente".
- **Segurança:** `unzipper` (usado pelo `exceljs`) atualizado para a 0.12.5, que corrige uma falha de gravação arbitrária de arquivos em zip (GHSA-2756-j7rr-9464, severidade alta).

## [1.75.0] — 2026-12-09

- **Stakeholders, cargos pelo gerente:** o gerente do projeto passa a alterar os cargos (funções) dos membros da equipe e dos externos do projeto, antes só do administrador. O papel de gerente e o e-mail de login continuam só do administrador; "Gerente de Projeto" não é atribuído por aqui. O gateway da API também aceita `cargos` de quem tem gestão de equipe.
- **Painel de cadastro de membro/stakeholder:** o formulário aberto pelo "+" em Partes Interessadas (e pelo seletor de membro dos documentos) não fica mais espremido; o card cresce até a altura da janela, só os campos rolam e o rodapé com Salvar segue visível.

## [1.74.0] — 2026-12-04

- **Stakeholders, remuneração pelo gerente:** o gerente do projeto passa a alterar a remuneração mensal e as horas por dia da equipe ativa (inclusive as próprias) e dos externos do projeto. E-mail de login, cargos, papel de gerente e a conta de um administrador continuam só com o administrador. Cada mudança de valor fica na auditoria, com o antes e o depois.
- **Partes interessadas na aparência Sempre escuro:** ao passar o mouse ou preencher um campo na folha (como Observações), o fundo não fica mais escuro sob o texto escuro. Vale para os campos de todos os documentos em folha.

## [1.73.1] — 2026-12-04

- **Sprint, prioridade do card:** a opção escolhida agora fica destacada (cor da prioridade, contorno e um ✓) e é anunciada como selecionada para leitores de tela. Antes, o estilo do botão de vidro cobria a cor e não dava para saber qual prioridade estava marcada. Vale também para a prioridade na Planilha de Custos.
- **Card, datas iguais às da Planilha de Custos:** a seção Datas mostra "Previsto" (a Data Prevista da planilha, que continua editável no card e alimenta o aviso de atraso) e "Realizado" (a Data de Realização da planilha, só leitura). O campo "Início" saiu da tela; datas de início já gravadas são preservadas.
- **Sprint, ordem dos cards:** ao concluir ou reabrir uma tarefa pela Planilha de Custos, o card entra na coluna na ordem dos códigos da EAP (1.1.1, 1.1.2, 1.1.3…), em vez de ir para o fim.

## [1.73.0] — 2026-12-03

- **Links da web como fonte:** botão **Link** no novo mapa (até 5 páginas). O Operum lê o texto ao gerar, guarda uma cópia no mapa (com o endereço para conferir) e a IA cita a página como as outras fontes. Páginas com login, que dependem de JavaScript ou PDFs não são lidos.
- **Segurança:** só endereços `https` públicos; a rede interna é bloqueada também em redirecionamentos, com limite de 2 MB e 15 segundos.
- Quando o pedido de geração é recusado, o formulário volta preenchido.

## [1.72.0] — 2026-12-03

- **Perguntar ao mapa:** botão **Perguntar** embaixo do mapa abre uma conversa que responde com base no mapa e nas fontes, citando de onde veio. Perguntar nunca altera o mapa; cada sugestão entra só pelo **Adicionar ao mapa**, e dá para desfazer.
- A conversa é de cada pessoa, por mapa, guarda as últimas 40 mensagens e pode ser limpa.
- **Pedir mudança agora tem prévia:** o mapa mostra o resultado, com a lista do que entra e sai, e só muda ao clicar em **Aplicar**.

## [1.71.0] — 2026-12-03

- **Mapa mental pelo MCP:** o assistente conectado ao Operum (Claude, ChatGPT etc.) lista e abre mapas, lê as fontes do projeto, cria e atualiza mapas e leva para a EAP com prévia e confirmação, sem precisar de chave de IA no Operum. Mapas gravados assim aparecem com **criado por MCP**.
- Atualizar um mapa pelo MCP recusa versão antiga e não apaga notas, comentários, responsáveis, motivos ou vínculos com a EAP sem confirmação.
- Valem as mesmas permissões e exclusões da tela (Avaliação de R.H., Stakeholders, Capa e EAP nunca são fontes).

## [1.70.0] — 2026-12-02

- **Mapa mental, nota por tópico:** na barra do tópico (ou tecla **N**) abre um painel com uma nota curta, salva sozinha. A nota aparece como ícone no tópico, entra na busca e no histórico, e vai para a descrição do item criado ao levar para a EAP.
- **Mapa mental, comentários:** cada tópico tem comentários, com **@menção** de membros do projeto. Quem é mencionado recebe notificação, e o responsável pelo tópico é avisado de comentários novos; o link leva direto ao tópico. Quem só pode ver o mapa também comenta. O autor, ou quem edita o mapa, pode excluir.
- **Mapa mental, responsável:** dá para atribuir um membro do projeto à análise de um tópico (com notificação) e filtrar **Meus tópicos**.
- **Atualização do banco:** aplicar a migration `20261202130000_mapa_mental_comentarios`.

## [1.69.0] — 2026-12-02

- **Mapa mental, PDFs como fonte:** os PDFs de **Pesquisas** aparecem em **Documentos** (nunca marcados por padrão), e **Enviar PDF** ali mesmo guarda o arquivo em Pesquisas e já o marca. O texto é lido no servidor, uma vez por arquivo. Limite de 20 MB e 200 páginas; PDF digitalizado (só imagem) ou com senha é recusado com aviso.
- **Mapa mental, texto colado:** **Colar texto** usa até 5 textos avulsos (100 mil caracteres no total) como fonte daquele mapa, sem virar documento do projeto. Em **Fontes do mapa** dá para reler o que foi colado.

## [1.68.0] — 2026-12-02

- **Mapa mental, apresentar:** **⋯ → Apresentar** mostra o mapa em tela cheia: a visão geral e depois um ramo por vez, com setas, espaço ou passador de slides. O que foi descartado não aparece.
- **Mapa mental, importar e duplicar:** **Importar Markdown** (na lista de mapas) cria um mapa de um arquivo em títulos ou listas, como o exportado pelo Operum. **⋯ → Duplicar mapa** cria uma cópia com o estilo e a triagem, sem o vínculo com a EAP.
- **Mapa mental, idioma:** o novo mapa permite escolher o idioma já na geração (português, inglês, espanhol, francês, alemão ou italiano).
- **Mapa mental, lista e atalhos:** **⋯ → Ver em lista** mostra os tópicos em ordem de leitura e leva ao escolhido; **⋯ → Atalhos do teclado** lista os atalhos.
- **Mapa mental, triagem:** no selo da análise dá para mostrar **Só o que entra** ou **Falta analisar**; tópicos com decisão ganham **Anotar o motivo**, também para os que entram.

## [1.67.1] — 2026-12-03

- **Segurança, imagens:** o deploy da 1.67.0 foi barrado pelo Trivy. As imagens dos sete serviços deixam de carregar o pnpm baixado pelo corepack durante o build (e o `tar` vulnerável embutido nele), e todas as imagens atualizam o BusyBox do Alpine (CVE-2026-140044). Nenhuma exceção nova no scanner; o código da aplicação não muda.

## [1.67.0] — 2026-12-02

- **Mapa mental, fontes clicáveis:** as etiquetas "F1" viraram um ícone discreto no tópico, com o nome do documento ao passar o mouse. O clique (ou **Fontes do mapa**, no menu **⋯**) abre a lista das fontes, com quantos tópicos citam cada uma, o link para abrir no Operum e o aviso quando um documento **mudou ou saiu** desde a geração. Mapas gerados antes desta versão só detectam documento removido ou com versão nova no nome.
- **Mapa mental, busca:** lupa no canto do mapa (ou **Ctrl+F**) procura nos tópicos sem diferenciar acento e maiúsculas, destaca os resultados, leva ao tópico e abre o ramo recolhido. Enter e Shift+Enter andam entre eles.
- **Mapa mental, triagem com rastro:** descartar um tópico agora pede o **motivo**. O Operum registra quem decidiu e quando (carimbo do servidor), mostra na dica do tópico e reúne tudo em **Resumo e motivos** (no selo da análise), por ramo, com **Baixar resumo** em Markdown para a reunião da equipe.
- **Mapa mental, quem só visualiza:** passa a ver o mapa com o estilo e a triagem salvos e ganha busca, resumo da análise e o histórico de versões (sem restaurar nem salvar).
- **Mapa mental, celular e tablet:** zoom com pinça (dois dedos) e botões maiores na barra do tópico em telas de toque.

## [1.66.0] — 2026-12-02

- **Mapa mental, tela mais limpa:** o topo virou uma faixa fina acima do mapa, com o salvamento num ícone, a análise da equipe num selo (o detalhe e "Ocultar descartados" abrem ao clicar) e histórico, exportar e tela cheia no menu **⋯**. Desfazer e refazer ficam no canto inferior esquerdo, o zoom virou um controle compacto no canto superior direito, o assistente ocupa uma linha (as ações no mapa inteiro aparecem ao usar o campo ou no ✨) e as bolinhas de recolher só aparecem no tópico sob o mouse, selecionado ou focado, ou em ramo recolhido.
- **Mapa mental, mais espaço e leitura:** a tela ocupa a área inteira, sem a moldura de card, e o menu do Operum fica recolhido enquanto ela está aberta (voltando ao que era ao sair). Os dois lados do mapa são equilibrados pela altura; um mapa grande demais para ler abre com o 3º nível recolhido, com **Expandir tudo** no controle de zoom; trocar estrutura ou estilo enquadra de novo; recolher um ramo não faz o mapa pular. Cores dos subtópicos mais firmes, ligações em cor cheia, análise em anel e **Levar para a EAP** em destaque.
- **Mapa mental, correções:** em **Levar para a EAP**, marcar um ramo como "entra no projeto" agora leva tudo o que está abaixo dele (menos o descartado); antes, um ramo marcado sem subtópicos marcados não levava nada. A análise da equipe conta do mesmo jeito. Além disso, quando a sessão expirava durante a edição, o salvamento falhava com "An unexpected response was received from the server" e a tela ficava presa; agora avisa, mantém as mudanças e oferece **Tentar de novo**. Clicar em qualquer área vazia do mapa fecha a barra de ações do tópico (antes, só fora da área ocupada pelo mapa).
- **Mapa mental, levar para a EAP:** depois da triagem, o botão **Levar para a EAP** abre uma prévia com o que será criado e os códigos: os ramos principais viram fases (cada uma com sua sprint) e as folhas viram cards em "A Fazer". Dá para levar só o que a equipe marcou como "entra" ou também o que não foi analisado, tirar itens, escolher até que nível levar (o que passar vira checklist na descrição do card), reordenar as fases novas e escolher depois de qual fase existente entram. Só acrescenta: fases de mesmo nome são mescladas, nada é apagado, levar de novo não duplica, e a prévia avisa quando itens existentes mudam de código. Quem pode editar a EAP e criar cards vê o botão; a IA não participa. Tópicos já levados mostram a etiqueta **EAP**.
- **Mapa mental, exportar:** **Exportar** (no menu **⋯**) com imagem (PNG), PDF (pela impressão do navegador), vetor (SVG), texto (Markdown) e arquivo do **Xmind**, com a opção de incluir os descartados e as citações. Tudo é gerado no navegador.
- **Mapa mental, identificação dos tópicos:** cada tópico passa a ter um identificador que sobrevive a edições e às ações da IA, base para o vínculo com a EAP. Mapas antigos são convertidos no primeiro salvamento.
- **Mapa mental, formatos e estilos:** painel **Formato** ao lado do mapa, como no Mapify, com a mudança aparecendo na hora:
  - estruturas **Mapa mental**, **Gráfico lógico** (direita ou esquerda), **Gráfico de árvore**, **Linha do tempo**, **Espinha de peixe** e **Grade**;
  - estilos dos tópicos **Blocos**, **Linhas**, **Contorno**, **Pílulas**, **Ângulos** e **Colchetes**, com miniaturas;
  - paletas, cor única, **cor de fundo** (o cinza do Mapify é o padrão) e fonte (do sistema, Montserrat, Roboto, Arvo ou Noto Serif);
  - **Adicionar numeração** (1., 1.1, sem repetir a numeração digitada no texto) e **Justificar alinhamento dos tópicos**.
  Cada tópico pode ter cor própria (herdada pelo ramo) e texto em negrito, itálico, sublinhado, riscado, em maiúsculas ou em outro tamanho (Ctrl+B, Ctrl+I, Ctrl+U). Tudo fica salvo no mapa e vale na imagem, no PDF e no SVG exportados.
- **Mapa mental, histórico:** **Histórico de versões** (no menu **⋯**) lista as versões do mapa, com autor, data e o que mudou. As modificações são guardadas sozinhas (edições seguidas da mesma pessoa em 10 minutos viram uma versão), além de cada geração e importação para a EAP. **Salvar versão** dá um nome ao estado atual: fica aprovada para quem aprova documentos e pendente para os demais. Cada versão tem pré-visualização e **Restaurar**, que antes guarda o estado atual, mantém o vínculo com a EAP e não apaga nada.
- **Mapa mental, gaveta Levar para a EAP redesenhada:** opções num cartão, resumo em números, fases recolhíveis com posição e ordem, avisos agrupados e atalho para incluir os não analisados. Numeração digitada no texto do tópico ("1.2 …", "3) …") não é levada para o nome na EAP.
- **Planilha de custos, nome editável na linha:** clicar no nome da atividade (ex.: "1.1.1 Necessidade dos clientes") edita ali mesmo na tabela. Enter confirma e desce, Tab confirma e vai para a próxima célula, Esc descarta. Os detalhes continuam no botão ao lado do nome; com o painel já aberto, ele acompanha a linha em edição. Sem permissão de mudar a EAP, o clique no nome continua abrindo os detalhes.
- **Planilha de custos, setas no texto:** dentro de um campo, ← → andam no texto e só passam para a célula ao lado num novo toque com o cursor já na ponta (antes, saíam do campo com o texto selecionado). ↑ ↓ continuam mudando de linha.
- **Banco:** nova coluna `MapaMental.arvore` (migration `20261202090000_mapa_mental_arvore`) e nova tabela `MapaMentalVersao` (migration `20261202110000_mapa_mental_versoes`).

## [1.65.0] — 2026-12-01

- **Mapa mental com IA (fase 1):** nova tela "Mapa mental" no menu do projeto, na experiência do Mapify. O usuário escolhe as fontes (cadastro do projeto, Termo de Abertura, Declaração do Escopo, Canvas, Lições aprendidas, riscos e atas), a estrutura ("Base para EAP", "Visão geral do projeto" ou "Livre"), o nível de detalhe (Conciso, Médio, Detalhado) e uma instrução opcional. A IA lê as fontes e o mapa aparece na tela enquanto é gerado: tema no centro, ramos coloridos dos dois lados, citação da fonte em cada item, recolher e expandir ramos, zoom e arrasto. Os mapas ficam salvos no projeto. A IA não mexe na EAP: o mapa é a base para o usuário montá-la. Só documentos aprovados entram; Avaliação de R.H. e contatos de stakeholders nunca são enviados.
- **Mapa mental, edição (fase 3):** quem edita documentos pode mudar o mapa como no Mapify e no Xmind. Clicar num tópico abre uma barra de ações: editar texto, adicionar subtópico ou tópico ao lado, excluir e as ações de IA **Expandir** (cria subtópicos novos a partir das fontes), **Resumir** e **Regenerar** o ramo. Os tópicos da IA aparecem enquanto chegam, e Ctrl+Z desfaz. Duplo clique edita; arrastar um tópico sobre outro o move; atalhos de teclado do Xmind (Tab, Enter, F2, Delete, setas, Alt+↑↓). As mudanças são salvas sozinhas depois de uma pausa; se outra pessoa salvou o mesmo mapa antes, nada é sobrescrito e a tela oferece recarregar.
- **Mapa mental, triagem da equipe:** como o cliente usa o mapa como "norte" das tarefas e separa o que entra no projeto antes de montar a EAP, cada tópico pode ser marcado como **Entra no projeto** (✓, tecla M) ou **Descartado** (tecla D). Ramos descartados ficam esmaecidos e riscados com tudo o que está abaixo; o cabeçalho mostra quantos tópicos já foram analisados, quantos entram e quantos saem, e permite ocultar os descartados. A geração "Base para EAP" agora termina em tarefas concretas, e as ações de IA não sugerem de novo o que a equipe descartou.
- **Mapa mental igual ao Mapify:** o campo principal agora é "O que você quer mapear?", para escrever o pedido como no Mapify (personagem, ação, contexto e expectativa); os documentos do projeto viraram contexto opcional. O mapa ficou com o visual e a densidade do Mapify: tema central escuro, ramos em cores sólidas, tópicos compactos com ligações em colchete e folhas que explicam o porquê de cada item. Embaixo do mapa, a barra do assistente traz **Mais conciso**, **Adicionar detalhes**, **Traduzir para** e **Regenerar** para o mapa inteiro, e um campo para pedir qualquer mudança ("separe as tarefas por semestre"), tudo com desfazer.
- **Mapa mental na tela inteira:** o mapa ocupa toda a área, com uma barra fina no topo (desfazer, análise da equipe, status de salvamento) e o botão **Tela cheia**, que esconde também o menu do Operum. Os mapas do projeto ficam num histórico lateral como o do ChatGPT e do Gemini (Novo mapa no topo, mapas por data, lixeira ao passar o mouse), que se recolhe como o menu do Operum e lembra a escolha.
- **Novo mapa com cara de chat:** a tela de novo mapa segue o padrão do ChatGPT, do Claude e do Gemini. No centro, a pergunta "O que vamos mapear?" e sugestões prontas (tarefas para a EAP, visão geral, riscos, exemplo do Mapify); embaixo, a caixa de chat com os documentos, a organização, o detalhe e o botão Gerar na mesma linha do pedido. Enter gera o mapa.
- **Provedores de IA pelo sistema, em ordem de uso:** em Administração → **Inteligência artificial**, o administrador da instituição conecta quantos provedores e modelos quiser (Claude, OpenAI, Gemini, Groq, OpenRouter, DeepSeek, Mistral, Ollama, LM Studio ou serviço compatível) e define a **ordem de uso**, arrastando ou com as setas. O Mapa mental usa a 1ª; se ela falhar antes de responder (chave recusada, limite de uso, fora do ar), passa sozinho para a próxima e avisa; por último, o padrão do servidor. A linha **"+ Adicionar provedor ou modelo"** fica sempre no fim da lista e abre o formulário ali mesmo (provedor, modelo, chave e Conectar, que salva e testa). O modelo é escolhido numa lista explicada (o recomendado, o mais capaz, o rápido e barato) ou digitado em "Outro modelo…", e **outro modelo do mesmo provedor** reaproveita a chave salva. A lista tem colunas com rótulos (Ordem, Conexão, Modelo, Chave, Último teste, Ações) e permite testar, editar na própria linha, desativar ou excluir cada conexão. No Mapa mental, com mais de uma conexão, a caixa de chat ganha o seletor **Modelo de IA**. Cada conexão aparece com o logo do provedor (traçados do LobeHub Icons, MIT). A chave fica cifrada e **nunca é exibida** (nem o final): a tabela mostra só "Protegida". O último teste é um ícone (✓ verde, ⚠ vermelho ou ○ cinza) que, ao ser clicado, mostra o que aconteceu e como corrigir. **Conexão com falha fica fora da frente da fila**: a linha fica avermelhada com o selo "Fora de uso", o Mapa mental usa a próxima, e uma falha numa geração real marca a conexão sozinha; ao corrigir e testar, ela volta à posição dela. Endereços próprios (Ollama, LM Studio) só para hosts liberados em `IA_HOSTS_PERMITIDOS`. Tudo fica na auditoria, sem a chave. Nova tabela `IaConexao`.
- **IA plugável:** qualquer provedor pode ser conectado pelas variáveis `IA_PROVEDOR`, `IA_MODELO`, `IA_API_KEY` e, opcionalmente, `IA_BASE_URL` e `IA_MAX_TOKENS`: Claude (Anthropic), OpenAI, Gemini, Groq, OpenRouter, DeepSeek, Mistral, modelos locais (Ollama, LM Studio) ou qualquer serviço compatível com OpenAI. Sem dependência nova de produção. Sem `IA_PROVEDOR`, a tela avisa que a IA está desligada.
- **EAP, atalhos invertidos:** com um elemento selecionado, **Enter** cria um filho e **Tab** cria um irmão (antes era o contrário). Durante a edição do nome, Tab confirma e cria um irmão, e Enter só confirma. Shift+Tab continua voltando ao pai. Menus, ajuda e dica da tela mostram os novos atalhos.
- **Menu Documentação só expande:** clicar em "Documentação" no menu do projeto agora apenas abre ou fecha a lista de documentos, sem abrir nenhuma tela. A tela abre quando a pessoa escolhe um documento.
- **Planilha de custos, painel acompanha a atividade nova:** com o painel de detalhes aberto, criar uma atividade (pelo "+" da linha ou da macrofase) passa o painel para a atividade recém-criada. Com o painel fechado, nada muda.
- **EAP mantém a seleção:** ao voltar para a EAP depois de trocar de janela (Alt+Tab, outra aba) ou de tela no Operum, a fase ou o elemento selecionado continua selecionado, e os atalhos funcionam sem clicar de novo. Antes, a atualização da árvore ao voltar limpava a seleção.
- **Planilha de custos, Ctrl+Z de verdade:** Ctrl+Z (ou o botão Desfazer) volta a última alteração em campos, elaboradores, nomes e estrutura (criar, mover, excluir). Antes o histórico era apagado a cada salvamento automático e, na prática, não desfazia nada. Campos e nomes já salvos voltam ao valor anterior e são salvos de novo; digitação seguida no mesmo campo volta de uma vez; mudanças de estrutura só desfazem enquanto pendentes (depois, pelo Histórico da planilha).
- **Planilha de custos, elaborador em lote:** cada atividade tem um círculo de seleção (Shift+clique marca um intervalo; o círculo da macrofase marca todas dela). Com atividades selecionadas, uma barra embaixo permite marcar ou desmarcar um elaborador em todas de uma vez, sem tirar os outros elaboradores de cada linha. Esc limpa a seleção, e o lote volta inteiro com um Ctrl+Z.
- **Planilha de custos, teclado como no Excel:** Enter desce para a célula de baixo (Shift+Enter sobe); Tab e Shift+Tab andam pelas células editáveis da linha e passam para a linha seguinte, sem parar nos botões; as setas mudam de célula (← → saem do campo com o texto todo selecionado ou o cursor na borda); Esc volta a célula ao valor de antes da edição; F2 edita sem apagar o conteúdo; Ctrl+D copia o valor da célula de cima e, com atividades selecionadas, copia o da primeira para as outras (um passo do Ctrl+Z). Alt+↓ abre a lista de elaboradores e o calendário, que agora fecha quando o foco vai para outra célula. Os atalhos estão na ajuda (?) da planilha.
- **Planilha de custos, erro "Elaborado por aceita só membros ativos":** a linha podia guardar um elaborador que saiu do projeto (não aparece na lista, mas ia junto ao salvar) e o servidor recusava a linha inteira. Agora quem saiu é retirado ao salvar e a alteração passa.
- **Aparência inicial, aviso de script no console (de novo):** a correção da 1.64.0 não bastava: o aviso "Encountered a script tag while rendering React component" voltava sempre que o `<head>` era redesenhado no navegador (recarregamento do `next dev` ou divergência de hidratação em outra parte da página). O script da cor inicial agora só existe no HTML do servidor (`ScriptDoServidor`); o navegador não cria a tag, e a cor continua aplicada antes da hidratação.
- **Teste de conexão de IA com modelos de raciocínio:** o teste pedia no máximo 20 tokens, e os modelos com raciocínio (Gemini 2.5) gastavam esse limite pensando e devolviam texto vazio, o que aparecia como falha mesmo com a chave certa. O limite agora é folgado e um texto vazio sem erro do provedor conta como conexão aceita. No Gemini, o `gemini-2.5-flash` (que funciona no plano gratuito) passa a ser o recomendado.
- **Segurança, dependências:** `cross-spawn` 7.0.6 → 7.1.2 por `overrides` na raiz e nos seis serviços que o usam (GHSA-ghv9-86vm-4v8m, injeção de comando no Windows, via `@modelcontextprotocol/sdk` e `prisma`), e `http-proxy-middleware` do api-gateway 3.0.7 → 3.0.11 (GHSA-hvp5-3mrg-q5hg, queda do gateway sem autenticação por um `Upgrade` seguido de reset de conexão). Os dois avisos reprovavam o `pnpm audit` de todas as PRs; só os locks mudam (e o mínimo da dependência do gateway), na mesma linha de versão. Também endurecida a limpeza de tags HTML dos textos enviados à IA (alertas do CodeQL) e o JSON colado no script da aparência inicial.
- **Banco:** nova tabela `MapaMental` (migration `20261201120000_mapa_mental`).


## [1.64.0] — 2026-11-25

- **Gerente cria a própria equipe:** o professor (administrador) cria o projeto e o gerente, e o gerente cadastra os demais membros em Stakeholders, inclusive criando o login (e-mail e senha, troca no 1º acesso). Antes só o administrador criava membros da equipe. A conta nunca nasce como administrador, o e-mail continua único por instituição e a criação é auditada (`USUARIO_CRIAR`, com `porGerente`). O gerente também cria o login de um contato externo ao mudá-lo para a equipe.
- **Stakeholders, adicionar pessoa:** ao clicar no campo "Adicionar pessoa", a lista já mostra todos os usuários e contatos disponíveis (e rola). Ao digitar, filtra por nome, sobrenome ou e-mail, em qualquer ordem. Se o nome não existir, aparece "Criar «nome»": o gerente cria como externo e o administrador também na equipe (que exige criar o login). Antes, o gerente via só "Nenhuma pessoa encontrada". Esc fecha a lista.
- **Avaliação de R.H., títulos das rodadas editáveis:** o gerente renomeia cada rodada (ícone de lápis) conforme a terminologia da sua organização, já que AC e AF são termos da Fatec. Vazio volta ao título padrão. Nova coluna `Project.avaliacaoRhTitulos` e `PATCH /api/projects/:id/avaliacao-rh/rodadas`.
- **Avaliação de R.H., rádios centralizados:** na edição, as bolinhas dos critérios a partir de "Senso de responsabilidade" ficavam no topo da célula; agora ficam centralizadas como as primeiras. O documento exportado mantém a posição do X do modelo.
- **EAP sem o aviso "Alterações não salvas preservadas" ao montar a estrutura:** a sincronização EAP ↔ sprints (que roda ao abrir a EAP, a planilha, o quadro e os documentos, inclusive na tela de outro membro) grava o vínculo de card/sprint nos itens e avança a versão da EAP. O salvamento automático seguinte de quem estava editando dava conflito, e a mesclagem tratava título e propriedades como um bloco só, então renomear um item recém-ligado a um card virava "conflito". Agora a mesclagem é por campo (título, layout, estilo e cada propriedade), e o editor resolve sozinho o conflito sem sobreposição: busca a versão atual, reaplica as edições e salva de novo. O painel só aparece quando o mesmo campo mudou dos dois lados.
- **Fotos e Vídeos mais rápido:** cada foto da grade e da lista agora aparece numa miniatura reduzida (480 px, WebP), gerada uma vez e guardada no storage, por uma URL estável do Operum com cache de 1 dia no navegador. Antes, a grade baixava a foto original (no teste, de 22 a 26 MB cada; a miniatura tem cerca de 25 KB), e de novo a cada visita, porque a URL assinada mudava. Nova dependência de produção: `sharp` 0.35.5 (a mesma versão que o Next já usava). As miniaturas de vídeo só começam a carregar quando o bloco chega perto da tela.
- **Documentação mais rápida:** a página só carrega a lista de atas (com presentes, ações e anexos) quando a tela de Atas está aberta, e as consultas independentes rodam em paralelo. Nos formulários (Escopo, Riscos, Lições, Canvas, Avaliação de R.H.), o rascunho é pedido junto com os dados do projeto, não depois.
- **Páginas do projeto com menos consultas:** o projeto e as permissões são lidos uma vez por carregamento, em vez de repetidos no título da aba, no layout e na página.
- **Atas mais leves no navegador:** a prévia da ata deixou de carregar a biblioteca de geração de Word; ela só é baixada ao exportar.
- **Aparência inicial sem aviso no console:** o script que aplica a cor do tema antes da hidratação virou um `<script>` comum no `<head>` do layout raiz. O `<Script strategy="beforeInteractive">` era recriado no cliente e o React acusava "Encountered a script tag while rendering React component".

## [1.63.0] — 2026-11-24

- **Avaliação de R.H.:** nova seção na Documentação, no modelo "15 - Avaliação R.H." do professor. Cada integrante ativo da equipe tem uma avaliação na 1ª Avaliação (AC) e outra na 2ª Avaliação (AF), com os 12 critérios do modelo, as frases de cada critério e uma marca por conceito (Fraco, Regular, Bom, Ótimo), além de observações, nota final e data. O documento usa o mesmo fluxo de rascunho, versões, aprovação, histórico e exportação em PDF/Word dos demais formulários. Por tratar dados de gestão de pessoas, só o gerente do projeto e o administrador veem e editam as avaliações; a lista mostra o andamento de cada rodada.
- **Avaliação de R.H., folha igual ao modelo e duas rodadas ou mais:** o título, o quadro de identificação (participante, versão, nota final digitada pelo gerente, data e assinatura do gerente) e a tabela "Lista" seguem o PDF do professor. Os integrantes são avaliados duas vezes ou mais no semestre: a 1ª é AC, a 2ª é AF e as seguintes aparecem como 3ª, 4ª Avaliação etc. (até 10). O gerente ou o administrador abre a próxima avaliação por um botão, e as colunas rolam na horizontal. O item "Avaliação de R.H." some do menu para quem não é gerente nem administrador.
- **Canvas, formatação do cabeçalho:** Projeto, Solicitante e GP passam a habilitar a barra de Formatação (negrito, itálico, sublinhado e alinhamento), também no PDF e no Word.
- **Canvas, Estratégia de Condução e Comunicação:** o bloco Estratégia de Condução vem do campo de mesmo nome da Declaração do Escopo, inclusive de um rascunho ainda não aprovado do próprio autor, mantendo formatação, listas e subitens. Um Canvas já criado acompanha a Declaração enquanto o bloco estiver vazio ou igual ao último texto copiado; o que a pessoa editar à mão prevalece. O bloco Comunicação recebe só os itens que falam de comunicação (por exemplo, "Os canais de comunicação serão:" com e-mail, WhatsApp, MS Teams e celular); se nada for reconhecido, fica vazio para preenchimento manual.
- **Canvas, Word:** a exportação sai igual à folha, em uma página, com a grade de 13 blocos, os ícones, os post-its com o canto dobrado e os textos alinhados.
- **Avaliação de R.H., excluir uma rodada:** a última rodada, da 3ª em diante, tem um botão de lixeira com confirmação. A 1ª (AC) e a 2ª (AF) são fixas, e só a última pode ser excluída, para a numeração seguir em sequência. Nada é apagado do histórico: as versões da rodada ficam preservadas, as propostas ainda pendentes são recusadas e os rascunhos em andamento são descartados. A exclusão entra no registro do projeto, e uma rodada aberta de novo depois começa vazia.
- **Criar projeto já com o gerente:** no campo Gerente das Propriedades do projeto, digitar um nome que não existe oferece "Criar e designar como gerente". Um cadastro rápido (nome, e-mail, senha inicial e troca de senha no 1º acesso) cria o usuário e já o designa, sem sair do formulário, na criação e na edição do projeto. Só o administrador vê a opção.
- **Stakeholders, "Adicionar integrante":** o botão "Adicionar pessoa" e a escolha "Vincular Membro da equipe" saem e entra um campo único de busca. Quem já existe aparece uma vez só, mesmo que seja usuário e contato ao mesmo tempo, com duas escolhas: **Equipe** (com acesso ao projeto) ou **Externo** (parte interessada, sem acesso). Um nome novo também oferece criar direto na equipe ou como externo (só administrador). O campo continua aberto e focado para a próxima pessoa, com aviso de sucesso, e funciona por teclado (setas, Enter e Esc). O termo "Usuários do Sistema" deixou de aparecer nessa tela.
- **Gerente edita o cadastro da equipe:** o gerente do projeto edita nome, foto, telefone, endereço, observações, empresa, departamento e assinatura dos membros ativos do projeto e os próprios, além dos stakeholders externos do projeto. E-mail de login, remuneração, horas, cargos e papel de gerente continuam só com o administrador, e a conta de um administrador não pode ser editada pelo gerente. As edições passam a ser auditadas (`USUARIO_EDITAR_NO_PROJETO` e `STAKEHOLDER_EDITAR_NO_PROJETO`). A tela explica o que fica com o administrador.
- **Fotos e Vídeos, seleção no estilo Apple:** nova coluna antes do Nome com um círculo pequeno e fino de seleção, no estilo da Apple: aparece ao passar o mouse, fica azul do sistema com ✓ desenhado quando marcado e tem um círculo de "selecionar tudo" no cabeçalho, com estado parcial. No modo Blocos, o círculo fica no canto da miniatura. A coluna só existe onde há seleção, então a tela de Arquivos do admin não muda.
- **Fotos e Vídeos, teclado:** a lista passa a ter um único ponto de parada do Tab (a linha ativa e as ações dela), em vez de uma parada por linha, círculo e botão. Dentro da lista: ↑ ↓ movem e selecionam (← → também nos blocos), Shift estende a seleção, Ctrl/⌘ só move o foco, Home/End/PageUp/PageDown, Espaço marca ou desmarca, Enter abre, F2 renomeia, Delete ou Backspace pedem a exclusão (com a confirmação de sempre), Esc limpa e **Ctrl/⌘+A seleciona tudo** (também com o foco solto na página, mas nunca dentro da busca). Digitar o começo do nome leva ao arquivo. F2 e Delete só funcionam para quem tem permissão de editar ou excluir. A linha selecionada ganha o azul translúcido com cantos arredondados e o foco do teclado aparece como um anel suave.
- **Correção: inativar um membro não trava mais a tela.** O aviso ao gerente ("membro inativado") era publicado numa fila no Redis e a ação esperava essa resposta para sempre quando o Redis não estava acessível; agora a publicação tem prazo de 4 segundos e, se não der, a inativação conclui mesmo assim (o aviso é melhor esforço). Na tela, o botão mostra "Inativando…" na hora (antes o estado só aparecia quando a ação terminava) e, se o servidor falhar, a tela volta a responder com um aviso, mantendo o motivo digitado. O mesmo vale para reativar, excluir do projeto e para os demais botões de adicionar.
- **Tela Stakeholders redesenhada:** a tela passa a seguir a linguagem do resto do sistema (aparência do projeto de manhã, tarde e noite, vidro, mesma lista dos arquivos). A barra de ferramentas fica numa linha só: busca, botão Filtros, Reordenar, "Adicionar integrante" e Parte interessada externa. O botão Filtros reúne Vínculo, Situação (ativos ou inativos) e Área ou empresa, com várias opções por filtro, contador e etiquetas removíveis. A lista vira uma tabela com um cabeçalho de colunas fixo (em vez dos rótulos repetidos em cada linha), grupos "Membros da equipe" e "Stakeholders externos", foto, etiquetas de função, selo de Gerente e de Inativo (com o motivo) e ações em ícones (editar, mudar o vínculo interno ↔ externo sem recadastrar, inativar ou reativar, excluir) que aparecem ao passar o mouse ou focar a linha. Só as pessoas rolam; a barra e o cabeçalho ficam fixos. As colunas se escondem conforme a largura, então abrir a edição não espreme mais a lista. O painel de edição ganhou cabeçalho com a foto e o nome da pessoa, seções com título (Perfil, Função no projeto, Remuneração e horas, Contato, Observações e Situação no projeto), blocos compactos para valor por dia, hora e minuto, e só Cancelar e Salvar no rodapé fixo. Cargos e departamentos passam a usar o seletor compartilhado do sistema.
- **Fotos e Vídeos, botão de filtros:** o seletor "Todos os tipos" virou um botão "Filtros" com um painel de vários filtros que se combinam e valem na hora: Tipo, Enviado em (hoje, últimos 7 ou 30 dias, este ano ou entre duas datas), Enviado por, Tamanho (até 1 MB, 1 a 10 MB, 10 a 100 MB, mais de 100 MB) e Estrela. Dentro de um filtro dá para marcar várias opções; sem nada marcado, vale para todos. O botão mostra quantos filtros estão ativos, e embaixo da busca aparecem etiquetas com um X para remover cada um. Filtros sem sentido para a lista (como tamanho, quando não há) não aparecem. Vale também para a tela de Arquivos do admin, que mantém o filtro de sprint ao lado do botão.
- **Fotos e Vídeos, rolagem só nos arquivos:** a barra de busca e filtros, o contador e o cabeçalho da tabela (ou a barra de ferramentas, nos blocos) ficam fixos no alto, e só a lista de arquivos rola. Vale para as quatro seções de arquivos do projeto; a tela de Arquivos do admin não muda.
- **Visualizador de fotos e vídeos:** a seta de "anterior" volta para o lado esquerdo da tela e a de "próximo" fica no lado direito.
- **Termo de Abertura:** na linha "Custo total" de "Macro Fases, prazos e custo", o valor total do projeto também sai em negrito, na tela, no PDF e no Word.

## [1.62.1] — 2026-11-21

- **Segurança:** as imagens do app, do auth-service, do file-service e do sprint-service voltam a instalar a dependência `effect` na versão corrigida. O Prisma CLI é instalado à parte com `npm` dentro da imagem (para as migrations no deploy) e não herdava o override do `pnpm-workspace.yaml`; ele puxava a 3.20.0, que tem a falha de lentidão provocada por texto malicioso (CVE-2026-121707). Agora o install isolado fixa `effect >=3.22.1 <4` e a build falha se a versão instalada ficar abaixo disso. Isso desbloqueia o scan de imagem da Services Validation e o deploy de produção.

## [1.62.0] — 2026-11-20

Ajustes pedidos em 20/11/2026.

- **Filtros de Meus projetos:** além da Situação, a lista de projetos agora filtra por Ano, Departamento, Turma (1° ou 2° Semestre, Anual), Termo e Turno. Em cada filtro dá para marcar várias opções; sem nada marcado, vale para todas. Ano, Departamento e Termo mostram os valores que existem nos projetos. O filtro fica guardado: ao abrir o sistema de novo, a lista já vem filtrada, até mudar ou limpar no botão de filtros, que mostra quantos filtros estão ativos. O filtro vale para o navegador onde foi escolhido.
- **Desenhos Técnicos:** nova seção na Documentação para guardar os desenhos técnicos do produto (vista explodida, corte técnico, renderização 3D, mockup técnico…). Aceita fotos, PDF e arquivos de CAD (DWG, DXF, STEP, STL), com a mesma tela de Fotos e Vídeos: modos Lista e Blocos, arrastar e soltar vários arquivos, visualizador, seleção e ações em massa (baixar, renomear, estrela, excluir).
- **Pesquisas:** nova seção na Documentação para os documentos das pesquisas do projeto, como formulários de análise sensorial e resultados tabulados. Aceita PDF, documentos (DOCX, DOC, ODT, RTF), planilhas (XLSX, XLS, ODS, CSV) e fotos, com as mesmas ações de Fotos e Vídeos.
- **Seções de arquivos por configuração:** as quatro seções (Fotos e Vídeos, Apresentação Final e Vídeos, Desenhos Técnicos e Pesquisas) usam a mesma tela; cada uma só declara os formatos que aceita. Arquivos com extensão conhecida (ex.: .dwg, .csv) são reconhecidos mesmo quando o navegador não informa o tipo.
- **Fotos e Vídeos e Apresentação Final e Vídeos dentro da Documentação:** os dois saem do menu principal do projeto e passam para a lista de documentos da Documentação, onde podem ser reordenados arrastando, como os demais. Ao abrir uma dessas telas, a Documentação fica aberta com ela marcada.
- **Menu Documentação abre e fecha:** clicar de novo em "Documentação" no menu do projeto recolhe a lista de documentos; outro clique abre de novo. Uma seta ao lado do nome mostra se a lista está aberta ou fechada. Ao entrar na Documentação vindo de outra tela, a lista já vem aberta.
- **Seletor de instituição mais simples:** sai o atalho "Minhas instituições" do seletor de troca de instituição. A página completa continua em Configurações → Minhas instituições.
- **Apresentação Final e Vídeos:** o menu "Apresentação e Vídeo" passa a se chamar "Apresentação Final e Vídeos". O endereço e os arquivos já enviados não mudam.

## [1.61.0] — 2026-11-19

- **Fotos e Vídeos como no Finder e no Drive:** a tela ganha dois modos, Lista (com as informações de cada arquivo e uma miniatura das fotos) e Blocos, que mostra a arte de cada foto e o primeiro quadro de cada vídeo, com a duração; no modo Blocos, um controle deslizante muda o tamanho dos blocos. Como no Drive, um clique na linha ou no bloco (inclusive no nome ou na arte) seleciona e o duplo clique abre o arquivo — fotos e vídeos num visualizador dentro do Operum no estilo do Google Drive (nome no topo, barra com Baixar, Tela cheia e zoom, setas laterais e Abrir em nova aba); nas fotos, zoom pelos botões, por Ctrl + roda, por +/−/0 ou por duplo clique, arrastando para mover; ←/→ navegam e Esc fecha; Ctrl/⌘ soma, Shift seleciona o intervalo e Esc limpa. Pelo teclado, Enter abre e Espaço seleciona; com algo selecionado, aparece no topo a barra "N itens selecionados" com Baixar, Renomear, Estrela e Excluir. Ao passar o mouse na linha (ou no bloco), as mesmas ações aparecem para aquele arquivo. Renomear mantém a extensão original se ela for omitida. A estrela é pessoal: cada pessoa marca os seus arquivos. O modo e o tamanho escolhidos ficam guardados neste navegador. A tela ficou mais enxuta: sem título e descrição no topo, busca, filtro, modo de visualização e Enviar numa só barra, a lista ocupa a largura toda com linhas de uma linha só e a coluna Tipo legível ("Vídeo MP4"). Dá para arrastar várias fotos e vídeos do computador direto para a lista, como no Drive: a área fica contornada e aparece uma nuvem com "Solte os arquivos para enviar em Fotos e Vídeos"; ao soltar, cada arquivo entra no envio. Os envios ficam num painel no canto inferior direito, como no Drive: uma barra com o resumo ("Enviando 6 itens") e o progresso geral, que expande para cima com cada arquivo, seu progresso, ✓ ou o motivo do erro; dá para cancelar um envio ou todos, e enviar mais arquivos enquanto outros sobem (até 3 ao mesmo tempo). A tela de arquivos passou a seguir a aparência do projeto (manhã, dia, tarde e noite), como as demais telas. Em "Enviado por", a foto da pessoa aparece antes do nome (ou as iniciais, se ela não tiver foto). Clicar no título de uma coluna (Nome, Tipo, Enviado por, Data, Tamanho) ordena em ordem crescente e, de novo, decrescente, com uma seta indicando a direção; a ordem vale também para os blocos. As cores da lista e dos blocos seguem a aparência do projeto, inclusive no modo noturno.
- **Fotos e Vídeos aceitam SVG:** só SVG simples (formas e texto); SVG com script, eventos, links ou recursos externos é recusado com o motivo. O SVG é exibido pelo próprio Operum com proteção que impede qualquer código nele de executar e, pelo link do armazenamento, sempre baixa.
- **Correção no envio:** arquivos com pontos seguidos no nome (ex.: "Convite v.f..png") eram recusados como "Envio inválido"; agora sobem normalmente. No painel de envios, clicar no ícone de erro mostra por que o arquivo não foi enviado.
- **Segurança:** a dependência `effect` (usada pelo Prisma) foi atualizada para a 3.22.4, que corrige uma falha de lentidão provocada por texto malicioso (GHSA-7589-6fvf-x4pw), no app e nos serviços.
- **Zoom nos documentos:** todos os documentos ganham, no canto inferior direito do editor, uma barra de zoom como a do Word: diminuir, controle deslizante (25% a 300%), aumentar, a porcentagem (clique volta a 100%) e ajustar à largura. Também funcionam Ctrl + roda do mouse sobre a folha e Ctrl +, Ctrl − e Ctrl 0. Ao mudar o zoom, o ponto que se está vendo fica no lugar: o cursor de texto (nos botões e no teclado) ou o ponto sob o mouse (Ctrl + roda), em vez de a tela pular para o começo do documento. O zoom escolhido fica guardado neste navegador.
- **Canvas do projeto, layout:** a folha foi reorganizada numa grade de 13 blocos como no modelo do professor. Em cada bloco ficam o ícone no canto, o título e o subtítulo ao lado e o post-it embaixo, sem nada por cima de outra coisa; o cabeçalho (Projeto, Solicitante e GP) fica numa linha só. A folha tem o tamanho A4 (paisagem), igual aos outros documentos, com menos espaço sobrando nas bordas; quando o texto de um post-it é maior do que cabe, a fonte diminui até ele aparecer inteiro (também no PDF e no Word). Os ícones foram redesenhados em vetor, iguais aos do modelo, e ficam nítidos na tela, no PDF e no Word. Sai o título "PROJECT CANVAS" e a versão do cabeçalho.
- **Canvas do projeto, preenchimento:** um Canvas novo já vem com o que o projeto tem, conforme as orientações do modelo: Justificativa, Objetivo, Restrições e Premissas do Termo de Abertura; Escopo e Estratégia de condução da Declaração do Escopo; Stakeholders com os nomes das Partes Interessadas (ou da equipe); Riscos com o título de cada formulário de risco; Fases, Cronograma e Orçamento com o 2º nível da EAP (ou as macrofases do Termo), a data limite e o custo de cada fase. Escopo não incluído, Comunicação e Solicitante ficam para a equipe escrever.
- **Post-it reutilizável:** adiciona um cartão amarelo redimensionável com o canto inferior direito dobrado por cima da folha (aba virada para dentro, em tom mais escuro, com contorno, leve curva e sombra), para compor interfaces de Canvas. A dobra acompanha o tamanho do post-it (19% do lado menor, entre 10 e 64 px).

## [1.60.0] — 2026-11-19

Ajustes pedidos em 18/11/2026.

- **Canvas do projeto:** adiciona o documento Canvas à área Documentação de todos os projetos. O quadro segue os 13 blocos do modelo de referência, aproveita nome do projeto, gerente, justificativa, objetivos, descrição do produto e equipe já cadastrados, e usa o fluxo comum de rascunhos, versões, aprovação, histórico e exportação para PDF/Word.

- **Formatação do texto nos documentos:** a barra do editor ganhou o grupo "Formatação", com negrito, itálico, sublinhado e alinhamento (à esquerda, centralizado, à direita e justificado), como no Word. Os atalhos Ctrl+B, Ctrl+I e Ctrl+U também funcionam. Vale para os textos longos do Termo de Abertura, da Declaração do Escopo, dos Formulários de Riscos, das Lições Aprendidas e das Atas. A formatação sai igual no PDF e no Word. Colar texto de fora traz só o texto, sem estilos nem imagens.

- **Versões 1.0, 1.1, 1.2 … 1.99, 2.0:** os documentos voltam a numerar as versões nesse formato, no lugar de v1.0.1, v1.0.2… As versões já salvas continuam a sequência (a v1.0.2 equivale à 1.1).

- **Termo de Abertura, Designação do gerente:** a linha "Gerente do projeto" traz a frase "A gerência do projeto será de responsabilidade de" seguida do nome do gerente. A frase pode ser editada; o nome vem do cadastro e não muda.

- **Termo de Abertura, Macro Fases, prazos e custos:** o quadro não é mais editável no Termo e mostra sempre as macrofases atuais da planilha/EAP, onde elas devem ser alteradas.

- **Fotos e Vídeos e Apresentação e Vídeo:** dois menus novos no projeto para guardar as fotos e os vídeos do projeto e a apresentação e o vídeo da entrega final, na mesma base da tela de Arquivos. O envio vai direto ao armazenamento (vídeos até 1 GB) e mostra o progresso; cada arquivo pode ser aberto, baixado e, por quem tem permissão, excluído.

- **Word das folhas:** o sublinhado e as outras marcas começam e terminam na palavra, sem pegar o espaço vizinho.

## [1.59.0] — 2026-11-18

- **Voltar para uma versão nos documentos:** em todos os documentos da Documentação (Capa, Partes Interessadas, Termo de Abertura, EAP, Atas, Declaração do Escopo, Formulários de Riscos e Lições Aprendidas), escolher uma versão no seletor "Versão" da barra (ou "Voltar para esta versão" no histórico do Termo) leva o conteúdo dela para o rascunho, editável, depois de uma confirmação. Ao salvar, vira uma versão nova e segue para aprovação como qualquer outra; nenhuma versão é apagada. Antes, a versão escolhida só podia ser vista e baixada.

- **Numeração automática das versões:** cada documento numera as próprias versões em sequência, no formato do histórico da planilha: v1.0.1, v1.0.2 … v1.0.99, v1.1.0. O número é dado pelo servidor ao salvar e aparece no campo "Versão" das folhas, que deixa de ser digitado. Versões antigas ("1.0", "1.1") mantêm o rótulo e contam na sequência (um documento com duas versões antigas segue em v1.0.3).

## [1.58.1] — 2026-11-17

- **Segurança:** Next.js atualizado de 16.4.2 para 16.4.6, que corrige um aviso de segurança publicado para a versão instalada. Sem mudança de comportamento; testes e build de produção passam. `experimental.agentUpgrade: "security"` em `next.config.ts` limita as próximas atualizações automáticas do Next a correções de segurança.


## [1.58.0] — 2026-11-17

- **Declaração do Escopo:** novo documento na Documentação, no modelo "14 Aula GP". Justificativa, Objetivos e Descrição do produto partem do Termo de Abertura; a Lista de entregas mostra os níveis 1 e 2 da EAP em caixas ligadas como numa EAP gráfica, com a fonte reduzida para o texto caber mesmo com muitas entregas (sem EAP, a edição mostra um exemplo); Responsabilidades já vem com cada membro e sua função. Campos vazios mostram a instrução do modelo (ex.: "<citar a razão pela qual o projeto é necessário…>"). Tudo editável na folha.

- **Formulários de Riscos:** novo documento no modelo "15 Aula GP" que funciona como as Atas: cada risco é um documento próprio, com número (01, 02…), rascunho, versões, aprovação, histórico e Word. A lista mostra cada risco com denominação, responsável, impacto, probabilidade e status; "Novo risco" abre um formulário em branco. Cada formulário tem as quatro etapas: identificação, avaliação de impacto e probabilidade (1 a 5), resposta com responsável e reavaliação, e acompanhamento.

- **Lições Aprendidas:** novo documento no modelo "20 Aula GP", com os 13 aspectos de Sim/Não e comentário (os aspectos 3 e 4, desvios de prazo e de custo, dividem um comentário, como no modelo) e as perguntas 14 a 17.

- Os três têm o mesmo cabeçalho dos demais documentos (instituição, nome e gerente do projeto, elaborado por com a função, versão, aprovado pelo gerente, assinatura e data de aprovação), rascunho automático, versões com aprovação, impressão, PDF e Word. As folhas não têm o rodapé com © e o nome do documento.

- **PDF dos documentos com bordas completas:** na pré-visualização e no PDF do Chrome, parte das bordas das tabelas sumia (linhas de 1px abaixo de um pixel na página reduzida). Na impressão das folhas, as bordas passam a 1,5 pt. Vale para todos os documentos da Documentação.

- **Word com células que ocupam duas linhas:** o Word das folhas passa a juntar células na vertical, como no comentário único dos aspectos 3 e 4 das Lições Aprendidas.

## [1.57.0] — 2026-11-15

- **Início do projeto informado à mão:** em Editar projeto → Propriedades, o campo Início volta a ser editável e não segue mais a data da primeira tarefa. Ex.: projeto que começa em 03/08/2026 com a primeira atividade em 10/08/2026 mantém 03/08/2026. Datas já gravadas não mudam; criar, editar ou excluir tarefas e salvar a Planilha deixam de alterar o início (substitui a regra de 1.34.0, ADR-101).

- **Cor da coluna Backlog:** a coluna Backlog do quadro ganha o botão Cor da coluna, igual às demais. A cor vale para todas as sprints do projeto e exige a mesma permissão de gerenciar colunas.

- **Capa:** o nome do curso deixa de sair sublinhado, e o título dos integrantes passa a ser "Integrantes (Membros da Equipe)", na tela, no PDF e no Word.

## [1.56.0] — 2026-11-12

- **Word do Termo idêntico à tela:** o Termo de Abertura passa a exportar o `.docx` a partir das folhas desenhadas, como Partes interessadas: mesmas páginas, bordas dos campos, fundos, fontes, logo, assinatura e rodapé. Os títulos viram estilos de título do Word (o do documento como Título 1 e os de seção como Título 2), aparecendo no painel de navegação sem mudar a aparência. Texto justificado continua justificado, e blocos lado a lado (número e nome da macro fase) ficam na mesma linha.

- **Word da EAP:** a EAP ganha exportação para Word, idêntica à tela: folha da EAP gráfica (a árvore entra como desenho vetorial SVG na mesma posição e tamanho, com cópia PNG de reserva para Word sem suporte a SVG) e folhas da EAP em texto, com o mesmo quadro, recuos, negritos e rodapé "Página X de Y".

- **Word da Ata idêntico à tela:** no editor e na lista de Atas, o `.docx` passa a sair da folha da ata (antes, um modelo separado com espaçamentos e caixas diferentes, que podia ir para uma 2ª página). As seções coladas viram uma tabela só, as caixas com borda (Documentos anexos, Enviar cópias) viram tabelas de uma célula, as colunas de cópias e de assinaturas ficam alinhadas por tabulação e as linhas de assinatura e os fundos saem como desenho vetorial na mesma posição. O botão da lista mostra o progresso enquanto gera.

- **Macro fases:** a Data limite fica centralizada na coluna, na leitura e na edição.

- **Campos do Termo sem espaço sobrando:** Justificativa, Objetivos, Metodologia, Descrição do produto, Premissas/restrições, Principais envolvidos e Limites de autoridade deixam de ter altura mínima fixa e acompanham o texto (vazios mantêm uma linha para digitar), na tela, no PDF e no Word. Principais envolvidos tem o mesmo recuo em cima e embaixo, e a Data de aprovação fica no meio da linha, alinhada com a assinatura (também em Partes interessadas).

- **Principais envolvidos:** os títulos criados podem ser excluídos junto com as pessoas deles. "Integrantes do Grupo" vem da equipe e continua fixo.

- **Linha do cabeçalho em todos os documentos:** a faixa cinza (instituição, curso, termo e período) sempre aparece. Sem nenhum desses dados no projeto, mostra "Preencha instituição, curso, termo e período em Editar projeto"; sem o termo, "Termo a definir em Editar projeto (ex.: 5° termo Noturno)". Partes interessadas passa a usar a mesma linha do Termo, da EAP e da Ata (antes ficava em branco e não trazia o termo).

- **Projetos em ordem de abertura:** a lista de projetos segue a ordem em que cada usuário abriu os projetos, do mais recente para o mais antigo (antes só o último aberto subia; os demais voltavam à ordem de criação). Ex.: com Janus, Operum e Fechai, abrir Fechai, Janus e Operum deixa a lista em Operum, Janus, Fechai. A ordem é de cada usuário em cada instituição; concluídos, arquivados e inativos continuam depois dos ativos.

- **Stakeholders: uma pessoa, um cadastro:** quem é cadastrado pode ser usado como interno ou como externo, em cada projeto. A lista de "adicionar externo" mostra também os usuários do sistema, e a de "adicionar interno" também os contatos externos (sem login, o administrador cria o login já preenchido). No cadastro de cada pessoa, "Mudar para externo" (sai da equipe e perde o acesso àquele projeto) e "Mudar para interno" (entra na equipe), com confirmação. O gerente não pode virar externo sem passar a gerência. Migration `20261112140000_pessoa_interna_externa`.

- **Mesmos campos para interno e externo:** empresa, competência, remuneração mensal, horas por dia, valor por dia/hora/minuto, funções e departamentos aparecem para os dois. Gerente e assinatura continuam só do interno.

- **Inativar a conta não some mais com a pessoa do projeto:** quem tem a conta desativada continua em Stakeholders e no documento de Partes interessadas, em vermelho e com o motivo. Ao desativar a conta (motivo obrigatório), a pessoa é inativada em todos os projetos com esse motivo, perde o acesso, os cards abertos dela passam a pedir outro responsável e o gerente de cada projeto é avisado. Reativar a conta devolve os projetos que a desativação tirou. Vínculos antigos de contas já desativadas foram corrigidos (migration `20261112150000_membros_de_contas_inativas`).

- **Excluir usuário e excluir do projeto:** em Usuários, "Excluir" apaga a conta de vez só quando ela não tem nenhum vínculo (projeto, tarefa, horas, comentário, documento, ata); com vínculos, mostra quais são e orienta a inativar. Em Stakeholders, "Excluir do projeto" (no lugar de "Desvincular") só funciona sem tarefas naquele projeto; vale também para a API e o MCP.

- **Funções sem combinações nem duplicatas:** dar a alguém "Front-End" e "Redatora" grava duas funções, nunca "Front-End | Redatora". Texto com `|`, `;` ou `,` é separado na tela, na API e no MCP; o cadastro de funções recusa nome composto. Nome equivalente (acento, maiúsculas, plural) reaproveita a função existente, e "Gerente de Projeto" usa sempre o papel de gerente do sistema, sem criar outro. O script `scripts/dedupe-funcoes.ts` separa as compostas e funde as duplicadas que já existem (rodar em produção). Nada é gravado como texto com separador: as funções de cada pessoa no projeto são uma lista de vínculos com o cadastro (uma linha por função), tanto do interno quanto do externo. A migration `20261112170000_funcoes_como_lista` cria as tabelas `UserProjectFuncao` e `ProjectStakeholderFuncao`, converte os cargos e as funções existentes (separando os antigos "A | B" e reaproveitando as funções do cadastro) e remove `UserProject.role` e `ProjectStakeholder.funcoes`. No MCP, `operum_add_project_member` recebe `funcoes` como lista (o `role` em texto fica só por compatibilidade) e os membros retornam `funcoes: string[]`.

- Sai o gerador antigo do Word do Termo e o módulo `documentModel.ts`, sem uso.

## [1.55.0] — 2026-11-11

- **Capa na Documentação:** novo documento Capa no modelo "01 - CAPA" (Fatec Garça), com rascunho automático, versões, aprovação, impressão e PDF como os demais. Banner institucional, logo do projeto e integrantes (membros ativos) vêm do sistema; instituição, curso, disciplina, professor, endereço, e-mail e ano/semestre são editáveis na folha. Já vêm preenchidos o nome da faculdade, "CURSO SUPERIOR DE...", o endereço com telefone, disciplina e professor do Termo, e o período de Editar projeto (sem ano, usa o ano atual). O rascunho guarda só os campos alterados. Migration `20261111120000_documento_capa` adiciona `CAPA` ao `DocumentType`.

- **Word da Capa idêntico à tela:** exportação `.docx` com as mesmas posições da folha (geometria única em `lib/capaLayout.ts`, usada pela folha e pelo Word), kerning ligado e linhas medidas na folha antes de exportar.

- **Word de Partes interessadas idêntico à tela:** o `.docx` passa a ser montado a partir das folhas desenhadas (`lib/exports/folhaDocx.ts`): mesmas páginas, colunas, alturas de linha, quebras de texto, fontes, cores, logo, assinatura e rodapé "Página X de Y". Sai o modelo antigo, que tinha colunas diferentes da tela.

- **Partes interessadas com muitas linhas:** a tabela agora continua nas folhas seguintes, repetindo o cabeçalho. Antes ela ia inteira para uma folha e o final era cortado na impressão e no PDF.

## [1.54.0] — 2026-11-05

- **Atividades pela pizza:** clique no elaborador divide a pizza em uma fatia por atividade, proporcional ao tempo planejado (fatias iguais quando nenhuma tem tempo), com código e percentual em cada fatia. Abaixo, uma tabela com a estrutura da planilha: macrofases em faixa de seção, atividades, elaborada por, valor orçado e realizado (min, horas, dias, R$/min, materiais, total e datas), situação, sub-total por macrofase e total da pessoa. Realizado acima do orçado fica em vermelho. Troca direta entre elaboradores, fechamento ao clicar fora/Esc e distinção de homônimos por ID.

- **Hover da pizza:** a fatia em destaque levanta, com animação só da altura e respeitando as fatias da frente; as demais mantêm a cor. O nome do elaborador é destacado na legenda e a atividade na tabela. Laterais 3D desenhadas pela borda, com emendas verticais.

- **Cores e legenda da pizza:** cores sem repetição entre pessoas ou atividades (paleta Excel, cores extras e matizes espaçados), texto da fatia legível em fundos escuros, percentuais com "%" na visão geral e legenda em até 3 colunas quando há muitos elaboradores. Com uma pessoa aberta, a pizza encolhe para gráfico e tabela caberem na mesma tela.

- **Muitas macrofases:** colunas de Valores e Tempo em tamanho real com rolagem horizontal, nomes das fases na diagonal (cortados com reticências e completos no hover) e valores fora da coluna na cor do texto.

- **Quadros-resumo:** altura limitada com rolagem interna, cabeçalho e total fixos, nome da fase em uma linha com dica do nome completo (`QuadroResumo` compartilhado pelos três quadros).

- **Total do projeto fixo:** na planilha editável, a linha de total fica visível no rodapé enquanto as atividades rolam.

- **Fluidez da pizza 3D:** preenchimento elíptico com recortes separados para topo e profundidade, aceleração/desaceleração suave em 700ms e percentuais com fade sem cortes.

- **Carregamento e produção:** skeleton nos gráficos, com carregamento antecipado e animação independente ao entrar na tela, sem esperar 50% de visibilidade. Histórico compatível com produção sem a tabela legada `public.Attachment`, corrigindo o erro P2021 ao abrir a planilha e restaurar versões.

- **Desempenho da planilha:** atividades montadas em blocos de 30 conforme a rolagem, resumos e gráficos próximos à tela, painéis carregados ao abrir e atualização de resumos sem bloquear a digitação. Preserva rascunhos, foco de atividades novas e totais completos.

- **Animação dos gráficos:** colunas crescem na entrada e a pizza é preenchida progressivamente. Ocultar ou mostrar séries anima a centralização, largura e escala das colunas, com cancelamento no descarte e respeito a movimento reduzido.

- **Interação nos gráficos:** legenda clicável para mostrar/ocultar Orçado e Real, detalhes de valores e diferenças ao passar o mouse ou focar, seleção de macrofases e elaboradores, navegação por Tab e seleção por Enter/Espaço; Esc limpa o destaque. Ao sair do hover ou foco, todas as colunas e fatias recuperam a visibilidade normal.

- **Apresentação dos gráficos 3D:** cards, tipografia e textos adaptados à aparência do Operum; legenda de elaboradores responsiva com nomes completos. Valores financeiros em reais, com valores menores dentro de colunas mais largas e com maior profundidade 3D, próximos ao topo, sem balões ou conectores; valores que não cabem na coluna aparecem acima dela na cor do texto. Gráficos aproveitam a largura disponível.

- **Hidratação dos gráficos:** títulos SVG gerados como texto único, evitando diferenças entre servidor e navegador e a recriação da página no cliente.

- **Gráficos da planilha:** preservados os quadros-resumo e substituídos os gráficos Valores por macrofase, Tempo por macrofase e Atividades por elaborador por colunas agrupadas 3D para Valores e Tempo e pizza 3D para Elaboração das Atividades, conforme referência Excel fornecida. Preserva títulos, paleta Office 2007, valores sobre as colunas, rótulos inclinados e legenda lateral da pizza. Renderização SVG com dados vivos, descrição acessível e sem animações de recálculo.

## [1.53.0] — 2026-11-05

- **Cards legíveis:** descrições e comentários passam a mostrar Markdown, com títulos, listas, negrito, tabelas, checklists e links. HTML digitado não é executado, links externos abrem em outra aba e tabelas largas rolam dentro do próprio bloco. Comentários longos deixam de virar uma linha só; durante a busca de comentários, o texto aparece simples com os termos realçados. Incorpora a 1.51.0, que não chegou a ser publicada.

- **Minicard do quadro:** o resumo da descrição aparece como texto simples, sem os símbolos de Markdown.

- **MCP:** as instruções do servidor trazem uma regra de escrita para agentes (resultado primeiro, parágrafos curtos, listas e linha em branco entre blocos), e os campos de descrição e comentário apontam para ela.

- **Dependências:** `react-markdown` 10.1.0 e `remark-gfm` 4.0.1 (ADR-086).

- **Partes interessadas:** diretório e formulário dos painéis de adicionar interno/externo ocupam toda a largura disponível, sem herdar a largura de um terço da tela de cadastros.

- **EAP documental:** árvore textual usa a mesma família de fonte do cabeçalho (Arial), mantendo negrito e recuos da hierarquia.

- **Remover envolvidos:** lixeira em cada pessoa dos grupos personalizados e Backspace em linhas vazias removem a linha, preservando o restante e devolvendo o foco à anterior.

- **Espaçamento de envolvidos:** edição, leitura e impressão usam o mesmo bloco compartilhado: título em linha inteira, lista na linha seguinte com recuo de 22,5 mm, entrelinha compacta e 4 mm entre grupos. Controles de reordenação não aumentam a altura do título.

- **Teclado e títulos nos documentos:** Tab/Shift+Tab percorrem também os novos campos e botões sem voltar ao início. Títulos preservam espaços e pontuação digitados. Todas as listas de envolvidos começam na linha abaixo de seu título.

- **Listas de envolvidos:** títulos e pessoas alinhados em colunas, com hífen antes de cada pessoa; botão de adicionar título com foco imediato e Enter para avançar/inserir pessoas. Mesma apresentação na leitura, impressão e Word.

- **Principais envolvidos no Termo:** adicionar títulos com conteúdo multilinha, mover blocos completos para cima/baixo e exibir integrantes um por linha. A ordem também é preservada na impressão e no Word; documentos antigos continuam legíveis.

- **Custos no Termo de Abertura:** valores alinhados à direita e formatados em reais, com máscara de moeda na edição.

- **Termo de Abertura:** removidas as ações de adicionar e excluir macrofases no documento; a gestão da estrutura permanece no projeto/EAP/planilha.

- **Navegação de atas:** o submenu Documentação permanece aberto na lista, criação e leitura/edição de atas, com Atas de Reunião selecionado.

- **Editar projeto:** Objetivo e Descrição do Produto/Serviço ocupam toda a largura do formulário, com a descrição abaixo do objetivo.

- **Barra superior da planilha:** título, período, status e ações alinhados em uma única linha, com rolagem horizontal em telas pequenas.

- **Desempenho do salvamento automático:** edições de campos não recarregam a tabela nem repetem a sincronização completa EAP/sprints. Cálculos derivados são propagados uma vez por lote; atualizações necessárias de estrutura usam transição de baixa prioridade.

- **Continuidade no salvamento:** atividades novas permanecem visíveis entre a confirmação da estrutura e a chegada dos dados atualizados do servidor, sem desaparecer e reaparecer.

- **Salvamento automático e versões da planilha:** alterações são gravadas após uma pausa, sem exigir Salvar para trabalhar. O histórico registra estados restauráveis com autor e data, numerados `v1.0.1`, `v1.0.2`, …, `v1.0.99`, `v1.1.0`. Restaurar preserva o histórico e gera uma nova versão. Inclui estrutura, campos, descrição, prioridade, responsáveis, anexos, comentários e lançamentos encerrados; cronômetros precisam estar parados para restaurar.

- **Abas de nova atividade:** seção de conversa não aparece na aba Atividade; comentários permanecem separados na aba própria.

- **Painel de nova atividade:** descrição editável e seleção, renomeação e remoção de anexos disponíveis antes de salvar. Arquivos ficam no rascunho e são enviados automaticamente após a criação do card; falhas preservam os arquivos pendentes e não reenviam os concluídos.

- **Prioridade antes de salvar:** novas atividades já exibem a bandeira logo após o título na ordem do Tab. A seleção fica no rascunho e é aplicada ao card após criação e sincronização automáticas; falhas preservam a escolha para tentar novamente.

- **Prioridade na tabela:** clicar na bandeira permite escolher Baixa, Média ou Alta, com gravação direta no card, sem abrir o painel lateral e respeitando as permissões existentes.

- **Acessibilidade na planilha:** seletor de elaboradores ganha foco visível no campo e na pessoa selecionada; setas, Home/End percorrem opções, Espaço/Enter marcam, Esc retorna ao campo e Tab avança. Rolar a lista não fecha o seletor.

- **Calendário acessível:** ícone do SeletorData agora é botão na ordem do Tab, com foco visível e ativação por Enter/Espaço; abre no dia selecionado e Esc devolve o foco ao ícone.

- **Datas na planilha:** Data prevista e Data realização passam a usar o mesmo SeletorData de Editar projeto, com calendário e navegação por teclado compartilhados.

- **Formatação de minutos:** células de realizado e conversões de horas/dias exibem no máximo duas casas decimais, evitando dízimas extensas.

- **Tempo realizado editável:** Min, Horas e Dias exibem o realizado total já existente (manual mais apontamentos). A edição ajusta a parcela manual pela diferença, sem duplicar apontamentos, com conversão entre unidades e atualização dos totais. A edição permite reduzir o total por um ajuste explícito, sem alterar os lançamentos (ADR-092). Os apontamentos do card continuam somados ao manual, preservando a regra de cálculo e as permissões existentes.

- **Atividades na planilha:** removidos os controles de iniciar/parar timer das linhas.

- **Painel de atividade:** ícone lateral disponível desde a criação da linha, incluindo edição do título e elaboradores no rascunho.

- **Ações das atividades:** menu substituído por “+” para inserir imediatamente abaixo e lixeira com confirmação de exclusão. A inserção intermediária renumera os irmãos na prévia e na EAP ao salvar; o “+” da macrofase continua acrescentando no fim.

- **Nova atividade:** o “+” da macrofase cria a última atividade; o “+” da atividade insere abaixo dela, já com o próximo código hierárquico na prévia e sincronização explícita com as sprints ao salvar (conforme permissões). A linha aparece completa, com foco e seleção no título e os demais campos disponíveis para preenchimento direto, sem formulário intermediário.

- **Ações da macrofase na planilha:** botão “+” adiciona uma tarefa diretamente, substituindo o menu de três pontos e sua opção de exclusão.

- **Numeração de macrofases:** após editar o título de um novo bloco, o campo de número recebe foco e seleção automaticamente; digitar a posição e pressionar Enter reorganiza a planilha sem cliques adicionais. Salvar exige essa escolha e aplica a ordem à EAP, cuja sincronização atualiza os códigos das sprints vinculadas.

- **Planilha de custos:** adicionar macrofase cria diretamente um bloco no início da tabela, com numeração automática e foco no título para edição, pendente de Salvar. Botão compacto de adicionar macrofase posicionado à direita do título da coluna Macrofases. A ação continua disponível na planilha vazia.

## [1.52.0] — 2026-11-04

- **Card na planilha de custos:** bandeiras indicam a prioridade das atividades. O painel lateral abre na aba Atividade pelo ícone da linha ou pelos valores realizados. A aba Atividade usa o componente do card da sprint encaixado no painel lateral, com edição da descrição e da prioridade, comentários e anexos. Arquivos enviados pela conversa aparecem como mensagens e também em Anexos. Menções a pessoas do projeto geram notificações e um aviso no canto da tela.

- **Comentários:** a conversa do card ganha uma busca que filtra as mensagens por texto ou autor, destaca o termo encontrado e informa quantos comentários correspondem. Funciona no modal do quadro e no painel de atividade da planilha de custos.

- **Lançamento manual de tempo:** o formulário do timer ganha o campo Dias, além de horas e minutos. Os campos começam vazios, sem o 0 preso na frente, e o lançamento só é gravado com um tempo válido. Períodos acima de 12 h são divididos automaticamente em lançamentos contíguos de até 12 h, com desfazimento dos já gravados se algum falhar. Quando o período se sobrepõe a um lançamento existente, a mensagem mostra a duração, o intervalo e a descrição desse lançamento e orienta a editá-lo/excluí-lo ou ajustar a duração.

- **Planilha de custos:** a macrofase ganha “Excluir macrofase” no menu de ações. A confirmação mostra o impacto (atividades, tarefas, sprints e custos) e pede o motivo quando a sprint tem dados. Ao confirmar, a macrofase e todas as atividades saem da EAP e das sprints. Com alterações pendentes na planilha, a exclusão pede para salvar ou descartar antes (ADR-087).
- **Realizado não perde o tempo digitado:** antes, o primeiro apontamento do card (por exemplo, ao usar o play/stop) substituía os minutos digitados na planilha. Agora os dois somam: o campo Min continua editável com a parte digitada, e um selo na mesma linha mostra quanto veio do timer. Nenhuma atividade em produção estava nessa situação (ADR-089).
- **Minutos com duas casas:** Sub-total, Total do projeto, quadro de tempo, gráficos e detalhes do card mostram minutos quebrados com duas casas (1.640,18) e inteiros sem casas.
- **Planilha de custos como a sprint da gestão:** cada atividade ligada a um card ganha o play/stop do quadro (só o ícone; o tempo aparece enquanto roda) e um botão de detalhes. O painel lateral mostra macrofase, etapa na sprint, responsáveis, timer e descrição, que pode ser editada ali e é a mesma do card. Ao pausar, o tempo entra no realizado (ADR-088).
- **Planilha de custos:** a macrofase vira uma faixa de seção, com fundo e borda próprios, nome em destaque e a contagem de atividades. O título começa na margem esquerda da planilha, seguido pelos controles de arrastar e de ações. A coluna de atividades fica fixa na rolagem horizontal e os campos calculados aparecem sem fundo de edição.
- **Planilha de custos:** a coluna Atividades tem largura limitada. Nomes longos quebram em até 3 linhas, e o nome completo aparece ao passar o mouse ou ao editar.
- **Exportação da planilha:** o valor por minuto aparece com duas casas decimais no Excel, como na tela (R$ 0,2251 → R$ 0,23). A célula guarda o valor completo, e os totais não mudam.
- Versão escolhida acima de 1.51.0, reservada para a entrega de Markdown nos cards (branch `feat/markdown-cards-mcp`).

## [1.50.0] — 2026-11-03

- **Planilha de custos:** campos, elaboradores, nomes e operações de criar, arrastar e excluir ficam em rascunho até “Salvar alterações”. Totais, quadros e gráficos refletem a prévia imediatamente; erros indicam a linha e permitem corrigir e tentar de novo. A estrutura salva aparece na EAP e nas sprints. A barra superior organiza identificação, período e ações em uma linha no desktop, com grupos compactos e salvar destacado quando há pendências. Gráficos de valores e tempo usam barras horizontais com rolagem quando há muitas fases; a distribuição por elaborador ganha gráfico de anel e lista legível nas aparências do sistema.
- **Navegação:** ocultar o menu lateral fica junto do controle de recolher.
- **Atas:** edição e criação usam área de trabalho integrada às aparências, cabeçalho compacto e folha preservada para impressão.
- **Login multi-instituição:** uma preferência antiga no navegador deixa de bloquear a senha correta de outra conta do mesmo e-mail; senha, estado e bloqueio continuam validados pelo serviço de autenticação.
- **Carregamento da interface:** a inicialização da aparência usa o componente de script do Next.js e o painel flutuante de alterações só abre após a montagem no navegador, evitando avisos de script e divergência de hidratação.
- **EAP/WBS:** ferramentas reunidas numa única barra compacta no desktop, aparência do sistema aplicada com vidro discreto aos controles, menus e painel de propriedades, Gantt sem fundo branco fixo, enquadramento preservado quando o menu lateral muda de largura e “Ajustar tela” passa a mostrar todos os cards visíveis. O menu de visualizações abre sobre a barra sem ser cortado; Dia, Semana e Mês alteram a escala do Gantt mesmo em períodos curtos.
- **Sincronização automática:** EAP e planilha deixam de exibir avisos de sucesso ou pendências de rotina; uma falha real continua visível com nova tentativa disponível.
- **Documentos:** área de trabalho, ferramentas e lista de atas acompanham a aparência selecionada com superfícies discretas; ícones da barra recebem contraste e tamanho próprios, e as folhas preservam o branco e as cores para leitura e impressão.
- **Planilha de custos:** cabeçalho compacto em uma linha no desktop, sem espaço vazio acima; tabela com rolagem própria, títulos fixos e cores próprias para cabeçalho, dados e totais, preservando a ordem das colunas, resumos e gráficos.
- Versão escolhida acima de 1.49.1, a mais recente em origin/main.

## [1.49.1] — 2026-11-03

- **Arquivos:** nova tentativa breve quando a conferência de cards está temporariamente indisponível; falha persistente continua visível no aviso da página sem abrir erro de console no ambiente local.

## [1.49.0] — 2026-11-02

- **Validação da listagem:** rejeita parâmetros de consulta repetidos ou em formato de lista antes de usar filtros e paginação, eliminando confusão de tipos na API de projetos.

- **Login após inatividade:** preserva a instituição da sessão verificada antes de encerrá-la, evitando que uma preferência antiga provoque “Credenciais inválidas” no próximo acesso.

- **Permissões individuais:** grupos recolhíveis em vidro, pesquisa, controles compartilhados de herdar/permitir/negar e indicação discreta de salvamento automático e exceções.

- **Vínculo do usuário:** cargo e departamento selecionados nos catálogos; salário mensal e horas diárias substituem a edição direta de valor/hora, com prévia de dia, hora e minuto e persistência pela action compartilhada de membros.

- **Layout de usuários:** topo estável, lista compacta, endereço/senha recolhidos e rolagem independente somente por necessidade, com ações de salvar fora do corpo rolável.

- **Editar usuário:** altura natural conforme os campos e projetos vinculados, sem limite fixo no painel nem rolagem interna do formulário.

- **Detalhes do usuário:** edição e permissões em painel à direita da lista, sem modal, com seleção destacada e ações de salvar fora da rolagem. Painel compartilhado com o cadastro de stakeholders.

- **Usuários do admin:** layout em vidro adaptado às aparências, pesquisa ampliada, filtros em popover, edição compartilhada, ações compactas, inativos ao final e feedback de erros ao ativar/inativar.

- **Exclusão de projetos:** confirmação permanece aberta quando uma Server Action reenvia o mesmo lote; a lista preserva os cards e seus estados locais.

- **Cards de projetos:** hover com elevação discreta e iluminação estável de vidro, pressão breve ao clicar e retorno suave, sem seta, e quantidade de macrofases junto aos membros e período.

- **Isolamento da dashboard administrativa:** indicadores, gráficos, ranking, projetos e rascunhos consideram somente a instituição atual, reutilizando o contrato autenticado de métricas. Removida a faixa clara do cabeçalho de Meus projetos.

- **Carregamento sob demanda:** Meus projetos começa com 9 cards e acrescenta até 9 por clique em “Carregar mais projetos”, preservando pesquisa, filtros e posição. Inclui progresso, proteção contra cliques repetidos e nova tentativa em falhas.

- **Meus projetos:** pesquisa por nome/descrição, filtro por situação em popover de vidro e período completo nos cards. Ativos vêm antes dos concluídos, arquivados e inativos, com estilos próprios e ordenação aplicada antes da paginação.

- **Projetos:** nova tela em vidro adaptada às aparências, cards responsivos, ações compartilhadas e último projeto aberto em primeiro, por conta/instituição neste navegador.

- **Contexto de navegação:** Departamentos, Funções, Configurações, Sobre e Notificações preservam o menu do projeto durante a navegação; sair para a lista de projetos ou trocar de instituição encerra esse contexto.

- **Navegação do projeto:** identidade em vidro, retorno aos projetos no topo, áreas de trabalho antes da edição e subitens de documentos integrados ao tema.

- **Menu lateral:** nova composição de vidro adaptada à aparência, instituição no topo, navegação agrupada e conta no rodapé. Menus global e de projeto compartilham modos expandido, compacto e oculto, com preferência persistida.
- **Instituições e conta:** busca, papel por instituição, confirmação de senha no próprio seletor e mensagens de falha. Perfil, configurações, Sobre e saída ficam no menu da conta; troca e logout respeitam a guarda de alterações não salvas existente.
- **Responsividade e teclado:** painel móvel com navegação rolável, foco contido e retorno ao acionador; popovers ficam dentro da área acessível do menu móvel. Identificação dos ícones compactos, estado ativo semântico e atalho Ctrl/Cmd K para pesquisar.
- **Sessão compartilhada:** navegação e conta reutilizam a consulta de sessão no AppShell; a preferência do menu continua ao entrar ou sair de projetos. Sem migrations ou novas dependências de produção.

## [1.48.0] — 2026-11-02

- **Botões de fechar:** controles de X restantes passam a usar GlassCloseButton, preservando eventos, foco, referências e rótulos.
- **Inicialização da aparência:** preferência aplicada antes da hidratação, estado compartilhado entre telas e remoção do fundo escuro temporário. Seletor de vidro ganha resposta curta, sem salto ou oscilação.
- **Editar animado:** AnimatedEditButton compartilha vidro e animação suave de lápis em Departamentos e Funções, com resposta ao teclado e redução de movimento.
- **Lixeira compartilhada:** Departamentos e Funções reutilizam AnimatedTrashButton do editor, incluindo tampa e brilho; exclusões com falha preservam os cards. Estilos passam a acompanhar o componente.
- **Navegação de cadastros:** seletor compartilhado permanece montado no layout entre as rotas, preservando a animação da lente de vidro.
- **Painel compartilhado de alterações:** ChangesPanel extraído do editor e reutilizado em acessos com os mesmos cards, vidro, animação, rolagem e ação de desfazer. Regra explícita de reutilização registrada em AGENTS.md.
- **Rodapé dos acessos:** indicador clicável mostra alterações e permite descartar escolhas locais. Área de dados com FormBody e rolagem real mantém Salvar acessível também em telas pequenas.
- **Interruptores de acesso:** componente Switch compartilhado substitui checkboxes de permissões; cada grupo permite ativar/desativar todos sem afetar outros grupos nem salvar automaticamente.
- **Funções e departamentos:** catálogos em cards de vidro separados, pesquisa compartilhada e navegação segmentada. Cards selecionam diretamente os acessos da função, sem botão intermediário nem textos redundantes. Painel Acessos da equipe agrupa controles e sinaliza escolhas pendentes. No desktop, permissões ficam ao lado do catálogo, com seleção por função e botão de salvar fora da rolagem dos dados.
- **Retorno após logout:** preferência de última instituição no navegador, validada novamente por conta, senha e situação do ambiente no login, inclusive no host compartilhado de produção.
- **Ciclo de instituições:** suspensas vão ao fim da lista com aparência desabilitada; exclusão registra deletedAt e retira o ambiente da listagem, mantendo o histórico conforme a política de conservação.
- **Troca de instituições:** corrige rejeição de UUIDs de instituições anteriores, mantendo validação de formato, vínculo e senha junto ao suporte a CUID.
- **Administrador da nova instituição:** criação da instituição, vínculo do criador como administrador, identidade compartilhada e auditoria passam a ser uma única transação; falhas não deixam um ambiente sem administrador.
- **Criação de instituições:** identificador gerado pelo nome, consulta de disponibilidade restrita ao operador, sugestões com sufixos numéricos e edição manual preservada. Validação no servidor cobre formato, tamanho e concorrência de criação.
- **Instituições da plataforma:** área do operador diferenciada de Minhas instituições, com aparência adaptativa, cards de vidro, pesquisa e filtros de situação, cards compartilhados com Configurações, ações explícitas e confirmação de inativação/exclusão lógica. Cards exibem usuários e projetos, vínculo destacado e acesso direto com o fluxo autenticado de troca de conta. Edição inclui identificador com validação e aviso de impacto no login. Erros de edição visíveis. Permissões e ações administrativas permanecem separadas.
- **Privacidade e termos:** páginas públicas com navegação entre documentos e links no Sobre; texto sobre conta, colaboração, dados pessoais, integrações e canal institucional do responsável.
- **Busca no histórico:** versões do Sobre recebem pesquisa por versão/conteúdo, intervalo de datas inclusivo, ordenação crescente/decrescente e limpeza dos filtros com campos compartilhados.
- **Sobre:** visão geral e histórico em áreas separadas, cards compactos de produto/equipe e aparência adaptativa compartilhada com o editor. Créditos separados por desenvolvimento e orientação acadêmica, com Fábio Rodrigues Gonçalves, e versão copiável.

## [1.47.0] — 2026-11-01

- **Configurações:** aparência adaptativa e vidro em todas as seções, navegação fixa, cabeçalho compacto e animações suaves no submenu, cards e botões. Perfil reorganizado em colunas com visualização e recorte da foto compartilhados com a logo do projeto.
- **Salvar acessível:** rodapés compartilham FormActions. Perfil usa card de altura automática limitada ao espaço disponível, campos roláveis em FormBody e botão Salvar embaixo, sem faixa de fundo e sem cortar a borda do card.
- **Integrações:** áreas separadas para conectar aplicativos, gerenciar conexões e tokens; pesquisa, contadores, cabeçalho fixo e formulários preservados ao alternar. Guias em modal de vidro com passos numerados e conexão copiável.
- **Instituições:** pesquisa por nome/identificador e edição da instituição ativa por administrador, com validação de formato, unicidade do identificador e auditoria na mesma transação. A UI informa o uso do novo identificador na entrada. Status e acesso a outros tenants permanecem fora dessa edição.
- **Componentes compartilhados:** 106 campos em 51 arquivos e 308 botões nativos em 80 arquivos migram para bases reutilizáveis, preservando referências, tipos e submissão nativa. Busca e interação dos cards também são compartilhadas. Regras em AGENTS.md e verificações automáticas impedem campos/botões nativos paralelos.
- **Documentação:** arquitetura atualizada; ADRs 081/082 registram o escopo de edição da instituição. Sem migrations ou novas dependências de produção.

## [1.46.0] — 2026-11-01

- **Aparência:** novo visual diurno entre 12h e 17h e entardecer entre 17h e 19h, com escolha manual nas configurações. No automático, céu e vidro se misturam por dez minutos em cada virada, respeitando redução de movimento. Indicadores financeiros e Adicionar Fase recebem cores e vidro próprios para o entardecer.
- **Editor:** criação de projetos usa o mesmo visual da edição e inicia com foco no nome. Altura do cronograma e reserva do menu inferior se adaptam ao espaço disponível; melhorias de contraste, calendário e painéis.
- **Validação:** avisos junto aos campos e atalhos para corrigir nome obrigatório, datas inválidas ou invertidas, fases duplicadas ou incompletas e limites de texto. Histórico e alterações recebem foco, fecham com Esc e devolvem o foco ao botão.
- **Salvamento atômico:** dados, EAP, vínculos, Termo e histórico do editor confirmam na mesma transação, incluindo restauração e exclusão de fase. Recibos por tentativa permitem reenviar após perda de resposta sem duplicar versões ou documentos. Aplicar a migration `20261101170000_projeto_operacao_atomica` e regenerar o Prisma Client.
- **Documentação:** arquitetura atualizada e ADR 080 para transações e repetição segura das operações do editor. Sem novas dependências de produção.

## [1.45.0] — 2026-11-01

- **Editar Projeto:** layout compacto com abas Diretrizes/Escopo e Cronograma Financeiro, propriedades laterais, barra inferior centralizada e componentes reutilizáveis de vidro para cards, botões e seletores.
- **Aparência:** paletas de manhã, tarde e noite, automático por horário local, modos fixos claro/tarde/escuro e preferência do sistema em Configurações → Aparência. Escolha local por navegador; aplicação inicial no editor e em seu menu lateral.
- **Histórico:** versões preservadas, comparação de alterações, desfazer por campo e confirmação de restauração. Restaurar ativa a versão escolhida sem criar outra; o próximo salvamento pede confirmação e usa o maior número do histórico mais um.
- **Fases:** inclusão com foco e rolagem suave; exclusão de fases salvas com prévia de impacto na EAP, sprints, tarefas, custos e Termo. Campos pareados expandem/recolhem juntos; datas usam calendário compartilhado.
- **Segurança:** prévia do recorte decodifica PNG/JPEG/WebP e desenha em canvas, evitando interpretar a URL do arquivo como conteúdo HTML (CodeQL js/xss-through-dom).
- **Imagem do projeto:** visualização ampliada, moldura de vidro e recorte com zoom e posição antes do envio.
- **Ata e documentação:** lista de atas com resumo/status e revisão de propostas por ata, preservando as correções publicadas na 1.44.1.
- **Acessibilidade:** foco e teclado nos controles, avisos de alterações pendentes, redução de movimento/transparência e adaptação dos painéis à tela.
- **Desenvolvimento:** corrige resolução de imports do MCP em `pnpm dev:all`. Sem dependências novas. Inclui migrations de histórico e versão ativa; aplicar migrations e regenerar Prisma antes de executar a versão atualizada.

## [1.44.1] — 2026-10-31

- **Ata no modelo "01_Form Ata de Reunião":** quadro e seções I a IV numa tabela contínua, rótulos em negrito, "Nome:"/"Setor/Empresa:", assinaturas numa caixa cinza e "Obs:" em negrito; sem o "© 01_Form Ata de Reunião", na folha e no Word. Os botões de adicionar ficam sobre a borda da tabela, sem abrir espaço entre as seções. "Adicionar presente" já abre o seletor de membro da linha nova.
- **Correção — presentes da Ata:** "Incluir toda a equipe" e "Adicionar presente" só mostravam a primeira linha (a folha escondia as linhas novas das tabelas).
- **Correção — texto sobreposto no Termo (Firefox):** a caixa de texto ficava presa à altura mínima da célula e o texto passava por cima das seções seguintes; a paginação também via tudo numa folha só. Agora a caixa cresce com o texto e os blocos da folha não encolhem.
- **"Página X de Y" em todos os documentos**, inclusive no Termo de Abertura.
- **EAP gráfica idêntica à aba EAP/WBS** (formato, cores e conectores), no lugar das colunas do modelo da 1.44.0 (ADR-075).

## [1.44.0] — 2026-10-31

- **Folhas A4 de verdade, como no Word:** cada documento é distribuído em folhas A4 separadas (210 × 297 mm; paisagem 297 × 210 mm), na tela e no PDF. Blocos inteiros (cabeçalho, quadro, assinaturas) não se partem; tabelas quebram entre linhas, sem cortar uma linha, com o cabeçalho das colunas repetido quando o modelo pede; textos longos continuam na folha seguinte a partir de uma linha inteira e seguem editáveis atravessando a quebra (setas, apagar e cursor acompanham). Rodapé "Página X de Y" em cada folha (e "Operum · documento · versão" na Ata). Margens laterais estreitas (10 mm) para aproveitar a folha. O PDF imprime as mesmas folhas.
- **Termo de Abertura no modelo do professor ("02_Project Charter"):** logo e título "Termo de Abertura de Projeto - Project Charter", quadro com rótulos em negrito, seções com o título acima da caixa (Justificativa, Objetivos, Metodologia, Descrição do produto), premissas e restrições lado a lado item a item, macro fases numeradas (1.1, 1.2…) com custo total, principais envolvidos agrupados e designação de gerente.
- **EAP no modelo da aula ("04 Aula GP - Modelo de EAP"):** folha paisagem com os títulos "Modelo de Estrutura Analítica do Projeto (EAP - Gráfica)" e "(EAP - Texto)", quadro de identificação em negrito e EAP em texto recuada por nível; a EAP gráfica usa o arranjo em colunas do modelo (fases lado a lado) com as cores dos blocos da aba EAP/WBS, e todas as páginas mostram "Página X de Y". Corrige a EAP gráfica ilegível em projetos com muitos itens (encolhida para caber na folha): com muitas fases os blocos ficam mais estreitos e o texto quebra em linhas, sem diminuir a fonte. O contador "Páginas" do editor passa a contar as folhas reais.
- **Correção — documentos travando o navegador:** a folha media a página de novo sem parar enquanto o documento ficava aberto (cerca de 2 mil vezes por segundo), o que consumia CPU e memória até travar o navegador, principalmente na EAP. Agora mede de novo só quando o conteúdo, as fontes ou as imagens mudam.

## [1.43.0] — 2026-10-30

- **Documentos — edição direto na folha:** Termo de Abertura, Partes Interessadas, EAP e Atas passam a ser editados na própria folha A4 (o que se vê é o que sai no PDF), no lugar do formulário + "Gerar documento". Segue a tela "Edição de documento" desenhada no Penpot.
- **Barra do documento:** grupos Versão (abre versões anteriores só para leitura), Documento (salvar versão — Ctrl+S, histórico, revisar proposta pendente com contador, imprimir — Ctrl+P), Edição (desfazer/refazer — Ctrl+Z/Ctrl+Shift+Z, adicionar linha, limpar campo), Navegar (campo anterior/próximo com Tab e próximo campo vazio com contador; na EAP, Páginas 1/2), Download (PDF e Word), Outros (ajustar à largura, zoom, ajuda rápida e manual), indicador de salvamento e "Editar dados do projeto" para corrigir o cadastro compartilhado (nome, gerente, classificação), que vale para todos os documentos atuais; os registros históricos são preservados.
- **Kit de campos:** dados do cadastro (sem cadeado nem dica "Automático"), Texto (vazio mostra a pergunta que orienta), Pessoa, Data (dd/mm/aaaa) e Lista/tabela ("+ Adicionar" no fim e "×" na linha). O campo em foco mostra ao lado da folha a ajuda, o contador de caracteres e "Tab → próximo campo".
- **Folha:** seções numeradas em romano com faixa cinza, bloco de assinaturas no fim e rodapé "Operum · documento · versão" com "Página X de Y" em todas as páginas do PDF; margens de 12 mm (topo) e 15 mm (laterais).
- **Partes Interessadas:** folha no layout do modelo "03_Form Stakeholders" (título centralizado, quadro com rótulos em negrito e data de aprovação numa linha só, tabela direto com o cabeçalho das colunas), com margens de 8 mm e colunas reequilibradas para caber mais pessoas por página; telefone sempre no formato (00) 00000-0000. "Adicionar parte interessada" se abre em interno ou externo e usa, num painel à direita, o mesmo cadastro da tela Stakeholders; ao salvar, mostra o sucesso, fecha o painel e a pessoa entra na tabela (também quando já existe versão aprovada, sem duplicar e respeitando exclusões feitas na versão). No Word, o rodapé tem só o número da página.
- **Seleção (componente único no sistema):** novo seletor com busca, navegação por teclado e lista estilizada, usado em todos os campos de escolha (documentos, filtros, admin, projeto, sprint, EAP/WBS, planilha, notificações, arquivos, integrações). Na folha dos documentos ele segue a fonte e a linha do texto. Nos campos de pessoa, "Criar novo membro" abre o cadastro interno de Stakeholders no painel lateral e, ao salvar, já seleciona a pessoa no campo de origem (Elaborado por, Aprovado por, presentes, responsáveis).
- **Sair sem salvar:** ao deixar qualquer documento com alterações que ainda não viraram versão (links, menu de documentos ou fechar a aba), o Operum pergunta se a pessoa quer salvar, salvar mais tarde (rascunho só dela, restaurado quando voltar) ou descartar as alterações.
- **Ata:** o número é preenchido pelo sistema; na ata nova já aparece o próximo número do projeto, confirmado ao salvar.
- **Menu Documentação:** subitens logo abaixo do item Documentação, com bolinha de estado e contador de propostas pendentes. A instituição do Termo passa a vir do cadastro do projeto, como na Ata.
- **Configurações → Assinatura:** seção própria no menu para desenhar a assinatura (mouse, dedo ou caneta, desfazer e limpar) e salvar em PNG com fundo transparente, ou importar PNG/JPG/PDF, escolher a página do PDF e recortar. Processamento no navegador (Signature Pad, PDF.js e React Image Crop), sem serviço externo; a assinatura anterior é preservada se cancelar ou der erro. Os documentos (folha e Word) usam a assinatura do gerente do projeto, com rótulo e imagem na mesma linha.
- **Editar projeto → Ano do AMS:** com Período "Ano", aparece o campo 1º/2º, independente do termo e do ano calendário; vai para a linha institucional dos documentos e é limpo ao trocar para semestre. Projetos existentes ficam sem classificação até preencher.
- **Instalação:** novas dependências do app (`signature_pad`, `pdfjs-dist`, `react-image-crop`) e migration aditiva `20261030210000_project_ano_ams` (coluna opcional `Project.anoAms`); campo MCP opcional `ano_ams` em criar/editar projeto. Aplicar a migration antes de publicar app e project-service; publicar o MCP para expor o campo.

## [1.42.0] — 2026-10-26

- **Sprint → Planilha de Custos:** a data realizada acompanha o movimento de conclusão do card, inclusive movimentos anteriores, no fuso de São Paulo. Reabertura remove a data automática; nova conclusão usa o novo movimento. Datas manuais são preservadas. Planilha, EAP, minicards e exportações usam a mesma origem; não são inventados tempo ou gastos.
- **Planilha → Sprint:** mantém a conclusão pelo preenchimento de data realizada válida (inclusive com custo realizado zero) e o controle de reabertura por origem; valores sem data não concluem o card.
- **MCP:** novas ferramentas `operum_get_task_costs` e `operum_set_task_costs` consultam/editam materiais orçados, realizados e data realizada pela atividade canônica da EAP, com autenticação interna, validação financeira por campo e auditoria. A data explícita propaga a conclusão ao card; o retorno informa pendências de sincronização.
- Sem dependências novas ou migrations. A atualização precisa ser publicada no app, gateway e MCP para entrar em produção.

## [1.41.0] — 2026-10-26

- **Integrações:** catálogo com logos locais e guias expansíveis para ChatGPT, Claude, Claude Code e Codex: requisitos, passos de conexão, URLs/comandos copiáveis, permissões, teste inicial, desconexão e solução de problemas.
- **OAuth/MCP:** compatibilidade com o ChatGPT por CIMD, negociando o método público `none` na lista de capacidades do cliente, inclusive quando a preferência legada é `private_key_jwt`. O servidor anuncia suporte a `iss` nas respostas de autorização.
- Inclui `chatgpt.com` e o callback estável do ChatGPT nas configurações padrão; ambientes com allowlists explícitas precisam atualizar o `.env`. Mantém PKCE S256, proteção SSRF, isolamento de instituições e comparação exata dos callbacks.
- Sem dependências novas ou migrations. A conexão real no ChatGPT depende da publicação, da configuração do ambiente e de homologação.

## [1.40.4] — 2026-10-24

- **Segurança:** as ações de admin sobre usuários (criar, editar, mudar papel, ativar e desativar) passam a ficar registradas na auditoria da instituição, com quem fez e o que mudou. Senhas não entram no registro; a troca aparece só como "senha redefinida".
- As ações do operador sobre instituições (criar, provisionar admin, entrar, mudar status e renomear) também ficam registradas, na auditoria da instituição afetada (ADR-066).

## [1.40.3] — 2026-10-24

- **Segurança:** o histórico de alterações da sprint ("antes/depois" no quadro e nas metas da sprint) só lê sprints de projetos da instituição de quem altera. A exclusão de fase pela EAP também confere a instituição ao resumir a sprint. Pendência da auditoria de 24/10.

## [1.40.2] — 2026-10-24

- Corrige o realizado da Planilha de Custos: atividades vinculadas a cards passam a usar os apontamentos encerrados, incluindo lançamentos manuais e timers parados. Edição e exclusão dos registros se refletem na próxima leitura; excluir o último zera o tempo.
- Planilha, EAP, exportações e minicards usam a mesma projeção do tempo realizado, com precisão dos segundos registrados e cálculo monetário existente. O orçamento e os materiais não são alterados.
- Onde não há histórico encerrado, o tempo manual da planilha continua disponível. Quando há apontamentos, o campo de tempo fica somente leitura e orienta a correção no card, evitando dupla contagem. As ações de tempo invalidam as telas relacionadas.

## [1.40.1] — 2026-10-24

- Corrige o redirecionamento ao login das ferramentas de orçamento MCP: a rota interna `/api/internal/task-budget/:id` deixa de exigir cookie de sessão no proxy e continua validando chave interna, identidade e permissões financeiras no servidor.
- Adiciona regressão com o matcher real do Next.js para a rota interna e para caminhos que devem continuar protegidos.

## [1.40.0] — 2026-10-24

- **MCP:** ferramentas `operum_get_task_budget` e `operum_set_task_budget` consultam e alteram os minutos orçados na atividade da EAP/Planilha de Custos vinculada ao card. Exigem permissões financeiras, preservam o realizado e recusam vínculo ausente ou ambíguo.
- **Instituições:** confirmação do operador da plataforma utiliza a senha da conta ativa; administradores institucionais e membros continuam comprovando a senha de destino na primeira vinculação. Contas inativas/suspensas e limites de tentativas continuam bloqueando acesso.
- **Formulário de confirmação:** lê a senha efetivamente preenchida no formulário, inclusive por preenchimento automático sem evento do React; permite mostrar/ocultar senha e informa qual conta está sendo confirmada. O identificador da instituição deixa de ser apresentado como domínio inexistente `.operum.com`.

## [1.39.1] — 2026-10-24

Correções médias e baixas da auditoria de segurança de 24/10.

### Segurança
- **Login:** uma senha errada passa a contar tentativa em todas as contas do mesmo e-mail (antes, e-mails com conta em mais de uma instituição nunca eram bloqueados), e a mensagem de conta inativa ou bloqueada só aparece para quem acertou a senha.
- **Senhas:** trocar ou redefinir a senha (inclusive pelo admin) revoga também os tokens de acesso pessoais e as conexões OAuth da conta. A troca sem a senha atual só vale no primeiro acesso, e a etapa final da redefinição respeita o limite de tentativas do código.
- **Tokens:** tokens de acesso pessoais e chamadas autorizadas deixam de valer para contas excluídas e instituições suspensas.
- **API pública:** os limites de requisições passam a valer por cliente (IP real vindo do Traefik), não para todos juntos.
- **Login:** o retorno após o login recusa endereços com caracteres de controle (`/%09/site-externo`), que levavam a outro site.
- **Anexos e arquivos:** enviar e apagar anexos pela tela exige a mesma permissão da API; a assinatura (perfil e equipe) aceita só PNG e JPEG conferidos pelo conteúdo; a importação de CSV tem limite de 1 MB e 500 linhas e cria os cards em lotes.
- **Cadastros:** remover função ou departamento é só do admin e da própria instituição; etiquetas só são apagadas por quem as criou (ou pelo admin); a consulta de exclusão de sprint fica na instituição.
- **MCP:** todos os ids das ferramentas são validados (um id com `../` vindo de conteúdo lido pela IA não desvia a chamada), e anexos por URL têm limite de downloads simultâneos.
- **Repositório e CI:** as permissões pessoais de agentes de IA (`.claude/settings.local.json`) saem do git e o arquivo compartilhado deixa de liberar execução de código e `git push`; actions de terceiros fixadas por SHA; deploy de produção com permissão padrão só de leitura.

## [1.39.0] — 2026-10-24

Correções da auditoria de segurança de 24/10 (críticas e altas).

### Segurança
- API pública: o api-gateway passa a ter uma porta pública (4080, usada pelo Traefik) que só expõe `GET /auth/me`, `/auth/my-tenants` e `/auth/all-users` nas rotas de conta (`/auth`). Antes, por repassar a chave interna em toda requisição, rotas internas de conta (`/auth/register`, `/auth/join-tenant`, as rotas de admin (`/auth/admin`), `/auth/provision-tenant-admin`) ficavam acessíveis a qualquer usuário logado chamando a API direto (ADR-059).
- Perfil e admin: `PATCH /auth/me` e as rotas de admin do auth-service aceitam só os campos permitidos (sem `role`, `tenantId`, hash de senha etc.), e as de admin ficam restritas à instituição de quem chama. A edição de membro no app e o vínculo de membro no project-service também deixam de gravar campos fora da lista (o `projectId` do vínculo não pode mais ser trocado pelo corpo da requisição).
- Troca de instituição: contas de instituições diferentes só trocam entre si quando vinculadas. Uma conta com o mesmo e-mail e ainda não vinculada pede a senha dela na primeira troca. O consentimento OAuth mostra só as instituições vinculadas (ADR-061).
- Permissões por caminho: maiúsculas no caminho (ex.: `/projects/x/Roles`) não contornam mais a regra que reserva papéis e cargos ao administrador.
- Notificações: cada pessoa só lê, marca e apaga as próprias notificações pela API, e criar notificação pela API pública deixa de ser possível. O link "Ver" aceita só caminhos do próprio Operum.
- EAP: o vínculo de um item com card ou sprint só vale para cards e sprints do mesmo projeto; editar propriedades não troca o card ligado; os responsáveis de um card não são copiados para itens de outro projeto.
- Chave interna comparada em tempo constante em todos os serviços.

### Adicionado
- Operador da plataforma: gerenciar instituições passa a exigir o papel de operador (`User.platformOperator`). O `admin` administra só a própria instituição. A migration concede o papel aos admins atuais das instituições da Mavellium (ADR-060).
- Confirmação de senha em "Minhas instituições" na primeira troca para uma conta ainda não vinculada.

## [1.38.1] — 2026-10-24

### Segurança
- Atualiza `body-parser` (1.20.9 / 2.4.0, GHSA-27r3-jxmh-p828), `multer` (2.5.0, GHSA-q7qp-rjg7-q26m) e `undici` (7.30.1, GHSA-xjj6-f33q-929c) por overrides no workspace e nas instalações isoladas dos serviços, corrigindo três negações de serviço publicadas em 22/10 que reprovavam o `pnpm audit --audit-level=high` e bloqueavam o deploy das 1.37.0 e 1.38.0. Sem mudança de comportamento.

## [1.38.0] — 2026-10-23

Operum instalável como app no celular (PWA).

### Adicionado
- O Operum pode ser instalado na tela inicial do Android (Chrome: "Instalar app") e do iPhone (Safari: Compartilhar → "Adicionar à Tela de Início"). Abre em tela cheia, sem a barra do navegador, com nome e ícone próprios. Manifest em `/manifest.webmanifest` e ícones com a marca do Operum (comuns, maskable para Android e `apple-touch-icon` para iOS).
- Service worker (`/sw.js`) que guarda só arquivos estáticos e a nova página **Sem conexão** (`/offline`), mostrada quando o app é aberto sem internet, com o botão "Tentar novamente". Nenhuma página com dados, resposta de API ou anexo fica guardada no aparelho.
- Aviso "Nova versão do Operum disponível" com o botão **Atualizar**. A página só recarrega quando o usuário pede, para não perder uma edição em andamento.

### Alterado
- Favicon do navegador trocado pelo ícone do Operum (era o padrão do Next.js).
- CSP com `manifest-src 'self'` e `worker-src 'self'`. Manifest, service worker, ícones e `/offline` passam a responder sem sessão; as demais rotas continuam protegidas.

## [1.37.0] — 2026-10-23

### Adicionado
- Tela **Configurações** (`/configuracoes`), no menu lateral para usuários e administradores, com navegação por seções: Perfil, Segurança, Instituições e Integrações.
- Seção **Integrações**, que reúne os apps conectados por OAuth (como o conector do Claude) e os Personal Access Tokens usados pelo MCP e pela API.
- Máscara e validação de telefone e e-mail em todos os formulários: perfil, usuários do admin, membros, stakeholders, criação rápida de membro, documento de Partes Interessadas, cópias da ata, login, cadastro e recuperação de senha. Telefone aceita fixo `(00) 0000-0000`, celular `(00) 00000-0000` ou número internacional com `+`; o e-mail perde espaços e precisa ter formato válido. O erro aparece ao sair do campo e as actions validam de novo no servidor. Valores antigos fora do padrão não bloqueiam a edição de outros campos.
- Máscara e validação de dinheiro em todos os campos em reais: valor/hora (membros e vínculo por projeto no admin), remuneração mensal, custo das macrofases (cadastro do projeto e Termo de Abertura) e materiais da Planilha de Custos. Os centavos entram pela direita (`1.234,56`), valores negativos ou acima de R$ 99.999.999.999,99 são recusados e as actions validam de novo no servidor. Valores em reais exibidos com ponto decimal (`R$ 500.00`) passam a usar vírgula.

### Alterado
- Meu perfil virou a seção Perfil das Configurações; alterar senha e instituições ganharam seções próprias. O avatar do rodapé abre as Configurações.
- O perfil não mostra nem edita mais cargo, departamento e valor/hora; esses dados seguem com a gestão de membros e usuários. Salvar o perfil não altera mais esses campos.
- Tokens e apps conectados saíram do perfil. Os endereços antigos `/perfil` e `/perfil/tokens` redirecionam para as novas seções, e as mensagens de erro do MCP, os READMEs e o tutorial apontam para o novo local.

### Corrigido
- Editar um membro sem mexer no valor/hora podia gravá-lo multiplicado por 10 ou 100 (ex.: 75,5 virava 755), porque o valor salvo era lido com o ponto como separador de milhar.
- O total de custos do cadastro do projeto multiplicava custos salvos pelo Termo de Abertura (formato `1000.00`).
- Remuneração ou valor/hora inválidos eram descartados em silêncio; agora a action responde com o erro.
- Escolher "Plano do Projeto" em "Enviar cópias para" da ata era recusado ao salvar, porque todas as cópias eram validadas como e-mail.

## [1.36.2] — 2026-10-23

### Segurança
- Atualiza o zod para 4.6.7 (override `>=4.6.6 <5.0.0`) no workspace e nas instalações isoladas dos serviços que o usam, corrigindo o consumo excessivo de memória ao validar coleções grandes (GHSA-mrhx-c7xc-m3w5) e desbloqueando a auditoria de dependências do CI. Sem mudança de comportamento.

## [1.36.1] — 2026-10-23

Correção do conector OAuth do MCP.

### Corrigido
- Com o OAuth sem configuração completa (`OAUTH_ISSUER`, `MCP_RESOURCE_URL` e `MCP_GATEWAY_KEY`), o auth-service usava valores padrão e fazia o login inteiro, mas o mcp-server recusava o token emitido. No app do Claude aparecia "Sua conta foi autorizada, mas a integração rejeitou as credenciais que acabou de emitir". Agora os metadados, o registro, o token e o consentimento respondem 404 enquanto a configuração estiver incompleta, e o Claude avisa já ao adicionar o conector. Revogação e "Apps conectados" seguem funcionando.

## [1.36.0] — 2026-10-23

Conector do Operum no app do Claude (web, Desktop e celular) com login OAuth.

### Adicionado
- MCP com login OAuth 2.1: o Operum pode ser adicionado como conector personalizado no claude.ai e usado pelo chat do app no celular. O auth-service virou servidor de autorização (metadados, registro de cliente CIMD/DCR, PKCE S256, token de acesso de 1 h e renovação com rotação) e o mcp-server publica os metadados do recurso protegido. Uma conexão pode cobrir vários workspaces. Fica desligado até configurar `OAUTH_ISSUER`, `MCP_RESOURCE_URL` e `MCP_GATEWAY_KEY` (ver `.env.example`).
- Tela de autorização `/oauth/autorizar`: mostra o app, para onde volta, as permissões (leitura ou leitura e escrita) e os workspaces.
- "Apps conectados" em Meu perfil → Personal Access Tokens, com desconexão imediata.
- `.mcp.json` com o servidor `operum-nuvem` para sessões do Claude Code na nuvem (token em segredo de rede) e o passo a passo no tutorial.

### Segurança
- O token OAuth só é aceito pelo gateway quando vem do mcp-server (chave interna) e com a audiência do MCP. Usado direto na API pública, é recusado.
- Corrigido: o bloqueio da introspecção interna de PAT diferenciava maiúsculas, e `/AUTH/API-TOKENS/INTROSPECT` chegava ao auth-service para usuários logados. O gateway agora compara o caminho normalizado.
- Rotas de conta do auth-service recusam qualquer token de acesso (PAT ou OAuth), não só PAT.

## [1.35.1] — 2026-10-23

Atualização de segurança.

### Segurança
- Next.js 16.3.8 → 16.4.2. Corrige duas falhas críticas de execução remota de código sem autenticação (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr) e uma negação de serviço no App Router (GHSA-p3m5-59mp-jv5r), que afetam todas as versões de 16.0.0 a 16.4.0. O `pnpm audit --audit-level=high` volta a passar.

## [1.35.0] — 2026-10-21

Sincronização EAP ↔ planilha ↔ sprints (sprint 1.3).

### Adicionado
- EAP e Planilha mostram o estado da sincronização (sincronizado, com pendências ou com falha), a última conclusão, as pendências em linguagem clara e o botão "Sincronizar agora"/"Tentar novamente".
- EAP: em conflito ou falha de salvamento, suas alterações ficam guardadas no navegador e podem ser revisadas e reaplicadas sobre a versão atual, sem sobrescrever o que outra pessoa mudou.

### Corrigido
- Retirar a conclusão na Planilha reabre o card que ela concluiu; card reaberto à mão não volta sozinho para Concluído.
- A coluna de conclusão é reconhecida mesmo renomeada (Done, Entregue…; sem nenhuma, a última coluna).
- Sincronização dos cards com a planilha faz uma consulta só para todos os cards ligados.

## [1.34.0] — 2026-10-21

Correções relatadas em 19/10 (sprint 1.8).

### Adicionado
- Sprint: cada coluna pode ter uma cor própria, escolhida no cabeçalho e salva por coluna.
- Lista de sprints indica o progresso por cor (degradê verde que avança com os cards concluídos) e a sprint concluída fica verde-clara.
- Editar projeto: campos Termo e Turno quando o período é semestral; os documentos passam a mostrar "5° termo Noturno" no lugar do aviso "A definir".
- Data de início do projeto segue a primeira tarefa com data; sem nenhuma, vale a data informada.
- Prévia dos documentos (Termo de Abertura, Ata, Stakeholders) separada por páginas, com "Página X de Y" em cada folha.
- Ata: lista de presentes com contagem, remoção pelo nome e "Incluir toda a equipe"; e-mails cadastrados dos stakeholders oferecidos em "Enviar cópias para"; botão para enviar o arquivo de um anexo.
- Documento EAP reproduz a aba EAP: mesmo formato do menu Organizar, blocos, cores e conectores.

### Corrigido
- Menu do projeto: ícones de Departamentos e Funções no mesmo tamanho dos demais.
- Minicards mostram as horas orçadas e realizadas da Planilha de Custos, as datas prevista e realizada, o valor orçado (em aberto) e o realizado (concluídos).
- EAP Detalhes e Horas e Custos: as etapas usam o Sub-total da Planilha de Custos (etapa sem atividades fica zerada, como na planilha).
- EAP no formato Horizontal: blocos e fases com o mesmo tamanho.
- Documentos refletem o nome atual do departamento após renomeá-lo no cadastro.
- PDF de stakeholders não sai mais com uma segunda página em branco; linhas de tabela não são cortadas entre páginas.
- Ata exportada (.docx) traz a logo do projeto, o número centralizado, só uma linha vazia em presentes e ações, espaçamento menor e as assinaturas cadastradas dos presentes; a prévia segue o mesmo layout.
- Termo de Abertura aprovado mostra a assinatura atual do gerente quando a versão não a registrou.
- Exclusão de projeto é bloqueada, com a explicação, enquanto houver sprints, cards, lançamentos de tempo, atas, documentos ou outros membros ativos.

## [1.33.1] — 2026-10-20

### Segurança
- Atualiza `follow-redirects` para 1.16.1 no workspace e nas instalações isoladas, corrigindo vazamento de credenciais em redirecionamentos e desbloqueando a auditoria da imagem do gateway.
- Atualiza Vite para 8.3.3 no workspace e nos serviços isolados, eliminando o bloqueio de auditoria nos testes e serviços sem desativar os checks de segurança.

### Corrigido
- Menu do projeto inclui os atalhos de Departamentos e Funções para administradores, abrindo o catálogo global já existente.
- Cronograma Financeiro mantém código e descrição da fase lado a lado; descrições longas aceitam quebra de linha em campo redimensionável.
- Cabeçalho e total do custo das macrofases seguem o mesmo alinhamento dos valores editáveis.
- Lint da raiz ignora a saída compilada do MCP, permitindo validar o projeto após construir os serviços sem tratar JavaScript gerado como código-fonte.

## [1.33.0] — 2026-10-19

### Adicionado
- Filtros por vínculo e área/empresa na lista de stakeholders, com busca sem distinção de acentos, contagem de resultados e limpeza dos filtros.
- Modo explícito de ordenação, com setas acessíveis por teclado e toque, restrito ao mesmo grupo e sem filtros ativos.
- Estados próprios de carregamento e erro recuperável para a página de stakeholders.

### Melhorado
- Lista de pessoas com nomes e contatos legíveis, informações alinhadas em telas amplas e blocos responsivos quando a lista fica estreita. Mantida a paleta azul e neutra do Operum.
- Botão Adicionar pessoa com texto, edição sempre visível e remoção da rolagem interna da lista.
- Falha de reordenação restaura a ordem anterior à tentativa e permite repetir, inclusive em erro de rede.

## [1.32.1] — 2026-10-19

### Corrigido
- Excluir sprint remove sua fase da EAP e da Planilha de Custos, recompõe os códigos dos irmãos e descendentes e renomeia as sprints restantes (ex.: 1.3 → 1.2). Cards devolvidos ao backlog e seus tempos são preservados; atividades já movidas para uma sprint ativa mantêm as propriedades da planilha.
- Exclusão e sincronização usam o mesmo lock por projeto. A action atualiza as páginas do projeto real da sprint e informa falha parcial; a sincronização na leitura também reconcilia exclusões anteriores confirmadas.

## [1.32.0] — 2026-10-19

### Adicionado
- Dados da Planilha de Custos no card vinculado e na lista de sprints, respeitando a permissão de leitura financeira. Horas/custos do timer ficam identificados como registrados.
- Edição do projeto dentro do mesmo menu, com documentos em submenu.
- Identificação de quem elaborou cada versão no histórico e usuário logado como preenchimento inicial.

### Corrigido
- Planilha de Custos com valor por minuto, total `(MIN × R$) + Materiais`, moeda brasileira, datas legíveis, subtotais de materiais, Total do projeto, gráficos empilhados e inclusão/exclusão de linhas vinculadas à EAP. Exportação XLSX acompanha a coluna R$ como valor do minuto.
- EAP Padrão sempre lado a lado, inclusive fases vazias ou recolhidas; conectores saem do centro inferior do pai.
- Salvamentos da EAP enfileirados para não competir pela mesma versão; leituras atrasadas não substituem edição local.
- Painel Estilo permanece aberto até fechar pelo X, inclusive ao trocar ou limpar a seleção.
- EAP detalhada usa os elaboradores e minutos da planilha; custos incluem materiais mesmo sem valor de mão de obra.
- Aprovado por vem do gerente do projeto e é congelado na versão pelo servidor.
- Dados Complementares podem ser editados por quem edita e aprova documentos, salvando uma versão do Termo de Abertura.
- Cronograma exibe códigos e recebe datas e custos calculados da planilha, com moeda brasileira.
- Data prevista e conclusão da planilha sincronizam o card, com histórico idempotente e sem criar apontamentos de tempo.

## [1.31.1] — 2026-10-16

### Corrigido
- **EAP > Organizar:** em EAPs antigas, só o Horizontal mudava o desenho. O layout padrão antigo, convertido em "Direita" na 1.25.0, estava gravado em todas as fases e passou a valer como formato próprio delas na 1.31.0. Uma migration faz todos os itens abaixo da raiz voltarem a seguir o formato da EAP.
- **EAP > Organizar:** sem nada selecionado (ou com a raiz ou um item que não é fase selecionados), a escolha vale para a EAP inteira e todas as fases voltam a segui-la. Com fases selecionadas, o menu vira "Organizar fase" e muda só elas. O select "Fase" separado foi removido. A mudança pode ser desfeita com Ctrl+Z.

## [1.31.0] — 2026-10-16

### Alterado
- **EAP > Organizar:** a opção escolhida passa a valer para a EAP inteira, seguindo os modelos do documento de 16/10:
  - **Padrão:** itens lado a lado; um item que só tem folhas as empilha na vertical (modelo do Churrasco).
  - **Esquerda** e **Direita:** fases lado a lado, com os itens de cada fase empilhados à esquerda ou à direita, em qualquer nível.
  - **Horizontal:** raiz em pé à esquerda e cada nível numa coluna (modelo "Pintar uma sala").

  Antes, a opção valia só para os filhos do item selecionado.
- **EAP:** EAPs que estavam com a raiz em Direita ou Esquerda passam a mostrar as fases lado a lado.

### Adicionado
- **EAP > Fase:** com uma fase selecionada, é possível deixar só ela em Esquerda ou Direita, ou fazê-la voltar a seguir a EAP. O painel de propriedades tem o mesmo campo.

### Removido
- **EAP > Organizar:** "Horizontal (topo)" e "Horizontal (base)". As EAPs e os arquivos `.wbs` que usavam essas opções passam a usar Horizontal.

## [1.30.0] — 2026-10-16

### Adicionado
- **MCP: corrigir lançamentos de tempo.** Três tools novas:
  - `operum_list_time_entries` lista os lançamentos da tarefa, com total e marca de revisão;
  - `operum_update_time_entry` corrige início, fim e descrição;
  - `operum_delete_time_entry` apaga um lançamento e exige `confirm: true`.

  Antes, corrigir um tempo errado exigia a tela ou uma chamada direta à API.

### Alterado
- **MCP:** `operum_log_time` passa a aceitar no máximo 12 h por lançamento (era 168 h), igual à API desde a 1.29.0.

## [1.29.0] — 2026-10-16

### Corrigido
- **Tempo:** editar um lançamento pelo card (duração e descrição) dava erro, porque a rota não existia no servidor. Agora funciona; com nova duração, o fim é recalculado a partir do início, e timer ainda rodando não pode ser editado.
- **Tempo:** recusas ao excluir um lançamento passam a aparecer como mensagem (antes eram ignoradas).

### Alterado
- **Timer com limite de 12 h:** um timer esquecido é encerrado no limite, marcado com "[Revisar]" na descrição, e quem o iniciou recebe uma notificação. O card avisa a partir de 8 h de sessão. Antes, um timer contou 312h45 em 13 dias.
- **Lançamento manual e edição validados:** fim depois do início e não no futuro, no máximo 12 h por lançamento e sem sobrepor outro lançamento da mesma pessoa (inclusive um timer rodando). A mensagem de recusa diz qual lançamento conflita.

## [1.28.1] — 2026-10-15

### Corrigido
- **Tokens (Perfil > Gerenciar tokens):** o comando "Conectar no Claude Code" vinha com `https://mcp.operum.adm.br/mcp`, endereço que ainda não tem DNS, então a conexão não funcionava. O padrão passa a ser `https://api.operum.adm.br/mcp`, que é o endereço em uso. A variável `NEXT_PUBLIC_MCP_SERVER_URL` é fixada no build da imagem e não era passada.

### Documentação
- Guia "Como conectar o Claude ao Operum (MCP)" com o roteiro do vídeo tutorial: `docs/tutoriais/integracao-mcp-claude.md`.

## [1.28.0] — 2026-10-15

### Adicionado
- **Responsável obrigatório:** a partir de "Em andamento" (Em andamento, Em teste, Concluído), todo card precisa de pelo menos um responsável. Mover um card sem responsável para essas colunas é recusado, assim como remover o último responsável de um card que já está nelas e esvaziar o "Elaborado por" dele na planilha. A regra vale para a tela, o MCP e a API. Até "A Fazer", pode ficar sem responsável.
- **Timer:** iniciar o timer num card sem responsável torna responsável quem iniciou (na tela e pelo MCP), já que o card vai para "Em andamento".
- **Quadro da sprint:** aviso para quem edita cards com os cards em "Em andamento" ou depois sem responsável ativo (nenhum, ou só inativos), e um diálogo para atribuir alguém em cada um.

### Corrigido
- **Card → responsáveis:** recusas do servidor ao adicionar ou remover responsável eram ignoradas sem aviso; agora aparecem como mensagem.

## [1.27.0] — 2026-10-15

### Alterado
- **Planilha de custos:** "Elaborado por" passa a aceitar várias pessoas e é o mesmo dado dos responsáveis do card da tarefa: mudar de um lado muda do outro. Na primeira sincronização de cada projeto, os dois lados são juntados (quem estava no Elaborado por entra como responsável do card, sem notificação); depois disso, o card manda. Só membros ativos do projeto podem ser escolhidos, e quem passa a ser elaborador pela planilha recebe o aviso "Nova tarefa atribuída".
- **Custos com várias pessoas:** o custo da tarefa soma o valor por minuto de cada elaborador (todos trabalham o tempo inteiro), na planilha e em "Horas e custos" da EAP. A conversão de minutos em dias usa a menor jornada entre elas. O quadro de elaboradores conta a tarefa para cada um. Qualquer um dos elaboradores pode lançar o realizado próprio.

## [1.26.1] — 2026-10-15

### Corrigido
- **Card:** ao abrir um card, título, descrição, prioridade, cor, etiquetas e datas levavam de 3 a 10 s para aparecer. O modal começava vazio e preenchia os campos dentro de uma transição do React, e o React 19 segura transições enquanto houver Server Action pendente; como o Next executa as Server Actions do cliente uma de cada vez, o card só era preenchido depois que tempo, movimentações e comentários carregavam. Agora o modal já nasce com os dados que o quadro tem, e só o histórico de tempo, as movimentações e os comentários chegam depois. Cada card aberto (e cada modal de criação) é montado do zero, então o formulário não herda o card anterior.

## [1.26.0] — 2026-10-15

### Adicionado
- **Planilha de custos:** ao passar o mouse (ou focar pelo teclado) sobre uma tarefa, aparece a descrição dela, com as quebras de linha. A descrição é a atual do card ligado à tarefa; sem card, a do item da EAP. Tarefas com descrição ficam com um sublinhado pontilhado.

## [1.25.1] — 2026-10-15

### Corrigido
- **Esqueci minha senha:** sem SMTP configurado, o auth-service não enviava o e-mail, respondia sucesso e **gravava o código no log**. Em produção ele agora nunca registra o código e registra um erro claro, na subida e a cada pedido. Com SMTP, testa a conexão ao subir, e os logs mostram o e-mail mascarado. O deploy avisa quando falta SMTP no `.env` da VPS, e as variáveis (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `APP_PUBLIC_URL`) foram documentadas no `.env.example`. Para o e-mail chegar, é preciso preencher o SMTP no `.env` da VPS.
- **Deploy:** o aviso de SMTP ausente quebrava a validação de observabilidade do deploy (`observability-config.mjs` exige stderr vazio com webhook configurado), e a release parou antes de publicar. O aviso agora só considera o SMTP quando o compose tem o `auth-service`, e a validação ganhou os casos de SMTP. Esta correção saiu como 1.24.1 na PR #75, que entrou depois da 1.25.0 e não chegou a ser publicada.

## [1.25.0] — 2026-10-15

### Alterado
- **EAP → Organizar:** o menu virou um select com os 6 ícones desenhados pelo Vinícius, e cada um desenha os filhos do item selecionado do jeito do ícone: Padrão (organograma), Direita e Esquerda (filhos empilhados ao lado da linha que desce do centro do pai), Horizontal, Horizontal (topo) e Horizontal (base) (pai à esquerda, no meio, no topo ou na base da coluna de filhos). O layout "Abaixo" foi removido, e quem usava "Abaixo" ou "Abaixo com L" passa a ver "Direita" (migration `20261015010000_wbs_layouts_organizar`; arquivos `.wbs` antigos também são convertidos ao importar).
- **EAP → Visualização:** o seletor de modo usa o mesmo select com ícone, dentro da barra, com os nomes em português: EAP (gráfico), EAP com detalhes, Horas e custos e Gantt.

## [1.24.0] — 2026-10-15

### Adicionado
- **Anexos:** arquivos `.svg` podem ser anexados aos cards (também pelo MCP), com miniatura e lightbox. Por segurança, só é aceito SVG sem conteúdo ativo: script, atributos de evento (como `onload`), `javascript:`, `foreignObject`, links e recursos externos e DOCTYPE/ENTITY são recusados com uma mensagem clara. O SVG é gravado para baixar quando aberto direto, e a pré-visualização é servida com CSP `sandbox` (ADR-042).

## [1.23.0] — 2026-10-15

### Adicionado
- **Stakeholders:** membros da equipe também podem ser inativados, com motivo obrigatório. Na linha de cada stakeholder e no formulário de edição, o botão "Inativar"/"Reativar" tem texto (antes era só um ícone, que não era encontrado). Inativos aparecem em vermelho com o motivo em Stakeholders e no formulário de Partes Interessadas.
- **Membro inativo:** perde o acesso ao projeto (como no desvincular), mas continua nos cards em que já era responsável. Card cujos responsáveis estão todos inativos mostra "Responsável inativo: adicione outro para concluir" e não pode ir para a coluna de conclusão até ganhar outro responsável.
- **Notificação:** ao inativar um membro, cada gerente do projeto recebe a pendência com os cards que ficaram sem responsável ativo.
- Migration `20261015000000_user_project_inactive_reason` (só colunas anuláveis em `UserProject`) e rota `PATCH /projects/:id/members/:userId/situacao` no project-service.

### Observações
- Não é possível inativar a si mesmo nem um gerente do projeto (tire o papel de gerente antes).
- A regra de conclusão vale para o quadro; movimentos feitos direto pela API/MCP não são bloqueados (ADR-041).

## [1.22.1] — 2026-10-15

### Corrigido
- **Cadastros Globais:** no menu do admin, "Funções" abria a aba Departamentos, e era preciso um segundo clique. Cada seção agora tem o próprio endereço (`/admin/cadastros/funcoes` e `/admin/cadastros/departamentos`): o menu abre direto na seção e destaca só o item dela, e as abas da página trocam o endereço. `/admin/cadastros` continua funcionando e abre Departamentos.

## [1.22.0] — 2026-10-15

### Adicionado
- **Quadro da sprint:** lupa no cabeçalho de cada coluna, inclusive no Backlog, para buscar só nos cards daquela coluna. A busca ignora acentos e maiúsculas, exige todas as palavras digitadas e procura no título, no código da EAP, na descrição, nos responsáveis e nas etiquetas. Soma-se aos filtros do quadro. O selo mostra "encontrados/total"; Escape ou o "×" limpam e fecham. Enquanto a coluna está filtrada, o arraste dela fica pausado (não sai nem entra card), para o card não cair na posição errada.

## [1.21.0] — 2026-10-15

### Adicionado
- **MCP:** `operum_copy_project` e `operum_import_project` aceitam `target_project_id` para copiar ou importar dentro de um projeto que já existe. Sprints e colunas são casadas pelo nome (as que faltam são criadas, no fim da ordem do destino); tarefas com título igual ou com similaridade de pelo menos 0,9 são puladas e listadas no relatório. Continua com `dry_run=true` por padrão.
- **MCP:** `operum_create_upload_link` gera um link HTTPS de uso único (10 minutos) para enviar ao card um arquivo que está no computador, com `curl`, sem passar o conteúdo pela conversa. Até 50 MB, PAT cifrado (AES-256-GCM), autorização conferida de novo no gateway e limite de requisições na rota `/uploads/:token`. Exige `MCP_UPLOAD_SECRET` e `MCP_PUBLIC_URL` no ambiente; sem eles, só essa tool fica indisponível.

### Observação
- Implementado em 05/10 (PR #57), mas a PR foi mesclada na branch da PR #56 depois de a #56 já ter entrado na main, e o código não chegou à produção. Esta versão traz essas mudanças para a main.

## [1.20.0] — 2026-10-14

### Adicionado
- **EAP ↔ sprint:** todo item do nível 2 da EAP vira sprint, com as colunas padrão; o nome da sprint é "código título" (ex.: "1.2 Fase 2") e acompanha a renumeração da EAP. Card do backlog de uma fase que acabou de virar sprint vai para "A Fazer" dela.
- **Planilha de custos:** a linha de subtotal de cada fase mostra a data fim (a maior data prevista das atividades). Essa data passa a ser a data fim da sprint e a "Data Limite" da fase no cronograma financeiro de Editar projeto; a maior delas é a data fim do projeto. O custo da fase no cronograma financeiro passa a ser o valor orçado. Sem datas ou valores calculados, vale o que foi informado à mão.
- **Sprints:** excluir uma sprint com dados (cards ou horas registradas) exige justificar o motivo, no quadro e na EAP (excluir uma fase exclui a sprint dela). O diálogo mostra quantos cards e horas a sprint tem.
- **Sprints:** histórico de alterações das sprints na página Sprints do projeto: criação, alterações (nome, datas, status, descrição, qualidade, dificuldade, de → para) e exclusão com motivo e resumo do que a sprint tinha, com quem fez e quando, inclusive o que veio da EAP.
- **Ata de Reunião:** Word e PDF no layout do modelo "01_Form Ata de Reunião": logo e "Ata de Reunião Nº", quadro com instituição em cinza, Local/Data, "Elaborado por" e "Aprovado por" com nome e função, tabelas de presentes (7 linhas) e ações (6 linhas), Documentos anexos, "Enviar cópias para" com caixas e "Plano do Projeto", Assinaturas e Obs. Novo botão "Baixar Word" na Ata, com a logo do projeto.

### Alterado
- **Funções e departamentos:** não é mais preciso associá-los a cada projeto. Todas as funções e departamentos do cadastro podem ser escolhidos em qualquer projeto (Stakeholders passa a oferecer todos os departamentos). Saem do menu do projeto os itens "Funções" e "Departamentos" (os endereços antigos levam a Stakeholders), e excluir uma função ou departamento do cadastro não pede mais para "desassociar" antes.
- **Documentos:** a linha da instituição da Ata e da EAP vem de Editar projeto > Informações iniciais: "Localização - Departamentos - termo - Período Ano". O termo fica "A definir no Operum (ex: 5° termo Noturno)" até existir no cadastro. Na Ata, o campo deixa de ser digitado.

### Corrigido
- **Timer:** "Não foi possível confirmar o timer" nos cards do quadro. Cada card fazia duas chamadas ao servidor, e o Next executa Server Actions do cliente uma de cada vez; com muitos cards, a fila passava do limite de 15 s. Agora o quadro lê o timer de todos os cards numa única chamada, em paralelo no servidor.
- **Quadro da sprint:** arrastar cards entre colunas demorava ou parecia não funcionar, e o card sumia e voltava. O movimento esperava a fila de chamadas ao servidor (a leitura do timer de cada card, corrigida acima) e só era aplicado depois da resposta, então o card voltava à origem até o servidor confirmar. Agora o card vai para o destino ao soltar e só volta, sozinho, se o servidor recusar.
- **Termo de Abertura:** salvar versão falhava com "Unrecognized key: papel" desde a 1.16.0 (a função dos integrantes não estava na validação da versão).
- **EAP:** salvar versão do documento falhava com erro interno desde a 1.19.0 (os ids de "Elaborado por"/"Aprovado por" eram gravados na tabela do documento, que não tem essas colunas).
- **EAP:** excluir um item mostrava "Conflito: esta EAP foi editada por outra pessoa" e não excluía. A sincronização com as sprints (ao abrir quadro, planilha ou documento, inclusive em outra aba) avança a versão da EAP, e o editor continuava com a versão antiga, inclusive ao voltar pela página em cache. O editor agora busca a versão atual ao abrir e ao voltar para a aba, adota a versão nova do servidor quando não há alteração pendente e, se ainda houver conflito, recarrega a árvore em vez de travar.
- **EAP ↔ sprint:** excluir um item na EAP agora exclui o card ligado, e excluir uma fase exclui a sprint dela (os cards que sobrarem vão para o fim do backlog). Antes, a sincronização recriava o item a partir do card ou da sprint. Recortar e colar mantém o vínculo; copiar/colar e duplicar criam cópias sem vínculo.
- **Ata:** "← Voltar às atas" (Nova Ata e Editar Ata) levava à lista antiga `/projetos/:id/atas` e dava 404; agora volta para Documentação > Atas de Reunião, e a rota antiga redireciona para lá.
- **Ata:** em "I. Relação dos presentes", o seletor do nome ficava espremido pelo campo de setor e não dava para ler; agora o nome ocupa 2/3 da linha.

## [1.19.0] — 2026-10-14

### Alterado
- **Documentos → EAP:** a estrutura do documento vem da aba EAP/WBS (títulos, ordem e códigos). No documento ela fica só para leitura, com link para editar na aba; a versão salva guarda a estrutura da WBS. Sem WBS montada, continua o modelo.
- **Documentos:** "Gerente do projeto" é sempre o gerente cadastrado no projeto (papel gerente), em todos os documentos, e aparece só para leitura no formulário. A assinatura da EAP passa a ser a do gerente, em versão aprovada, como no Termo.
- **Documentos:** campos do quadro padronizados em um componente (`CamposQuadroDocumento`): Elaborado por e Aprovado por são o select de membro da equipe com "+" para criar membro, mais Versão e Data de aprovação. Usado no Termo, em Partes Interessadas e na EAP (que tinha inputs de texto). Na Ata, Elaborado por, Aprovado por, presentes e responsáveis passam a usar o mesmo select com "+".
- **EAP ↔ sprint:** cards do backlog não aparecem na EAP/WBS nem na planilha de custos. Os nós de card do backlog que ficaram no nível 2 (como se fossem sprints) ou dentro de uma sprint são removidos; folhas da EAP não criam mais cards no backlog quando o projeto não tem sprint. O documento da EAP roda a mesma sincronização ao abrir.

## [1.18.0] — 2026-10-14

### Alterado
- **Documentos → EAP:** o documento segue o modelo do professor ("Modelo de Estrutura Analítica do Projeto"): logo do projeto e título, quadro de identificação com bordas (instituição em cinza, nome, gerente, elaborado por/versão, aprovado por, assinatura/data de aprovação) e todas as páginas em A4 paisagem. A EAP gráfica mostra a raiz no topo, o nível 2 lado a lado e os demais itens empilhados em coluna, em caixas azuis com "código título", com o rodapé "© 05_Modelo EAP Gráfica". A EAP texto usa Times New Roman, recuo por nível, itens com filhos em negrito e continua nas páginas seguintes sem cortar. A API `GET /api/projects/:id/eap` passa a devolver `logoUrl`.

## [1.17.0] — 2026-10-14

### Alterado
- **EAP ↔ sprint:** o nível 2 da EAP passa a ser as sprints (`WbsNode.properties.sprintId`) e os cards ficam do nível 3 para baixo, dentro da sprint deles. Sprint sem nó ganha nó no nível 2 (ou é ligada ao nó de mesmo nome); folha do nível 3+ vira card em "A Fazer" da sprint do seu nível 2; card que muda de sprint leva o nó junto. Os nós de card que a 1.16.0 criou direto sob o projeto são movidos para dentro da sprint do card. Card do backlog sem nó não entra na EAP.

### Adicionado
- **Sprint:** os cards vinculados à EAP mostram o código do nó antes do título ("1.1.1 - Fazer isso"), no quadro e no cabeçalho do card. O título gravado não muda.

### Corrigido
- **Timer:** card sem timer ativo mostrava "Unexpected end of JSON input — Atualizar timer". O sprint-service responde `null` como 200 sem corpo e o cliente da API (`lib/api-client.ts`) tentava ler JSON; resposta vazia agora vira `null`.

## [1.16.0] — 2026-10-14

### Adicionado
- **Stakeholders:** inativação de stakeholder externo com motivo obrigatório (reativação limpa o motivo; migration `20261014000000_stakeholder_inactive_reason`). Inativos aparecem em vermelho com o motivo no formulário de Partes Interessadas, na tela e no Word.
- **Stakeholders:** a aba separa membros da equipe e stakeholders externos, com contagem por grupo.
- **Termo de Abertura:** integrantes mostram a função do cadastro ("Nome – papel"); formulário na mesma ordem do modelo.
- **Documentos:** numeração "Página X de Y" na impressão em PDF do Termo, Partes Interessadas, EAP e Ata.
- **EAP:** a página da EAP gráfica sai em paisagem com a árvore inteira visível.
- **EAP ↔ sprint:** folhas da EAP/planilha viram cards em "A Fazer" da sprint ativa e cards criados na sprint viram nós da EAP e da planilha (vínculo em `WbsNode.properties.cardId`).

## [1.15.2] — 2026-10-14
- **Segurança:** atualiza dependências de produção com avisos novos: `next` 16.3.8 (SSRF na otimização de imagens), `proxy-addr` ≥ 2.0.8 (gateway), `sharp`, `source-map-js`, `shell-quote` e `@modelcontextprotocol/sdk` ≥ 1.31.0 (mcp-server). Sem mudança de comportamento.

## [1.15.1] — 2026-10-05
- **Deploy:** valida a chave de métricas antes de alterar a release; webhook vazio mantém alertas locais com aviso de envio externo pendente. Webhook preenchido inválido continua bloqueado, com diagnóstico específico sem expor segredos.

## [1.15.0] - 2026-10-05

### Adicionado
- Exportação Word de Partes Interessadas e Termo de Abertura; prévia imprimível da Ata.
- Termo com formulário separado, geração explícita e abertura de snapshots históricos, com diferenças por campo, autor e data.

### Corrigido
- Partes Interessadas em A4 paisagem e documentos alinhados à estrutura dos modelos do Prof. Fábio.
- Campo institucional nas Atas e Termo; custo brasileiro com milhares e centavos preservados.
- Cabeçalho e equipe registrados no snapshot do Termo, sem substituir versões antigas por dados atuais.

## [1.14.0] - 2026-10-04

### Adicionado
- EAP com modos Chart View Details e Hours and Cost View; custos orçados e reais usam taxas individuais dos elaboradores e respeitam `planilha:ver`.
- Gantt somente leitura com hierarquia expansível, linha de hoje e zoom dia/semana/mês, disponível por `?view=gantt`.

### Corrigido
- Geometria vertical e mista da EAP evita sobreposição entre subárvores de larguras diferentes e acomoda cartões detalhados.
- Acesso somente leitura não inicializa nem permite renomear a EAP.

## [Não lançado]

## [1.13.2] — 2026-10-04
- **Sessões (SDD 11.1):** revogação verificada no auth-service por gateway e operações locais do Next; indisponibilidade bloqueia acesso e login/logout exigem confirmação da persistência.
- **Redis (SDD 11.2):** sessões, fila e cache isolados; fila mantém host/volume original e noeviction, sessões migram para instância própria e exigem novo login na transição.
- **Deploy (SDD 11.3–11.5):** manifesto de digests aprovado após validação de todos os serviços/imagens, migration e app com a mesma imagem e rollback por release condicionado à compatibilidade de schema.
- **Recuperação (SDD 11.6):** scripts de backup criptografado fora da VPS, restore em diretório isolado e ensaio com PostgreSQL/MinIO sintéticos; rotina existente da VPS ainda não confirmada.
- **Operação (SDD 11.7–11.8):** liveness independente, readiness limitada, métricas privadas, logs com request ID, Grafana provisionado, collector restrito e alertas configuráveis; sem deploy nesta entrega.

## [1.13.1] — 2026-10-04
- **Kanban (SDD 10.1–10.2):** alterações são aplicadas após confirmação, com erro e retry independentes; formulário permanece aberto em falhas, impede envio duplo e retoma anexos/responsáveis do card já criado sem duplicar a tarefa.
- **Timers (SDD 10.3):** minicard e modal compartilham estado confirmado; falhas e timeout geram reconciliação ou estado desconhecido explícito, sem descartar o timer antes da parada confirmada.
- **Termo de Abertura (SDD 10.4):** autosave serializado com feedback e flush antes de versionar; saída com pendências é protegida e cópia local na mesma aba permite recuperar alterações não confirmadas por autor/projeto.
- **Acessibilidade (SDD 10.5–10.7):** abertura de tarefas por botão, sidebar recolhida sem foco, overlays com contenção/restauração de foco, títulos únicos e Escape somente no superior.
- **Celular (SDD 10.8):** menu lateral sobreposto, conteúdo com largura disponível e navegação documental adaptada; prévia A4 mantém rolagem própria. Validação visual em 360/390/768 px, rotação e largura equivalente a zoom de 200%.

## [1.13.0] — 2026-10-04
- **Tarefas (SDD 9.6):** novo endpoint paginado com filtros no sprint-service; MCP lista tarefas sem varrer todas as sprints do projeto, incluindo cards cujo projeto vem da sprint.
- **Paginação:** cursor por criação e ID, com limite inicial de travessia e vínculo ao tenant/filtros; tags e responsáveis somente da página, anexos buscados exclusivamente dos IDs retornados.
- **Quadro:** UI e MCP pedem resumo dos tempos encerrados e timers ativos, reduzindo o payload. Histórico completo continua disponível nas rotas de detalhe e no modo anterior do quadro.
- **Banco e validação:** índices parciais para backlog/sprint; testes PostgreSQL e HTTP reais, travessia concorrente, isolamento e medições de consultas, bytes e latência.

## [1.12.5] — 2026-10-04
- **Dashboards (SDD 9.5):** rotas global e por sprint restauradas, com KPIs, ranking, cards atrasados, colunas e feedbacks agregados no sprint-service.
- **Contratos e acesso:** respostas validadas pelo serviço e pelo cliente; consultas limitadas ao tenant e aos projetos com leitura de quadro e custos. Dados vazios retornam zeros/listas vazias, sem ocultar erros de contrato ou permissão.
- **Validação integrada:** testes reais de action → gateway → controller → PostgreSQL, incluindo dados, isolamento, revogação de permissão e cabeçalhos de escopo forjados.

## [1.12.4] — 2026-10-04
- **Macrofases (SDD 9.4):** validação do lote antes da escrita e substituição atômica junto dos dados do projeto, preservando o lote anterior quando há falha.
- **EAP:** pendência de sincronização persistente e retry da última revisão salva. Sincronização, códigos, versão e auditoria compartilham uma transação; tentativas repetidas não duplicam fases e preservam atividades existentes.
- **Recuperação:** formulário mostra macrofases pendentes e permite tentar sincronizar novamente com as permissões de projeto e custos verificadas no servidor.

## [1.12.3] — 2026-10-04
- **Kanban (SDD 9.3):** movimentação de card, histórico e ordenação de origem/destino passam a compartilhar uma transação. Falhas revertem todas as etapas; movimentos concorrentes reavaliam o estado antes do retry.
- **Concorrência:** reconhecimento de conflitos estruturados do adapter PostgreSQL tanto na movimentação quanto na exclusão de sprint, mantendo retries limitados. Suítes PostgreSQL executam isoladas entre arquivos; concorrência dentro dos testes permanece ativa.
- **Ordenação:** posições normalizadas no retorno, desempate estável, inserção ao final quando posição omitida e limpeza dos vínculos de sprint ao retornar ao backlog. Validação de instituição, autoria e coerência entre projeto, sprint e coluna preservada no servidor.
- **Validação:** check PostgreSQL cobre falhas em cada etapa, movimentações concorrentes e preservação de comentários/tempos.

## [1.12.2] — 2026-10-04
- **Timer (SDD 9.2):** um único timer ativo por usuário, protegido por índice parcial no banco. Inícios concorrentes retornam conflito previsível; repetir ou concorrer a parada preserva exatamente o intervalo já encerrado, sem duplicar horas.
- **Migration:** pré-verificação de duplicados ativos com aborto seguro, sem alterar automaticamente tempos históricos. Procedimento de diagnóstico e revisão documentado para o operador.
- **Validação:** check de integridade ampliado com PostgreSQL real para concorrência de start/stop, rollback, índice fora do serviço e isolamento entre usuários/instituições.

## [1.12.1] — 2026-10-04
- **Integridade (SDD 9.1):** exclusão de sprint transfere os cards ativos ao backlog do mesmo projeto e exclui logicamente a sprint em uma única transação. Cards criados apenas com sprint preservam acesso, comentários e tempos; vínculos de outro projeto impedem a exclusão. Transferência ordenada ao final do backlog e retries limitados para conflitos concorrentes.
- **Validação:** novo check com PostgreSQL real verifica transferência, rollback após falha, isolamento e exclusões concorrentes.
- **Versão:** restaura sequência SemVer após a correção Docker ter sido integrada com 1.11.1 sobre a funcionalidade 1.12.0; ambas as entregas permanecem incluídas.


## [1.12.0] — 2026-10-04
- **Documentos (SDD 5.2):** membros com permissão de edição propõem versões do Termo de Abertura, Partes Interessadas, EAP e Atas. O conteúdo aprovado permanece vigente até a aprovação da proposta; rejeições preservam a versão anterior.
- **Histórico e Registro:** versões pendentes destacadas, conteúdo preservado para revisão, autoria e logs de rascunho, submissão, aprovação, rejeição e exclusão. Rascunhos do Termo são privados por autor; versões aprovadas permanecem no histórico.
- **Segurança documental:** publicação e auditoria na mesma transação, revisão concorrente serializada por projeto, validação de árvores e participantes, isolamento por instituição/projeto e cancelamento de propostas ao excluir uma ata. Documentos legados continuam acessíveis; registros antigos sem conteúdo não podem ser aprovados como novas versões.
- **Custos (SDD 5.3):** comportamento por campo/responsável já entregue na 1.9.0 reconferido nesta entrega; realizado próprio continua restrito ao responsável persistido, independente da permissão de orçado.
- **Validação:** novo check de PR aplica migrations e testa aprovação, rollback e concorrência em PostgreSQL isolado. Sem deploy ou validação em produção nesta entrega.

## [1.11.1] — 2026-10-04
- **Docker:** inclui o `CHANGELOG.md` no contexto de build para a página `/sobre`, corrigindo a falha de prerenderização na imagem de produção. PRs passam a construir a imagem do app e verificar o histórico no output standalone antes do merge

## [1.11.0] — 2026-10-04
- **Sobre:** a página `/sobre` destaca as novidades da versão atual e permite consultar as atualizações das versões anteriores, com datas e seções expansíveis. O histórico acompanha automaticamente o changelog do projeto.

## [1.10.1] — 2026-10-04
- **Segurança/CI:** imagem final do gateway verifica o patch de `braces` antes do Trivy. Exceção de CVE-2026-93687 limitada ao caminho/hash da cópia corrigida, com expiração em 03/11/2026; outras cópias e alertas high/critical continuam bloqueando o scan.
- **Prevenção:** PRs para main/develop constroem localmente e analisam a imagem final do gateway, sem publicação ou deploy. Staging/produção usam a mesma verificação antes do scan.

## [1.10.0] — 2026-10-03
- **Permissões (SDD 5.1):** operações de projeto, equipe, sprints, cards, movimentos, comentários, timers, anexos e cadastros passam a aplicar o catálogo configurado por função e usuário. Leituras/listagens/busca ficam limitadas aos projetos autorizados; interface recebe o mesmo conjunto de permissões do servidor.
- **API/MCP:** gateway consulta autorização no app por endpoint com chave interna, obtém o papel do usuário ativo no banco e falha fechado em indisponibilidade. Headers de escopo enviados pelo cliente são descartados. Atribuir cargos/gerente e alterar catálogos globais continua exclusivo do administrador.
- **Documentos:** leitura e operações existentes aplicam as permissões documentais; GET genérico de projeto omite textos de charter sem `documentos:ver`. Alterar conteúdo publicado exige edição e aprovação enquanto o fluxo de revisões pendentes do item 5.2 não for entregue.
- **Segurança (dependências):** patch local de `braces@3.0.3` limita profundidade de parsing e percursos da AST para mitigar GHSA-vfj7-8cjw-p6xm, ainda sem correção publicada. Exceção específica no audit acompanha o patch, testes e instalação Docker; deve ser removida quando houver correção upstream.
- **CI:** auditoria de dependências agora executa nas PRs para main/develop, verificando instalação congelada e patch efetivo no workspace/gateway. Deploys usam a versão pnpm declarada no `packageManager`, sem pin divergente.
- **Segurança (avatar/logo):** URLs exibidas e abertas no navegador são validadas como http(s) ou caminho local; HTML, esquemas executáveis e caminhos ambíguos usam fallback. CodeQL da configuração de produção também roda nas PRs, com build/deploy explicitamente bloqueados nesse evento.
- **Limites:** 5.2 segue pendente, sem novas migrations de revisão documental; esta entrega não inclui validação em produção ou deploy.

## [1.9.1] — 2026-10-01
- **Segurança (dependências):** Next.js 16.3.5 → 16.3.6 corrige GHSA-vcvr-r3jv-pc5j (execução remota de código no `ImageResponse` de `next/og`), que bloqueava o `pnpm audit --audit-level=high`. Lockfile e exceções de idade mínima da atualização de segurança acompanham a versão corrigida.

## [1.9.0] — 2026-10-01
- **Planilha de custos (SDD 5.3):** permissões independentes para orçado, realizado próprio e realizado de todos. A validação usa o responsável persistido, bloqueia a linha durante a gravação e salva a auditoria na mesma transação. Interface distingue campos editáveis/bloqueados; exportação exige leitura autorizada.
- **Isolamento:** administrador também precisa de projeto ativo da instituição atual para receber permissões.
- **Validação:** item 5.3 verificado localmente; autorização geral e revisão documental da fase 5 continuam em desenvolvimento. Sem validação em produção.

## [1.8.0] — 2026-09-30
- **Permissões (SDD 5.1, configuração):** administrador configura a matriz por função, restaura padrões e concede/nega permissões por usuário, globalmente ou no projeto. Editores disponíveis em Cadastros → Funções, Usuários → Permissões e Stakeholders → Permissões neste projeto, com feedback de gravação e preservação do estado em falhas.
- **Modelo de autorização:** catálogo e resolução por base de membro, união de funções e ajustes globais/de projeto; tabelas e migration do núcleo incluídas nesta branch. Tech Lead e PO seguem a base do membro até configuração explícita.
- **Isolamento:** leitura de ajustes por usuário também exige projeto da instituição atual.
- **Limite desta entrega:** a adoção do resolvedor nas operações existentes é incremental e permanece pendente; documentos com aprovação (5.2) e realizado da planilha por responsável (5.3) ainda não estão concluídos.
- **Planejamento:** SDD inclui os 23 novos cards da avaliação geral, com IDs, evidências, critérios de aceite e dependências, nas fases 9–11.

## [1.7.1] — 2026-09-30
- **Segurança (dependências):** o deploy da 1.7.0 parou no `pnpm audit` por dois alertas publicados no mesmo dia.
  - `brace-expansion` (GHSA-qhr7-859c-m2p7, DoS com chaves aninhadas): overrides para 1.1.20+, 2.1.6+ e 5.0.11+, sem trocar de versão principal, na raiz e nos lockfiles dos cinco serviços.
  - `nodemailer` 9 → 10 no auth-service (GHSA-v53p-9fqp-m79j, ReDoS no parser de endereços): a única quebra da 10 é exigir Node 20, e as imagens usam Node 22.

## [1.7.0] — 2026-09-30

### Fase 4 do backlog
- **Segurança:** o file-service passa a conferir a instituição (tenant) do card antes de anexar, listar, renomear, trocar a capa, abrir ou excluir anexos. Antes, com o id de um card ou anexo de outra instituição, dava para mexer nele pelo gateway. As rotas `/files/avatar` e `/files/logo`, expostas e sem uso, foram removidas. Marcar a capa pelo app passou a conferir o card.
- **Anexos:** o arquivo abre no primeiro clique. A URL assinada usava o host interno do storage (`minio:9000`); agora usa o público. Imagem abre num lightbox no card, e `/arquivos` baixa pela mesma rota. O `operum_get_task` do MCP devolve `download_url`.
- **Busca:** clicar num card abre o card mesmo com a sprint já aberta.
- **Stakeholders:** o cadastro novo já abre em edição. A criação de membro traz cargos, departamento, remuneração, horas e gerente, e o externo criado pelo "Adicionar ao projeto" já fica no projeto. Horas por dia aceitam "8,5", "8.5" e "8:30", entre 0 e 24, e o servidor recusa valor inválido.
- **Senhas:** botão para mostrar e ocultar a senha em todos os campos de senha.
- **Planilha de custos:** sub-total e TOTAL GERAL alinhados à direita no `.xlsx`.
- **Interface:** campos sem `type` (como o de renomear anexo) ficavam ilegíveis com o sistema em modo escuro. Foi removido o modo escuro do template.

### Já em produção antes desta versão, sem registro (28 e 29/09; registro retroativo)
- **MCP:**
  - um servidor para todos os tenants do usuário (`X-Operum-Tokens`), com saída JSON, CRUD de projetos, sprints, colunas, tarefas, etiquetas e comentários, e migração de projetos entre tenants (`operum_copy_project`);
  - erros do Operum chegam ao agente com status e tool;
  - anexar arquivo ou link e excluir anexo (PR #27);
  - iniciar, parar e lançar o tempo das tarefas (PR #29).
- **Segurança:** escopo de tenant em todas as rotas do sprint-service. PAT restrito a leituras de identidade em `/auth/*`. Rotas de papéis, stakeholders e membros do project-service validadas por tenant.
- **Deploy:** por SSH, sincronizando os `docker-compose*.yml`, rodando as migrations do app antes de subir e esperando o health dos serviços.
- **Anexos:** corrigida a "Falha ao registrar o anexo" (colunas de `files.Attachment`). Aceita vídeos, PowerPoint, OpenDocument, TXT, CSV e ZIP, até 50 MB (PR #26). Anexo do tipo link, com miniatura do YouTube (PR #27).
- **Card:** a descrição salva sozinha, e o prazo (início e entrega) pode ser editado e removido, com selo colorido no quadro. Há filtros "vence esta semana" e "atrasados".
- **Kanban:**
  - prioridade sempre visível no minicard;
  - posições renumeradas ao arrastar;
  - busca unificada (sprint atual, outras sprints, backlog, projetos e pessoas);
  - dashboard da sprint com o menu do projeto.
- **Cadastros:**
  - funções sem duplicata e catálogo global nos stakeholders;
  - ranking com a função no projeto;
  - "Tenants" passa a se chamar "Instituições";
  - stakeholders adicionados pela barra de pesquisa;
  - o documento EAP explica a falha em vez de "Erro interno".
- **Sessão:** expira após 30 min sem uso e ao fechar o navegador; o login volta para a página de origem.

## [1.6.2] — 2026-09-29
- Corrige a inicialização dos serviços em imagens de produção: `dotenv`, importado em runtime, passa de dependência de desenvolvimento para dependência de execução nos cinco serviços NestJS. Evita `Cannot find module 'dotenv/config'` após instalação com `--prod`.

## [1.6.1] — 2026-09-27
- MCP exposto também em `https://api.operum.adm.br/mcp` (fallback enquanto `mcp.operum.adm.br` não tem DNS).
- Versão do sistema exibida no rodapé da sidebar e na página Sobre.

## [1.6.0] — 2026-09-26 — Integração MCP com Claude
- Personal Access Tokens (auth-service, validação no api-gateway, página `/perfil/tokens`).
- Servidor MCP remoto (`mcp-server`) com `operum_whoami` e `operum_list_projects`.
- Migrations do auth-service automatizadas no deploy.
- Correção de IDOR em `GET /projects/user/:userId`.

## [1.5.0] — 2026-09-21 — Documentos da EAP
- Geração de documentos da EAP e sistema de templates.
- Stakeholders, menubar da WBS e biblioteca de equipe.

## [1.4.0] — 2026-08-12 a 2026-09-02 — Sprint board e ajustes de spec
- Sprint board revisado (backlog no modal, concluído somente leitura, timer real, drag otimista).
- Cadastros globais, Atas em Documentos, planilha de custos por salário, página `/equipe`.
- Sessão inválida redireciona ao login em qualquer tela.
- Migração de domínio para `operum.adm.br`.

## [1.3.0] — 2026-06-14 — EAP/WBS
- Módulo EAP/WBS com canvas interativo.

## [1.2.0] — 2026-06-01 a 2026-06-09 — Multi-tenant
- Troca de tenant, gerenciador de tenants, provisionamento sem senha.
- Detalhe do card: histórico de movimentação, tempo com motivo obrigatório, anexos.
- Responsáveis e edição/exclusão de comentários.

## [1.1.0] — 2026-04-25 a 2026-05-09 — Documentação do projeto
- Stakeholders unificados, documentação versionada com aprovação, assinatura do gerente.
- Termo de Abertura de Projeto, rascunhos com autosave, backlog e custo por card.

## [1.0.0] — 2026-04-21 — Produção em microsserviços
- auth-service, api-gateway, file-service, project-service, sprint-service e notification-service.
- Pipeline DevSecOps com deploy via GHCR e webhook.

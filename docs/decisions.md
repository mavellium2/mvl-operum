# Registro de decisões do Operum

Este arquivo explica por que o projeto segue determinadas escolhas e quais consequências elas trazem. A descrição do sistema está em [architecture.md](architecture.md); as regras de manutenção estão no [AGENTS.md](../AGENTS.md).

Os primeiros registros foram reconstruídos da seção “Decisões de Arquitetura Notáveis” já existente em `architecture.md`. A data abaixo é a do registro, não a da aprovação original. Não representam novas aprovações nem uma auditoria completa da implementação. Motivos e alternativas ausentes das fontes são marcados explicitamente.

## Índice

| ID | Decisão | Status |
|---|---|---|
| ADR-001 | PostgreSQL compartilhado entre serviços | Existente — registro retrospectivo |
| ADR-002 | Identidade propagada pelo gateway aos serviços internos | Existente — registro retrospectivo |
| ADR-003 | Server Actions para as operações da interface | Existente — registro retrospectivo |
| ADR-004 | Dados específicos do vínculo entre usuário e projeto | Existente — registro retrospectivo |
| ADR-005 | O file-service confere o tenant consultando o sprint-service | Aceita |
| ADR-006 | Remoção de `/files/avatar` e `/files/logo` do file-service | Aceita |
| ADR-007 | URL assinada do storage gerada com o endpoint público | Aceita |
| ADR-008 | Permissões por função e ajustes por usuário | Aceita — implementação parcial |
| ADR-009 | Custos pelo responsável persistido na transação | Implementada |
| ADR-010 | Permissões de domínio resolvidas no app para o gateway | Implementada |
| ADR-011 | Patch temporário de profundidade em braces | Implementada — revisão ao sair correção upstream |
| ADR-012 | Validar URLs de avatar também no navegador e comparar CodeQL com a mesma configuração | Implementada |
| ADR-013 | Verificar patch na imagem antes de filtrar detecção Trivy de braces | Implementada — revisão até 2026-11-03 |
| ADR-014 | Snapshots documentais com publicação e auditoria atômicas | Implementada nesta entrega |

## ADR-001 — PostgreSQL compartilhado entre serviços

- **Data do registro:** 2026-09-29.
- **Status:** existente — registro retrospectivo; aprovação original não documentada.
- **Contexto:** o Next.js e os serviços de domínio utilizam PostgreSQL, com schemas Prisma próprios e parcialmente sobrepostos. Parte das funcionalidades permanece no monolito.
- **Escolha:** compartilhar o banco entre serviços, com `public` para a maior parte dos dados e `files` para os anexos do file-service.
- **Justificativa documentada:** reduzir a complexidade operacional em relação a bancos isolados por serviço.
- **Alternativas:** a documentação contrapõe database-per-service ao banco compartilhado; não registra uma avaliação detalhada nem critérios de aprovação da alternativa.
- **Consequências:** existe acoplamento de schema entre serviços. Migrations e alterações de tabelas precisam considerar todos os consumidores. Ter schemas Prisma separados não significa isolamento de banco ou de tenant.
- **Condição de revisão sugerida:** necessidade de independência de deploy, escala ou isolamento que o banco compartilhado não atenda. Não constitui compromisso de migração.
- **Referências:** [estratégia de banco](architecture.md#banco-de-dados--estratégia-multi-schema), [funcionalidades ainda no monolito](architecture.md#migração-incompleta--o-que-ainda-é-monolito), [schema do app](../prisma/schema.prisma), [schema do file-service](../file-service/prisma/schema.prisma).

## ADR-002 — Identidade propagada pelo gateway aos serviços internos

- **Data do registro:** 2026-09-29.
- **Status:** existente — registro retrospectivo; aprovação original não documentada.
- **Contexto:** o gateway autentica as chamadas e encaminha requisições aos serviços de domínio na rede interna.
- **Escolha:** transmitir a identidade por `x-user-id`, `x-tenant-id` e `x-user-role`, com proteção por `INTERNAL_API_KEY` e isolamento de rede, em vez de revalidar o JWT em cada serviço.
- **Justificativa documentada:** simplicidade e desempenho, com menor defesa em profundidade do que a revalidação independente.
- **Alternativas:** revalidação criptográfica do JWT em cada serviço é citada como contraste; a avaliação original detalhada não foi registrada.
- **Consequências:** a confiança depende da proteção do gateway, dos headers e do segredo interno. Identidade autenticada não substitui a autorização de acesso a cada recurso e tenant.
- **Pendência conhecida (atualizada em 2026-09-30):** a falta de conferência de tenant nos anexos do file-service (SDD 4.1) foi corrigida na PR #33. Ver [ADR-005](#adr-005--o-file-service-confere-o-tenant-consultando-o-sprint-service). Os demais serviços continuam confiando nos headers do gateway, como descrito acima.
- **Condição de revisão sugerida:** mudança nas fronteiras de rede ou exposição de serviços, ou necessidade de autenticação independente entre serviços.
- **Referências:** [arquitetura de serviços](architecture.md#arquitetura-de-serviços), [middleware de autenticação](../api-gateway/src/middleware/auth.ts), [SDD, item 4.1](specs/SDD-backlog-operum-2026-09.md).

## ADR-003 — Server Actions para as operações da interface

- **Data do registro:** 2026-09-29.
- **Status:** existente — registro retrospectivo; aprovação original não documentada.
- **Contexto:** a interface usa Next.js App Router e precisa executar operações no servidor.
- **Escolha:** componentes chamam Server Actions; as operações extraídas usam o gateway por `lib/api-client.ts`, enquanto funcionalidades legadas ainda usam services com Prisma direto.
- **Justificativa documentada:** evitar uma camada REST adicional entre o componente e o código de servidor da aplicação.
- **Alternativas:** API REST consumida diretamente pelo cliente é citada no documento; os critérios históricos completos não estão registrados.
- **Consequências:** existem dois caminhos de persistência durante a migração. A documentação deve explicitar qual caminho cada funcionalidade utiliza. Autorização e validação continuam necessárias nas operações do servidor.
- **Condição de revisão sugerida:** um consumidor externo precisar do mesmo contrato ou uma funcionalidade migrar de responsabilidade entre app e serviço.
- **Referências:** [fluxos de dados](architecture.md#fluxo-de-dados), [actions](../app/actions), [cliente de API](../lib/api-client.ts), [services](../services).

## ADR-004 — Dados específicos do vínculo entre usuário e projeto

- **Data do registro:** 2026-09-29.
- **Status:** existente — registro retrospectivo; aprovação original não documentada.
- **Contexto:** cargo, departamento, remuneração e situação do vínculo podem variar entre projetos para a mesma pessoa.
- **Escolha:** manter os dados específicos do projeto no vínculo `UsuarioProjeto` / modelo `UserProject`, em vez de tratá-los como atributos globais de `User`.
- **Justificativa documentada:** representar dados que variam por projeto. Não há registro da discussão original de alternativas.
- **Alternativas:** armazenar os dados em `User` é o contraste explicitado na arquitetura; não há evidência de outras opções avaliadas.
- **Consequências:** consultas e telas que mostram dados do membro em um projeto precisam considerar o vínculo. Identidade global e configuração por projeto têm responsabilidades distintas.
- **Condição de revisão sugerida:** alteração nas regras de cargos, remuneração ou permissões por projeto, incluindo a fase 5 do SDD.
- **Referências:** [schema do app](../prisma/schema.prisma), [decisões resumidas](architecture.md#decisões-de-arquitetura-notáveis), [SDD, fases 3 e 5](specs/SDD-backlog-operum-2026-09.md).

## ADR-005 — O file-service confere o tenant consultando o sprint-service

- **Data do registro:** 2026-09-30.
- **Status:** aceita. Implementada na PR #33, com merge em 2026-09-30.
- **Contexto:** o gateway repassa `/files/*` a qualquer JWT ou PAT válido, com `x-user-id` e `x-tenant-id` ([ADR-002](#adr-002--identidade-propagada-pelo-gateway-aos-serviços-internos)). O file-service não conhece cards nem tenants: a tabela `files."Attachment"` guarda só o `cardId`. Por isso, confiava que o chamador já tinha conferido o dono. Pelo gateway, com o id de um card ou anexo de outro tenant, dava para anexar, listar, renomear, trocar a capa, baixar e excluir.
- **Escolha:**
  - toda rota do file-service exige `x-tenant-id`;
  - antes de qualquer operação, o card é conferido no sprint-service por `POST /cards/in-tenant { ids }`, com a chave interna, que devolve só os ids do tenant;
  - nas rotas por anexo, vale o card do próprio anexo; com `cardId` informado, o anexo precisa ser desse card;
  - falha fechada (503) se o sprint-service não responder;
  - cache em memória de 30 s, só para respostas positivas.
- **Justificativa:** o sprint-service já é o dono da regra "card pertence ao tenant" (`cardInTenant`). Consultá-lo mantém a regra num lugar só e respeita a fronteira entre serviços. Uma rota em lote atende o `by-cards` com uma chamada.
- **Alternativas consideradas:**
  - *Consultar `public."Card"` direto pelo banco compartilhado:* acoplaria o file-service ao schema do sprint-service ([ADR-001](#adr-001--postgresql-compartilhado-entre-serviços)).
  - *Conferir só no app e no MCP:* deixaria o gateway aberto para quem chama `/files/*` direto.
- **Consequências:**
  - o file-service passa a depender do sprint-service para operar;
  - cada operação ganha uma chamada interna, amortizada pelo cache;
  - anexo cujo card foi excluído deixa de ser acessível.
- **Condições de revisão:** se o `Attachment` passar a guardar o `tenantId`, a conferência pode ser local.
- **Referências:** [SDD 4.1](specs/SDD-backlog-operum-2026-09.md), commit `398a26fa`, PR #33, `file-service/src/upload/card-scope.ts`, `sprint-service/src/card/card.controller.ts`.

## ADR-006 — Remoção de `/files/avatar` e `/files/logo` do file-service

- **Data do registro:** 2026-09-30.
- **Status:** aceita. Implementada na PR #33, com merge em 2026-09-30.
- **Contexto:** as duas rotas estavam expostas pelo gateway e não tinham nenhum chamador no repositório. O app grava avatar e logo direto no MinIO (`uploadAvatarAction`). `/files/logo` não conferia o dono do projeto ou stakeholder, e a chave era previsível (`logos/<tipo>s/<id>.<ext>`): outro tenant podia sobrescrever o arquivo.
- **Escolha:** remover as duas rotas e os métodos correspondentes do file-service.
- **Justificativa:** rota sem uso e sem conferência de dono é só superfície de ataque. Remover é mais seguro que proteger algo que ninguém usa.
- **Alternativas consideradas:** manter as rotas e conferir o dono no project-service. Foi descartada por não haver uso que justificasse o custo.
- **Consequências:** avatar e logo continuam só pelo app. Um cliente externo que dependesse dessas rotas deixaria de funcionar; nenhum foi encontrado no repositório.
- **Condições de revisão:** mover o upload de avatar e logo para o file-service, com conferência de dono.
- **Referências:** [SDD 4.1](specs/SDD-backlog-operum-2026-09.md), commit `398a26fa`, PR #33.

## ADR-007 — URL assinada do storage gerada com o endpoint público

- **Data do registro:** 2026-09-30.
- **Status:** aceita. Implementada na PR #33, com merge em 2026-09-30.
- **Contexto:** o file-service assinava as URLs de download com o mesmo `S3Client` do upload, cujo endpoint é o interno (`http://minio:9000`), que só existe dentro do Docker. A assinatura SigV4 inclui o host, então trocar o host depois de assinar invalida a URL. Em produção, anexo de arquivo não abria, e a rota de miniatura do app recusava o host interno.
- **Escolha:**
  - um segundo `S3Client`, só para assinar (sem chamada de rede), com `MINIO_PUBLIC_URL`;
  - upload, exclusão e leitura continuam pelo cliente interno;
  - no app, o anexo é um link para `/api/files/:id/download`, que confere a sessão e responde 302 para a URL assinada.
- **Justificativa:** o navegador precisa de uma URL no host público. Assinar já com esse host resolve sem proxy de arquivo pelo app.
- **Alternativas consideradas:**
  - *Trocar o host depois de assinar:* invalida a assinatura.
  - *O app servir o arquivo como proxy:* gasta banda e memória do container do app, principalmente com vídeos de até 50 MB.
- **Consequências:** o proxy de miniatura (`/api/files/:id/image`) busca a URL pública a partir do servidor. Se o container do app não alcançar o host público, as miniaturas falham, e seria preciso uma assinatura interna só para esse uso.
- **Condições de revisão:** mudança do storage ou do domínio público; falha de alcance do host público a partir dos containers.
- **Referências:** [SDD 4.2](specs/SDD-backlog-operum-2026-09.md), commit `488eb3f3`, PR #33, `file-service/src/minio/minio.service.ts`, `app/api/files/[attachmentId]/download/route.ts`.

## Como registrar a próxima decisão

Usar o próximo ID disponível, acrescentar ao índice e preencher:

- **Título e ID:** ADR-NNN — escolha descrita de forma concreta.
- **Data do registro:** AAAA-MM-DD; data da aprovação separada, apenas se conhecida.
- **Status:** proposta, aceita, rejeitada ou substituída; registros históricos podem usar “existente — registro retrospectivo”.
- **Contexto:** problema, restrições e requisitos que motivaram a escolha.
- **Escolha:** o que foi decidido e seu alcance.
- **Justificativa:** por que essa opção atende ao contexto.
- **Alternativas consideradas:** opções realmente avaliadas e motivos de descarte; marcar ausência de evidência quando necessário.
- **Consequências:** benefícios, custos, limitações e pendências.
- **Condições de revisão:** quando reconsiderar, se conhecidas.
- **Referências:** código, SDD, PRs, commits e decisões relacionadas.

Ao substituir uma decisão, manter o texto histórico, alterar seu status e ligar os dois registros. Não confundir uma proposta com algo já implementado.


## ADR-008 — Permissões por função e ajustes por usuário

- **Data do registro:** 2026-09-30.
- **Status:** aceita conforme decisões do usuário registradas nos commits `12d427e0` e `ef7f1bbb`; implementação parcial. Registro retrospectivo dessas decisões, sem inferir participantes ou aprovação adicional.
- **Contexto:** a autorização binária por admin/gerente não atende à concessão ou restrição de acessos individuais pedida no SDD 5.1.
- **Escolha:** matriz global por função, função-base de membro e ajustes GRANT/DENY por usuário, globais ou no projeto. Somar os cargos `UserProject.role` normalizados e o papel de `UserProjectRole`; aplicar ajustes globais e depois os do projeto. Só admin configura; admin mantém acesso total, não membros ativos não ganham acesso por ajuste. Tech Lead/PO começam com a base do membro.
- **Justificativa:** representar os cargos visíveis em Stakeholders e permitir exceções individuais sem criar uma função para cada pessoa, conforme o pedido registrado. A marca `permissoesDefinidasEm` distingue ausência de configuração de uma matriz vazia deliberada.
- **Alternativas consideradas no SDD:** usar somente `UserProjectRole` como fonte das funções; oferecer padrões privilegiados para Tech Lead e PO. O histórico registra a escolha dos cargos e ausência desses privilégios; não documenta uma avaliação adicional das alternativas.
- **Consequências:** exige migration, auditoria, isolamento de tenant e aplicação consistente nos consumidores. Configurar uma permissão não basta para proteger uma operação que ainda usa o teste antigo. UI de configuração, núcleo, services e actions estão implementados. Atualização de estado em 03/10/2026: adoção nos consumidores registrada na ADR-010; planilha por responsável registrada na ADR-009; fluxo documental pendente (5.2) permanece em desenvolvimento.
- **Condição de revisão:** conclusão da fase 5 e extensão do contrato de autorização às APIs/MCP; mudança da fonte de cargos ou das regras de associação a projetos.
- **Referências:** [catálogo e resolvedor](../lib/permissoes.ts), [autorização](../services/authz.ts), [serviço](../services/permissoesService.ts), [actions](../app/actions/permissoes.ts), [SDD 5.1](specs/SDD-backlog-operum-2026-09.md#51-modelo-de-permissões-funções--ajuste-por-usuário); commits `12d427e0` e `ef7f1bbb`.

## ADR-009 — Validar custos pelo responsável persistido na transação

- **Data do registro:** 01/10/2026.
- **Status:** implementada localmente na continuação do SDD 5.3; sem validação em produção.
- **Contexto:** um membro pode editar realizado das próprias linhas. O mesmo patch de propriedades também permite orçamento e troca de responsável; confiar no responsável enviado pelo cliente permitiria contornar o controle.
- **Escolha:** exigir contexto de autorização no serviço, separar permissões por campo e ler o responsável persistido após bloquear a linha por ID/projeto/tenant com `FOR UPDATE`. Persistência e auditoria usam a mesma transação. Exportação segue as permissões de leitura da página.
- **Justificativa:** a identidade da linha deve ser conferida no servidor, e uma troca concorrente de responsável deve ser serializada com a edição do realizado. Erro na auditoria não deve produzir edição confirmada sem registro.
- **Alternativas consideradas nesta continuação:** apenas bloquear inputs (insuficiente para chamadas diretas); validar o ID enviado junto ao patch (permite autoatribuição); validar antes da transação (permite corrida com troca de responsável); registrar auditoria depois do commit (pode confirmar apenas parte da operação).
- **Consequências:** a edição aguarda outras gravações na mesma linha; falha de permissão ou auditoria aborta a transação. Permissão de orçamento não implica realizado, nem o inverso. Substituição da árvore e importação exigem edição de ambos para não contornar o controle por campo.
- **Condição de revisão:** revisar a serialização se a planilha migrar de JSON de `WbsNode` para um modelo próprio ou se houver gravações em outro serviço.
- **Referências:** `lib/permissoesCustos.ts`, `services/wbsService.ts` (`updateNodeProperties`), `app/actions/wbs.ts`, `app/api/projetos/[projetoId]/planilha-custos/export/route.ts`, `__tests__/unit/services/wbsCustosPermissions.test.ts`, SDD 5.3 e ADR-008.


## ADR-010 — Resolver permissões de domínio no app para o gateway

- **Data do registro:** 03/10/2026.
- **Status:** implementada nesta entrega do SDD 5.1; sem validação em produção.
- **Contexto:** matriz e ajustes de usuário estão persistidos no schema do app, mas API/MCP usam gateway e microsserviços. Guardas por admin/gerente não refletiam concessões/negações configuradas e duplicar o resolvedor permitiria divergências.
- **Escolha:** gateway consulta o app por endpoint com chave interna; o app obtém identidade ativa e papel no banco e aplica o resolvedor existente. Headers confiáveis transportam escopo de listagens e ocultação documental; cada operação é reavaliada, com 403 para negação e 503 para indisponibilidade. App usa o mesmo resolvedor em páginas, actions e controles de UI.
- **Justificativa:** manter uma fonte de decisão para UI, actions e API/MCP sem espalhar o modelo de permissões por todos os serviços. Cargos/papel de gerente afetam concessões e só podem ser atribuídos pelo administrador; gestão de equipe não deve permitir autoelevação.
- **Alternativas consideradas nesta implementação:** somente controles visuais (permite chamadas diretas); duplicar resolução em cada serviço (aumenta divergência de contratos); cachear concessões no gateway (atrasa revogações e requer invalidação distribuída).
- **Consequências:** operações de domínio dependem da disponibilidade do app e acrescentam uma consulta interna; timeout é de 10 segundos e falha fechado. Multipart é preservado; JSON precisa ser reposto no proxy. Escopo vazio deve continuar sendo filtro explícito. Catálogos globais são administrados pelo admin; associações de projeto usam `cadastros:gerenciar`. Edição de stakeholder compartilhado exige gestão de equipe em todos os projetos ativos afetados. A ponte documental protege conteúdo publicado com edição/aprovação, até a implementação de snapshots pendentes em 5.2.
- **Condições de revisão:** extração do resolvedor para serviço próprio, custo das consultas em instituições grandes, mudanças nas APIs ou conclusão do fluxo documental 5.2. Sessões/Redis e demais correções de infraestrutura da fase 11 continuam fora desta entrega.
- **Referências:** `services/apiAuthorization.ts`, `services/authz.ts`, `services/projectAccess.ts`, `app/api/internal/authorize/route.ts`, `api-gateway/src/middleware/authorization.ts`, `components/permissoes/ProjectPermissions.tsx`, testes `apiAuthorization.test.ts` e `authorization.test.ts`; SDD 5.1, ADR-008 e ADR-009.

## ADR-011 — Mitigar profundidade de braces enquanto não há correção publicada

- **Data do registro:** 2026-10-03.
- **Status:** substituída em parte pelo [ADR-062](#adr-062--manter-o-patch-de-braces-sem-exceção-depois-da-retirada-do-advisory) em 2026-10-24: o advisory foi retirado; o patch continua, a exceção do audit saiu.
- **Contexto:** GHSA-vfj7-8cjw-p6xm afeta `braces <=3.0.3`, transitivo do lint e do proxy. Na consulta ao registro e ao advisory em 03/10/2026, não havia versão corrigida. O audit bloqueia o CI mesmo após corrigir Next.js.
- **Escolha:** aplicar patch pnpm em parse e percursos recursivos de compile/expand/stringify, limitando a profundidade a 128, incluindo AST fornecida diretamente. Registrar somente esse GHSA na exceção do audit enquanto o patch estiver ativo. Espelhar o patch no gateway isolado e copiá-lo nos estágios Docker antes da instalação congelada. Executar instalação congelada, testes do patch e audit high nas PRs para main/develop, além da auditoria existente no deploy. Todos esses workflows usam a versão pnpm do `packageManager`, sem pin paralelo.
- **Justificativa:** rejeitar entradas excessivamente aninhadas antes de esgotar a pilha, mantendo globs usuais e uma mudança de dependência rastreável por hash. O audit consulta a versão publicada e não inspeciona correções locais. Testes carregam os consumidores reais para impedir que a exceção mascare ausência do patch. Validar nas PRs antecipa falhas que antes só apareciam no deploy; usar a mesma versão pnpm elimina divergências com a validação local.
- **Alternativas consideradas:** atualizar braces (não existe versão corrigida); atualizar o proxy (a versão atual continua usando micromatch/braces); ignorar sem mitigação ou todos os alertas sem correção (não protege o código e amplia a exceção).
- **Consequências:** globs extremamente aninhados passam a lançar `SyntaxError`; há manutenção temporária de patch em duas instalações. Quatro alertas moderados permanecem fora do limiar high do CI. A exceção não se estende a outros advisories.
- **Condição de revisão:** verificar correção upstream em atualizações de dependências; quando disponível, atualizar, remover patches/exceção e repetir testes/audit/instalação congelada. Novos advisories sobre AST/globs exigem reavaliação.
- **Referências:** [advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), [pnpm patch](https://pnpm.io/cli/patch), [audit](https://pnpm.io/cli/audit), `patches/braces@3.0.3.patch`, `api-gateway/patches/braces@3.0.3.patch`, `__tests__/unit/security/bracesPatch.test.ts`, Dockerfiles e lockfiles.

## ADR-012 — Validar URLs de avatar no navegador e manter comparabilidade do CodeQL

- **Data do registro:** 2026-10-03.
- **Status:** implementada nesta revisão da PR; sem validação em produção.
- **Contexto:** CodeQL identificou fluxo de texto do formulário até `src` de avatar (alerta #3, `js/xss-through-dom`); dados históricos e estado de formulário chegam ao componente sem passar necessariamente pela validação de persistência. A PR era analisada por `codeql.yml:analyze`, mas a main tinha baseline em `deploy-production.yml:security-scan`, gerando aviso de configuração ausente.
- **Escolha:** validar URL de exibição e navegação por allowlist http(s)/caminho local, rejeitar HTML/esquemas executáveis/controles e normalizar com URL e codificar metacaracteres no contexto da URL sem alterar query/escapes existentes. Compartilhar a função entre imagem e menu Visualizar; abertura usa `noopener,noreferrer`. Rodar o job de segurança de produção também nas PRs para main, com guards explícitos impedindo testes de deploy, build/push e deploy nesse evento.
- **Justificativa:** defender o ponto de uso independentemente da origem e obter comparação CodeQL com a configuração realmente presente na base, preservando o histórico de análises.
- **Alternativas consideradas:** confiar apenas na persistência (não cobre estado local/histórico); descartar o alerta (não corrige o ponto de uso); apagar a análise da main (perde baseline); disparar o workflow de produção em PR sem guards (risco de publicação/deploy indevido).
- **Consequências:** URLs fora da allowlist passam a usar iniciais e não são abertas; URLs assinadas http(s) e caminhos locais seguem aceitos. Existe análise CodeQL adicional em PR para manter compatibilidade com a baseline existente. Versão permanece 1.10.0, pois esta correção integra a mesma entrega.
- **Condição de revisão:** consolidar workflows CodeQL preservando uma baseline comparável; reavaliar allowlist se houver necessidade explícita de outro esquema de imagem.
- **Referências:** `lib/validation/avatarUrl.ts`, `components/user/UserAvatar.tsx`, `components/profile/AvatarUpload.tsx`, `__tests__/components/user/UserAvatar.test.tsx`, `.github/workflows/deploy-production.yml`, PR #39 e alerta CodeQL #3.

## ADR-013 — Verificar o patch na imagem antes da exceção Trivy de braces

- **Data do registro:** 2026-10-04.
- **Status:** substituída em parte pelo [ADR-062](#adr-062--manter-o-patch-de-braces-sem-exceção-depois-da-retirada-do-advisory) em 2026-10-24: a regra do Trivy e os controles negativos saíram; a verificação do patch na imagem continua.
- **Contexto:** o run de produção `37170296982` apontou CVE-2026-93687 no gateway, no caminho de `braces@3.0.3` que já contém o hash do patch da ADR-011. Trivy consulta metadados publicados e não interpreta o patch; a exceção do pnpm audit não se aplica ao scan de imagens. Advisory/registro consultados nesta data continuam sem versão corrigida.
- **Escolha:** conferir dentro da imagem final o hash/código efetivamente carregado pelo proxy, parsing profundo, AST direta e globs usuais. Só depois usar um filtro YAML limitado a CVE-2026-93687 e ao caminho exato da cópia corrigida, com expiração em 2026-11-03. Compartilhar script e filtro entre PRs, staging e produção. Nas PRs, executar controles negativos com Trivy real para provar que o filtro não cobre a cópia sem patch nem outro hash. PR constrói apenas imagem local, sem publicação/deploy. Preservar a exceção picomatch já existente no gateway e manter `.trivyignore` nos demais serviços.
- **Justificativa:** reconhecer a mitigação aplicada sem ocultar cópias não corrigidas ou depender somente de uma marca no nome da pasta. Detectar a falha do scan da imagem antes do merge, não apenas no deploy.
- **Alternativas consideradas:** ignorar o CVE globalmente (oculta cópias não corrigidas); remover Trivy/usar exit-code zero (perde bloqueio de outros alertas); mudar artificialmente a versão do pacote (falseia os metadados); atualizar braces (não há correção publicada).
- **Consequências:** build de gateway acrescentado nas PRs e verificação antes do scan em deploy; o filtro exige manutenção se o patch/hash/caminho mudar e expira automaticamente. Novo CVE, outra cópia ou falta do patch continua bloqueando. A limpeza `Remove Trivy Envs file` é etapa normal da action e permanece ativa.
- **Condição de revisão:** até 2026-11-03 ou assim que sair versão upstream corrigida. Atualizar dependência, remover patch/exceções e repetir testes/scan. Qualquer mudança no hash exige rever a cópia e o filtro conjuntamente.
- **Referências:** ADR-011, `.trivyignore-gateway.yaml`, `api-gateway/scripts/verify-braces-patch.cjs`, `scripts/security/verify-trivy-braces-filter.cjs`, `.github/workflows/gateway-image-security.yml`, workflows de staging/produção, [filtros Trivy](https://trivy.dev/latest/docs/configuration/filtering/) e [advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).

## ADR-014 — Snapshots documentais com publicação e auditoria atômicas

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega; sem deploy ou validação em produção nesta tarefa.
- **Contexto:** 5.1 libera edição documental por catálogo, mas o conteúdo existente exigia aprovação para gravação direta. As versões antigas guardavam metadados sem o conteúdo proposto, portanto não era possível aprovar uma alteração preservando o vigente. O rascunho arquivado de 5.2 precisava ser conciliado com as permissões e custos já integrados.
- **Escolha:** reutilizar `DocumentVersion` com payload validado, tipo/recurso e sequência; manter rascunhos privados em `DocumentDraft`. Submissão de editor fica PENDING, submissão de aprovador pode publicar imediatamente, aprovação/rejeição exige a permissão própria. Bloquear o projeto ativo do tenant na transação e gravar publicação/status junto da auditoria. Preservar registros legados e não permitir aprovar registros sem snapshot. Excluir ata cancela propostas; versões aprovadas não são excluídas.
- **Justificativa:** separar a proposta do conteúdo em uso, manter a autoria real e evitar dupla revisão, publicação sem log ou contorno por recurso de outro projeto. Atualizar também Project/EapDocument/Ata na aprovação mantém os leitores existentes coerentes. A lista de Partes Interessadas e as macrofases documentais são snapshots do documento, sem concessão implícita para modificar pessoas ou custos.
- **Alternativas consideradas nesta implementação:** continuar sobrescrevendo o vigente antes da aprovação (perde isolamento da proposta); uma tabela separada por tipo (duplica revisão/auditoria); usar apenas metadados no histórico (não preserva o conteúdo proposto); excluir/recriar documentos ao revisar (perde histórico e referências).
- **Consequências:** migration de payload/tipos/rascunhos/ordenação; logs e histórico autorizados por documento, com nomes dos autores. É necessário aplicar a migration antes do app no deploy autorizado. A API genérica continua compatível nos projetos legados; o uso de snapshots aprovados ativa a proteção contra sobrescrita do Termo e requer editar por versões. O cadastro de projeto passa a orientar para Documentação. Não há migração automática de metadados antigos para conteúdo inventado, nem alteração da WBS por uma versão de Termo/EAP documental. PostgreSQL real no CI verifica transações e concorrência.
- **Condições de revisão:** extração do domínio para microsserviço, necessidade de comparar versões com diff por linha, paginação adicional do histórico (limite atual de 200 registros por consulta) ou política de retenção/eliminação de documentos.
- **Referências:** SDD 5.2/5.3; ADR-008, ADR-009 e ADR-010; `services/documentRevisionService.ts`, `lib/validation/documentRevisionSchemas.ts`, `app/api/projects/[projetoId]/revisions/route.ts`, `components/projetos/documentacao/HistoricoDocumento.tsx`, migration `20261004000000_document_revisions`, `.github/workflows/document-revisions.yml`, testes de integração PostgreSQL.


## ADR-015 — Transferência ao backlog e exclusão de sprint na mesma transação

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem operação em produção.
- **Contexto:** cards criados somente com sprintId podiam perder o vínculo ao projeto na exclusão. Transferência e soft delete separados permitiam persistência parcial; exclusões de duas sprints podiam disputar o final do mesmo backlog.
- **Escolha:** sprint-service executa leitura, validação, transferência ordenada e soft delete em transação Serializable. Cards ativos herdam o projeto da sprint quando ausente; vínculo divergente é recusado antes da escrita. P2034 repete a transação inteira no máximo duas vezes e retorna conflito se esgotado.
- **Justificativa:** preservar escopo de projeto, referências e estado anterior em qualquer falha, usando a proteção do banco também na leitura do final do backlog. A revisão de vínculos divergentes evita normalizar silenciosamente dados cuja origem é ambígua.
- **Alternativas consideradas nesta entrega:** manter updateMany sem projeto/transação (perda de acesso e persistência parcial); transferir tudo com a posição padrão (ordem ambígua); escolher automaticamente um projeto para vínculo divergente (pode contrariar origem/permissões); mutex em memória (não coordena múltiplas instâncias).
- **Consequências:** operação usa mais updates dentro de uma única transação; conflito esgotado exige retry do cliente. Não repara órfãos históricos nem modifica comentários, tempos ou cards excluídos. A atomicidade de outras mutações permanece no SDD 9.3.
- **Condições de revisão:** sprints cujo volume exceda o timeout padrão da transação; coordenação do backlog com todas as mutações no SDD 9.3; evidência do operador para recuperação de dados antigos.
- **Referências:** SDD 9.1; `sprint-service/src/sprint/sprint.service.ts`, `__tests__/integration/sprintDeletion.postgres.test.ts`, `.github/workflows/sprint-integrity.yml`.


## ADR-016 — Índice parcial de timer ativo e parada condicional idempotente

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem execução em produção.
- **Contexto:** a leitura seguida de insert permitia dois timers ativos do mesmo usuário. Repetir stop substituía o fim e a duração já encerrados. Duplicados históricos podem existir, mas não houve inspeção de produção e o banco não determina o período real de trabalho.
- **Escolha:** índice único parcial em TimeEntry por userId para registros ativos não excluídos; pré-verificação e criação sob lock na migration do app. Duplicados abortam com rollback, exigindo revisão específica do operador. Start traduz colisão do índice em 409. Stop faz compare-and-set por estado ativo, proprietário e tenant e retorna os valores persistidos nos retries.
- **Justificativa:** proteger a regra entre múltiplas instâncias e clientes, preservar períodos/histórico sem inferir dados de trabalho e evitar atualização repetida de horas já contabilizadas. O adapter PostgreSQL pode reportar nome do índice; a tradução de erro reconhece essa evidência sem mascarar outras violações.
- **Alternativas consideradas nesta entrega:** apenas consulta prévia ou mutex em memória (não garantem concorrência entre instâncias); índice único incondicional (impede histórico/manual); recalcular stop em cada retry (muda horas); encerrar duplicados automaticamente (não há evidência de qual intervalo representa trabalho real); manter transação aberta entre chamadas HTTP (não é necessária).
- **Consequências:** migration deve preceder a nova imagem do serviço no deploy autorizado. Dados duplicados exigem diagnóstico, plano e reparo autorizado antes de migrate deploy; nenhum histórico é corrigido nesta entrega. Criação convencional do índice bloqueia escritas durante a janela. Timer já ativo passa a devolver 409, aceito pelos clientes atuais; MCP mantém sua opção stop_running e idempotência existente por tarefa. A parada condicional não muda os contratos de tempo manual.
- **Condições de revisão:** modelo de múltiplos timers simultâneos, mudança de propriedade de usuário ou necessidade de criação concorrente do índice em banco de maior volume. Consolidar módulo local legado no SDD 9.7.
- **Referências:** SDD 9.2; migration `20261004010000_unique_running_timer`; `sprint-service/src/time-entry/time-entry.service.ts`; `__tests__/integration/timerIntegrity.postgres.test.ts`; `.github/workflows/sprint-integrity.yml`; `docs/operations/timer-integrity.md`.


## ADR-017 — Movimentação, histórico e ordenação num único commit transacional

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem operação em produção.
- **Contexto:** histórico antecedia update do card e a renumeração usava transações separadas. Falha parcial podia registrar movimento inexistente ou deixar posições inconsistentes; cálculos concorrentes usavam snapshots antigos.
- **Escolha:** CardService.update utiliza um único cliente transacional Serializable para ler/validar, atualizar, renumerar origem/destino, registrar histórico e ler retorno normalizado. Conflitos P2034 ou estruturados do adapter PostgreSQL refazem tudo até duas vezes; demais erros abortam sem retry. Desempates usam criação e ID; posição omitida ao mudar grupo insere ao final e posição explícita é limitada ao tamanho real.
- **Justificativa:** associar o histórico apenas a alterações confirmadas e dar à concorrência uma ordem serial verificável, preservando escopo de instituição e coerência de projeto/sprint/coluna. Releitura em retry evita repetir origem histórica de um estado que já mudou.
- **Alternativas consideradas nesta entrega:** transações só na renumeração (mantêm falha parcial); mutex em memória (não coordena instâncias); aplicar posições calculadas pelo cliente sem revalidar (estado pode ter mudado); registrar histórico fora da transação (pode não corresponder à alteração).
- **Consequências:** mais leituras/updates na transação; conflito esgotado exige retry. A ordem relativa entre pedidos simultâneos não é predefinida, mas os grupos persistidos têm ordem estável e posições contínuas. Retorno ao backlog normaliza position; cards sem coluna usam grupo próprio da sprint. Nenhum schema novo. Criação/exclusão de cards/colunas e configuração da sprint não foram unificadas nesta entrega; histórico de reordenação dentro de um grupo não é criado, mantendo o contrato anterior.
- **Condições de revisão:** volumes que excedam o timeout da transação, coordenação das demais mutações do quadro ou necessidade de histórico detalhado de reordenação/projeto sem coluna.
- **Referências:** SDD 9.3; ADR-015; `sprint-service/src/card/card.service.ts`, `__tests__/integration/cardMovement.postgres.test.ts`, `.github/workflows/sprint-integrity.yml`.


## ADR-018 — Intenção persistida e reconciliação transacional de macrofases na EAP

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem operação de produção.
- **Contexto:** delete/create de macrofases eram separados; a action atualizava projeto, lote via HTTP e EAP em etapas independentes. Falhas podiam esvaziar o lote ou ocultar intenção salva atrás da árvore antiga.
- **Escolha:** project-service valida o lote e grava projeto/substituição/revisão desejada numa transação Serializable. O app aplica o último lote e confirma a revisão no mesmo commit de nós/códigos/versão/auditoria. Revisões diferentes persistem uma pendência recuperável; o formulário oferece retry com autorização e exibe o lote pendente. Conflitos Prisma/adapter têm duas novas tentativas, sem mascarar outros erros.
- **Justificativa:** impedir perda entre exclusão e inserção, sobreviver à interrupção entre processos e evitar marcar como aplicada uma sincronização incompleta. Replay equivalente mantém o lote; retry aplicado não reexecuta EAP. Edição de EAP posterior à confirmação não é sobrescrita por retry antigo.
- **Alternativas consideradas nesta entrega:** transação atravessando HTTP (acopla processos e mantém recursos abertos); só capturar erro em memória (perde pendência em crash); apagar subárvores ausentes (perde atividades); worker automático com fila/outbox por evento (maior custo operacional para um fluxo com retry explícito suficiente); aplicar o payload do retry (pode reintroduzir lote antigo).
- **Consequências:** migration aditiva antes das imagens. WbsNode permanece canônico para árvore/custos; ProjectMacroFase guarda intenção do formulário e fallback legado. Pendência tem prioridade na leitura do formulário até aplicação. Sincronização por nome preserva fases ausentes/atividades e recusa nomes ambíguos; não promete remoção ou renomeação destrutiva. Lotes limitados a 500 e árvore a 5000 nós. Diagnóstico genérico é auxiliar; diferença de revisões é o estado persistente. Recuperação exige ação do usuário, sem worker automático.
- **Condições de revisão:** necessidade de recuperação automática, mudanças do compartilhamento do PostgreSQL, requisitos de IDs estáveis de macrofase para renomeação, volumes/timeouts ou edição simultânea de EAP durante pendências.
- **Referências:** SDD 9.4; `project-service/src/project/project.service.ts`; migration `20261004020000_macro_fases_reconciliation`; `services/macroFaseSyncService.ts`; `services/wbsService.ts`; `app/actions/projetos.ts`; `components/projetos/ProjetoFormPage.tsx`; `.github/workflows/macro-phases-integrity.yml`; `__tests__/integration/macroFases.postgres.test.ts`.


## ADR-019 — Agregados de dashboard no sprint-service com contrato validado

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem operação em produção.
- **Contexto:** cliente/action chamavam rotas inexistentes de dashboard e casts escondiam a ausência de contrato. Metrics existente retorna registros individuais, não KPIs agregados.
- **Escolha:** preservar URLs dos consumidores, rotear `/dashboard` no gateway e implementar dois agregados no sprint-service; schemas Zod puros canônicos compartilhados com Next. Ler em snapshot RepeatableRead e autorizar interseção de leitura de projeto/quadro/custos. Teste HTTP usa factory do gateway e controller/guard/resolvedor/banco reais.
- **Justificativa:** restaurar telas com contrato explícito, impedir ampliar escopo em consulta agregada e evitar usar API de registros como agregado. Retornar zeros apenas para vazio legítimo, mantendo falhas visíveis.
- **Alternativas consideradas nesta entrega:** BFF voltar a consultar banco local (contorna caminho canônico do gateway e duplica domínio); adaptar lista de DashboardMetric no cliente (não contém cards/feedbacks/tempos completos); múltiplas chamadas por sprint (aumenta custo e mistura snapshots); retornar todos os projetos quando o header está ausente (amplia acesso).
- **Consequências:** espelhamento de campos/tabela já existentes no schema Prisma mínimo do serviço, sem migration. Dashboard exige leitura de custos além do quadro; global omite projetos sem ambas. Custo continua baseado na taxa atual de User e tempo persistido; não usa taxa histórica/override de projeto. Convenção de conclusão por título permanece. Dashboard administrativo e serviços locais legados não são consolidados nesta entrega.
- **Condições de revisão:** aumento do volume que exija agregação SQL/paginação, status explícito de conclusão, taxa histórica de custo ou separação das telas financeiras e operacionais.
- **Referências:** SDD 9.5; `sprint-service/src/dashboard/`; `api-gateway/src/app.ts`; `services/apiAuthorization.ts`; `lib/api-client.ts`; `app/actions/dashboard.ts`; `__tests__/integration/dashboardRoutes.postgres.test.ts`; `.github/workflows/dashboard-contracts.yml`.

## ADR-020 — Paginação de tarefas na origem e resumo opcional de tempos no quadro

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem operação em produção.
- **Contexto:** MCP carregava backlog e cada sprint antes de filtrar/paginar; o quadro transferia todo o histórico de tempo mesmo quando o consumidor não o utilizava.
- **Escolha:** endpoint aditivo `GET /cards/page` no sprint-service, filtros SQL, keyset por criação/ID e limite superior da primeira página. Cursor opaco versionado vinculado ao tenant/filtros; autorização do gateway revalidada a cada página. Resumo de tempo no quadro solicitado explicitamente, mantendo o contrato anterior por padrão. MCP pede o resumo e serializa o total agregado; anexos são carregados somente depois da página.
- **Justificativa:** reduzir chamadas/materialização sem perder cards vinculados ao projeto pela sprint; manter ordenação independente de posição/nome e não depender da existência do card marcador. Evitar quebra de consumidores de histórico completo.
- **Alternativas consideradas nesta entrega:** offset após varredura (mantém custo e deslocamento sob inserções); offset SQL (deslocamento sob remoções); cursor em updatedAt/posição (muda em edições/movimentos); snapshot persistido de IDs (custo operacional/persistência adicional); remoção incondicional do histórico do quadro (quebra contrato); remover total exato (quebra o retorno MCP existente).
- **Consequências:** versão MINOR 1.13.0 por endpoint novo compatível; migration de índices parciais aplicada pelo caminho raiz existente. `count` exato permanece proporcional aos registros elegíveis. Requisições não compartilham snapshot: exclusão/entrada-saída dos filtros/permissão podem alterar o conjunto; cards criados com chave maior que o limite inicial ficam para nova listagem. IDs já retornados não se repetem se a chave de criação não for alterada por operação externa. Cursor não é credencial: conteúdo é validado, mas não assinado, e todas as consultas continuam limitadas ao escopo autorizado. Cursores antigos de offset de operum_list_tasks são recusados; iniciar nova listagem sem cursor. Outros cursores MCP mantêm o contrato anterior.
- **Condições de revisão:** grande custo do count, necessidade de snapshot entre páginas, ordenação por posição, operações externas que alterem createdAt ou importem dados retroativos, payload de muitas relações num único card.
- **Referências:** SDD 9.6; `sprint-service/src/card/task-page.ts`; `card.service.ts`; `mcp-server/src/tools/tasks.ts`; `sprint-service/src/sprint/sprint.service.ts`; `lib/api-client.ts`; migration `20261004030000_task_page_indexes`; `__tests__/integration/taskPagination.postgres.test.ts`; `__tests__/integration/dashboardRoutes.postgres.test.ts`; `.github/workflows/task-pagination.yml`; `docs/operations/task-pagination.md`.

## ADR-021 — Retirar duplicatas mortas e verificar fronteiras por consumidores

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega, aguardando revisão; sem operação de produção.
- **Contexto:** clientes HTTP diretos de projetos/sprints sem consumidor e duas implementações locais de departamentos coexistiam com os serviços Nest; os testes de departamentos cobriam apenas uma duplicata inativa.
- **Escolha:** inventário AST e busca de entrypoints/scripts/dynamic imports; retirar os cinco módulos sem consumidor de runtime e o teste ligado ao módulo morto. Validar CRUD/escopo no DepartmentService ativo. Guard de imports/presença e URLs diretas no app, mapa explícito de ownership e exceções locais.
- **Justificativa:** evitar continuar testando regras que não executam; reduzir caminhos concorrentes de manutenção sem migrar domínios usados ou mudar comportamento do produto.
- **Alternativas consideradas nesta entrega:** manter testes das duplicatas (dá cobertura ao caminho errado); trocar imports em lote por APIs Nest (altera regras/contratos locais sem análise); reorganizar todas as pastas (aumenta escopo); proibir todo Prisma no app (interrompe domínios ainda locais).
- **Consequências:** sem incremento SemVer, pois módulos retirados não possuem runtime e não há mudança de dependências/contratos. Serviços locais com consumidor continuam documentados; guard não é análise de fluxo completa e não prova equivalência de outros módulos sem consumidor. Helpers/regras legadas de departamentos não são incorporados ao serviço Nest nesta entrega.
- **Condições de revisão:** migração de leitores locais de projetos/sprints/métricas, acesso direto novo, imports dinâmicos montados ou mudança de proprietário do domínio.
- **Referências:** SDD 9.7; docs/domain-boundaries.md; scripts/check-domain-boundaries.mjs; project-service/src/department/department.service.spec.ts; .github/workflows/domain-boundaries.yml.

## ADR-022 — Confirmar alterações e centralizar recuperação/foco na UI

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega; aguardando revisão da PR.
- **Contexto:** SDD 10.1–10.8 identificou estado otimista sem tratamento de `{error}`,
  formulário fechado antes da persistência, timers divergentes, autosave sem flush
  confirmado e overlays que competiam pelo foco. Reprodução em 360/390/768 px
  confirmou lateral de 224 px mesmo no celular.
- **Escolha:** aplicar mutações de quadro após confirmação, com retry por recurso;
  contrato assíncrono explícito no formulário e sessão de criação parcial;
  store de timer compartilhado por card; autosave serializado com flush booleano;
  cópia privada em sessionStorage vinculada à identidade/projeto; uma pilha de
  overlays para foco, inert e lock de scroll; menu sobreposto abaixo de 768 px.
- **Justificativa:** evita rollback de snapshots que apagaria operações válidas;
  preserva dados e comunica incerteza sem anunciar sucesso falso. Reutiliza APIs
  existentes e permite testar falhas sem mudar permissões ou serviços. Identidade
  é confirmada antes de ler a cópia local; recuperação explícita evita substituir
  silenciosamente o rascunho servidor.
- **Alternativas consideradas nesta entrega:** snapshot global com rollback
  (conflita com alterações simultâneas); duplicar lógica de timer/foco por componente
  (mantém divergência); gravar cópias locais sem autor ou em localStorage permanente
  (risco de exposição/retenção); sincronização por push (exige contrato/infra novos).
- **Consequências:** versão PATCH 1.13.1 sobre 1.13.0. UI aguarda persistência para
  alterar o quadro; criação parcial mantém o card real e o formulário aberto.
  Timer compartilhado vale dentro da mesma árvore/aba; atualização entre abas
  depende de nova leitura. Cópia local é best-effort, expira em 24 horas e não
  assegura recuperação após fechamento definitivo da aba. Menus/diálogos usam
  inert nativo; regiões A4/Kanban continuam explicitamente bidimensionais.
- **Condições de revisão:** sincronização entre abas, idempotência de anexos após
  resposta perdida, navegação interna que não use links, novos tipos de overlay ou
  política de retenção de dados locais.
- **Referências:** hooks/useCardTimer.ts; hooks/useAutosave.ts;
  hooks/useRecoverableDraft.ts; hooks/useOverlay.ts; components/sprint/SprintBoard.tsx;
  components/card/CardModal.tsx; docs/validation/sdd-10/README.md; SDD 10.1–10.8;
  .github/workflows/ui-reliability.yml.


## ADR-023 — Sessões verificadas pela autoridade de autenticação

- **Data do registro:** 2026-10-04.
- **Status:** decisão desta implementação da fase 11.1, registrada antes do código; aguardando revisão.
- **Contexto:** existência de JTI no Redis não verifica desativação ou tokenVersion; indisponibilidade permitia acesso em produção.
- **Escolha:** gateway consulta auth-service sem cache de validade JWT em produção. Auth verifica assinatura, JTI, sessão e usuário persistido; falhas de dependência retornam 503, credenciais revogadas 401. Escrita/remoção de sessão deve ser confirmada. Desenvolvimento mantém tolerância explícita apenas para Redis ausente, sem dispensar a verificação do usuário no auth-service.
- **Justificativa:** uma autoridade aplica revogação consistente sem replicar consultas de identidade no gateway. Não existe fallback de produção que aceite uma credencial sem prova atual.
- **Alternativas consideradas:** cache de validade (janela de revogação); aceitar assinatura durante queda (não comprova logout); gateway consultar banco diretamente (duplica responsabilidade).
- **Consequências:** uma consulta adicional ao auth-service por requisição JWT em produção; indisponibilidade impede login, logout confirmado e acesso protegido. Logout malsucedido deve ser repetido após recuperação; não é anunciado como sucesso. Redis usa prazo limitado e reconexão.
- **Condições de revisão:** volume que exija protocolo de invalidação distribuída, disponibilidade regional ou mudança de persistência de sessões.
- **Referências:** SDD 11.1; auth-service/src/auth/auth.service.ts; auth-service/src/redis/redis.service.ts; api-gateway/src/middleware/auth.ts.

## ADR-024 — Redis separado para sessão, fila e cache

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega; aguardando revisão e operação de migração.
- **Contexto:** allkeys-lru compartilhado podia eliminar sessão ou job por pressão de cache.
- **Escolha:** três instâncias sem portas públicas, volumes próprios para sessão/fila, AOF e noeviction; cache independente e descartável.
- **Justificativa:** políticas de memória distintas não podem ser obtidas com bancos lógicos na mesma instância.
- **Alternativas consideradas:** prefixos/DB lógico (eviction continua global); Redis único noeviction (cache disputa capacidade com jobs).
- **Consequências:** memória adicional; esgotamento durável é erro de escrita. Preservar host/volume original da fila e mover sessões para nova instância; usuários devem autenticar novamente na transição. A rotina operacional deve dimensionar capacidade e alertar memória. Cache PAT mantém janela máxima de 60 segundos quando invalidação falha.
- **Condições de revisão:** volume de filas/sessões, HA ou requisitos de persistência sem perda de um segundo.
- **Referências:** SDD 11.2; docker-compose*.yml; lib/notificationPublisher.ts; notification-service/src/app.module.ts.

## ADR-025 — Releases por digest, gates por serviço e rollback condicionado

- **Data do registro:** 2026-10-04.
- **Status:** implementada nesta entrega; aguardando validação/revisão.
- **Contexto:** tags prod mutáveis podiam misturar builds concorrentes; SHA recebido pelo script não selecionava as imagens.
- **Escolha:** publicar SHA, validar todos os pacotes/imagens e gerar manifesto de digests; migração e app usam a mesma imagem. Registrar configuração anterior e restaurar somente com compatibilidade de schema declarada, false por padrão. Checks de operação e serviços precedem build de produção.
- **Justificativa:** referência imutável conserva o conjunto aprovado e possibilita recuperar release sem retag manual; dados não são revertidos automaticamente.
- **Alternativas consideradas:** serializar apenas deploy (build continua movendo tags); usar SHA com tags mutáveis (registry permite substituição); migration down automática (pode destruir dados).
- **Consequências:** produção precisa de release.env e Python 3/flock; primeira implantação não tem rollback registrado. Operador define compatibilidade da release após análise de migrations; false bloqueia rollback. Simulação com Docker fixture não prova tempo de rollout na VPS; imagem smoke/restore são ensaiados isoladamente no CI. Não há merge/deploy nesta entrega.
- **Condições de revisão:** separação dos bancos, migrations incompatíveis, múltiplas VPS ou registry que suporte políticas de imutabilidade.
- **Referências:** SDD 11.3–11.6; scripts/deploy; scripts/backup; .github/workflows/services-validation.yml; .github/workflows/operations-validation.yml.

## ADR-026 — Prontidão limitada e telemetria operacional privada

- **Data do registro:** 2026-10-04.
- **Status:** implementada; requisito de webhook no deploy parcialmente substituído por ADR-032.
- **Contexto:** health constante não impedia deployment sem dependências; endpoints de métricas e provisioning/collector estavam ausentes.
- **Escolha:** liveness independente e readiness com probes leves limitados; métricas com segredo interno, request ID sem dados sensíveis, Grafana provisionado, Alloy por proxy Docker GET de logs/listagem, regras e webhook operacional configurável.
- **Justificativa:** distinguir falha de processo de indisponibilidade externa; implantar configuração reproduzível com limites de exposição e cardinalidade.
- **Alternativas consideradas:** reiniciar por falha de DB (cascata); socket do Docker diretamente no collector (capacidade administrativa); URLs/identidades em métricas (segredos e cardinalidade); configuração manual exclusiva (não reproduzível).
- **Consequências:** dependência operacional adicional no proxy/collector/exporters; proxy é confiável e tem acesso ao socket. App mede chamadas BFF. Webhook real precisa de configuração e inventário, sem enviar alertas reais nesta PR. Estado real do Grafana não foi consultado.
- **Condições de revisão:** OpenTelemetry distribuído, maior volume de logs, autenticação distinta para scrape ou novo serviço/dependência.
- **Referências:** SDD 11.7–11.8; observability/; src/health de cada serviço; lib/operationalTelemetry.ts; docs/architecture.md.


## ADR-027 — Visualizações derivadas da EAP sem nova fonte de dados
- **Data:** 2026-10-04
- **Status:** Aceita na implementação; revisão pela PR da fase 6.
- **Contexto:** A EAP já guarda hierarquia, esforço e prazo; a planilha calcula custos por elaborador. O SDD 6.3–6.4 pede cartões detalhados e Gantt somente leitura.
- **Escolha:** Reutilizar a árvore em memória e as funções financeiras, limitar taxas à permissão `planilha:ver`, e interpretar o prazo como fim do período estimado em dias corridos. Ausência de taxa produz custo incompleto; ausência de data produz linha sem barra.
- **Justificativa:** Evita divergência com a planilha, perda de edições na alternância e datas inventadas.
- **Alternativas consideradas:** Uma segunda árvore persistida; taxa global do projeto; adicionar datas de início/fim e edição de barras agora. Essas opções duplicam dados ou ampliam o escopo além do Gantt somente leitura.
- **Consequências:** Não há migrations. Datas estimadas não representam um calendário de dias úteis nem dependências; revisão necessária quando houver edição de barras/calendário. Exportações clássicas continuam existentes.
- **Referências:** `lib/wbsLayout.ts`, `lib/wbsRollup.ts`, `lib/wbsGantt.ts`, `components/wbs/WbsGantt.tsx`, SDD fase 6.


## ADR-028 — Modelos documentais e histórico imutável do Termo

- **Data:** 2026-10-05
- **Status:** implementada; revisão pendente.
- **Contexto:** SDD 7.1–7.4 exige os modelos do Prof. Fábio e separação do formulário com histórico por campo. Dados atuais do projeto/equipe não podem alterar documentos anteriores.
- **Escolha:** guardar contexto de apresentação no payload e diferenças na transação da submissão; gerar Word do Termo/Stakeholders no navegador e manter exportação autenticada de Ata no servidor.
- **Justificativa:** snapshots reconstituem conteúdo da versão; uso do navegador para imagens evita transformar URLs do documento em acesso de rede do servidor. Modelos variam orientação e tabelas, mas compartilham helpers DOCX.
- **Alternativas consideradas nesta entrega:** prévia sempre junto ao formulário (não atende separação); reconstituir histórico com dados atuais (altera passado); buscar imagens arbitrárias no servidor (amplia superfície de SSRF).
- **Consequências:** versões legadas mostram contexto/diff ausentes; uso de imagens externas depende de CORS; limite de 5 MB e falha explícita por imagem. PDF depende da impressão do navegador. Assinatura visual não constitui assinatura digital.
- **Condições de revisão:** novos modelos ou necessidade de assinatura digital com verificação; requisito de exportação assíncrona no servidor exigiria armazenamento confiável de imagens.
- **Referências:** `services/documentRevisionService.ts`, `lib/charterChanges.ts`, `lib/exports/`, `components/projetos/documentacao/ProjectCharter.tsx`, `docs/validation/sdd-7/README.md` e SDD fase 7.

## ADR-029 — Upload local com grant cifrado de uso único

- **Data:** 2026-10-05
- **Status:** implementada; integrada à main em 2026-10-15 (1.21.0). A PR #57 foi mesclada na branch da PR #56 depois de a #56 já estar na main, e o registro ficou fora da main até essa data. Revisão pendente.
- **Contexto:** SDD 8.3 exige arquivos locais/grandes sem base64 na conversa, mantendo autorização do PAT pelo gateway.
- **Escolha:** AES-256-GCM, nonce reservado em memória por dez minutos, validação multipart em temporário privado e envio por stream; consumo por tentativa.
- **Justificativa:** não expõe PAT em claro; revalida permissões atuais; evita upload upstream de multipart inválido e buffers de 50 MB na memória.
- **Alternativas consideradas:** base64 (limite/custo na conversa); passthrough imediato (poderia persistir primeira parte antes de rejeitar uma segunda); buffers completos (picos de memória); Redis para nonce (adiado enquanto há uma réplica).
- **Consequências:** link é credencial temporária; erro requer novo link; reinício invalida pendentes. Dois uploads simultâneos limitam disco a cerca de 100 MB; queda abrupta pode deixar temporários até recriar container. Rate limit por peer usa express-rate-limit, middleware reconhecido pelo CodeQL, com proteção IPv6 e headers padrão; é conservador atrás do proxy. O limitador customizado inicial foi substituído após o scanner apontar falta de middleware reconhecido, sem ignorar a regra. O router fallback de api.operum.adm.br cobre também /uploads/: o domínio dedicado não resolveu em verificação DNS em 05/10/2026, enquanto api.operum.adm.br resolveu; nenhuma alteração de DNS/produção foi realizada. Importação para existente preserva cadastro e não é atômica entre serviços.
- **Condições de revisão:** múltiplas réplicas exigem reserva Redis atômica; rate limit por IP real exige proxy explicitamente confiável; importações concorrentes podem exigir lock por projeto.
- **Referências:** `mcp-server/src/uploadLink.ts`, `uploadRoute.ts`, `migration/importer.ts`, `mcp-server/README.md`, SDD 8.1/8.3.

## ADR-047 — Organizar define o formato da EAP inteira, com formato próprio por fase

- **Data:** 2026-10-16
- **Status:** implementada; regra de folhas no modo Padrão substituída pela ADR-048. Substitui a ADR-043 na regra de layout por nó e nos layouts "Horizontal (topo)" e "Horizontal (base)". Os ícones e o select da ADR-043 continuam.
- **Contexto:** o documento "08 - Ajustes e melhorias sistema Operum 16-10-26" mostra como cada opção do Organizar deve desenhar a EAP. Os modelos são:
  - Padrão: Churrasco;
  - Esquerda: Projeto Café e Citrolente, com 4 níveis;
  - Direita: suporte para vara de pesca;
  - Horizontal: Pintar uma sala.

  O documento também pede para remover "Horizontal (topo)" e "Horizontal (base)" e permitir que cada fase tenha formato próprio, Esquerda ou Direita. Na ADR-043, o layout valia só para os filhos do item selecionado. Assim, nenhum modelo saía com um clique só: na Direita, por exemplo, as fases ficavam empilhadas em vez de lado a lado.
- **Escolha:** o layout da raiz passa a ser o formato da EAP inteira: `LADO_A_LADO` (Padrão), `ESQUERDA`, `DIREITA` ou `HORIZONTAL`. Numa fase (1º nível), `ESQUERDA` ou `DIREITA` vira formato próprio dela e de tudo abaixo; qualquer outro valor faz a fase seguir a EAP. O layout guardado abaixo das fases não é usado. O motor (`lib/wbsLayout.ts`, função `planejar`) decide o arranjo dos filhos de cada nó pelo formato e pela profundidade:
  - Padrão: filhos lado a lado; se todos os filhos visíveis forem folhas, eles empilham com a linha perto da borda esquerda do pai.
  - Esquerda e Direita: fases lado a lado; abaixo delas, filhos empilhados à esquerda ou à direita da linha que desce do centro do pai.
  - Horizontal: a raiz fica em pé à esquerda, com texto na vertical, só na visão gráfica, e cada nível ocupa uma coluna.

  O painel de propriedades mostra "Formato da EAP" ou "Formato da fase". A migration `20261016010000_wbs_remover_horizontal_topo_base` recria o enum e converte topo e base em `HORIZONTAL`.

  **Correção em 1.31.1:** a 1.31.0 tinha um select "Fase" separado e mudava só a raiz. Como o padrão antigo `ABAIXO` virou `DIREITA` em todos os nós, toda fase antiga tinha formato próprio Direita, e só o Horizontal mudava o desenho. Agora o Organizar:
  - sem fase selecionada, muda a EAP inteira (`SET_EAP_FORMAT`): a raiz recebe o formato e todos os outros nós voltam a `LADO_A_LADO`;
  - com fases selecionadas, vira "Organizar fase" e muda só elas.

  A migration `20261016020000_wbs_fases_seguem_eap` põe `LADO_A_LADO` em todos os nós abaixo da raiz.
- **Justificativa:** o documento descreve formatos de árvore inteira, não de um nó. Guardar o formato na raiz evita gravar o layout em todos os nós e faz itens novos seguirem o formato sem nenhuma ação. Reaproveitar o valor da fase como formato próprio atende o pedido sem nova coluna no banco.
- **Alternativas consideradas:**
  - aplicar o layout escolhido a toda a subárvore: itens criados depois ficariam com o padrão e quebrariam o desenho;
  - uma coluna nova de formato no projeto ou na EAP: exigiria migration de dados e mais um contrato no `.wbs`, sem ganho sobre a raiz;
  - manter o layout por nó em qualquer nível: o documento só pede variação por fase.
- **Consequências:**
  - EAPs cuja raiz estava em Direita ou Esquerda passam a mostrar as fases lado a lado.
  - Fases que estavam em Direita ou Esquerda voltam a seguir a EAP (migration da 1.31.1), inclusive as ajustadas entre a 1.31.0 e a 1.31.1.
  - Layouts gravados em níveis mais fundos deixam de ter efeito, mas continuam no banco.
  - `.wbs` antigos com topo ou base viram Horizontal na importação.
  - Na visão com detalhes, a raiz do Horizontal fica deitada, porque o texto dos cartões não caberia em pé.
- **Condições de revisão:** pedido de formato próprio em níveis abaixo das fases, de outros formatos por fase (ex.: Horizontal) ou de cores por nível, como nos modelos.
- **Referências:** `lib/wbsLayout.ts`, `components/wbs/WbsMenubar.tsx`, `components/wbs/WbsPropertiesPanel.tsx`, `components/wbs/OrganizarIcons.tsx`, `components/wbs/WbsNode.tsx`, `lib/wbsExportSvg.ts`, `lib/validation/wbsSchemas.ts`, migrations `20261016010000_wbs_remover_horizontal_topo_base` e `20261016020000_wbs_fases_seguem_eap`, `lib/wbsReducer.ts` (`SET_EAP_FORMAT`).

## ADR-046 — Lançamentos de tempo editáveis, validados e com limite de 12 h no timer

- **Data:** 2026-10-16
- **Status:** implementada.
- **Contexto:** ao corrigir os tempos do projeto Operum em 16/10, apareceram três falhas: um timer esquecido contou 312h45 (30/09 a 13/10); a tela oferecia editar lançamento, mas a rota `PATCH /time-entries/:id` não existia (404 em produção); e o lançamento manual aceitava sobreposição com outro do mesmo usuário e qualquer duração.
- **Escolha:** rota de edição no sprint-service; validação única para manual e edição (intervalo válido, não no futuro, até 12 h, sem sobreposição do mesmo usuário); timer limitado a 12 h, encerrado no limite ao parar ou ao ser lido, marcado com `[Revisar]` e com aviso ao dono pelo notification-service.
- **Justificativa:** fechar o timer vencido nas leituras evita depender de um agendador, que o sprint-service não tem, e garante que nenhum total passe do limite. Recusar sobreposição mantém a soma de horas fiel (uma pessoa não trabalha em dois cards ao mesmo tempo). 12 h cobre um dia longo de trabalho sem permitir que um esquecimento vire dias.
- **Alternativas consideradas:** job periódico para encerrar timers (precisaria de agendador e fila no sprint-service); encerrar no momento da última atividade do usuário (não há sinal de atividade confiável); permitir sobreposição com aviso (deixaria somas erradas).
- **Consequências:** lançamentos manuais acima de 12 h precisam ser divididos. O aviso ao dono depende de `NOTIFICATION_SERVICE_URL` e é best-effort. A edição muda o fim do lançamento (o início é mantido quando só a duração muda). O teto de 168 h do MCP passa a ser, na prática, 12 h, porque a API recusa acima disso.
- **Condições de revisão:** pedido de limite configurável por projeto ou de turnos maiores que 12 h.
- **Referências:** `sprint-service/src/time-entry/regras-tempo.ts`, `time-entry.service.ts`, `time-entry.controller.ts`, `aviso-timer.ts`, `lib/avisoTimer.ts`, `components/card/CardTimer.tsx`, `components/card/TimeEntryList.tsx`.

## ADR-045 — Card precisa de responsável a partir de "Em andamento"

- **Data:** 2026-10-15
- **Status:** implementada.
- **Contexto:** havia cards concluídos sem responsável. O usuário definiu em 15/10: até "A Fazer" o card pode ficar sem responsável; a partir de "Em andamento" precisa ter; o gerente do projeto deve saber quais cards estão sem responsável e conseguir definir alguém; ao iniciar o timer num card sem responsável, quem iniciou vira o responsável.
- **Escolha:** a regra fica no sprint-service (mover para a coluna e remover o último responsável), para valer em todos os clientes (tela, MCP, API). Ela é espelhada no app para a planilha, que grava responsáveis direto (ADR-044). O timer torna responsável quem o iniciou, na tela e no MCP. O quadro mostra um aviso com atribuição rápida para quem tem `quadro:cards`.
- **Justificativa:** no serviço, a regra não depende de cada cliente lembrar dela; o `operum_move_task` do MCP também passa a respeitá-la. Bloquear só o movimento (e não a edição) não trava cards antigos que já estão nessas colunas sem responsável; esses cards aparecem para o gerente resolver.
- **Alternativas consideradas:** regra só nas actions do app (o MCP e a API passariam por fora); recusar o timer em card sem responsável (o usuário preferiu atribuir automaticamente); bloquear a criação direto na coluna (quebraria o fluxo da tela, que cria e depois adiciona os responsáveis); notificação periódica aos gerentes (o aviso no quadro aparece sempre que há pendência, sem gerar volume).
- **Consequências:** arrastar um card sem responsável para "Em andamento" ou depois mostra o erro e o card volta. O `operum_start_timer` pode adicionar o dono do token como responsável. A regra existe em dois arquivos com teste de paridade. A notificação do membro inativo (ADR-041) continua sendo o aviso ativo ao gerente; os demais casos aparecem no quadro.
- **Condições de revisão:** pedido de notificação periódica, de bloquear também a criação ou de outra coluna de corte.
- **Referências:** `sprint-service/src/card/responsavel-obrigatorio.ts`, `sprint-service/src/card/card.service.ts`, `lib/responsavelObrigatorio.ts`, `app/actions/time.ts`, `mcp-server/src/tools/time.ts`, `components/sprint/CardsSemResponsavel.tsx`, `services/wbsService.ts`.

## ADR-044 — Elaborado por da planilha são os responsáveis do card

- **Data:** 2026-10-15
- **Status:** implementada.
- **Contexto:** o card "Elaborado por e responsáveis tem que estar conectados" apontou que uma tarefa podia ter responsável no card e nenhum Elaborado por na planilha, e que a planilha aceitava só uma pessoa. O usuário definiu em 15/10: os dois são o mesmo dado, com várias pessoas, sincronizado nos dois sentidos; na primeira vez, juntar o que existe dos dois lados; com várias pessoas, o custo da tarefa é a soma (todos trabalham o tempo inteiro).
- **Escolha:** os responsáveis do card (`CardResponsible`) são a fonte; o nó da EAP espelha a lista em `elaboradoPorUserIds`, mantendo `elaboradoPorUserId` e `elaboradoPor` preenchidos. A planilha grava no card na mesma transação; o modal do card espelha no nó na hora; a sincronização EAP ↔ sprint junta os dois lados uma vez por nó (`elaboradoSincronizado`) e depois só espelha o card. Custo = tempo × soma dos valores por minuto; dias pela menor jornada.
- **Justificativa:** uma fonte única evita que os dois lados divirjam; o card já tem notificação, filtros e regras (membro inativo, ADR-041), então a planilha passa a herdar isso. A marca de "já sincronizado" impede que alguém removido do card volte pelo valor antigo do nó.
- **Alternativas consideradas:** planilha como fonte (o card perderia responsáveis definidos no quadro); sincronizar sempre por união (ninguém sairia do card); custo pela média ou dividindo o tempo (o usuário escolheu a soma); dias pela maior jornada (subestimaria a duração).
- **Consequências:** na primeira sincronização de cada projeto após o deploy, quem estava no Elaborado por entra como responsável do card, **sem notificação** (carga em lote). O quadro de elaboradores pode somar mais de 100%. A escrita pela planilha toca `CardResponsible` direto pelo Prisma, como a sincronização EAP ↔ sprint já faz com `Card`, e não pelo sprint-service. Mudanças de responsáveis feitas pelo MCP/API só aparecem na planilha na próxima sincronização.
- **Condições de revisão:** pedido de custo por fração de tempo de cada pessoa, ou de notificar quem entrou pela carga inicial.
- **Referências:** `lib/elaboradores.ts`, `services/wbsService.ts` (`updateNodeProperties`, `refletirResponsaveisNoNo`, passo 5b de `sincronizarEapComSprint`), `lib/planilhaCustos.ts`, `lib/wbsRollup.ts`, `lib/permissoesCustos.ts`, `components/custos/ElaboradoresSelect.tsx`, `app/actions/cardResponsible.ts`.

## ADR-043 — Seis layouts do menu Organizar da EAP, sem "Abaixo"

- **Data:** 2026-10-15
- **Status:** substituída em parte pela [ADR-047](#adr-047--organizar-define-o-formato-da-eap-inteira-com-formato-próprio-por-fase) (formato da EAP inteira e remoção de topo e base). Antes, tinha substituído os layouts `ABAIXO` e `ABAIXO_L` da fase 6 (SDD 6.2; não havia ADR própria).
- **Contexto:** o card "Em EAP, adicionar o jeito de visualizar que está no vídeo" voltou com 6 ícones SVG desenhados pelo usuário, com o pedido de seguir exatamente esses desenhos, apresentá-los como um select (como no vídeo de referência) e remover o "Abaixo".
- **Escolha:** o enum `WbsLayoutOrientation` passa a ter `LADO_A_LADO`, `DIREITA`, `ESQUERDA`, `HORIZONTAL`, `HORIZONTAL_TOPO` e `HORIZONTAL_BASE`. A migration recria o tipo, porque o PostgreSQL não remove valores de enum, e converte os valores antigos para `DIREITA`. A validação normaliza `.wbs` antigos e o motor desenha valores desconhecidos como Direita. O motor (`lib/wbsLayout.ts`) passa a guardar `rootY` por subárvore. Organizar e Visualização usam um select de ícones (`ToolbarSelect`).
- **Justificativa:** um conjunto fechado com o desenho do usuário evita opções parecidas entre si. "Abaixo com L" era o mesmo arranjo da Direita, com outro recuo. Recriar o enum mantém o schema igual ao banco, sem valores mortos.
- **Alternativas consideradas:** manter `ABAIXO`/`ABAIXO_L` no banco e só escondê-los na tela (sobrariam valores que a interface não sabe editar); converter `ABAIXO` para `LADO_A_LADO` (mudaria mais a aparência de árvores existentes do que `DIREITA`).
- **Consequências:** nós que estavam em Abaixo ou Abaixo com L aparecem em Direita depois da migration. A migration troca o tipo da coluna `WbsNode.layout` dentro de uma transação. O documento da EAP (`lib/eapLayout.ts`) segue o layout próprio do modelo do professor e não muda.
- **Condições de revisão:** pedido de novos arranjos (ex.: radial) ou de aplicar o layout à árvore inteira de uma vez.
- **Referências:** `lib/wbsLayout.ts`, `components/wbs/OrganizarIcons.tsx`, `components/wbs/ToolbarSelect.tsx`, `components/wbs/WbsMenubar.tsx`, `lib/validation/wbsSchemas.ts`, migration `20261015010000_wbs_layouts_organizar`, SDD 6.2.

## ADR-042 — SVG como anexo, só sem conteúdo ativo e sem execução

- **Data:** 2026-10-15
- **Status:** implementada; substitui a exclusão de SVG da lista de anexos (registrada só no comentário de `lib/attachmentTypes.ts`: "SVG e HTML ficam de fora de propósito: executariam script ao abrir o link"; sem ADR própria).
- **Contexto:** o usuário precisou anexar ícones `.svg` (menu Organizar da EAP) e o anexo recusava. SVG é XML que o navegador executa: script, handlers, links e recursos externos.
- **Escolha:** aceitar `image/svg+xml` com três barreiras: recusa no upload de qualquer conteúdo ativo (regra de recusa, não de limpeza), objeto gravado com `Content-Disposition: attachment` e pré-visualização da origem do app com CSP `sandbox` + `default-src 'none'` e `nosniff`.
- **Justificativa:** ícones e desenhos comuns não usam nada do que é recusado; recusar é determinístico e não depende de um sanitizador manter a lista em dia. As barreiras de entrega cobrem um eventual SVG que passe pela validação, inclusive arquivos antigos gravados por outros caminhos.
- **Alternativas consideradas:** sanitizar com DOMPurify no file-service (mais SVGs aceitos, mas nova dependência e o arquivo gravado deixa de ser o enviado); converter para PNG no upload (perde o vetor); continuar recusando (o usuário pediu).
- **Consequências:** SVG com `<a>`, `<use>`, `<image>`, animação ou links é recusado com mensagem pedindo um SVG simples ou PNG. Abrir o SVG pela URL do storage baixa o arquivo; a visualização fica no lightbox.
- **Condições de revisão:** pedido de SVG com `use`/gradientes externos ou animações, ou migração do storage para um domínio que aceite cabeçalhos de CSP por objeto.
- **Extensão (19/11/2026, 1.61.0):** a mesma escolha passou a valer para os arquivos do projeto (Fotos e Vídeos), a pedido do usuário. Como esse envio vai do navegador direto ao storage, a recusa de conteúdo ativo roda no registro (`registrarArquivo`, que lê o objeto e o apaga se recusado) com uma cópia das regras em `lib/svgSeguro.ts`; as duas listas precisam ficar iguais. Exibição pela origem do app com CSP `sandbox` em `app/api/projects/[projetoId]/arquivos/[arquivoId]/route.ts`; URL assinada de SVG sempre `attachment`. Limite de 5 MB para SVG.
- **Referências:** `file-service/src/upload/svg-safety.ts`, `file-service/src/upload/upload.service.ts`, `file-service/src/minio/minio.service.ts`, `app/api/files/[attachmentId]/image/route.ts`, `lib/attachmentTypes.ts`, `mcp-server/src/attachmentTypes.ts`, `lib/svgSeguro.ts`, `services/arquivosProjetoService.ts`.

## ADR-041 — Membro da equipe inativado perde o acesso e continua nos cards

- **Data:** 2026-10-15
- **Status:** implementada.
- **Contexto:** o card "Desativar um stakeholder" voltou do teste porque o usuário não encontrou a função: a 1.16.0 só inativava stakeholders externos, por um ícone na linha. O usuário definiu em 15/10: inativar vale também para membros da equipe; o membro inativo perde o acesso ao projeto; as tarefas que ele já fez ou em que trabalhou continuam com ele, mas pedem outro responsável para serem concluídas; o gerente do projeto recebe uma notificação de pendência.
- **Escolha:** reaproveitar `UserProject.active = false` (o mesmo campo do desvincular e da autorização) e diferenciar a inativação por `inactiveReason`/`inactivatedAt` não nulos. Rota `PATCH /projects/:id/members/:userId/situacao` no project-service. Card cujos responsáveis estão todos inativos ganha aviso e não vai para a coluna de conclusão pelas actions do quadro; os gerentes recebem a lista desses cards por notificação. Gerente do projeto e o próprio usuário não podem ser inativados por essa ação.
- **Justificativa:** usar o mesmo `active` garante a perda de acesso em todos os caminhos (gateway, páginas, listagens) sem duplicar regra; o motivo separa "saiu, mas o histórico importa" de "foi removido por engano". O bloqueio no servidor vale para a tela e não depende só do aviso visual.
- **Alternativas consideradas:** flag própria de inativo mantendo o acesso (o usuário escolheu perder o acesso); remover o membro dos cards ao inativar (perderia o histórico pedido); bloquear também no sprint-service (amplia o contrato do serviço e afetaria MCP/API; adiado).
- **Consequências:** inativos somem das listas de escolha de responsável e de "Elaborado por" (que usam `active = true`), mas continuam nos cards antigos. Movimentos para a conclusão feitos direto no sprint-service (MCP/API) não são bloqueados. Inativar um gerente exige tirar o papel antes, para ele não continuar como "Gerente do projeto" nos documentos.
- **Condições de revisão:** pedido para bloquear também via MCP/API, para inativar gerentes direto ou para reatribuir os cards automaticamente.
- **Referências:** `project-service/src/project/project.service.ts` (`setMemberSituacao`), `app/actions/projetos.ts` (`setMembroAtivoAction`), `services/membroInativo.ts`, `lib/responsavelInativo.ts`, `app/actions/sprintBoard.ts`, `components/projetos/ProjetoStakeholdersClient.tsx`, migration `20261015000000_user_project_inactive_reason`.

## ADR-040 — Funções e departamentos sem associação por projeto

- **Data:** 2026-10-14
- **Status:** implementada; substitui a associação por projeto de funções/departamentos (cadastros por projeto, `cadastros:gerenciar` para associar — ver ADR de autorização da fase 5). As funções já eram globais nos Stakeholders desde 26/09/26; os departamentos ainda eram restritos.
- **Contexto:** o usuário pediu para remover a obrigação de associar funções e departamentos a cada projeto: todos devem poder ser escolhidos.
- **Escolha:** todo o catálogo do tenant vale em qualquer projeto; telas, actions e serviço de associação foram removidos; as rotas antigas redirecionam para Stakeholders; excluir item do catálogo limpa associações antigas em vez de bloquear. As tabelas ficam (sem migration); `ProjetoDepartamento` segue espelhando o campo Departamentos do projeto.
- **Justificativa:** a associação era um passo extra sem regra de negócio que dependesse dela.
- **Alternativas consideradas:** manter a associação como destaque opcional (mantinha telas e confusão sobre por que associar).
- **Consequências:** listas de escolha mostram o catálogo inteiro do tenant; `ProjetoFuncao` fica sem uso e pode ser removida numa migration futura.
- **Referências:** `app/projetos/[projetoId]/stakeholders/page.tsx`, `components/layout/ProjectSidebar.tsx`, `app/actions/departments.ts`, `app/actions/roles.ts`, SDD 12.21.

## ADR-039 — Motivo obrigatório e histórico na exclusão de sprint

- **Data:** 2026-10-14
- **Status:** implementada.
- **Contexto:** o usuário pediu que excluir uma sprint com dados exija justificativa e que o histórico de alterações seja salvo. Com o ADR-038, excluir uma fase na EAP também exclui a sprint.
- **Escolha:** "com dados" = cards abertos ou horas registradas nos cards. Sem motivo (mín. 5 caracteres), a exclusão é recusada no servidor (quadro e EAP). Criação, alteração e exclusão de sprint vão para a auditoria existente (`AuditLog`, entity `Sprint`), com campos de → para, motivo e resumo; a página Sprints do projeto exibe esse histórico.
- **Justificativa:** reaproveita a auditoria já usada por documentos e EAP, sem migration; a regra no servidor vale também para chamadas fora da tela.
- **Alternativas consideradas:** tabela própria de histórico de sprint (migration nova, sem ganho sobre `AuditLog`); motivo em toda exclusão (atrito sem necessidade em sprints vazias).
- **Consequências:** a exclusão feita direto no sprint-service/gateway (fora das actions do app, ex.: MCP) não exige motivo nem grava este histórico. A busca por projeto usa filtro JSON em `details.projectId`.
- **Referências:** ADR-038, `services/sprintHistoricoService.ts`, `app/actions/sprints.ts`, `components/sprint/DeleteSprintButton.tsx`, `components/sprint/HistoricoSprints.tsx`, `__tests__/unit/sprintHistorico.test.ts`, SDD 12.19.

## ADR-038 — Excluir na EAP exclui o card e a sprint ligados

- **Data:** 2026-10-14
- **Status:** implementada.
- **Contexto:** o usuário relatou que excluir um item na EAP dava conflito e não excluía. Além do conflito de versão, mesmo uma exclusão gravada voltava: a sincronização EAP ↔ sprint (ADR-033/034) via o card ou a sprint ainda abertos e recriava o nó.
- **Escolha:** o autosave do editor e `deleteNode` excluem (soft delete) o card dos nós removidos; uma fase removida exclui a sprint, com os cards restantes indo para o fim do backlog (mesma regra do `remove` do sprint-service). Card/sprint ainda referenciados por outro nó salvo não são excluídos; importação de EAP não reflete exclusões. Cópias (copiar/colar, duplicar) não herdam o vínculo.
- **Justificativa:** com a sincronização nos dois sentidos, a EAP é uma visão do mesmo trabalho da sprint; excluir de um lado sem excluir do outro faz o item reaparecer.
- **Alternativas consideradas:** guardar uma lista de itens "excluídos da EAP" para a sincronização ignorar (mantém cards sem lugar na EAP); só desvincular (o card voltaria como nó novo).
- **Consequências:** excluir uma fase na EAP exclui a sprint dela; os cards excluídos ficam com `deletedAt` (recuperáveis no banco), como as exclusões feitas no quadro.
- **Referências:** ADR-033, ADR-034, `services/wbsService.ts` (`refletirExclusoesDaEap`), `lib/wbsReducer.ts`, `components/wbs/WbsContext.tsx`, `__tests__/unit/wbsExclusaoReflete.test.ts`, SDD 12.18.

## ADR-037 — Nível 2 da EAP sempre é sprint e a planilha define datas e custos

- **Data:** 2026-10-14
- **Status:** implementada; amplia o ADR-034 (antes, só sprints existentes ganhavam nó no nível 2).
- **Contexto:** o usuário tinha "1.1 Sprint 1" e "1.2 Fase 2" na EAP, mas só "Sprint 1" na aba Sprints, e definiu que cada fase da EAP é uma sprint com o nome "1.2 Fase 2". Também definiu que a data fim da sprint é a maior data prevista das atividades na planilha de custos, que a data fim do projeto é a maior data fim das fases e que isso alimenta a Data Limite e o custo (valor orçado) do cronograma financeiro em Editar projeto.
- **Escolha:** `sincronizarEapComSprint` cria a sprint (com as colunas padrão do sprint-service) para todo nó do nível 2 sem sprint e regrava o nome como "código título"; `propagarPlanilhaDeCustos` grava `dataLimite`/`custo` no nó da fase, `Sprint.endDate` e `Project.endDate`, só quando há valor calculado.
- **Justificativa:** uma única fonte para fases, sprints e datas evita cadastro duplicado; manter o valor manual quando a planilha não tem dados preserva o fluxo atual.
- **Alternativas consideradas:** mostrar o código só na tela, sem gravar no nome da sprint (o nome sairia sem código em listas, MCP e relatórios); data de início também pela planilha (não foi definida pelo usuário).
- **Consequências:** macrofases do nível 2 viram sprints; o nome da sprint muda quando a EAP é renumerada; datas e custos digitados à mão são sobrescritos assim que a planilha tem dados. As colunas padrão ficam duplicadas como constante no monolito.
- **Referências:** ADR-034, `services/wbsService.ts`, `services/planilhaService.ts`, `lib/planilhaCustos.ts`, `__tests__/unit/wbsSprintSync.test.ts`, `__tests__/unit/aplicarResumoPlanilha.test.ts`, SDD 12.14–12.15.

## ADR-036 — Cards do backlog fora da EAP

- **Data:** 2026-10-14
- **Status:** implementada; substitui, do ADR-033, a criação de card no backlog a partir de folha da EAP e a criação de nós a partir de cards do backlog.
- **Contexto:** o usuário viu cards do backlog no nível 2 da EAP/WBS, como se fossem sprints (nós criados pela 1.16.0), e pediu que cards do backlog não apareçam na EAP nem na planilha de custos.
- **Escolha:** `sincronizarEapComSprint` remove o nó ligado a card do backlog quando ele está solto no nível 2 ou dentro de um nó de sprint (card que voltou ao backlog); não cria mais card no backlog a partir de folha da EAP (sem sprint, a folha fica sem card). Folhas sob um nível 2 que não é sprint, ligadas a card do backlog, são preservadas por serem estrutura montada pelo usuário.
- **Justificativa:** a planilha de custos lê a mesma árvore; remover o nó é o que tira o card das duas telas sem filtro duplicado.
- **Alternativas consideradas:** filtrar na leitura (exigiria tratar `saveTree`, códigos e rollups de custo separadamente); remover também as folhas sob nível 2 que não é sprint (apagaria estrutura do usuário).
- **Consequências:** dados do nó removido (tempo, custo) se perdem; se o card voltar a uma sprint, o nó é recriado dentro dela sem esses dados.
- **Referências:** ADR-033, ADR-034, `services/wbsService.ts`, `__tests__/unit/wbsSprintSync.test.ts`, SDD 12.13.

## ADR-035 — Documento EAP lê a aba EAP/WBS e quadro padronizado nos documentos

- **Data:** 2026-10-14
- **Status:** implementada.
- **Contexto:** o documento EAP tinha árvore própria, copiada do modelo e editada à parte da aba EAP/WBS; o usuário pediu que ele seja preenchido com os dados da aba. Também definiu a regra: "Gerente do projeto" automático em todos os documentos e campos de pessoa como select de membro com botão de adicionar, em componentes compartilhados.
- **Escolha:** `GET /api/projects/:id/eap` monta a árvore a partir de `WbsNode` (`eapNodesFromWbs`) e o PUT grava essa estrutura na versão; o editor do documento deixa a estrutura só para leitura quando há WBS. O gerente vem de `gerenteDoProjeto` (fonte única para Termo, Partes Interessadas e EAP). Os campos do quadro ficam em `CamposQuadroDocumento`.
- **Justificativa:** uma só fonte da estrutura evita duas EAPs divergentes; o gerente cadastrado evita digitação e inconsistência entre documentos.
- **Alternativas consideradas:** botão "importar da WBS" mantendo árvore editável no documento (as duas voltariam a divergir).
- **Consequências:** projetos sem WBS continuam com a estrutura do modelo; versões já salvas mantêm a árvore que tinham.
- **Referências:** `lib/eapFromWbs.ts`, `services/gerenteProjeto.ts`, `components/projetos/documentacao/CamposQuadroDocumento.tsx`, `app/api/projects/[projetoId]/eap/route.ts`, SDD 12.11–12.12.

## ADR-034 — Nível 2 da EAP representa as sprints

- **Data:** 2026-10-14
- **Status:** implementada; substitui o posicionamento de nós do ADR-033 (cards sem nó como filhos da raiz). Validação com dados reais pendente.
- **Contexto:** após a 1.16.0, os nós criados a partir de cards apareceram no nível 2, como filhos diretos do projeto. O usuário definiu a estrutura: nível 2 são as sprints e do nível 3 para baixo ficam os cards; os cards devem mostrar o código da EAP ("1.1.1 - Fazer isso").
- **Escolha:** guardar `sprintId` em `WbsNode.properties` dos nós do nível 2. A reconciliação (`sincronizarEapComSprint`) cria/vincula um nó de nível 2 por sprint não excluída, cria nós de card dentro do nó da sprint, move o nó quando o card muda de sprint (inclusive os deixados no nível 2 pela 1.16.0) e só transforma em card as folhas do nível 3+, na sprint do seu nível 2 (nível 2 que não é sprint, como uma macrofase: sprint ativa/planejada). O código é exibido no quadro a partir de `WbsNode.code`, sem alterar `Card.title`.
- **Justificativa:** segue a estrutura pedida sem migration nem mudança no sprint-service; mantém o código como dado derivado da EAP, que muda ao reordenar a árvore.
- **Alternativas consideradas:** gravar o código no título do card (ficaria desatualizado ao renumerar e entraria no sync de títulos); criar sprints a partir de nós de nível 2 (não adotado: macrofases também ficam no nível 2 e criar sprint exige colunas/datas).
- **Consequências:** nós do nível 2 sem sprint não viram cards; card do backlog sem nó não aparece na EAP; o nome da sprint e o título do nó convergem para o lado alterado por último; um card criado no quadro só mostra o código depois do próximo carregamento.
- **Condições de revisão:** pedido para criar sprints a partir da EAP, para levar backlog à EAP ou para exibir o código em outras telas de cards.
- **Referências:** ADR-033, `services/wbsService.ts`, `app/actions/sprintBoard.ts`, `components/card/Card.tsx`, `__tests__/unit/wbsSprintSync.test.ts`, SDD 12.9.

## ADR-033 — EAP e sprint sincronizadas por vínculo no nó

- **Data:** 2026-10-14
- **Status:** implementada; posicionamento dos nós substituído pelo ADR-034 (nível 2 = sprints).
- **Contexto:** o cliente pediu que tudo da EAP apareça na sprint e que cards criados na sprint apareçam na EAP e na planilha de custos (card `cmuy87qbk000c01pmfo11m6s1`, SDD 12.8). Não havia vínculo entre `WbsNode` (monolito) e `Card` (sprint-service); o banco é compartilhado.
- **Escolha:** guardar `cardId` em `WbsNode.properties` e reconciliar, de forma idempotente, ao abrir EAP, planilha e quadro da sprint (`sincronizarEapComSprint`, `services/wbsService.ts`). Folhas viram cards em "A Fazer" da sprint ativa; cards sem nó viram filhos da raiz. Escolhas do usuário: só folhas; coluna "A Fazer" com sincronização, sem duplicar por título.
- **Justificativa:** evita migration e mudança de contrato no gateway/sprint-service; o `properties` já é validado e preservado por `saveTree`.
- **Alternativas consideradas:** coluna `wbsNodeId` em `Card` (exige migration nos dois schemas e no gateway); todos os nós como cards (volume); visão só de leitura da EAP.
- **Consequências:** sincronização ocorre ao abrir as telas, não em tempo real; só título e descrição inicial convergem; o lado alterado por último vence; card excluído não é recriado; um `saveTree` de cliente antigo pode perder o `cardId` (religa por título).
- **Condições de revisão:** necessidade de tempo real, de sincronizar responsável/prazo/custo ou de extrair EAP para serviço próprio.
- **Referências:** `services/wbsService.ts`, `services/eapSprintSyncService.ts`, `__tests__/unit/wbsSprintSync.test.ts`, SDD 12.8.

## ADR-032 — Alertas locais independentes do destino externo

- **Data:** 2026-10-05
- **Status:** aceita nesta implementação; substitui parcialmente ADR-026 quanto à obrigatoriedade de destino externo no deploy.
- **Contexto:** deploy após a PR #59 abortou com mensagem única para chave de métricas e webhook. O destino externo não foi informado; .env.example apresenta webhook vazio. Não houve inspeção dos valores reais da VPS. O usuário pediu correção do bloqueio; solicitou-se o destino e adotou-se provisoriamente alertas locais, com aviso explícito.
- **Escolha:** chave interna obrigatória; webhook opcional. Vazio gera receiver sem integração de envio e aviso, preservando regras/alertas locais. URL preenchida deve ser HTTP(S) válida. Preflight valida o ambiente Compose incoming contra o .env da VPS antes de alterar configuração ativa. Diagnósticos separados, sem valores secretos.
- **Justificativa:** falta de canal de envio não deve impedir métricas privadas, logs, regras e disponibilidade da aplicação; estado de envio pendente permanece visível. Segurança da chave interna não recebe fallback.
- **Alternativas consideradas:** exigir destino ainda desconhecido mantém bloqueio; inventar endpoint/envio externo não tem autorização/destino; ignorar configuração inteira desabilitaria observabilidade e proteção das métricas.
- **Consequências:** sem webhook não há notificações externas; o operador deve configurar canal compatível quando disponível. CI valida ambos os formatos com amtool e mantém ensaio de entrega sintética. Uma URL sintaticamente válida não prova disponibilidade/compatibilidade do receptor real.
- **Condições de revisão:** destino externo confirmado, política operacional que torne entrega externa mandatória ou suporte a outros receivers.
- **Referências:** ADR-026, scripts/deploy/configure-observability.py, remote-deploy.sh, scripts/validation/observability-config.mjs, observability.sh, .env.example, relato do usuário após PR #59.


## ADR-048 — Planilha como origem dos dados apresentados no card e sincronização de conclusão

- **Data:** 2026-10-19
- **Status:** implementada. Substitui a escolha de empilhar folhas do modo Padrão da ADR-047; mantém os formatos da EAP e os formatos próprios por fase.
- **Contexto:** as tarefas de 19/10 registram fases vazias e recolhidas mudando o layout, divergências entre EAP/planilha/cards e Dados Complementares sem edição. A planilha já guarda minutos e valores, enquanto `TimeEntry` representa apontamentos efetivos do timer.
- **Escolha:** Padrão sempre lado a lado e conectores pelo centro inferior. A planilha fornece os dados detalhados do card; datas e conclusão explícita sincronizam os campos existentes e a coluna da sprint com histórico idempotente. Minutos de planilha não criam apontamento de tempo. Dados Complementares usam o serviço de versões do Termo; o menu de projeto reúne edição e documentos. Aprovado por é o gerente do cadastro; elaborador escolhido fica congelado por versão.
- **Justificativa:** evita duas contas para os mesmos valores e mantém a distinção entre tempo informado na planilha e tempo efetivamente registrado; libera a edição preservando aprovação, histórico e permissões.
- **Alternativas consideradas:** duplicar custos e minutos em colunas do Card (mais uma fonte a sincronizar); criar TimeEntry a partir do realizado (fabricaria registros de trabalho); escrever diretrizes pelo update genérico (perderia o histórico documental).
- **Consequências:** o modal consulta a linha ao abrir, com permissão financeira; concluir exige responsável ativo. Dados anteriores são reconciliados na abertura das telas autorizadas e na edição da planilha. A migração dos dados do projeto Pintar uma Casa deve ser validada no ambiente em que esses dados residem; testes locais não comprovam atualização em produção.
- **Referências:** `services/planilhaCardSync.ts`, `services/documentRevisionService.ts`, `app/actions/projetos.ts`, `app/actions/sprintBoard.ts`, `lib/wbsLayout.ts`, testes de sincronização, layout e edição do projeto.
- **Revisar quando:** o produto passar a distinguir uma data de conclusão própria do card ou permitir reabrir automaticamente uma conclusão originada na planilha.

## ADR-049 — Exclusão de sprint refletida na EAP e numeração

- **Data:** 2026-10-19.
- **Status:** implementada nesta correção; publicação depende da integração da branch.
- **Contexto:** excluir “1.2 Fase 2” no projeto Operum manteve a fase vazia na EAP/planilha e a próxima sprint como 1.3. O serviço já devolvia os cards ao backlog; o reconciliador não tratava a fase da sprint excluída.
- **Escolha:** reconciliar após a exclusão no painel e nas leituras autorizadas, removendo somente fases de sprints comprovadamente excluídas no mesmo projeto. Recalcular códigos, descendentes e nomes das sprints na mesma transação de reconciliação. Compartilhar o lock por projeto com a exclusão serializável do sprint-service.
- **Justificativa:** manter EAP e planilha com a mesma estrutura, preservar cards/tempos do backlog e recuperar divergências anteriores sem recriar sprint excluída.
- **Alternativas consideradas:** ocultar a fase somente na UI deixaria dados e exportações divergentes; introduzir modelos da EAP no sprint-service ampliaria desnecessariamente sua responsabilidade; manter uma transação aberta através do HTTP criaria acoplamento e bloqueios.
- **Consequências:** exclusão e reconciliação continuam em transações separadas; falha parcial é informada. Atividades movidas para outra sprint preservam suas propriedades; referência desconhecida não autoriza exclusão. Não há migration.
- **Referências:** `app/actions/sprints.ts`, `services/wbsService.ts`, `sprint-service/src/sprint/sprint.service.ts` e testes de exclusão/sincronização.
- **Revisar quando:** EAP ganhar serviço próprio ou for necessário garantir a reconciliação por fila independente de novas leituras.

## ADR-050 — Data de início do projeto derivada da primeira tarefa

- **Data:** 2026-10-21.
- **Status:** substituída pela [ADR-101](#adr-101--início-do-projeto-informado-à-mão) em 1.57.0 (implementada em 1.34.0).
- **Contexto:** card de 19/10 pede que o início do projeto corresponda à primeira tarefa, atualizado quando a tarefa muda e sem inventar data quando nenhuma tarefa tiver data.
- **Escolha:** `Project.startDate` continua gravado, mas é sincronizado com a menor `Card.startDate` ativa do projeto após criar, editar ou excluir cards pelas actions do quadro e após a Planilha sincronizar os cards (`services/inicioDoProjeto.ts`). `getProjetoAction` devolve a data derivada e `inicioPelaPrimeiraTarefa`; Editar projeto trava o campo quando a data vem de uma tarefa. Sem tarefa com data, vale a data informada.
- **Justificativa:** documentos, Gantt e cronograma já leem `Project.startDate`; manter a coluna gravada evita mudar cada leitor.
- **Alternativas consideradas:** calcular só na leitura (cada leitor precisaria repetir a consulta); gatilho no banco (regra de negócio escondida fora do código).
- **Consequências:** alterações de card feitas diretamente no sprint-service (ex.: MCP) só refletem na próxima alteração pelo painel ou sincronização da Planilha.
- **Referências:** `services/inicioDoProjeto.ts`, `app/actions/sprintBoard.ts`, `app/actions/projetos.ts`, `services/planilhaService.ts`, card `cmvfuzrnf004h01qnk6k3z77l`.
- **Revisar quando:** o sprint-service publicar eventos de alteração de card.

## ADR-051 — Exclusão de projeto bloqueada por dependências

- **Data:** 2026-10-21.
- **Status:** implementada nesta entrega (1.34.0).
- **Contexto:** card de 19/10 pede permitir excluir um projeto só sem dependências, explicando o impedimento; a regra exata ficou para a implementação.
- **Escolha:** contam como dependência sprints e cards ativos, lançamentos de tempo ativos, atas ativas, versões de documentos e outros membros ativos além de quem exclui (`services/projetoDependencias.ts`). A interface verifica antes de confirmar e a action valida de novo no servidor.
- **Justificativa:** o soft delete do projeto deixava esses dados órfãos e invisíveis.
- **Alternativas consideradas:** excluir em cascata (perderia histórico e apontamentos); bloquear só por cards (deixaria atas e documentos órfãos).
- **Consequências:** a exclusão pelo MCP (`operum_delete_project`, que chama o project-service) não passa por essa verificação.
- **Referências:** `services/projetoDependencias.ts`, `app/actions/projetos.ts`, `components/projetos/DeleteProjectButton.tsx`, card `cmvfuz2vj003901qnhtbvvke7`.
- **Revisar quando:** a regra for levada ao project-service para valer também no MCP.

## ADR-052 — Imagens do Word exportado pelo servidor só do storage do Operum

- **Data:** 2026-10-21.
- **Status:** implementada nesta entrega (1.34.0).
- **Contexto:** o `.docx` da ata gerado no servidor não trazia a logo (só o Word montado no navegador tinha), e nenhuma exportação trazia as assinaturas dos presentes.
- **Escolha:** a rota de exportação baixa logo e assinaturas no servidor, apenas de URLs do host de `MINIO_PUBLIC_URL` (`isSafeStorageUrl`), sem seguir redirecionamentos, com 5 s de limite e 5 MB por imagem; tipo e dimensões são lidos dos bytes (PNG, JPEG, GIF). Falha vira documento sem a imagem.
- **Justificativa:** busca no servidor a partir de URL vinda do banco é vetor de SSRF; restringir ao storage mantém o recurso sem abrir a rede interna.
- **Alternativas consideradas:** gerar todo Word no navegador (o link "Exportar .docx" da lista não tem os dados da ata); embutir imagens em base64 no banco.
- **Consequências:** logos hospedadas fora do storage não aparecem no Word do servidor.
- **Referências:** `lib/exports/imagemDocx.ts`, `lib/exports/imagemServidor.ts`, `app/api/atas/[ataId]/export/route.ts`, `lib/storageUrl.ts`, cards `cmvfuz3lp003n01qna2hmswsq`, `cmvfuzka6004501qny5syk1e5`.

## ADR-053 — Documento EAP desenhado com o layout da aba EAP

- **Data:** 2026-10-21.
- **Status:** implementada nesta entrega (1.34.0); complementa a ADR-035 (estrutura da aba) passando a usar também o desenho da aba. Reafirmada em 2026-10-31 pelo usuário ("EAP gráfica idêntica ao menu EAP/WBS"), mesmo no documento no modelo "04 Aula GP".
- **Contexto:** o documento lia a estrutura da aba, mas desenhava com layout próprio em colunas e cor única, ignorando o formato do menu Organizar, as cores e os conectores.
- **Escolha:** `GET /api/projects/:id/eap` devolve também a árvore `WbsNode` (`arvore`); o documento atual desenha a EAP gráfica com `computeLayout` e a mesma medição de larguras da aba (`lib/wbsMedidas.ts`), com nós recolhidos expandidos. Versões antigas e projetos sem WBS mantêm o layout em colunas.
- **Justificativa:** um só motor de layout garante que documento e aba não divirjam.
- **Alternativas consideradas:** capturar imagem da aba (dependeria da tela aberta e do zoom); manter o layout do modelo do professor (contraria o pedido de cópia fiel).
- **Consequências:** o documento escala a árvore para caber na página A4; árvores muito largas ficam com texto menor.
- **Referências:** `components/projetos/documentacao/EapGraficaDaAba.tsx`, `components/projetos/documentacao/EapDocumentSheet.tsx`, `lib/wbsLayout.ts`, card `cmvfuznz0004b01qnstet076j`.

## ADR-054 — Conclusão e reabertura entre Planilha e quadro

- **Data:** 2026-10-21.
- **Status:** implementada; complementa a ADR-048 (sincronização de conclusão).
- **Contexto:** a sincronização só concluía cards, não tratava a retirada da conclusão na planilha e procurava uma coluna chamada exatamente "Concluído"; um card reaberto à mão voltava para Concluído a cada leitura.
- **Escolha:** o movimento de conclusão da planilha grava no motivo a chave da conclusão (`data:aaaa-mm-dd` ou `pct:100`). Movimentação manual prevalece: com a mesma chave, um card reaberto à mão não é concluído de novo; uma chave diferente vale. Retirar a conclusão reabre o card só quando o último movimento para a coluna de conclusão foi da planilha, voltando para a coluna de origem (ou a anterior à de conclusão). A coluna de conclusão é reconhecida pelo nome (lista em `isColunaConcluida`) e, sem nenhuma, é a última coluna da sprint (`colunaDeConclusao`). Responsáveis e histórico são preservados.
- **Justificativa:** o histórico de movimentos já distingue origem e momento, sem nova coluna no banco.
- **Alternativas consideradas:** campo `concluidoPelaPlanilha` no Card (migration e mais um estado a sincronizar); planilha sempre prevalecer (desfaria decisões manuais a cada leitura).
- **Consequências:** movimentos antigos sem chave são tratados como chave "legado": um card antigo reaberto à mão pode ser concluído de novo uma vez. Sprint sem colunas é contada como pendência e não é alterada.
- **Referências:** `services/planilhaCardSync.ts`, `lib/cardUtils.ts`, `__tests__/unit/planilhaCardSync.test.ts`, card `cmvfctig2003d01qwbf79ccvv`.

## ADR-055 — Estado da sincronização gravado e repetição sob demanda

- **Data:** 2026-10-21.
- **Status:** implementada; processamento em fila avaliado e não adotado nesta entrega.
- **Contexto:** a reconciliação EAP ↔ planilha ↔ sprints roda ao abrir as telas e as falhas ficavam só no log do servidor; o usuário não sabia se os dados estavam coerentes.
- **Escolha:** tabela `ProjetoSincronizacao` (uma linha por projeto) com situação (`OK`, `PENDENCIAS`, `FALHA`), última tentativa, última conclusão, erro legível e pendências. Cada sincronização grava o estado; `OK` só sem pendências. EAP e Planilha mostram o estado e "Sincronizar agora"/"Tentar novamente" (`repetirSincronizacaoAction`), com as mesmas permissões da abertura (`projeto:editar` + `quadro:cards`). Repetir é seguro: a sincronização é idempotente e serializada por projeto (advisory lock). A sincronização dos cards passou a buscar os cards ligados numa única consulta.
- **Justificativa:** o estado persistido sobrevive a navegação e reinício e deixa a pendência recuperável sem infraestrutura nova.
- **Alternativas consideradas:** fila/worker independente da abertura de telas (exige processo e monitoramento novos; fica para quando projetos grandes tornarem a abertura lenta); mostrar o estado só em memória (perderia a pendência ao navegar).
- **Consequências:** falha registra o motivo sem apagar a última conclusão nem as pendências conhecidas. Edição da planilha que dispara a propagação (`updateNodePropertiesAction`) ainda não atualiza o estado.
- **Referências:** `services/sincronizacaoStatus.ts`, `services/eapSprintSyncService.ts`, `app/actions/sincronizacao.ts`, `components/sincronizacao/StatusSincronizacao.tsx`, migration `20261021020000_projeto_sincronizacao`, card `cmvfctk30003f01qwqnaj9z2e`.
- **Revisar quando:** a abertura da EAP/Planilha ficar lenta em projetos grandes ou surgir worker para tarefas em segundo plano.

## ADR-056 — Rascunho local e mesclagem em três vias nos conflitos da EAP

- **Data:** 2026-10-21.
- **Status:** implementada.
- **Contexto:** num conflito de salvamento, o editor carregava a árvore do servidor e pedia para refazer a alteração; a edição local se perdia. Falha de rede também perdia a edição ao fechar a aba.
- **Escolha:** antes de substituir a árvore (conflito) ou quando o salvamento falha, a edição local e a versão do servidor em que ela se baseou ficam em `localStorage`, na chave `operum:eap-rascunho:{tenant}:{usuário}:{projeto}`, por até 30 dias. Um painel no editor mostra o que ficou pendente, o que pode ser reaplicado e o que conflita. Reaplicar mescla em três vias (`lib/wbsMerge.ts`): só o que a pessoa mudou é aplicado; o que os dois mudaram fica com o servidor e é listado. Aplicar ou descartar apaga o rascunho; o rascunho de falha de rede some quando o próximo salvamento dá certo.
- **Justificativa:** guardar no navegador funciona mesmo sem rede e não grava no servidor nada que a pessoa não confirmou.
- **Alternativas consideradas:** rascunho no servidor (não funciona na falha de rede que se quer cobrir); mesclagem automática sem revisão (aplicaria mudanças sem a pessoa ver os conflitos).
- **Consequências:** o rascunho fica só no navegador onde a edição foi feita. Duas abas do mesmo usuário compartilham a chave: a mais recente prevalece.
- **Referências:** `lib/wbsMerge.ts`, `lib/wbsRascunho.ts`, `components/wbs/RecuperarRascunhoEap.tsx`, `components/wbs/WbsCanvas.tsx`, card `cmvfctgt0003b01qwh2g6ah3r`.

## ADR-057 — Login OAuth no MCP para conectores do Claude

- **Data do registro:** 2026-10-21.
- **Status:** implementada nesta entrega (1.36.0); homologação em staging e no celular pendente. O usuário pediu para seguir com as recomendações do SDD (seção 8) sem escolher outra opção.
- **Contexto:** os conectores do Claude (claude.ai, Desktop, celular, Cowork e sessões do Claude Code na nuvem) se autenticam por OAuth 2.1, seguindo a especificação MCP 2025-11-25. O MCP do Operum só aceita PAT no cabeçalho, então só funciona no Claude Code local. A equipe quer criar e atualizar tarefas pelo chat do celular.
- **Escolha:** o auth-service vira servidor de autorização (issuer `https://api.operum.adm.br`, rotas públicas `/oauth/*` pelo gateway), com CIMD (allowlist de hosts) e DCR (allowlist de redirects), PKCE S256, código de uso único, access token opaco `opr_oat_` de 1 h e refresh rotativo com detecção de reuso. O consentimento fica no app (`/oauth/autorizar`) e permite escolher vários workspaces e leitura ou escrita. O mcp-server publica os metadados do recurso, responde 401 com `resource_metadata` e chama o gateway com o token, o `X-Operum-Tenant` e uma chave interna (`X-Operum-Mcp-Key`). O gateway só aceita o token OAuth com essa chave e com a audiência do MCP. O PAT continua como está.
- **Justificativa:** reaproveita a introspecção com cache, a revogação imediata e a autorização por chamada do gateway, que já valem para o PAT. O token opaco mantém a revogação imediata. A chave interna restringe o token à sua audiência sem criar um segundo tipo de token.
- **Alternativas consideradas:** provedor de identidade externo (Keycloak, Auth0, WorkOS), que exigiria migrar o login e duplicar usuários por tenant; JWT como access token, que perde a revogação imediata; PAT emitido no consentimento, que não tem audiência, rotação nem refresh; troca de token RFC 8693 a cada chamada (mais rígida, fica como evolução); cabeçalho fixo do claude.ai (`static_headers`, beta), que é uma credencial da organização inteira e não identifica cada pessoa.
- **Decisões da seção 8 do SDD adotadas:** access de 1 h, refresh de 30 dias com rotação e teto de 90 dias; recurso canônico `https://api.operum.adm.br/mcp` agora, configurável por `MCP_RESOURCE_URL` (trocar por `mcp.` desconecta quem já conectou); loopback aceito em produção, com aviso no consentimento; revogação de grants pelo admin do tenant fica para depois; chave interna no lugar da troca de token RFC 8693. Reuso de refresh dentro de 10 s só responde `invalid_grant` (tolera retentativa do cliente); depois disso revoga a conexão.
- **Consequências:** novos modelos no auth-service (cliente, grant, tenants do grant, código, token), rotas públicas novas no gateway, rota `/.well-known/oauth-protected-resource` no Traefik e os segredos `MCP_GATEWAY_KEY` e `OAUTH_*`. Mudar depois o recurso canônico para `mcp.operum.adm.br` invalida as conexões existentes. Superfície de ataque nova (registro e busca CIMD), mitigada por allowlist, proteção a SSRF e rate limit.
- **Condições de revisão:** se o Claude passar a exigir JWT ou outro formato de token; se o Operum adotar um provedor de identidade externo; ao trocar o domínio do MCP.
- **Risco conhecido (auditoria de 24/10/2026):** phishing de consentimento pelo cliente legítimo. Quem inicia "adicionar conector" na própria conta do claude.ai pode enviar o link `/oauth/autorizar` a outra pessoa; se ela permitir, o código volta ao claude.ai com o `state` de quem iniciou, e a conexão fica na conta do atacante. O protocolo não distingue os dois casos (o cliente e o redirect são os verdadeiros). Mitigação atual: a tela mostra o aplicativo e o destino e pede para só permitir conexões iniciadas pela própria pessoa; a conexão aparece em "Apps conectados" e pode ser revogada; trocar ou redefinir a senha derruba as conexões (1.39.1).
- **Referências:** [`docs/specs/SDD-mcp-oauth.md`](specs/SDD-mcp-oauth.md), `mcp-server/src/tenants.ts`, `api-gateway/src/middleware/auth.ts`, `auth-service/src/api-tokens/`, cards `cmviogcqv003101o2mce220xt` e seguintes da sprint 1.6.

## ADR-058 — PWA nativo do Next, sem cache de dados no aparelho

- **Data do registro:** 2026-10-23.
- **Status:** implementada nesta entrega (1.38.0); homologação em Android/Chrome e iPhone/Safari reais pendente. Segue a proposta dos cards MOB-18 (`cmvirt50q00e801o2zc820wll`) e MOB-19 (`cmvirt5is00ea01o2fzr3yqn6`) da sprint 1.2 Mobile, que o usuário mandou executar.
- **Contexto:** a equipe quer usar o Operum como app no celular. O Chrome no Android só oferece instalação com manifest e service worker; o iOS instala pelo Compartilhar e, a partir do 16.4, só entrega push a apps instalados. O Operum é multi-tenant, com sessão por cookie e expiração por inatividade: um aparelho pode ser usado por mais de uma pessoa ou instituição.
- **Escolha:** manifest por `app/manifest.ts` e worker escrito no próprio repositório (`lib/pwa/serviceWorker.ts`, servido em `/sw.js`), sem biblioteca. O worker guarda apenas estáticos versionados, ícones e a página pública `/offline`; navegações sempre vão à rede. A versão nova do worker espera o usuário pedir para atualizar.
- **Justificativa:** guardar HTML autenticado ou respostas de API poderia mostrar dados da sessão anterior a outra pessoa no mesmo aparelho, ou dados de outra instituição depois da troca; sem nada de sessão no cache, não há o que limpar no logout. O worker pequeno é fácil de auditar e de testar com um escopo simulado, e não adiciona dependência de produção. Recarregar só a pedido protege edições em andamento.
- **Alternativas consideradas:** Serwist/next-pwa, com pré-cache e estratégias prontas (mais superfície e configuração para um uso que não guarda dados); cache de páginas com `stale-while-revalidate` para abrir rápido sem rede (risco de vazamento entre sessões); fila offline de mutações (fora do escopo; a recuperação em rede instável é o MOB-10); só o manifest, sem worker (o Android não ofereceria instalação nem haveria tela offline).
- **Consequências:** o app não funciona sem rede além da tela "Sem conexão". Cada versão do `package.json` gera um worker novo e caches novos; deploys sem troca de versão reaproveitam o worker e o teto de 300 entradas limita o acúmulo de chunks. Manifest, worker, ícones e `/offline` são rotas públicas. O worker é a base para o push do MOB-21.
- **Condições de revisão:** se for decidido oferecer leitura offline de dados (exigiria cache isolado por usuário/instituição e limpeza no logout); ao implementar Web Push (MOB-21); se o Next passar a oferecer worker com pré-cache nativo.
- **Referências:** `app/manifest.ts`, `app/sw.js/route.ts`, `lib/pwa/serviceWorker.ts`, `components/pwa/ServiceWorkerRegistrar.tsx`, `app/offline/`, `proxy.ts`, `next.config.ts`; guia `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`.

## ADR-059 — Porta pública do gateway restringe `/auth/*`

- **Data do registro:** 2026-10-24.
- **Status:** implementada nesta entrega (1.39.0).
- **Contexto:** a auditoria de segurança de 24/10/2026 encontrou que o api-gateway, exposto em `api.operum.adm.br`, anexa `X-Internal-Api-Key` a toda requisição repassada, e o `InternalAuthGuard` do auth-service só confere essa chave. Com isso, rotas pensadas como internas (`/auth/register`, `/auth/join-tenant`, `/auth/admin/*`, `/auth/provision-tenant-admin`, `/auth/login` sem o limite do app) ficavam acessíveis a qualquer usuário logado chamando a API direto. O app Next.js e o mcp-server usam o mesmo gateway pela rede interna e precisam dessas rotas.
- **Escolha:** o gateway escuta em duas portas. A interna (4000) atende o app e o mcp-server como antes. A pública (4080), para onde o Traefik aponta, responde 404 a qualquer `/auth/*` fora da allowlist `GET /auth/me`, `GET /auth/my-tenants` e `GET /auth/all-users` (as leituras de identidade da API direta por PAT), comparando o caminho normalizado (decodificado, sem barras repetidas, minúsculas). As rotas `/oauth/*` públicas e o `.well-known` seguem iguais.
- **Justificativa:** separar por porta não depende de cabeçalho enviado pelo cliente nem de o Traefik reescrever cabeçalhos, e não exige mudar o app, que já fala com o gateway interno. A allowlist (em vez de lista de bloqueio) mantém fechada qualquer rota nova do auth-service.
- **Alternativas consideradas:** chave diferente para o tráfego público com decorator `@GatewayAllowed()` no auth-service (exigiria separar o tráfego do app e do público, que hoje passam pelo mesmo gateway); bloquear rota a rota (deixa rotas novas expostas); detectar o Traefik pelos cabeçalhos `X-Forwarded-*` (frágil).
- **Consequências:** o label do Traefik passa a apontar para a porta 4080 (`docker-compose.yml`), e a imagem expõe as duas portas. Chamadas externas a `/auth/*` fora da allowlist passam a responder 404. As correções de atribuição em massa e de escopo de tenant no auth-service (ADR-060 e ADR-061) continuam valendo como defesa em profundidade para o tráfego interno.
- **Condições de revisão:** se algum cliente externo precisar de outra rota de conta, ela entra na allowlist de forma explícita; se o app deixar de usar o gateway para `/auth`.
- **Referências:** `api-gateway/src/main.ts`, `api-gateway/src/app.ts`, `api-gateway/src/middleware/auth.ts` (`isPublicAuthAllowed`), `docker-compose.yml`, `api-gateway/src/__tests__/public-exposure.test.ts`.

## ADR-060 — Operador da plataforma separado do admin de instituição

- **Data do registro:** 2026-10-24.
- **Status:** implementada nesta entrega (1.39.0). O usuário escolheu separar os papéis durante a auditoria de segurança.
- **Contexto:** o papel `admin` de um usuário valia para a plataforma inteira: listava, criava, suspendia e renomeava todas as instituições e entrava em qualquer uma (`provision-tenant-admin`, `join-tenant`). Instituições clientes também têm admins, que assim enxergavam e alteravam as outras.
- **Escolha:** nova coluna `User.platformOperator` (padrão `false`). Gerenciar instituições (página `/admin/tenants`, `listTenants`, `updateTenant`, ações de criar, mudar status, renomear e entrar) exige operador, conferido no banco a cada chamada (`lib/platformOperator.ts` no app; `exigirOperador` no auth-service). O `admin` passa a administrar só a própria instituição: as rotas de admin do auth-service filtram por `tenantId` de quem chama e aceitam só os campos de um schema estrito. A migration `20261024120000_operador_e_identidade` marca como operadores os admins atuais das instituições `mavellium` e `mavellium-main`.
- **Justificativa:** o papel lido do banco não depende da sessão nem do cliente. Separar o papel evita depender de cada tela lembrar de filtrar por instituição.
- **Alternativas consideradas:** manter `admin` como operador e impedir clientes de terem admins (limita o produto); lista de e-mails operadores em variável de ambiente (exige deploy para mudar e não aparece no cadastro).
- **Consequências:** admins de outras instituições perdem o acesso a "Instituições". Conceder ou retirar o papel de operador é, por ora, uma alteração direta no banco. O `GET /auth/me` e o `/api/me` passam a informar `platformOperator` para o menu.
- **Condições de revisão:** se surgir tela para gerenciar operadores; se os subdomínios das instituições da Mavellium mudarem antes da migration rodar.
- **Referências:** `prisma/migrations/20261024120000_operador_e_identidade/`, `lib/platformOperator.ts`, `app/actions/admin.ts`, `services/tenantService.ts`, `auth-service/src/admin/`, `auth-service/src/auth/auth.service.ts`.

## ADR-061 — Vínculo explícito entre as contas da mesma pessoa

- **Data do registro:** 2026-10-24.
- **Status:** implementada nesta entrega (1.39.0).
- **Contexto:** uma pessoa tem uma conta (`User`) por instituição. A troca de instituição, a lista "Minhas instituições" e os workspaces do consentimento OAuth uniam as contas só pelo e-mail. Como o admin de qualquer instituição cadastra qualquer e-mail sem verificação, quem controlasse uma conta com o e-mail E trocava para as contas de E em todas as outras instituições.
- **Escolha:** nova coluna `User.identityId`. Só contas com a mesma identidade trocam entre si e aparecem no consentimento OAuth. O vínculo nasce em fluxos que comprovam a posse: entrar ou ser provisionado numa instituição a partir da conta atual (operador), ou confirmar a senha da conta de destino na primeira troca (com o mesmo limite de tentativas do login). Na sessão do navegador, contas com o mesmo e-mail e ainda não vinculadas aparecem em "Minhas instituições" pedindo essa senha. A migration vincula de saída as contas com o mesmo e-mail e o mesmo hash de senha (criadas por `provisionTenantAdmin`, que copia o hash).
- **Justificativa:** a senha da conta de destino é a prova que já existe para cada conta. Não exige verificação de e-mail nem identidade global, que o Operum ainda não tem.
- **Alternativas consideradas:** identidade global com e-mail verificado (mudança maior no login e no cadastro); exigir senha em toda troca (atrito sem ganho depois do primeiro vínculo); esconder as contas não vinculadas (a pessoa não teria como vinculá-las).
- **Consequências:** quem tem contas não vinculadas confirma a senha uma vez em cada instituição. A lista ainda mostra o nome de instituições em que o mesmo e-mail tem conta, para quem está logado com aquele e-mail; não dá acesso sem a senha. Os workspaces de uma conexão OAuth ficam restritos às contas vinculadas.
- **Condições de revisão:** se o Operum adotar verificação de e-mail ou identidade global; se o atrito da primeira troca for relevante.
- **Referências:** `auth-service/src/auth/identity.ts`, `auth-service/src/auth/auth.service.ts` (`getMyTenants`, `switchTenant`, `joinTenant`, `provisionTenantAdmin`), `auth-service/src/oauth/oauth.service.ts` (`tenantsOf`), `app/actions/auth.ts`, `components/UserTenantsList.tsx`, `components/layout/TenantSwitcher.tsx`, `auth-service/src/__tests__/seguranca-contas.test.ts`.

## ADR-062 — Manter o patch de braces sem exceção depois da retirada do advisory

- **Data do registro:** 2026-10-24.
- **Status:** implementada nesta entrega. O usuário pediu a correção do check "Gateway Image Security", que falhava em todas as PRs.
- **Contexto:** o GitHub retirou o advisory GHSA-vfj7-8cjw-p6xm (CVE-2026-93687, `braces <=3.0.3`) em 23/10/2026, sem publicar versão corrigida. O Trivy deixou de acusar o `braces@3.0.3` sem patch, e o controle negativo de `scripts/security/verify-trivy-braces-filter.cjs` (que exigia esse alerta) passou a falhar em todas as PRs a partir de 24/10. A regra do Trivy também expirava em 03/11/2026.
- **Escolha:** remover o que dependia do advisory: a exceção `ignoreGhsas` do `pnpm audit` (raiz e gateway), a regra de CVE-2026-93687 em `.trivyignore-gateway.yaml` e o script/etapa de controles negativos. Manter o patch de profundidade, seus testes (`bracesPatch.test.ts`) e a verificação do patch na imagem (`verify-braces-patch.cjs`).
- **Justificativa:** um advisory retirado não é uma correção: o limite de profundidade continua útil contra globs maliciosos e não tem custo. Sem o advisory, as exceções não protegem nada e só mantêm um controle que falha.
- **Alternativas consideradas:** remover também o patch (perde a defesa sem ganho; a versão do `braces` é a mesma); ajustar o script para aceitar o alerta ausente (mantém um controle sem objeto e a expiração de 03/11).
- **Consequências:** o `pnpm audit` e o Trivy voltam a acusar o `braces` se o advisory for republicado; nesse caso, reavaliar se o patch ainda cobre o problema antes de recriar exceções.
- **Condições de revisão:** atualização do `braces` (ou de quem o usa: micromatch, http-proxy-middleware, fast-glob) para uma versão com limite próprio; republicação do advisory.
- **Referências:** ADR-011, ADR-013, `patches/braces@3.0.3.patch`, `api-gateway/patches/braces@3.0.3.patch`, `__tests__/unit/security/bracesPatch.test.ts`, `api-gateway/scripts/verify-braces-patch.cjs`, `.trivyignore-gateway.yaml`, `.github/workflows/gateway-image-security.yml`, [advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).

## ADR-063 — Confirmação da conta ativa para operador ao trocar de instituição

- **Data do registro:** 2026-10-24.
- **Status:** implementada em código na 1.40.0; complementa a ADR-061 exclusivamente para operadores da plataforma. A ADR-061 continua vigente para os demais usuários.
- **Contexto:** contas por instituição têm hashes e histórico de senha independentes. O operador relatou rejeição na confirmação entre instituições; o formulário também dependia do estado React da senha, que pode não acompanhar o preenchimento automático. A divergência dos hashes de produção não foi inspecionada nem comprovada nesta entrega.
- **Escolha:** o operador, identificado por `platformOperator` no banco, reautentica a conta ativa antes de vincular/acessar sua conta existente no destino. `admin` institucional não recebe essa exceção; permanece a senha de destino. A resposta informa `passwordScope` para o formulário. O formulário lê `FormData` na submissão, oferece visualização e não inventa domínio institucional.
- **Justificativa:** o operador já administra as instituições (ADR-060); a reautenticação usa uma credencial atual, sem depender de cópias antigas. O acesso permanece restrito a contas elegíveis e não cria conta ou papel implicitamente.
- **Alternativas consideradas:** vincular automaticamente por e-mail (rejeitada por quebrar isolamento); igualar senhas entre instituições (rejeitada por alterar credenciais e histórico); exigir sempre senha do destino (mantida para pessoas sem autoridade de plataforma).
- **Consequências:** confirmação do operador conta tentativas na conta ativa; bloqueios da conta ativa/destino e inatividade continuam impedindo a operação. Operador com troca de senha obrigatória não vincula novas contas. Após confirmação, usa-se o vínculo explícito existente, com auditoria.
- **Condições de revisão:** adoção de identidade global ou reautenticação MFA; revisão do alcance do papel de operador.
- **Referências:** `auth-service/src/auth/auth.service.ts`, `components/UserTenantsList.tsx`, `auth-service/src/__tests__/seguranca-contas.test.ts`, `__tests__/components/UserTenantsList.test.tsx`, ADR-060 e ADR-061.

## ADR-064 — Orçamento MCP reutiliza a atividade canônica da EAP

- **Data do registro:** 2026-10-24.
- **Status:** implementada em código na 1.40.0.
- **Contexto:** as ferramentas de tarefas não expunham orçamento; o campo do produto pertence à Planilha de Custos/EAP, ainda no app, e não ao modelo Card do sprint-service.
- **Escolha:** duas ferramentas específicas consultam/definem `estimated_minutes` pelo gateway, que encaminha a uma rota interna do app. O serviço resolve o card/projeto/atividade no tenant, valida as permissões financeiras e reutiliza `updateNodeProperties` para escrever somente `tempoMinutos`, com auditoria e controle de versão.
- **Justificativa:** manter uma única origem para o orçamento e reutilizar autorização e transação existentes, sem duplicar fórmulas no MCP.
- **Alternativas consideradas:** estimativa na descrição do card (não preenche o campo do produto); coluna de estimativa no Card (duplicaria a fonte); acesso do MCP direto ao banco (contornaria o gateway).
- **Consequências:** sem migration ou nova credencial. O app precisa estar disponível em `AUTHORIZATION_SERVICE_URL`. GET exige leitura financeira e PATCH exige orçamento; o gateway continua exigindo escopo de escrita do token. Vínculos ausentes/ambíguos e nós agregadores falham explicitamente; nenhuma sincronização estrutural é feita silenciosamente.
- **Condições de revisão:** extração do domínio EAP/Planilha para microsserviço; implementação de orçamento para cards sem atividade na EAP.
- **Referências:** `mcp-server/src/tools/budgets.ts`, `api-gateway/src/app.ts`, `services/apiAuthorization.ts`, `services/taskBudgetService.ts`, `app/api/internal/task-budget/[cardId]/route.ts`.

## ADR-065 — Realizado por projeção dos apontamentos encerrados dos cards

- **Data do registro:** 2026-10-24.
- **Status:** implementada na 1.40.2; **substituída em parte pela [ADR-089](#adr-089--realizado-soma-os-minutos-digitados-com-os-apontamentos-do-card)** (1.52.0): o realizado passou a somar o tempo digitado com os apontamentos, em vez de substituí-lo. A projeção dos apontamentos em `getTree` continua valendo.
- **Contexto:** o usuário relatou que horas/minutos lançados nos cards não preenchiam o realizado da Planilha de Custos. O cálculo lia apenas `WbsNode.properties.tempoRealMinutos`; os lançamentos eram persistidos em `TimeEntry`, sem ligação no cálculo da planilha/EAP.
- **Escolha:** projetar em `getTree` a soma dos segundos encerrados de cada card vinculado, em uma propriedade derivada que não entra no schema salvo da EAP. Havendo histórico encerrado, ele é a fonte do tempo, substituindo o manual; sem histórico, permanece o preenchimento manual existente. Remover o último registro zera o realizado, sem ressuscitar valor manual. Timer ainda rodando não participa da soma. O resolvedor é compartilhado pela planilha, custos, rollups e exportações.
- **Justificativa:** alterações/exclusões e registros anteriores à correção passam a funcionar na leitura, sem backfill e sem depender de todos os caminhos de escrita (painel e MCP) manterem uma cópia sincronizada. Agregação em lote e snapshot dos totais evitam N+1 e divergência entre histórico e soma.
- **Alternativas consideradas:** somar manual e apontamentos (rejeitada por dupla contagem); copiar o total para a EAP em cada mutação (exigiria cobrir várias rotas, conciliar eventos e recuperar falhas); abandonar o realizado manual em todas as linhas (quebraria os projetos sem apontamentos).
- **Consequências:** linha com apontamentos tem tempo somente leitura na planilha; correções são feitas nos registros do card. Materiais e datas permanecem independentes. Segundos são preservados no cálculo e o custo segue a regra existente dos elaboradores, sem inferir salário. Consultas são escopadas por projeto/tenant/card/autor; histórico soft-deleted só identifica a origem, nunca soma tempo. Não conclui cards nem altera orçado. A leitura local de `TimeEntry` é uma projeção do domínio EAP ainda no app, não uma segunda escrita no domínio de tempo.
- **Condições de revisão:** extração da EAP para outro serviço; mudança do custeio por elaborador para custeio por autor do apontamento; necessidade de desassociar explicitamente uma linha da fonte de tempo do card.
- **Referências:** `services/realizadoDosCards.ts`, `services/wbsService.ts`, `lib/tempoRealizado.ts`, `lib/planilhaCustos.ts`, `lib/wbsRollup.ts`, `components/custos/PlanilhaCustosView.tsx`, `app/actions/time.ts`; card Operum `cmvmsu51q000001o9nj9gy786`.

## ADR-066 — Auditar no app as ações de admin sobre usuários e instituições

- **Data do registro:** 2026-10-24.
- **Status:** implementada em código na 1.40.4; publicação pendente da entrega.
- **Contexto:** ao preparar as consultas pós-deploy da auditoria de 24/10, constatou-se que criar, editar, mudar o papel e ativar/desativar usuários pela tela de admin não gravava nada em `AuditLog`, nem as ações do operador sobre instituições. Não havia como saber quem promoveu alguém a admin, nem quando.
- **Escolha:** as Server Actions de `app/actions/admin.ts` gravam em `AuditLog` (entity `User` ou `Tenant`) o autor, o alvo, a ação (`USUARIO_*`, `INSTITUICAO_*`) e o "antes/depois" lido do banco, por `services/auditoriaAdminService.ts`. Senha, hash, MFA e tokens ficam fora; a troca de senha aparece só como `senhaRedefinida: true`. As ações do operador ficam na auditoria da instituição afetada, com `autorTenantId`.
- **Justificativa:** desde o ADR-059 as rotas de admin do auth-service não ficam na porta pública; as Server Actions são o único caminho de escrita. A tabela `AuditLog` já existe no banco compartilhado e é a lida pela rota `/audit`.
- **Alternativas consideradas:** gravar no auth-service (cobriria qualquer chamador, mas o auth-service não tem `AuditLog` no schema dele e exigiria migration e contrato novos); só registrar em log do container (não sobrevive à troca do container).
- **Consequências:** a alteração no auth-service e o registro não são atômicos. Se a gravação da auditoria falhar, a alteração continua valendo e o erro vai para o log do servidor. Uma chamada interna direta ao auth-service, sem passar pelo app, não é auditada.
- **Condições de revisão:** nova rota de escrita de usuários fora do app; extração da auditoria para um serviço próprio.
- **Referências:** `services/auditoriaAdminService.ts`, `app/actions/admin.ts`, `__tests__/integration/actions/admin.actions.test.ts`; card Operum `cmvmvk8ev000p01ml07mn9kl5`.



## ADR-067 — Reutilizar o OAuth MCP para ChatGPT e publicar guias por aplicativo

- **Data do registro:** 2026-10-26.
- **Status:** implementada em código na 1.41.0; configuração de produção e homologação real pendentes.
- **Contexto:** o OAuth existente tinha padrões voltados ao Claude. O documento CIMD atual do ChatGPT anuncia vários métodos e prefere `private_key_jwt` no campo singular legado, enquanto o Operum aceita apenas clientes públicos `none`. A página de Integrações não ensinava a conectar cada aplicativo.
- **Escolha:** negociar a interseção com a lista de métodos CIMD quando presente, exigindo `none`; preservar a regra singular quando ausente. Anunciar a identificação do emissor já devolvida em callbacks. Incluir ChatGPT nas allowlists padrão, preservar substituições explícitas e documentar sua atualização. Publicar guias por app na interface, com marcas locais e links oficiais.
- **Justificativa:** reutiliza PKCE, consentimento, revogação e isolamento existentes, sem criar outro sistema de autenticação ou distribuir tokens pessoais para o ChatGPT. A negociação segue o formato documentado pela OpenAI e não implementa nem anuncia `private_key_jwt`.
- **Alternativas consideradas:** exigir DCR para todo ChatGPT (mantido como alternativa, mas exige callback exato); aceitar qualquer método ou host (rejeitado); adicionar segredos de cliente ou provedor externo (fora da necessidade desta entrega).
- **Consequências:** ambientes com allowlists explícitas devem atualizá-las e recriar serviços. Proteções SSRF, redirects na mesma origem, PKCE e escopos continuam exigidos. Sem dependências ou migrations. Guias não substituem a homologação dos aplicativos; permissões e disponibilidade dependem da conta externa.
- **Condições de revisão:** mudança no contrato CIMD, adoção de clientes confidenciais ou alteração dos callbacks oficiais. Atualizar guias quando as interfaces externas mudarem.
- **Referências:** `auth-service/src/oauth/cimd.ts`, `auth-service/src/oauth/oauth.config.ts`, `components/integracoes/IntegrationGuides.tsx`, `docs/tutoriais/integracao-mcp-chatgpt.md`, [autenticação OpenAI](https://developers.openai.com/plugins/build/auth). Complementa ADR-057, sem substituí-la.

## ADR-068 — Data automática de conclusão por projeção e custos MCP canônicos

- **Data:** 2026-10-26.
- **Status:** implementada no código; pendente de publicação.
- **Contexto:** concluir cards por UI/MCP não preenchia a data realizada da planilha. O conector só expunha esforço orçado; o agente dependia do navegador para materiais e data.
- **Escolha:** derivar a data automática do movimento persistido e coluna atual, preservando a data manual da EAP, e expor custos por uma rota autenticada que reutiliza o domínio financeiro do app.
- **Justificativa:** o histórico é a evidência temporal comum da UI e MCP; a projeção evita duplicar estados e permite reabertura sem converter uma conclusão automática em decisão manual da planilha. A data de negócio usa São Paulo, como as datas existentes da planilha.
- **Alternativas consideradas:** editar planilha pelo navegador a cada alteração; permitir que sprint-service escreva diretamente nas tabelas WBS do app; criar outro registro de gastos em Card. As opções duplicariam trabalho/estado ou atravessariam a responsabilidade de serviços.
- **Consequências:** leituras da EAP incluem movimento recente dos cards; conclusões anteriores com histórico passam a aparecer automaticamente. Sem movimento, a data continua ausente. Campos manuais conservam precedência. Nenhum tempo ou gasto é inferido. A edição de data pelo MCP pode esbarrar nas mesmas exigências de responsável do painel, devolvidas no resultado de sincronização.
- **Referências:** `services/realizadoDosCards.ts`, `lib/dataRealizacao.ts`, `services/planilhaCardSync.ts`, `services/taskCostsService.ts`, `app/api/internal/task-costs/[cardId]/route.ts`, `mcp-server/src/tools/budgets.ts`. Complementa ADR-054, ADR-064 e ADR-065.
- **Condições de revisão:** revisar o fuso se houver configuração por tenant e o carregamento de movimentos se a volumetria do projeto justificar outra projeção.

## ADR-069 — Editar os documentos direto na folha com um kit comum de campos

- **Data:** 2026-10-30.
- **Status:** implementada no código; pendente de publicação.
- **Contexto:** Termo, Partes Interessadas, EAP e Atas eram editados em formulários separados da prévia ("Gerar documento"), cada um com layout e controles próprios; ajustes de quadro, assinatura, prévia diferente do PDF e quebras de página se repetiam em vários cards. O usuário desenhou no Penpot a tela "Edição de documento" (barra por grupos, folha editável e kit de 5 campos).
- **Escolha:** um editor comum (`components/documentos/editor/`) e uma única folha por documento, usada para editar (dentro do editor) e para imprimir (fora dele). Campos do cadastro aparecem como Automático (não editáveis no documento); o aprovador é o gerente do projeto (exceto na Ata, que mantém a escolha atual). Desfazer/refazer é local à tela (`hooks/useDesfazer.ts`).
- **Justificativa:** a prévia passa a ser a própria exportação, o padrão visual fica num só lugar e um documento novo vira só um modelo de seções e campos.
- **Alternativas consideradas:** manter formulário + prévia e só restilizar a prévia (mantinha a duplicação e a diferença entre o que se edita e o que sai no PDF).
- **Consequências:** os formulários antigos saíram (`CamposQuadroDocumento` removido). A tela de prévia na tela ainda é uma folha contínua com marcas de quebra; as páginas reais só existem no PDF. Exportações em Word seguem os modelos do professor. Sem mudança de API pública, além do campo `instituicao` no GET `/charter`.
- **Referências:** `components/documentos/editor/EditorDocumento.tsx`, `components/documentos/editor/folha.tsx`, `hooks/useDesfazer.ts`, `hooks/useVersoesDocumento.ts`, `components/projetos/documentacao/ProjectCharter.tsx`, `components/projetos/DocumentoStakeholders.tsx`, `components/projetos/documentacao/EapDocument.tsx`, `components/atas/AtaFormClient.tsx`. Desenho: Penpot, página "Tela — Edição de documento".
- **Condições de revisão:** se surgirem documentos novos com campos fora do kit, ou se o professor exigir o PDF idêntico aos modelos originais.

## ADR-070 — Capturar a assinatura manuscrita no navegador

- **Data:** 2026-10-30.
- **Status:** implementada localmente; pendente de homologação e publicação.
- **Contexto:** o usuário precisava desenhar a assinatura no próprio perfil e importar assinatura de imagem/PDF; o backend já armazenava imagens PNG/JPEG validadas.
- **Escolha:** componente cliente reutilizável com Signature Pad (desenho), PDF.js com worker local (PDF) e React Image Crop (recorte). Converter a seleção em PNG e reutilizar a action e o storage existentes.
- **Justificativa:** bibliotecas open source evitam recriar a suavização dos traços e a renderização de PDF; o arquivo de origem fica no navegador e os documentos continuam recebendo uma imagem.
- **Alternativas consideradas:** desenhar um motor próprio; processar PDF no servidor; serviço externo de assinatura. Acrescentariam manutenção ou alterariam o fluxo de persistência sem necessidade para a assinatura manuscrita solicitada.
- **Consequências:** novas dependências no app, carregadas sob demanda; limites de entrada/renderização/saída e cleanup de worker/URLs. Não cria assinatura com certificado nem altera o contrato de upload do servidor.
- **Referências:** `components/assinatura/SignatureEditor.tsx`, `components/assinatura/imagem.ts`, `components/profile/SignatureUpload.tsx`, `app/actions/profile.ts`, `lib/imagemAssinatura.ts`.
- **Condições de revisão:** documentos com certificado digital ou outro método de assinatura exigem fluxo próprio.

## ADR-071 — Separar o ano da turma AMS do termo e do calendário

- **Data:** 2026-10-30.
- **Status:** implementada localmente; migration aplicada no banco de desenvolvimento, pendente de publicação.
- **Contexto:** o período anual também representa turmas do primeiro ou segundo ano do AMS na Fatec; o usuário confirmou que essa classificação é diferente do termo.
- **Escolha:** coluna opcional `Project.anoAms` com valores `1`/`2`, exclusiva de `semestre="ano"`; manter `ano` para o calendário e `termo` para períodos semestrais. Não inferir o ano AMS em projetos existentes. Limpar o campo ao trocar para semestre; validar também no serviço e banco.
- **Justificativa:** evita sobrecarregar campos de significados diferentes e mantém os documentos e a edição consistentes.
- **Alternativas consideradas:** reutilizar `termo` ou `ano`; contrariaria os significados confirmados pelo usuário.
- **Consequências:** migration aditiva e atualização dos contratos de projeto (incluindo MCP `ano_ams`); projetos anuais antigos continuam válidos sem preencher o novo campo.
- **Referências:** `prisma/migrations/20261030210000_project_ano_ams/migration.sql`, `components/projetos/ProjetoFormPage.tsx`, `project-service/src/project/project.service.ts`, `lib/linhaInstitucional.ts`, `mcp-server/src/tools/projects.ts`.
- **Condições de revisão:** ampliar a enumeração apenas se a instituição confirmar outros anos ou modalidades.

## ADR-072 — Um único componente de seleção no sistema

- **Data:** 2026-10-30.
- **Status:** implementada no código; pendente de publicação.
- **Contexto:** cada tela usava o `<select>` nativo com estilos próprios; nos documentos o "Elaborado por" destoava da folha e o usuário pediu um seletor bonito reaproveitado em todo o sistema, sem recriar a cada pedido.
- **Escolha:** `components/ui/Select.tsx` (lista estilizada com busca, teclado, descrição por opção, ação "Criar novo" e variantes `compact` e `inline` para dentro do texto da folha) substitui todos os `<select>` do app. Seleção de pessoas usa `MembroEquipeSelect` sobre ele, com "Criar novo membro" abrindo o cadastro interno de Stakeholders no painel lateral.
- **Justificativa:** um ponto único de aparência, acessibilidade e comportamento; telas novas só montam as opções.
- **Alternativas consideradas:** manter o `<select>` nativo com CSS (não permite busca, descrição nem a ação de criar) ou adotar biblioteca externa de combobox (mais uma dependência para um componente pequeno).
- **Consequências:** formulários enviam o valor por campo oculto (`name`); testes escolhem opções pelo helper `__tests__/helpers/select.ts`. Novos campos de escolha devem usar este componente.
- **Referências:** `components/ui/Select.tsx`, `components/projetos/documentacao/MembroEquipeSelect.tsx`, `components/projetos/cadastro/CadastroMembroLateral.tsx`.

## ADR-073 — Paginar os documentos em folhas A4 na própria tela

- **Data:** 2026-10-31.
- **Status:** implementada no código; pendente de publicação.
- **Contexto:** a prévia mostrava uma folha única e longa com marcas tracejadas, e só a impressão quebrava as páginas (cortando onde o navegador quisesse). O usuário pediu folhas A4 reais, como no Word, sem quebrar conteúdo em qualquer lugar.
- **Escolha:** a `Folha` do editor mede os blocos já desenhados e os distribui em folhas A4 separadas: blocos inteiros não se partem, tabelas e listas quebram entre linhas (cabeçalho das colunas repetido quando o modelo pede) e textos longos são divididos em pedaços editáveis do mesmo valor. A impressão usa `@page` sem margem e imprime as mesmas folhas.
- **Justificativa:** o que se edita é o que sai no PDF, com as mesmas quebras; a medição nas próprias folhas evita uma segunda cópia do documento.
- **Alternativas consideradas:** deixar a quebra para o CSS de impressão (sem controle visível na edição); Paged.js (pagina clonando o DOM, o que quebra a edição React); cópia invisível só para medir (duplicava o conteúdo e os campos).
- **Consequências:** a cada alteração a distribuição é recalculada (uma ou duas passadas); um bloco atômico maior que uma folha transborda. Testes em jsdom (sem layout) veem uma folha só.
- **Referências:** `components/documentos/editor/folha.tsx` (`Folha`, `SecaoTexto`, `SecaoTabela`, `ListaPaginada`, `CampoTexto` com `fragmento`), `lib/printPageStyle.ts` (`printFolhasStyle`).

## ADR-076 — Histórico de versões do Editar projeto, linear como commits

**Parcialmente substituída pela ADR-078:** versão ativa e restauração. O histórico continua preservado.

- **Data:** 2026-10-31.
- **Status:** implementada no código; pendente de publicação.
- **Contexto:** o usuário pediu, no Editar projeto, um histórico das alterações com a possibilidade de voltar a uma versão "como no git", sem nunca existirem duas versões atuais. As edições do projeto não eram registradas (só o Termo tinha versões, pelo fluxo de aprovação).
- **Escolha:** tabela `ProjetoVersao` (migration `20261031180000_projeto_versoes`): cada salvamento do Editar projeto grava o conteúdo do formulário (campos e macro fases) com número sequencial, autor e a lista do que mudou; no primeiro salvamento a v1 guarda o estado anterior. A última versão é a atual. "Restaurar" carrega uma versão antiga no formulário como alterações não salvas, com a comparação visível; salvar cria uma versão nova com `restauradaDe` — as versões nunca são reescritas. Restaurar não exclui fases: fases atuais que a versão não tinha continuam, e excluir fase só pela confirmação de impacto (ADR-077). Falha ao gravar a versão não impede o salvamento do projeto.
- **Justificativa:** histórico linear e imutável é fácil de entender e auditar; restaurar como alteração pendente reaproveita as permissões e validações do salvamento normal.
- **Alternativas consideradas:** guardar as versões no `AuditLog` (mistura auditoria com conteúdo restaurável); "voltar" reescrevendo o projeto direto pela versão (pularia a revisão e as regras de cada campo); reverter apagando versões posteriores (perderia histórico).
- **Consequências:** o conteúdo da versão vem do formulário de quem salvou (validado por schema); os textos do Termo continuam indo para aprovação como antes. Versões de antes desta entrega não existem.
- **Referências:** `prisma/schema.prisma` (`ProjetoVersao`), `services/projetoVersoes.ts`, `app/actions/projetoEdicao.ts`, `components/projetos/HistoricoProjeto.tsx`, `lib/alteracoesProjeto.ts` (`formDaVersao`).

## ADR-077 — Excluir macro fase pelo Editar projeto com o mesmo efeito da EAP

- **Data:** 2026-10-31.
- **Status:** implementada no código; pendente de publicação.
- **Contexto:** a lixeira do Cronograma Financeiro só tirava a linha do formulário. A sincronização das macro fases com a EAP só cria e atualiza itens (por nome), então a fase continuava na EAP, nas sprints, nas tarefas e na planilha, e voltava ao abrir a tela. Renomear uma fase criava outra na EAP pelo mesmo motivo.
- **Escolha:** fase já salva é excluída na hora, depois de uma confirmação que mostra o impacto (itens da EAP abaixo, sprint e tarefas, horas registradas, orçado/realizado da planilha, Termo) e pede motivo quando a sprint tem dados. A exclusão usa `deleteNode` da EAP (subárvore, tarefas, sprint com histórico e motivo) e remove a fase do cadastro `ProjectMacroFase`, para a sincronização não a recriar. O formulário passa a enviar o id do item da EAP de cada fase existente, e o salvamento renomeia o item antes de sincronizar.
- **Justificativa:** um único caminho de exclusão mantém EAP, sprints, tarefas, planilha e Termo coerentes, com as mesmas regras de motivo da aba EAP/WBS.
- **Alternativas consideradas:** excluir no "Salvar" junto com as outras alterações (o impacto ficaria escondido até depois de salvar); fazer a sincronização remover itens que sumiram da lista (apagaria dados sem confirmação).
- **Consequências:** a exclusão de fase não depende de Salvar e entra no histórico do projeto (ADR-076). Fase nova, ainda não salva, sai do formulário sem confirmação.
- **Referências:** `app/actions/projetoEdicao.ts` (`impactoExclusaoFaseAction`, `excluirFaseAction`), `components/projetos/ExcluirFaseDialog.tsx`, `app/actions/projetos.ts` (`renomearFasesDaEap`), `services/wbsService.ts` (`deleteNode`).

## ADR-079 — Preferência de aparência local e aplicação inicial em Editar Projeto

- **Data do registro:** 2026-10-31.
- **Status:** implementada.
- **Contexto:** adaptar a luminosidade visual ao horário, com liberdade para manter claro, escuro ou seguir o sistema, inicialmente em Editar Projeto.
- **Escolha:** preferência versionada no localStorage do navegador, automático como padrão, paletas CSS limitadas ao formulário e atualização pelo relógio local, com progresso por segundo nas janelas de mistura de dez minutos. Não aplicar tema global nesta etapa.
- **Justificativa:** permite adoção restrita à tela solicitada sem mudar contratos de serviços ou o cadastro do usuário.
- **Alternativas consideradas nesta entrega:** persistir na conta exigiria contrato e sincronização adicionais; tema global ampliaria o escopo além da tela solicitada.
- **Consequências:** escolha compartilhada entre abas da mesma origem; não sincroniza entre dispositivos ou perfis de navegador e não é específica por usuário em dispositivos compartilhados. Sem armazenamento disponível, o automático continua funcionando, e a configuração informa falha ao salvar. Sem dependências ou migrations.
- **Condição de revisão:** expansão do tema para outras telas ou necessidade de preferência por conta.
- **Referências:** `lib/appearance.ts`, `hooks/useAppearance.ts`, `components/aparencia/ProjectAppearance.tsx`, `components/aparencia/AppearanceSettings.tsx`, `app/configuracoes/aparencia/page.tsx`.

## ADR-078 — Versão ativa independente da numeração do histórico

- **Data:** 2026-11-01.
- **Status:** implementada; substitui a parte de restauração da ADR-076.
- **Contexto:** restaurar v1 deve mostrar v1 como atual, preservando as versões posteriores recuperáveis.
- **Escolha:** marcador `ProjetoVersao.ativa` persistido, com índice único parcial por projeto. Restauração troca o marcador dentro de transação sem criar ou apagar versões. O salvamento seguinte usa o maior número mais um e pede confirmação na interface quando a ativa é anterior à última.
- **Justificativa:** distingue estado atual e sequência de salvamentos sem perder histórico.
- **Alternativas:** apagar versões posteriores foi rejeitado pelo usuário; criar uma nova versão na restauração não atende ao comportamento solicitado.
- **Consequências:** migration inicializa a última versão como ativa; listagem e seleção são limitadas por tenant e projeto. A aplicação de dados segue o fluxo existente de atualização do projeto; sua transação é distinta da transação do marcador/histórico, limitação já existente de consistência entre etapas.
- **Referências:** `services/projetoVersoes.ts`, `components/projetos/ProjetoFormPage.tsx`, migration `20261101074000_projeto_versao_ativa`.
- **Revisão:** unificação transacional implementada pela ADR-080, que substitui a limitação de consistência descrita acima.

## ADR-080 — Unidade transacional e recibo de operação do editor de projetos

- **Data do registro:** 2026-11-01.
- **Status:** implementada; substitui as limitações de gravação separada das ADR-076/078, preservando a política de versões.
- **Contexto:** a atualização por HTTP e as gravações de documentos, vínculos e histórico em transações independentes podiam deixar efeitos parciais. Perder a resposta após o commit também tornava o reenvio ambíguo.
- **Escolha:** o app coordena o agregado do editor em uma única transação PostgreSQL, reutilizando serviços com TransactionClient explícito. Uma tabela de recibos identifica operações por instituição/projeto/autor/UUID e verifica um hash do conteúdo. A exclusão confirmada de fase usa a mesma unidade transacional.
- **Justificativa:** dados e histórico já estão no mesmo banco; uma transação local oferece rollback real sem compensações de exclusões ou documentos e sem transação distribuída. O recibo distingue repetição de nova edição.
- **Alternativas consideradas:** compensar operações HTTP já confirmadas (deixaria estado parcial observável e exigiria reversão complexa); migrar todas as responsabilidades de documentos/EAP/papéis para project-service (escopo maior, sem necessidade para esta correção); suprimir o erro do histórico (não garante consistência).
- **Consequências:** operações do editor dependem do banco compartilhado e de um bloqueio por projeto; continuam respeitando permissões por campo e tenant. Recibos não expiram automaticamente. O caminho sem histórico de outros consumidores permanece legado. Não há alteração de dependências nem de APIs públicas dos microsserviços.
- **Condições de revisão:** separação física dos bancos, alto volume de recibos ou necessidade de retenção/arquivamento.
- **Referências:** `services/projetoEditorService.ts`, `services/projetoOperacaoService.ts`, `services/projetoVersoes.ts`, `app/actions/projetoEdicao.ts`, migration `20261101170000_projeto_operacao_atomica`, `__tests__/integration/projetoEditor.atomicidade.test.ts`.


## ADR-081 — Administrador edita o nome da própria instituição

- **Data do registro:** 2026-11-01.
- **Status:** substituída pela ADR-082, que inclui o identificador a pedido do usuário.
- **Contexto:** Configurações listava instituições e permitia alternar contas, mas renomear dependia do fluxo do operador da plataforma. O usuário solicitou editar sua instituição nessa tela.
- **Escolha:** adicionar Server Action exclusiva para o nome da instituição ativa; tenant derivado da sessão, administrador confirmado no banco, nome validado e escrita/auditoria na mesma transação. Não aceitar identificador, status, configuração nem tenant alvo do navegador.
- **Justificativa:** permite manutenção do nome por quem administra aquela instituição sem ampliar o acesso à gestão global da plataforma.
- **Alternativas consideradas:** reutilizar a action global do operador (exige privilégio de plataforma); permitir escolher um tenant no cliente (introduz autorização cruzada desnecessária).
- **Consequências:** administradores podem renomear sua instituição ativa; membros e gerentes não podem. Para outras instituições, é necessário acessar a conta correspondente. Nome é compartilhado com todos os membros e a alteração fica auditada. Sem migration ou nova dependência.
- **Condições de revisão:** expansão para outros dados institucionais requer validar cada campo e sua autorização.
- **Referências:** `app/actions/instituicoes.ts`, `components/UserTenantsList.tsx`, `__tests__/unit/app/actions/instituicoes.test.ts`.


## ADR-082 — Edição do identificador da instituição ativa

- **Data do registro:** 2026-11-01.
- **Status:** implementada; substitui a ADR-081.
- **Contexto:** após a edição do nome, o usuário solicitou poder alterar também o identificador usado na entrada.
- **Escolha:** a mesma transação e autorização da instituição ativa passam a atualizar nome e identificador. O identificador reutiliza a validação do cadastro (normalização, caracteres e mínimo), recebe limite de 63 caracteres e é protegido pelo índice único; conflito é apresentado junto ao campo, sem expor dados da outra instituição.
- **Justificativa:** entrega a edição solicitada sem aceitar tenant alvo, status ou configuração do cliente e mantém alteração/auditoria consistentes.
- **Alternativas consideradas:** manter identificador imutável (não atende ao pedido); disponibilizar edição global do operador (amplia acesso desnecessariamente).
- **Consequências:** os usuários passam a informar o novo identificador na entrada; a UI avisa disso antes do salvamento. IDs internos, vínculos e permissões não mudam. Sem alias automático para o identificador antigo e sem migration.
- **Condições de revisão:** necessidade de alias, redirecionamento ou migração de identificadores publicados.
- **Referências:** `app/actions/instituicoes.ts`, `components/UserTenantsList.tsx`, `__tests__/unit/app/actions/instituicoes.test.ts`.


## ADR-083 — Criador administrador na mesma transação da instituição

- **Data:** 2026-11-02.
- **Status:** implementada.
- **Contexto:** o provisionamento posterior ao criar uma instituição podia falhar silenciosamente, deixando o criador sem acesso administrativo.
- **Escolha:** criar instituição, conta administradora vinculada, identidade e auditorias em uma transação no banco compartilhado, com autorização do operador relida dentro dela.
- **Justificativa:** uma falha de vínculo deve cancelar a criação, em vez de produzir sucesso parcial.
- **Alternativas:** manter chamada posterior ao auth-service (não garante atomicidade); implementar compensação distribuída (complexidade desnecessária com o banco compartilhado atual).
- **Consequências:** a criação administrativa assume essa unidade transacional; provisionamento em instituições existentes permanece no auth-service. Não há cópia de privilégios globais de operador.
- **Referências:** `services/tenantService.ts`, `app/actions/admin.ts`, `__tests__/unit/services/tenantCreatorAdmin.test.ts`.
- **Condição de revisão:** separação dos bancos de identidade e instituições exige rever a coordenação desse fluxo.

## ADR-084 — Último projeto aberto como preferência local

- **Data:** 2026-11-02.
- **Status:** substituída pela [ADR-096](#adr-096--projetos-recentes-em-ordem-de-abertura-por-usuário) em 2026-11-12.
- **Contexto:** a lista deve começar pelo último projeto aberto pelo usuário, preservando isolamento e paginação.
- **Escolha:** guardar um único identificador em cookie funcional separado por conta/instituição e aplicar `preferred` no project-service antes da paginação, dentro do filtro de acesso vigente e do grupo de projetos ativos. Concluídos, arquivados e inativos ficam depois, inclusive quando são os últimos abertos.
- **Justificativa:** evita gravar no banco a cada navegação e mantém o projeto anterior disponível ao retornar à lista.
- **Alternativas:** ordenar só os cards da página (não encontra um projeto em outra página); persistir acessos no servidor (sincroniza dispositivos, mas exige novo modelo e escritas a cada abertura).
- **Consequências:** preferência local ao navegador; ID sem acesso ou excluído é ignorado. Cookie não concede permissões e não contém conteúdo do projeto. Nenhuma migration.
- **Condição de revisão:** sincronização entre dispositivos ou histórico completo de acessos exige persistência no servidor.
- **Referências:** `components/layout/RecentProjectRecorder.tsx`, `lib/recentProject.ts`, `app/projetos/page.tsx`, `project-service/src/project/project.service.ts`.

## ADR-085 — Movimentação da EAP pela planilha de custos

- **Data:** 2026-11-03.
- **Status:** implementada.
- **Contexto:** a planilha precisa permitir reorganizar macrofases e atividades sem criar uma estrutura divergente da EAP e das sprints.
- **Escolha:** reutilizar `moveNodeAction` e a árvore da EAP para arrastar linhas. Na reconciliação, um nó movido depois da última atualização do card leva o card para a sprint da nova macrofase; um card alterado mais recentemente continua prevalecendo. Campos, nomes e operações estruturais ficam em rascunho local até o comando de salvar.
- **Justificativa:** a EAP continua sendo a origem da estrutura e a regra temporal já usada na sincronização resolve alterações concorrentes sem nova cópia persistida da planilha.
- **Alternativas consideradas:** manter uma ordem própria persistida da planilha (geraria divergência); persistir cada movimentação ao soltar (não atenderia ao salvamento explícito exigido para a planilha).
- **Consequências:** movimentações, criação, exclusão, campos e renomeações aguardam salvamento. Ações estruturais são aplicadas em sequência, sem transação única; após falha parcial, as já concluídas não são repetidas na nova tentativa. A próxima reconciliação autorizada reflete a nova fase no card e recalcula códigos.
- **Condição de revisão:** revisar a precedência temporal se houver edição simultânea frequente entre planilha e quadro.
- **Referências:** `components/custos/PlanilhaCustosView.tsx`, `services/wbsService.ts`, `__tests__/unit/wbsSprintSync.test.ts`.

## ADR-086 — Markdown nas descrições e comentários de cards e regra de escrita no MCP

- **Data:** 2026-11-04.
- **Status:** implementada.
- **Contexto:** descrições e comentários escritos por pessoas e por agentes via MCP já usavam Markdown (o editor do card insere `**`, `*` e `- `), mas a tela mostrava o texto cru. Nos comentários, até as quebras de linha sumiam, e textos longos, como a matriz de acessos de 04/11/2026, ficavam ilegíveis. As instruções do MCP não orientavam como escrever.
- **Escolha:** um componente compartilhado, `components/ui/MarkdownText.tsx`, com `react-markdown` 10.1.0 e `remark-gfm` 4.0.1, usado na descrição e nos comentários do `CardModal`. O minicard converte a descrição em texto simples (`lib/utils/markdownTexto.ts`). No MCP, `mcp-server/src/writing.ts` define a regra de escrita, que vai nas instruções do servidor e na descrição dos campos de texto das tools de tarefa e comentário.
- **Justificativa:** `react-markdown` monta elementos React sem `dangerouslySetInnerHTML`, ignora HTML digitado e descarta URLs perigosas por padrão, então não exige sanitização própria. As instruções do servidor chegam a todo cliente MCP (Claude, ChatGPT, Codex), e a regra fica num lugar só.
- **Alternativas consideradas:** renderizador próprio com expressões regulares (mais código para manter e risco de XSS); `marked` com sanitização via DOMPurify (HTML como string e duas dependências para manter seguras); apenas `whitespace-pre-wrap` (mantém linhas, mas não resolve tabelas, títulos e listas).
- **Consequências:** duas dependências novas de produção no app. Textos antigos continuam válidos, porque texto simples é Markdown válido. Agentes que ignorem as instruções ainda podem escrever mal, mas o resultado aparece formatado. Descrições de sprint e de projeto continuam como texto simples.
- **Condição de revisão:** se outras áreas (sprints, projetos, atas) precisarem de Markdown, reutilizar `MarkdownText` em vez de criar outra renderização.
- **Referências:** `components/ui/MarkdownText.tsx`, `components/card/CardModal.tsx`, `components/card/Card.tsx`, `lib/utils/markdownTexto.ts`, `mcp-server/src/writing.ts`, `mcp-server/src/server.ts`, `__tests__/components/ui/MarkdownText.test.tsx`.

## ADR-087 — Exclusão de macrofase pela planilha é imediata e reutiliza o diálogo do cadastro

- **Data:** 2026-11-04.
- **Status:** implementada.
- **Contexto:** o card "Planilha de Custos: excluir Macro Fase e suas atividades, com confirmação" pede excluir a macrofase pela planilha, com aviso de que as atividades também saem. Na planilha, as demais mudanças de estrutura ficam em rascunho até "Salvar alterações" (ADR-085). Já existia `ExcluirFaseDialog`, usado no cadastro do projeto, com o impacto da exclusão e o motivo obrigatório quando a sprint tem dados.
- **Escolha:** "Excluir macrofase" no menu da macrofase abre `ExcluirFaseDialog`, e a exclusão acontece ao confirmar, por `excluirFaseAction`. Com alterações pendentes na planilha, a ação pede para salvar ou descartar antes. Macrofase ainda não salva não mostra a opção.
- **Justificativa:** `excluirFaseAction` também retira a fase do cadastro de macrofases, que é a fonte da sincronização. Excluir só o nó da EAP pelo rascunho (`deleteNodeAction`) deixaria a fase no cadastro, e a sincronização poderia recriá-la; além disso, o salvamento em rascunho não coleta o motivo exigido quando a sprint tem dados. Reutilizar o diálogo mantém uma única confirmação com o impacto completo.
- **Alternativas consideradas:** marcar a exclusão no rascunho e aplicar ao salvar (exigiria levar o motivo e a limpeza do cadastro para o salvamento em lote, sem transação única); `ConfirmDialog` simples (sem impacto nem motivo).
- **Consequências:** a exclusão de macrofase é a única mudança de estrutura da planilha que não espera "Salvar alterações"; o diálogo avisa que ela é imediata. A planilha recarrega depois da exclusão.
- **Condição de revisão:** se o salvamento da planilha passar a aplicar a estrutura numa transação única, avaliar levar a exclusão de macrofase para o rascunho.
- **Referências:** `components/custos/PlanilhaCustosView.tsx`, `components/projetos/ExcluirFaseDialog.tsx`, `app/actions/projetoEdicao.ts` (`excluirFaseAction`), `__tests__/components/custos/PlanilhaCustosView.test.tsx`.

## ADR-088 — Descrição e timer da atividade na planilha vêm do card da sprint, num painel lateral

- **Data:** 2026-11-04.
- **Status:** implementada.
- **Contexto:** a Planilha de Custos funciona como a sprint para a gestão. O Vinícius pediu editar a descrição da atividade e usar o play/stop da sprint direto na planilha, sem lotar a tabela, que já tem 18 colunas. A descrição já vinha do card, mas só aparecia como dica ao passar o mouse.
- **Escolha:** o card da sprint continua sendo a fonte da descrição e do tempo. Na linha, um play/stop compacto (`CardTimerButton`, extraído do minicard do quadro) e um botão que abre um painel lateral (`AtividadeDetalhesPainel`, sobre `DetailPanel`) com etapa, elaboradores, timer, descrição editável e link para o card. O layout foi escolhido pelo Vinícius entre painel lateral, linha expansível e o modal completo do card.
- **Justificativa:** uma fonte única evita duas descrições divergentes; o card já tem as regras de tempo e de responsável (ADR-046). O painel não acrescenta colunas nem empurra as linhas, e reutiliza componentes existentes.
- **Alternativas consideradas:** linha expansível dentro da tabela (empurra as linhas de baixo); abrir o `CardModal` da sprint (janela grande e acoplada ao quadro); colunas novas de descrição e timer (lotaria a tabela); guardar a descrição no nó da EAP (divergiria do card).
- **Consequências:** a descrição salva no painel não espera "Salvar alterações" da planilha, porque grava no card. Iniciar o timer e editar a descrição exigem `quadro:cards`. Atividade ainda sem card (criada e não sincronizada) não tem timer. O tempo entra no realizado depois de pausar, como já acontecia pelo quadro (1.40.2).
- **Condição de revisão:** se a gestão precisar ver quem está com timer rodando em cada atividade, avaliar mostrar os timers de outros usuários.
- **Referências:** `components/custos/AtividadeDetalhesPainel.tsx`, `components/card/CardTimerButton.tsx`, `components/card/Card.tsx`, `components/custos/PlanilhaCustosView.tsx`, `lib/planilhaCustos.ts` (`aplicarCardsDasAtividades`), `app/projetos/[projetoId]/planilha-custos/page.tsx`.

## ADR-089 — Realizado soma os minutos digitados com os apontamentos do card

- **Data:** 2026-11-04.
- **Status:** implementada e substituída no fluxo da planilha pela [ADR-090](#adr-090--lançamentos-de-tempo-como-fonte-do-realizado-na-planilha). Substitui em parte a [ADR-065](#adr-065--realizado-por-projeção-dos-apontamentos-encerrados-dos-cards).
- **Contexto:** pela ADR-065, o primeiro apontamento encerrado do card substituía o tempo digitado na planilha. O Vinícius digitou 100 minutos no realizado e iniciou o timer: ao pausar, a planilha passou a mostrar só o tempo do timer, e não havia como voltar o valor pela tela. O valor digitado continuava guardado em `tempoRealMinutos`, apenas ignorado. Em 04/11/2026, nenhuma atividade em produção tinha ao mesmo tempo minutos digitados e apontamentos, então a mudança não altera valores existentes.
- **Escolha:** realizado = `tempoRealMinutos` (digitado) + soma dos apontamentos encerrados do card (`minutosRealizados`, `lib/tempoRealizado.ts`). As células de minutos, horas e dias mostram o total e abrem o painel da atividade. O painel separa a parte digitada dos registros do card. Minutos são exibidos sem casas quando inteiros e com duas casas quando quebrados (`formatarMinutos`).
- **Justificativa:** nada do que foi digitado se perde, e o valor pode ser corrigido a qualquer momento. A projeção continua cobrindo todos os caminhos de escrita de tempo (quadro, planilha e MCP), sem conversão nem cópia.
- **Alternativas consideradas:** converter os minutos digitados em um lançamento manual no card no primeiro apontamento (exigiria interceptar todos os caminhos de criação, inclusive o MCP direto no sprint-service, e escolher autor e horário para o lançamento); manter a substituição (perde o valor digitado).
- **Consequências:** o risco de dupla contagem, motivo da rejeição na ADR-065, passa a depender de quem lança: se alguém digitar o tempo e também usar o timer para o mesmo trabalho, o realizado soma os dois. O painel da atividade explica a composição do realizado. O tempo do card no quadro continua mostrando só os apontamentos.
- **Condição de revisão:** se a dupla contagem aparecer na homologação, avaliar converter o digitado em lançamento do card.
- **Referências:** `lib/tempoRealizado.ts`, `lib/planilhaCustos.ts`, `services/wbsService.ts` (`updateNodeProperties`), `components/custos/PlanilhaCustosView.tsx`, `__tests__/unit/services/realizadoDosCards.test.ts`, `__tests__/unit/tempoRealizado.test.ts`.


## ADR-090 — Lançamentos de tempo como fonte do realizado na planilha

- **Data:** 2026-11-04.
- **Status:** parcialmente substituída pela ADR-092 quanto à edição direta do total na planilha. Substitui o fluxo da planilha da [ADR-089](#adr-089--realizado-soma-os-minutos-digitados-com-os-apontamentos-do-card).
- **Contexto:** a planilha oferecia um valor manual agregado e uma lista de lançamentos do card. O usuário pediu um único fluxo para registrar e corrigir tempo.
- **Escolha:** a aba Tempo registra novos valores no card. A migração cria um lançamento encerrado por atividade com tempo legado e remove o valor de origem na mesma instrução. Usa a atualização do nó como referência de data e o elaborador ou responsável identificado como autor.
- **Justificativa:** os registros individuais podem ser consultados e editados no mesmo fluxo, com o total preservado na conversão.
- **Alternativas consideradas:** manter a edição do agregado junto dos lançamentos ou retirar o campo sem converter seus valores. A primeira mantém duas entradas para o mesmo trabalho. A segunda deixa o tempo histórico fora da lista.
- **Consequências:** se faltar vínculo válido ou autor identificável, o valor legado permanece no total e a interface sinaliza a pendência. A data e o autor do registro migrado são referências do nó e do vínculo, pois o agregado antigo não guardava os metadados do lançamento.
- **Referências:** `prisma/migrations/20261104090000_tempo_manual_em_lancamentos/migration.sql`, `components/custos/AtividadeDetalhesPainel.tsx`, `lib/tempoRealizado.ts`.

## ADR-091 — Lançamento manual acima de 12 h é dividido automaticamente

- **Data:** 2026-11-04.
- **Status:** implementada. Complementa a [ADR-046](#adr-046--lançamentos-de-tempo-editáveis-validados-e-com-limite-de-12-h-no-timer).
- **Contexto:** a ADR-046 limita cada lançamento manual a 12 h para impedir que um esquecimento vire dias. Com o campo Dias no formulário do timer, o usuário passou a lançar períodos maiores e recebia o erro "Um lançamento pode ter no máximo 12 h. Divida em mais de um.", tendo de dividir manualmente.
- **Escolha:** a Server Action `addManualTimeAction` divide o total em lançamentos contíguos de até 12 h, do mais antigo para o mais recente, mantendo a descrição e o mesmo intervalo total. Se um lançamento falhar, os já criados são removidos e o erro é devolvido. O formulário aceita até 31 dias.
- **Justificativa:** o limite por lançamento continua no sprint-service e vale para todos os clientes; a divisão automática evita que o usuário calcule os cortes. O teto de 31 dias limita a quantidade de chamadas e de lançamentos criados de uma vez.
- **Alternativas consideradas:** dividir no sprint-service (mudaria o contrato de resposta de um lançamento para vários e afetaria o MCP); manter o erro e pedir divisão manual (foi o comportamento que o usuário pediu para corrigir); aumentar o limite do serviço (contrariaria a ADR-046).
- **Consequências:** um lançamento de 2 dias vira quatro lançamentos de 12 h, todos com a mesma descrição; a soma do realizado não muda. A operação não é atômica no banco: a Server Action compensa removendo os lançamentos criados se um passo falhar. O MCP continua recusando acima de 12 h e não divide automaticamente.
- **Condições de revisão:** pedido de divisão também no MCP ou na edição de um lançamento, ou de um teto diferente de 31 dias.
- **Referências:** `app/actions/time.ts`, `components/card/CardTimer.tsx`, `sprint-service/src/time-entry/regras-tempo.ts`, [ADR-046](#adr-046--lançamentos-de-tempo-editáveis-validados-e-com-limite-de-12-h-no-timer).

## ADR-092 — Edição direta do total realizado com ajuste explícito

- **Data:** 2026-11-05.
- **Status:** implementada; substitui parcialmente a ADR-090 na edição do agregado.
- **Contexto:** o usuário solicitou editar Min/Horas/Dias diretamente, inclusive reduzindo valores originados em apontamentos.
- **Escolha:** persistir `tempoRealAjusteMinutos` nas propriedades da atividade. Realizado = máximo de zero e manual + apontamentos + ajuste. A edição salva a diferença entre o total informado e manual + apontamentos.
- **Justificativa:** permite corrigir o total sem apagar ou atribuir artificialmente registros de tempo de outras pessoas.
- **Alternativas consideradas:** limitar o total aos apontamentos (impedia a edição solicitada); reescrever os lançamentos individuais (alteraria o histórico e a autoria).
- **Consequências:** novos apontamentos continuam incrementando o total. Ajustes negativos podem absorver reduções futuras dos apontamentos até o piso zero. O histórico individual permanece distinto do total ajustado. A permissão do ajuste é a mesma de realizado próprio/todos. Não exige migration, pois usa propriedades JSON existentes.
- **Condições de revisão:** revisar a apresentação do ajuste no painel de tempo quando for necessário reconciliar detalhadamente o agregado com os registros individuais.
- **Referências:** `lib/tempoRealizado.ts`, `lib/permissoesCustos.ts`, `components/custos/PlanilhaCustosView.tsx`, ADR-090.

## ADR-093 — Salvamento automático e histórico restaurável da planilha

- **Data:** 2026-11-05.
- **Status:** implementada.
- **Contexto:** o usuário precisa trabalhar na planilha e no painel lateral sem salvar manualmente a cada operação e poder voltar a um estado anterior. O histórico de Editar projeto cobre apenas o formulário, não a árvore, cards e registros da planilha.
- **Escolha:** agrupar edições por uma pausa de 1,2 s, manter Salvar agora como alternativa e registrar snapshots duráveis em `PlanilhaVersao`, separados da versão do produto e de `ProjetoVersao`. A primeira versão é `v1.0.1`; cada índice avança a sequência em base 100 (`v1.0.99 → v1.1.0`).
- **Justificativa:** a pausa evita uma versão por tecla; snapshots permitem restaurar estrutura, campos, descrições, prioridades, responsáveis, referências a anexos, comentários e lançamentos encerrados. O usuário vê pendências, salvamento, sucesso e falhas. Gravações de propriedades em background evitam revalidação da página por célula; derivados são propagados uma vez por lote, e sincronização completa ocorre apenas ao alterar estrutura/nome. Refreshes necessários usam transição de baixa prioridade. Falhas preservam rascunhos e IDs temporários para nova tentativa.
- **Alternativas consideradas:** continuar exigindo Salvar; reaproveitar `ProjetoVersao` (contrato restrito ao formulário); guardar histórico apenas no navegador (não durável nem compartilhado).
- **Consequências:** snapshots iguais são deduplicados por conteúdo canônico. A restauração ocorre em transação serializável, com lock por tenant/projeto e proteção contra lista histórica desatualizada. Preserva alterações ainda sem snapshot e registra uma nova versão; não apaga versões anteriores. Restauração exige editar projeto, orçamento, realizado de todos e cards. Leituras exigem acesso ao projeto e à planilha. Cronômetros ativos bloqueiam restauração. Arquivos são restaurados por referência a uploads retidos, sem recriar blobs que tenham sido removidos fisicamente. Operações normais da planilha e snapshots são etapas distintas: uma falha intermediária é exibida e pode ser repetida; o snapshot inicial permite retornar ao estado anterior. Histórico paginado, sem descarte automático das versões antigas. Para restaurar anexos reais atomicamente, o serviço acessa também os metadados de `files.Attachment` no banco compartilhado, além da tabela legada de `public` apenas quando ela existe (checagem via `to_regclass` antes de consultar, para compatibilidade com produção sem essa tabela); os blobs continuam sob responsabilidade do file-service. Isso acopla a restauração ao schema existente de arquivos e às credenciais compartilhadas atuais.
- **Condições de revisão:** avaliar armazenamento incremental e retenção quando o volume dos snapshots crescer; integrar todos os escritores externos ao mesmo histórico se o produto passar a exigir versionamento de alterações feitas fora da planilha.
- **Referências:** `services/planilhaVersoes.ts`, `app/actions/planilhaHistorico.ts`, `hooks/usePlanilhaAutosave.ts`, `components/custos/HistoricoPlanilha.tsx`, `prisma/migrations/20261105130000_planilha_versoes/migration.sql`.

## ADR-094 — Capa como documento versionado, com geometria compartilhada entre folha e Word

- **Data:** 2026-11-11.
- **Status:** implementada.
- **Contexto:** o professor exige a capa no modelo "01 - CAPA" (Fatec Garça), com campos editáveis (amarelo no modelo) e dados do sistema (azul). A exportação em Word precisa sair igual à tela.
- **Escolha:** novo `DocumentType` `CAPA` no mesmo fluxo de rascunho, versões e aprovação dos demais documentos (`/revisions`). Valores iniciais calculados no servidor (`lib/capaPadrao.ts`) e rascunho com só os campos alterados. Margens, espaços, fontes e tamanho da logo em `lib/capaLayout.ts`, lidos pela folha e pelo gerador do Word (`lib/exports/capaDocx.ts`), que posiciona banner, linha e logo como imagens ancoradas na página e os textos com altura de linha exata.
- **Justificativa:** reaproveita versões, aprovação, impressão e histórico sem uma tabela nova. Uma fonte única de geometria evita que folha e Word divirjam com o tempo. Rascunho só com diferenças deixa os campos não editados acompanharem o cadastro.
- **Alternativas consideradas:** guardar a capa em `Project` (sem versões nem aprovação); gerar o Word com o modelo genérico de `documentModel.ts` (layout diferente da tela).
- **Consequências:** conferido convertendo o `.docx` em PDF: diferença máxima de 0,07 mm na horizontal e 0,3 mm na vertical em relação à folha. A quebra de linha no Word depende de kerning ligado e das linhas medidas na tela. Logo indisponível interrompe a exportação, com aviso, para não gerar um Word diferente da tela.
- **Referências:** `components/projetos/documentacao/CapaDocumento.tsx`, `app/api/projects/[projetoId]/capa/route.ts`, `lib/capaPadrao.ts`, `lib/capaLayout.ts`, `lib/exports/capaDocx.ts`, `prisma/migrations/20261111120000_documento_capa/migration.sql`.

## ADR-095 — Word montado a partir das folhas desenhadas no navegador

- **Data:** 2026-11-11.
- **Status:** implementada para Partes Interessadas (1.55.0), Termo de Abertura, EAP e Ata (1.56.0).
- **Contexto:** o Word de Partes Interessadas era montado por um modelo separado (`buildStakeholderDocx`), com colunas e textos diferentes da folha, e falhava quando uma imagem não carregava. O usuário pediu o mesmo documento da tela.
- **Escolha:** `lib/exports/folhaDocx.ts` percorre a cópia de impressão já paginada pelo `<Folha>` e reproduz cada folha como página do Word: grade de colunas e altura exata das linhas das tabelas, bordas e fundos calculados, cada linha de texto da tela como uma linha do Word (quebra explícita, alinhada na mesma caixa), fonte efetivamente usada pela tela, imagens ancoradas na página nas mesmas coordenadas e rodapé com PAGE/NUMPAGES.
- **Justificativa:** o layout da tela já é a referência aprovada; copiar as medidas elimina a manutenção de um segundo layout. A linha de base é posicionada considerando que o Word a coloca a 80% da altura exata da linha (calibrado no LibreOffice), enquanto o navegador centraliza pela fonte.
- **Alternativas consideradas:** ajustar o modelo antigo à mão (diverge a cada mudança da folha); converter HTML em DOCX com biblioteca genérica (não preserva paginação nem posições); exportar PDF no lugar do Word (o usuário precisa do `.docx` editável).
- **Consequências:** só funciona no navegador (depende do layout). O Word fica fiel, mas é menos "fluido" para edição (linhas com quebra explícita e alturas exatas). Conferido em Chrome × LibreOffice: mesmas páginas e palavras por página, diferença máxima de 0,29 mm na horizontal e 0,26 mm na vertical. A folha de Partes Interessadas passou a dividir a tabela entre folhas (antes era cortada), o que também muda a impressão/PDF.
- **Ampliação em 2026-11-12 (Termo):** títulos passam a usar estilos de título do Word (neutros na aparência) para manter a hierarquia; o alinhamento justificado é mantido (linhas com quebra automática esticam no Word como na tela, e Enter digitado vira parágrafo); blocos lado a lado na mesma linha viram um parágrafo com tabulação; o texto de cada célula considera que o Word o começa abaixo da borda superior. Conferido no Termo: diferença máxima de 0,29 mm na horizontal e 0,32 mm na vertical. O gerador antigo (`buildCharterDocx`) e `documentModel.ts` foram removidos.
- **Ampliação em 2026-11-12 (EAP):** SVGs de primeiro nível da folha (EAP gráfica) entram como imagem flutuante `svg` na posição e tamanho da tela, com fonte efetiva gravada em cada `<text>` e PNG em 4× como fallback; o texto do SVG não é duplicado no fluxo. No Word o desenho não é editável como texto. Conferido: mesmas 3 folhas, diferença máxima de 0,74 mm (dentro do desenho) e 0,33 mm no restante.
- **Ampliação em 2026-11-12 (Ata):** tabelas encostadas viram uma tabela só (antes cada separador acumulava deslocamento); elementos com borda nos quatro lados viram tabela de uma célula (borda real do Word); demais fundos e bordas viram retângulos SVG posicionados (PNG de reserva), porque a imagem PNG esticada saía mais grossa; blocos de uma linha na mesma linha de base viram uma linha com tabulações. A lista de Atas gera pela folha (`BaixarWordAta` + `?formato=dados`). A rota `/api/atas/:id/export` sem parâmetro mantém o modelo antigo apenas por compatibilidade. Conferido: 1 folha, mesmas palavras, máx. 0,29 mm / 0,25 mm; Termo, Partes Interessadas e EAP sem regressão.
- **Condições de revisão:** se o `.docx` precisar ser gerado sem navegador (ex.: MCP), avaliar renderização no servidor; revisar, migrar para este gerador; revisar a calibração se o Microsoft Word divergir do LibreOffice.
- **Referências:** `lib/exports/folhaDocx.ts`, `components/projetos/DocumentoStakeholders.tsx`, `components/projetos/StakeholderDocument.tsx`, `__tests__/unit/lib/folhaDocx.test.ts`.

## ADR-096 — Projetos recentes em ordem de abertura, por usuário

- **Data:** 2026-11-12.
- **Status:** implementada. Substitui a [ADR-084](#adr-084--último-projeto-aberto-como-preferência-local).
- **Contexto:** a ADR-084 guardava só o último projeto aberto; os demais voltavam à ordem de criação. O usuário pediu que a lista siga a ordem de abertura: com Janus, Operum e Fechai, abrir Fechai, depois Janus e depois Operum deve resultar em Operum, Janus, Fechai. A ordem é de cada usuário, não da instituição.
- **Escolha:** o mesmo cookie funcional por usuário/instituição passa a guardar a lista dos projetos abertos, o mais recente primeiro (até 50, sem repetidos). O project-service recebe a lista em `preferred` (`id1,id2,…`) e ordena os ativos por ela antes da paginação; os nunca abertos seguem por criação.
- **Justificativa:** mantém as garantias da ADR-084 (sem escrita no banco a cada navegação, filtros de tenant e permissão aplicados no servidor, concluídos/arquivados/inativos depois dos ativos) e passa a lembrar a ordem completa.
- **Alternativas consideradas:** guardar os acessos no servidor (sincroniza dispositivos, mas exige modelo novo e escrita a cada abertura); manter um único ID (não atende ao pedido).
- **Consequências:** compatível com o cookie antigo (um ID vira lista de um item). O parâmetro `preferred` cresce até 50 IDs (limite de 3.300 caracteres na action de paginação). Preferência local ao navegador; outro dispositivo começa sem histórico. Nenhuma migration.
- **Condições de revisão:** sincronizar entre dispositivos exige persistir os acessos no servidor.
- **Referências:** `lib/recentProject.ts`, `components/layout/RecentProjectRecorder.tsx`, `services/projectList.ts`, `app/actions/projectList.ts`, `project-service/src/project/project.controller.ts`, `project-service/src/project/project.service.ts`.

## ADR-097 — Uma pessoa, um cadastro: interna ou externa em cada projeto

- **Data:** 2026-11-12.
- **Status:** implementada.
- **Contexto:** internos eram contas do sistema (`User` + `UserProject`) e externos eram contatos (`Stakeholder` + `ProjectStakeholder`), sem ligação. Quem era interno não podia ser usado como externo (e vice-versa) sem cadastrar de novo. O usuário pediu que as pessoas estejam nas duas listas e possam mudar de interno para externo; confirmou que interno continua sendo membro com acesso e que a classificação vale por projeto. Pediu também os mesmos campos (remuneração, horas, valores) para os dois.
- **Escolha:** `Stakeholder.userId` (opcional, único, `ON DELETE SET NULL`) liga o contato à conta da mesma pessoa. A classificação é por projeto e exclusiva. `ProjectStakeholder` ganha `remuneracao`, `horasDiarias`, `funcoes` e `departamentos`. As trocas são server actions com `projeto:equipe`, numa transação (`services/pessoasDoProjeto.ts`); a exclusividade também é garantida no project-service (`addMember` e `linkProject`). Contato sem login só vira interno quando um administrador cria a conta (mesma regra de criação de usuário).
- **Justificativa:** mantém o significado de "interno" (acesso, cards, horas, Termo e Ata) e evita duplicar pessoas sem migrar dados nem fundir tabelas. Ligar contato e conta preserva o histórico dos dois lados.
- **Alternativas consideradas:** fundir `User` e `Stakeholder` numa tabela (migração grande e mistura credenciais com contatos); interno/externo só como rótulo do documento (não atende "interno = membro com acesso"); classificação global da pessoa (não permite ser interno num projeto e externo em outro).
- **Consequências:** migration `20261112140000_pessoa_interna_externa` só acrescenta colunas. Interno → externo tira o acesso da pessoa àquele projeto; cards dela continuam com ela. Cargos que alimentam permissões continuam só para o administrador; funções do externo são rótulos. A remuneração do externo não entra em custos de cards (externo não é responsável de card). Documentos já salvos tratam os dois identificadores da mesma pessoa como a mesma linha.
- **Condições de revisão:** se externos passarem a lançar horas ou ter custo na planilha, rever onde a remuneração deles entra no cálculo.
- **Referências:** `services/pessoasDoProjeto.ts`, `services/stakeholdersDoProjeto.ts`, `app/actions/stakeholders.ts`, `components/projetos/ProjetoStakeholdersClient.tsx`, `lib/partesInteressadas.ts`, `project-service/src/project/project.service.ts`, `project-service/src/stakeholder/stakeholder.service.ts`, `prisma/migrations/20261112140000_pessoa_interna_externa/migration.sql`.

## ADR-098 — Conta inativa fica nos projetos; excluir só sem vínculos

- **Data:** 2026-11-12.
- **Status:** implementada.
- **Contexto:** inativar um membro no projeto e depois desativar a conta fazia a pessoa sumir do projeto (as listas filtravam `user.isActive`). Desativar a conta também não inativava a pessoa nos projetos, então os cards abertos dela não pediam outro responsável. O usuário pediu também excluir conta e excluir do projeto, só quando não houver vínculos.
- **Escolha:** desativar a conta exige motivo e, numa transação do monolito, desativa a conta, derruba as sessões (`tokenVersion`) e inativa todos os vínculos ativos com o motivo prefixado "Conta inativada no sistema"; reativar devolve só esses. Contas desativadas aparecem como inativas nos projetos e documentos. Excluir a conta exige zero vínculos; excluir do projeto exige zero tarefas no projeto (responsável, horas ou comentários), conferido no project-service.
- **Justificativa:** mantém o histórico e o rastro dos dados da pessoa (o pedido foi "não perder os dados") e reaproveita a regra de membro inativo (cards pedem outro responsável e o gerente é avisado). A exclusão fica restrita a cadastros sem uso, sem apagar nada em cascata.
- **Alternativas consideradas:** manter a desativação no auth-service e inativar os vínculos depois, em outra chamada (não é atômico); excluir com cascata ou anonimização (perde histórico); soft delete da conta com `deletedAt` (o e-mail ficaria preso e a conta "fantasma" continuaria referenciada).
- **Consequências:** a desativação deixa de passar pelo `PATCH` do auth-service (`adminApi.toggleActive`), mas aplica a mesma regra de sessão. Excluir do projeto passou a ser definitivo para quem não tem tarefas (antes "desvincular" só marcava `active = false`). A checagem de tarefas no project-service usa SQL sobre tabelas do sprint-service no banco compartilhado. Migration de dados `20261112150000_membros_de_contas_inativas`.
- **Condições de revisão:** se os bancos dos serviços forem separados, a checagem de tarefas precisa virar consulta ao sprint-service.
- **Referências:** `app/actions/admin.ts`, `components/admin/AdminUsersClient.tsx`, `lib/contaInativada.ts`, `services/stakeholdersDoProjeto.ts`, `app/api/projects/[projetoId]/documento/route.ts`, `project-service/src/common/tarefas-no-projeto.ts`, `project-service/src/project/project.service.ts`, `project-service/src/stakeholder/stakeholder.service.ts`, `components/projetos/ProjetoStakeholdersClient.tsx`.

## ADR-099 — Uma função por nome, sem duplicar equivalentes

- **Data:** 2026-11-12.
- **Status:** implementada; a limpeza dos dados de produção depende de rodar o script (ver Consequências).
- **Contexto:** em produção apareceram funções compostas ("Desenvolvedora Front-End | Redatora", "Tech Lead | Full-stack") e duas "Gerente de Projeto". O papel do membro em texto livre (API/MCP `operum_add_project_member`) era gravado como veio e, ao salvar o membro na tela, o texto inteiro virava função no catálogo. O salvar do membro criava função por nome exato (sem a equivalência `funcaoKey`), e "Gerente de Projeto" podia nascer como função de instituição ao lado do papel de gerente do sistema (a chave única é `nameKey`+tenant+escopo, diferente nos dois).
- **Escolha:** `|`, `;` e `,` separam funções em todo lugar que grava funções de pessoa; o cadastro de funções recusa nome composto. Toda criação a partir de nome passa por `garantirFuncao` (equivalência por `funcaoKey` em qualquer escopo; gerente sempre o papel do sistema, por upsert). O script `scripts/dedupe-funcoes.ts` passa a separar compostas e normalizar `UserProject.role` antes de fundir equivalentes.
- **Justificativa:** as permissões por função (`lib/permissoes.ts`) casam cargos por `funcaoKey`; uma função composta ou duplicada não casa com a matriz e confunde a escolha na tela. Barra e hífen não separam porque aparecem em nomes de uma função (UI/UX, Front-End).
- **Alternativas consideradas:** índice único por nome normalizado no banco (não cobre plural/acento sem coluna derivada e quebraria com os dados atuais); migration SQL de limpeza (a equivalência depende de `funcaoKey`, mais segura em TypeScript, com dry-run).
- **Consequências:** funções novas compostas deixam de ser criadas; as que já existem em produção continuam até rodar `pnpm exec tsx scripts/dedupe-funcoes.ts` (conferir o plano) e depois com `--apply`, por instituição se preferir (`--tenant=<id>`). Separar uma composta passa associações e permissões para cada parte; o papel do membro (`UserProjectRole`, um por pessoa e projeto) vai para a primeira parte.
- **Complemento em 2026-11-12 (substituído pela ADR-100):** o cargo do membro nunca é gravado como "A | B". Todos os caminhos que gravam `UserProject.role` separam as funções (tela, API/MCP, marcar/desmarcar gerente em `projectRoleService`, `services/projectService.ts`), e a migration `20261112160000_cargo_sem_separador` corrige os cargos existentes e acrescenta restrições CHECK no banco (`UserProject_role_sem_separador`, `ProjectStakeholder_funcoes_uma_por_item`) que recusam `|` e `;` (e `,` dentro de um item das funções do externo), venha de onde vier.
- **Referências:** `lib/funcoes.ts`, `services/funcoesCatalogo.ts`, `services/projectRoleService.ts`, `app/actions/projetos.ts`, `app/actions/roles.ts`, `project-service/src/common/funcoes.ts`, `project-service/src/role/role.service.ts`, `project-service/src/project/project.service.ts`, `scripts/dedupe-funcoes.ts`.

## ADR-100 — Funções da pessoa como lista de vínculos, sem texto

- **Data:** 2026-11-12.
- **Status:** implementada. Substitui o complemento da ADR-099 (cargo em texto "A, B" com CHECK no banco).
- **Contexto:** mesmo separando e travando `|` e `;`, o cargo do membro (`UserProject.role`) e as funções do externo (`ProjectStakeholder.funcoes`) continuavam sendo texto; "A, B" ainda era uma string com separador. O usuário definiu a regra: cada função é cadastrada sozinha e a pessoa recebe várias funções do cadastro, nunca uma combinação gravada como um cargo só.
- **Escolha:** tabelas de ligação `UserProjectFuncao` e `ProjectStakeholderFuncao` (`roleId`, `ordem`, único por pessoa e função, cascade). A migration `20261112170000_funcoes_como_lista` separa os textos antigos, liga cada parte à função equivalente do cadastro (criando a que faltar e usando o papel de gerente do sistema para "Gerente de Projeto") e remove as colunas de texto e as CHECK da ADR-099.
- **Justificativa:** com chave estrangeira não existe forma de gravar uma função composta nem uma função fora do cadastro; as permissões casam por id, sem depender de normalizar texto.
- **Alternativas consideradas:** manter texto com CHECK (ainda grava separador); array de ids em coluna (sem integridade referencial no Postgres).
- **Consequências:** API/MCP passam a receber `funcoes` como lista (o `role` em texto continua aceito e é separado, por compatibilidade) e devolvem `funcoes: string[]`. Renomear uma função no cadastro reflete em todas as pessoas. Remover a coluna não tem volta pela migration; o conteúdo antigo fica nas tabelas novas.
- **Referências:** `prisma/schema.prisma`, `project-service/prisma/schema.prisma`, `prisma/migrations/20261112170000_funcoes_como_lista/`, `services/funcoesDaPessoa.ts`, `services/authz.ts`, `services/projectRoleService.ts`, `app/actions/projetos.ts`, `project-service/src/common/funcoes.ts`, `mcp-server/src/tools/projects.ts`.

## ADR-101 — Início do projeto informado à mão

- **Data:** 2026-11-15.
- **Status:** implementada (1.57.0). Substitui a [ADR-050](#adr-050--data-de-início-do-projeto-derivada-da-primeira-tarefa).
- **Contexto:** o documento "Ajustes Operum" de 13/11/2026 (cliente) aponta que o início do projeto não é a data da primeira tarefa: um projeto que começa em 03/08/2026 pode ter a primeira atividade só em 10/08/2026. Com a ADR-050, o campo ficava travado e era sobrescrito a cada alteração de card.
- **Escolha:** `Project.startDate` é só a data informada em Editar projeto. Removidos `services/inicioDoProjeto.ts`, a sincronização após as actions do quadro e a Planilha, e o campo `inicioPelaPrimeiraTarefa` de `getProjetoAction`.
- **Justificativa:** o início é uma decisão de planejamento, não um resultado das tarefas.
- **Alternativas consideradas:** manter a derivação com opção de sobrescrever (dois comportamentos para o mesmo campo, sem pedido do cliente).
- **Consequências:** datas gravadas pela ADR-050 permanecem até alguém editá-las; não há migration de dados, porque não se sabe qual era a data pretendida.
- **Referências:** `app/actions/projetos.ts`, `app/actions/sprintBoard.ts`, `services/planilhaService.ts`, `components/projetos/ProjetoFormPage.tsx`.

## ADR-102 — Cor da coluna Backlog no projeto

- **Data:** 2026-11-15.
- **Status:** implementada (1.57.0).
- **Contexto:** o mesmo documento de 13/11/2026 pede o ícone Cor da coluna na coluna Backlog. O Backlog é uma coluna virtual (cards sem sprint do projeto), sem registro em `SprintColumn`, onde a cor das demais colunas fica (ADR da 1.34.0).
- **Escolha:** coluna `Project.backlogColor` (hex ou nulo; migration `20261115120000_cor_do_backlog`), gravada por `setBacklogColorAction` com `quadro:sprints` e lida por `getSprintBoardAction`. O quadro reutiliza `ColumnColorButton` e o mesmo estilo de cabeçalho das colunas.
- **Justificativa:** o Backlog é do projeto e aparece igual em todas as sprints; guardar a cor no projeto mantém essa unidade.
- **Alternativas consideradas:** guardar no navegador (não compartilhado entre membros); criar uma coluna real de Backlog no sprint-service (mudança de modelo bem maior que o pedido).
- **Consequências:** a cor não passa pelo sprint-service nem pelo MCP; quem altera é o app, no banco principal.
- **Referências:** `prisma/schema.prisma`, `app/actions/sprintBoard.ts`, `components/sprint/SprintBoard.tsx`, `components/board/ColumnColorButton.tsx`.

## ADR-103 — Declaração do Escopo, Riscos e Lições Aprendidas como documentos versionados

- **Data:** 2026-11-17.
- **Status:** implementada (1.58.0); a parte dos riscos (documento único com lista) foi substituída pela [ADR-104](#adr-104--cada-formulário-de-risco-é-um-documento-como-as-atas) antes da publicação.
- **Contexto:** o usuário enviou os modelos das aulas de Gestão de Projetos (14 Declaração do Escopo, 15 Formulário de Riscos, 20 Lições Aprendidas) e exemplos preenchidos, pedindo os documentos que faltavam na Documentação com as mesmas regras de cabeçalho. Observações do professor nos exemplos: na Lista de entregas, usar só os níveis 1 e 2 da EAP; os riscos são "como as Atas", vários formulários, e cada integrante cuida de 1 ou 2.
- **Escolha:** três novos `DocumentType` (`ESCOPO`, `RISCOS`, `LICOES`; migration `20261117120000_documentos_escopo_riscos_licoes`) no fluxo existente de `DocumentVersion`/rascunho/aprovação, sem tabelas próprias, como a Capa (ADR-094). Nome, gerente, linha institucional, logo, assinatura, entregas da EAP e textos do Termo vêm do sistema. Os riscos são um documento único com uma lista de formulários (cada um com Elaborado por e Responsável próprios), e não um recurso por risco como as Atas.
- **Justificativa:** reaproveita versões, aprovação do gerente, histórico, impressão e Word sem novo modelo de dados. Um documento único para os riscos dá a mesma impressão de "vários formulários" sem criar a tabela, a listagem e a exclusão próprias que as Atas exigem.
- **Alternativas consideradas:** tabela `Risco` com um documento por risco, como as Atas (cada risco com aprovação separada, mas muito mais código e telas); Lista de entregas copiada à mão (ficaria diferente da EAP).
- **Consequências:** aprovar uma versão dos riscos aprova todos os formulários juntos. A Lista de entregas acompanha a EAP atual, não a da data da versão. O Word das caixas de entrega sai como texto nas células; as caixas azuis podem não sair iguais à tela.
- **Referências:** `lib/validation/formulariosGP.ts`, `app/api/projects/[projetoId]/formularios/route.ts`, `components/projetos/documentacao/formularios/`, `components/documentos/editor/folha.tsx` (`SecaoTexto` estilo `interno`).
- **Revisar quando:** for preciso aprovar ou atribuir cada risco separadamente.

## ADR-104 — Cada formulário de risco é um documento, como as Atas

- **Data:** 2026-11-17.
- **Status:** implementada (1.58.0). Substitui a parte dos riscos da [ADR-103](#adr-103--declaração-do-escopo-riscos-e-lições-aprendidas-como-documentos-versionados).
- **Contexto:** ao revisar a 1.58.0 localmente, o usuário pediu que os Formulários de Riscos funcionem como as Atas: vários documentos, cada risco um documento. A ADR-103 tinha juntado todos os riscos num documento único, e aprovar uma versão aprovava todos.
- **Escolha:** tabela `Risco` (migration `20261117130000_riscos_como_documentos`) só com número, projeto, tenant e exclusão lógica. O conteúdo de cada risco é um documento `RISCOS` com `resourceId` = id do risco, no mesmo fluxo de rascunho, versões e aprovação da Ata (`documentoPorRecurso`). "Novo risco" cria o registro com o próximo número do projeto; números de riscos excluídos não voltam. A lista da Documentação resume denominação, responsável, impacto e probabilidade pela versão vigente (ou pela última proposta) e abre o editor em `?doc=riscos&risco=<id>`.
- **Justificativa:** cada integrante cuida de 1 ou 2 riscos, então cada risco precisa de versões, aprovação, histórico e Word próprios. Reaproveitar o `resourceId` já usado pelas Atas evita um segundo fluxo de versões. Diferente da Ata, o conteúdo não é copiado para colunas da tabela, porque nada fora do documento consulta os campos do risco.
- **Alternativas consideradas:** manter o documento único (rejeitada pelo usuário); copiar o modelo da Ata com colunas para cada campo do formulário (mais código sem consumidor); identificar riscos só pelo `resourceId` das versões, sem tabela (um risco novo, ainda sem versão, não apareceria para a equipe e não teria número estável).
- **Consequências:** o payload de `RISCOS` passa a ser um formulário (`riscoSchema`), não uma lista; gravar exige o id de um risco ativo do projeto, e quem elaborou e o responsável precisam ser membros ativos. Excluir um risco cancela as propostas pendentes dele e fica no registro do documento. Como a 1.58.0 não foi publicada, não há conteúdo antigo de `RISCOS` a migrar.
- **Referências:** `prisma/schema.prisma` (`Risco`), `services/documentRevisionService.ts` (`criarRisco`, `excluirRisco`, `listarRiscos`, `validarRisco`), `app/actions/riscos.ts`, `components/projetos/documentacao/formularios/DocumentoRiscos.tsx` e `FormulariosRiscos.tsx`, `__tests__/integration/documentRevision.postgres.test.ts`.
- **Revisar quando:** outro módulo precisar consultar os campos dos riscos (ex.: matriz de riscos do projeto), o que pediria guardá-los em colunas.

## ADR-105 — Voltar para uma versão vira rascunho; versões numeradas pelo servidor

- **Data:** 2026-11-18.
- **Status:** implementada (1.59.0).
- **Contexto:** o usuário pediu que, em todos os documentos, voltar para uma versão funcione como em Editar projeto: a pessoa passa a estar naquela versão, pode editar, e ao salvar cria uma versão nova. Antes, escolher uma versão no seletor só abria a folha para leitura. Também pediu a numeração v1.0.1, v1.0.2 … v1.0.99, v1.1.0, em vez do número digitado no campo "Versão".
- **Escolha:** escolher uma versão (com confirmação) aplica o conteúdo dela ao rascunho editável do usuário; salvar cria a próxima versão pelo fluxo existente de proposta e aprovação. O servidor numera as versões em sequência por documento (tipo + recurso), no formato de `rotuloVersaoPlanilha`, dentro da transação que já bloqueia o projeto, e grava o rótulo no conteúdo. O campo "Versão" das folhas passa a ser automático.
- **Justificativa:** em Editar projeto, restaurar ativa a versão diretamente porque não há aprovação; nos documentos, ativar uma versão antiga sem passar pelo gerente quebraria a regra de aprovação (a versão vigente só muda por aprovação). Levar a versão ao rascunho dá o mesmo resultado para quem edita e preserva o fluxo. Numerar no servidor evita números repetidos em salvamentos simultâneos e números digitados fora de ordem.
- **Alternativas consideradas:** ativar a versão escolhida como vigente na hora, como em Editar projeto (pularia a aprovação); manter a visualização somente leitura com um botão "Restaurar" separado (dois passos para o mesmo objetivo, e o pedido foi que escolher a versão já levasse a ela); numerar no cliente (concorrência e versões digitadas).
- **Consequências:** versões antigas não podem mais ser abertas só para leitura pelo seletor; para ver uma, é preciso levá-la ao rascunho (o rascunho atual não salvo é substituído, com aviso na confirmação). Rótulos antigos continuam como estão. O `meta.versao` enviado pelo cliente deixa de ter efeito. Na EAP com a aba EAP/WBS montada, a parte gráfica continua seguindo a aba.
- **Referências:** `lib/versaoDocumento.ts`, `hooks/useVoltarVersao.tsx`, `services/documentRevisionService.ts` (`submeterDocumento`), editores em `components/projetos/documentacao/`, `components/projetos/DocumentoStakeholders.tsx` e `components/atas/AtaFormClient.tsx`; testes em `__tests__/hooks/useVoltarVersao.test.tsx`, `__tests__/unit/lib/versaoDocumento.test.ts` e `__tests__/integration/documentRevision.postgres.test.ts`.
- **Revisar quando:** for preciso consultar uma versão antiga sem levá-la ao rascunho (ex.: comparação lado a lado).

## ADR-106 — Exceção temporária do picomatch no audit e no Trivy

- **Data:** 2026-11-18.
- **Status:** implementada; exceção temporária.
- **Contexto:** o GHSA-fc5q-39xc-vjpf / CVE-2026-112366 (ReDoS por extglobs repetidas, severidade alta) passou a acusar `picomatch <=4.0.7` e reprovou o `pnpm audit --audit-level=high` da raiz e dos sete serviços, bloqueando todas as PRs (#131 e #132). Na consulta ao advisory e ao registro em 18/11/2026, não havia versão corrigida (a mais recente é 4.0.7, de 24/08/2026). O usuário escolheu a exceção restrita a este aviso, sem patch.
- **Escolha:** ignorar só este GHSA em `auditConfig.ignoreGhsas` do `pnpm-workspace.yaml` da raiz e de cada serviço, e só este CVE no `.trivyignore` e no `.trivyignore-gateway.yaml`, com expiração em 31/01/2027.
- **Justificativa:** a falha exige compilar um padrão glob com extglobs repetidas; nenhum padrão vem de usuário. Em produção, o picomatch só está no gateway (via `http-proxy-middleware` → `micromatch`, que o gateway não usa para filtrar caminhos: as rotas usam `pathRewrite` com regex e nenhum `pathFilter` glob) e no notification-service (dependência direta mantida apenas para fixar o override `>=4.0.4`, sem uso em `src`). Nos demais serviços e na raiz ele vem de vite, vitest, @nestjs/cli e eslint, usados em build e teste com padrões do próprio projeto.
- **Alternativas consideradas:** patch pnpm no picomatch, como o do braces (ADR-011), nas três versões em uso (2.3.2, 4.0.4, 4.0.7): protege de fato, mas exige três patches e manutenção até a correção oficial; esperar a correção: deixaria o CI de todas as PRs reprovado por tempo indeterminado; ignorar todos os avisos altos ou baixar o limiar do audit: esconderia outros problemas.
- **Consequências:** o audit e o Trivy continuam bloqueando qualquer outro aviso alto. Se algum código passar a compilar padrões glob vindos de usuário (filtros, buscas, `pathFilter` no gateway), a exceção deixa de valer e é preciso aplicar patch ou trocar a biblioteca.
- **Revisar quando:** sair versão corrigida do picomatch (atualizar, remover as exceções e repetir audit, instalação congelada e Trivy) ou em 31/01/2027, quando a exceção do Trivy expira.
- **Referências:** [advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), `pnpm-workspace.yaml` (raiz e serviços), `.trivyignore`, `.trivyignore-gateway.yaml`, `api-gateway/src/app.ts`, `notification-service/package.json`.

## ADR-107 — Arquivos do projeto enviados direto ao storage por URL assinada

- **Data:** 2026-11-19.
- **Status:** implementada.
- **Contexto:** os ajustes de 18/11/2026 pedem duas partes no projeto para guardar arquivos: "Fotos e Vídeos" e "Apresentação e Vídeo" (entrega e apresentação do projeto final), na mesma base do menu Arquivos do admin. Os anexos existentes ficam no file-service e pertencem a um card; estes pertencem ao projeto. Vídeos passam facilmente do limite de corpo das requisições do app (10 MB nas server actions; 4,5 MB nas funções da Vercel).
- **Escolha:** tabela `ArquivoProjeto` no banco do app (projeto, tenant, seção, nome, tipo, tamanho, chave, quem enviou, exclusão lógica) e envio em três passos: (1) `POST /api/projects/:id/arquivos/envio` confere permissão, tipo e tamanho e devolve uma URL PUT assinada (15 min) com o `Content-Type` na assinatura; (2) o navegador envia direto ao MinIO; (3) `POST /api/projects/:id/arquivos` confere no storage (HeadObject) a chave do projeto e da seção, o tipo e o tamanho, apaga o objeto recusado e só então cria o registro. Ver e baixar passam por `GET /api/projects/:id/arquivos/:arquivoId`, que confere a sessão e redireciona para uma URL GET assinada (5 min). Permissões: `documentos:ver` para ver, `documentos:editar` para enviar e `documentos:excluir` para excluir; envio e exclusão vão para a auditoria. A lista reaproveita `ListaArquivos`, extraída da tela de Arquivos do admin, que passou a usá-la.
- **Justificativa:** o arquivo não passa pelo app, então o tamanho só é limitado pela regra (1 GB) e pelo storage. A conferência no registro impede que uma URL assinada vire depósito de outro tipo de arquivo ou de outro projeto. Guardar no banco do app evita mudar o file-service, cujo modelo é por card.
- **Alternativas consideradas:** usar o file-service com um "card" do projeto (mistura os conceitos e o modelo exige card); enviar pelo app em partes (mais código e ainda sujeito aos limites de cada requisição na Vercel); pasta compartilhada externa (sem controle de acesso do projeto).
- **Consequências:** o navegador precisa alcançar o storage: no CSP, `connect-src` já aceita `https://*.operum.adm.br` (o storage de produção é `storage-prod.operum.adm.br`) e o MinIO aceita a origem por CORS (conferido no ambiente local). Objetos enviados mas nunca registrados (envio abandonado) ficam órfãos no storage até uma limpeza; não há limpeza automática nesta versão.
- **Referências:** `lib/arquivosProjeto.ts`, `services/arquivosProjetoService.ts`, `app/api/projects/[projetoId]/arquivos/`, `components/projetos/arquivos/`, `components/arquivos/ListaArquivos.tsx`, migration `20261119120000_arquivos_do_projeto`, `__tests__/integration/arquivosProjeto.minio.test.ts`.
- **Revisar quando:** for preciso limpar envios abandonados, gerar miniaturas ou limitar o espaço por projeto.

## ADR-108 — Formatação do texto dos documentos num formato restrito, na mesma string

- **Data:** 2026-11-19.
- **Status:** implementada (1.60.0).
- **Contexto:** os ajustes de 18/11/2026 pedem negrito, itálico, sublinhado e alinhamento nos documentos, "como no Word", na barra do editor. Os campos de texto guardavam texto simples num `textarea`, e um texto longo é dividido entre folhas pela posição dos caracteres. Vários textos também são lidos como texto simples fora do documento (lista de atas, cadastro do projeto, histórico, Word da Ata gerado no servidor, MCP).
- **Escolha:** guardar a formatação na mesma string do campo, num formato restrito (`<p a="center">…<b>…</b><i>…</i><u>…</u></p>`) lido e escrito por `lib/textoFormatado.ts`; sem formatação, o valor continua texto simples. O campo editável é um `contenteditable` montado pelo próprio código (`components/documentos/editor/textoRico.tsx`) a partir desse formato e lido de volta a cada alteração. A paginação usa as posições do texto simples e o campo edita o seu pedaço (`fatiarTexto`/`substituirTexto`). A barra usa os comandos de edição do navegador. A formatação vale nos campos marcados com `formatavel` (textos longos do Termo, Escopo, Riscos, Lições e Atas), não nos de uma linha, nas células de tabela nem nos que são lidos linha a linha (Premissas/Restrições, Principais envolvidos).
- **Justificativa:** mantém os schemas, as versões e os documentos antigos sem migração (texto simples continua válido). O formato é lido por um parser próprio e desenhado como elementos React; nada do valor vira HTML do navegador, então não abre XSS. O Word já lia negrito, itálico, sublinhado e alinhamento da folha desenhada, e passou a sair formatado sem outra mudança.
- **Alternativas consideradas:** editor de texto rico de terceiros (dependência grande e difícil de combinar com a paginação por folha); HTML livre sanitizado (mais superfície de ataque e mais difícil de paginar); marcações tipo Markdown digitadas no texto (não é como o Word); um JSON por campo (mudaria todos os schemas e as versões).
- **Consequências:** os textos formatados aparecem como texto simples na lista de atas, no histórico de alterações, no Word da Ata gerado no servidor e em Editar projeto; editar o campo em Editar projeto grava texto simples e tira a formatação daquele campo. A API e o MCP devolvem o valor como está gravado, com as marcas do formato. Os comandos de edição do navegador (`execCommand`) são antigos, mas seguem suportados pelos navegadores atuais; sem eles, o campo continua editável, só sem os botões.
- **Referências:** `lib/textoFormatado.ts`, `components/documentos/editor/textoRico.tsx`, `components/documentos/editor/folha.tsx` (`CampoTexto` com `formatavel`), `components/documentos/editor/EditorDocumento.tsx` (grupo Formatação), testes em `__tests__/unit/lib/textoFormatado.test.ts` e `__tests__/components/documentos/textoRico.test.tsx`.
- **Revisar quando:** for preciso formatar listas, tamanhos de fonte ou cores, ou quando os navegadores retirarem `execCommand`.

## ADR-109 — Canvas como documento versionado de cada projeto

- **Data:** 2026-11-19.
- **Status:** implementada (1.60.0).
- **Contexto:** o usuário pediu o Canvas do projeto dentro de Documentação, disponível para qualquer projeto, seguindo o modelo Project Canvas de 13 blocos fornecido em PDF.
- **Escolha:** adicionar `DocumentType.CANVAS` e guardar os campos do quadro no `DocumentVersion` existente, com schema próprio. A interface reutiliza a barra de documentos, rascunho, histórico, submissão/aprovação e exportadores existentes. A folha usa a arte-base do DOCX fornecido em dimensões de 355,6 × 267,7 mm e campos posicionados sobre seus cartões; PDF e Word usam a mesma geometria. O ponto de partida preenche nome do projeto, gerente, justificativa, objetivos, descrição do produto e nomes da equipe quando disponíveis.
- **Justificativa:** o Canvas é um documento único por projeto e pode seguir as regras de revisão e aprovação dos demais documentos sem uma tabela ou API paralela. Os demais campos permanecem próprios do Canvas.
- **Alternativas consideradas:** guardar no navegador (não compartilhado); criar uma entidade e fluxo de versionamento próprios (duplica controles já existentes); reutilizar a Declaração do Escopo (não representa os demais blocos do Canvas).
- **Consequências:** a migration adiciona o tipo `CANVAS` ao enum; cada projeto passa a ter seu próprio rascunho, versões e propostas na área Documentação. Não há migração de dados de um projeto específico.
- **Referências:** `prisma/schema.prisma`, `prisma/migrations/20261119170000_canvas_documento`, `lib/validation/documentRevisionSchemas.ts`, `components/projetos/documentacao/CanvasDocumento.tsx`, `components/projetos/documentacao/DocumentSidebar.tsx`, `public/images/project-canvas-template.png`.
- **Revisar quando:** Canvas precisar de mais blocos, persistência separada ou sincronização editável com outros documentos.

## ADR-110 — Filtros de Meus projetos guardados em cookie e opções na própria listagem

- **Data:** 2026-11-20.
- **Status:** implementada (1.62.0).
- **Contexto:** os ajustes de 20/11/2026 pedem filtrar a lista de projetos por Ano, Departamento, Turma, Termo, Turno e Situação, com várias opções por filtro, e que o filtro fique gravado para a lista já abrir filtrada. Os campos já existem em `Project` (`ano`, `departamentos`, `semestre`, `termo`, `turno`, `status`).
- **Escolha:** guardar os filtros num cookie funcional por usuário e instituição, lido pela página `/projetos` no servidor e gravado por server action; a pesquisa continua na URL. As opções variáveis (anos, departamentos e termos) vêm na resposta de `GET /projects` quando pedidas com `opcoes=1`; turma, turno e situação usam listas fixas.
- **Justificativa:** o cookie segue o padrão já usado nos projetos recentes (ADR-096), dispensa tabela e migration e permite renderizar a lista filtrada no primeiro carregamento, sem piscar a lista completa. Trazer as opções na listagem evita uma rota nova, que exigiria regra própria no gateway e na autorização (`/projects/<algo>` é tratado como ID de projeto).
- **Alternativas consideradas:** preferência no banco por usuário (sincroniza dispositivos, mas exige modelo, migration e API novos; não há hoje tabela de preferências); `localStorage` (só no navegador e só depois da hidratação, o que mostra a lista sem filtro antes); filtros na URL (não ficam gravados ao abrir o sistema de novo); rota `GET /projects/filtros` (precisaria de exceção na autorização).
- **Consequências:** o filtro vale para o navegador onde foi escolhido; em outro computador a lista abre sem filtro. `GET /projects` aceita parâmetros repetidos nos filtros. A primeira página de `/projetos` faz uma consulta a mais (as opções) sobre os projetos acessíveis.
- **Referências:** `lib/filtrosProjetos.ts`, `app/actions/projectList.ts`, `services/projectList.ts`, `components/projetos/ProjectListFilters.tsx`, `components/ui/OpcoesMultiplas.tsx`, `project-service/src/project/project.controller.ts`, `project-service/src/project/project.service.ts`.
- **Revisar quando:** houver uma tabela de preferências do usuário ou pedido para o filtro acompanhar a conta em vários dispositivos.

## ADR-111 — Seções de arquivos do projeto declaradas por catálogo de formatos

- **Data:** 2026-11-20.
- **Status:** implementada (1.62.0).
- **Contexto:** os ajustes de 20/11/2026 pedem as seções Desenhos Técnicos e Pesquisas com a mesma usabilidade de Fotos e Vídeos. Na 1.61.0, cada seção tinha a lista de tipos, a mensagem de erro e partes da tela (filtro de tipo, modo Blocos) escritas à mão, com condições `categoria === 'FOTOS_VIDEOS'` no componente. O usuário pediu um padrão em que a tela receba só "o que esta seção aceita".
- **Escolha:** um catálogo de formatos (`FORMATOS`, extensão → tipo MIME, rótulo e ícone) e uma fábrica `secao(...)` que monta a configuração completa de cada seção a partir da lista de formatos. `ArquivosProjetoClient`, as rotas e o serviço leem tudo de `SECOES_ARQUIVOS[categoria]`. Desenhos Técnicos aceita fotos, PDF e CAD (DWG, DXF, STEP, STL); Pesquisas aceita PDF, documentos de texto, planilhas e fotos. As duas usam o mesmo modelo `ArquivoProjeto` com dois valores novos no enum.
- **Justificativa:** o layout é o mesmo; só mudam formatos e textos. Declarar a seção por dados evita uma cópia da tela por seção e condições espalhadas, e mantém tela e servidor validando pela mesma regra.
- **Alternativas consideradas:** um componente por seção (duplica a tela); manter as listas de tipos à mão em cada seção (mensagens e filtros divergem com o tempo); tabela de seções no banco (configuração dinâmica que ninguém pediu, com mais superfície de validação).
- **Consequências:** migration `20261120120000_desenhos_tecnicos_pesquisas` acrescenta `DESENHOS_TECNICOS` e `PESQUISAS` ao enum. O tipo do arquivo passa a ser deduzido pela extensão conhecida antes do informado pelo navegador (o navegador costuma não informar DWG, STEP ou CSV); continua valendo a confirmação do objeto no storage no registro e a barreira de SVG (ADR-042). HTML, scripts e executáveis não estão no catálogo. Arquivos de CAD não têm pré-visualização: aparecem com ícone e abrem em nova aba (download).
- **Referências:** `lib/arquivosProjeto.ts`, `components/projetos/arquivos/ArquivosProjetoClient.tsx`, `components/arquivos/ListaArquivos.tsx`, `components/projetos/documentacao/DocumentSidebar.tsx`, `app/projetos/[projetoId]/desenhos-tecnicos/page.tsx`, `app/projetos/[projetoId]/pesquisas/page.tsx`, `prisma/migrations/20261120120000_desenhos_tecnicos_pesquisas`.
- **Revisar quando:** uma seção precisar de comportamento que não seja só formato (ex.: pastas, campos próprios) ou de pré-visualização de CAD.

## ADR-112 — Overrides de segurança repetidos no install isolado do Prisma CLI nas imagens

- **Data:** 2026-11-21.
- **Status:** implementada (1.62.1).
- **Contexto:** as imagens instalam `prisma@7.7.0` à parte com `npm` em `/app/prisma-cli` para rodar `prisma migrate deploy` no startup. Esse install não lê o `pnpm-workspace.yaml` da raiz, então os overrides de segurança do pnpm não valem ali. O `prisma@7.7.0` fixa `mysql2` 3.15.3 e, via `@prisma/config`, usa `effect` 3.20.0. As duas versões têm falhas conhecidas (GHSA-3f6p-5ww8-9rcr e CVE-2026-121707). A falha do `effect` passou a reprovar o scan Trivy das imagens na Services Validation e bloqueou o deploy de produção depois da 1.62.0.
- **Escolha:** declarar no `package.json` temporário do `/app/prisma-cli` os mesmos overrides usados no workspace (`deepmerge-ts >=8.0.0`, `mysql2 3.24.2` e `effect >=3.22.1 <4.0.0`) e validar a versão instalada de `mysql2` e `effect` no próprio `RUN`, falhando a build quando ficar fora do intervalo corrigido. Aplicar nos quatro Dockerfiles que fazem esse install: `Dockerfile`, `auth-service`, `file-service` e `sprint-service`.
- **Justificativa:** é o único ponto do build que usa `npm` e, por isso, não herda os overrides do pnpm. Repetir a regra no install isolado mantém a correção junto da causa e a verificação impede que uma mudança futura de versão do Prisma volte a trazer a dependência vulnerável sem ninguém perceber.
- **Alternativas consideradas:** instalar o Prisma CLI com pnpm a partir do workspace (o `--prefix` e o layout flat são necessários para o entrypoint e para o merge de `node_modules`; mudar isso arrisca o runtime das migrations); confiar só no scan de imagem (o erro só aparece no CI, depois da imagem pronta); remover o Prisma CLI da imagem (o entrypoint depende dele para aplicar migrations no deploy).
- **Consequências:** os overrides precisam ser mantidos em sincronia com o `pnpm-workspace.yaml`; a build falha cedo, com mensagem clara, se o `effect` ou o `mysql2` voltarem a uma versão vulnerável. Não há mudança de comportamento em runtime nem migration.
- **Referências:** `Dockerfile`, `auth-service/Dockerfile`, `file-service/Dockerfile`, `sprint-service/Dockerfile`, `pnpm-workspace.yaml`, `.github/workflows/services-validation.yml`, `CHANGELOG.md` (1.62.1).
- **Revisar quando:** o Prisma CLI deixar de ser instalado com `npm` na imagem, o `prisma@7.7.0` passar a fixar versões corrigidas, ou o entrypoint deixar de aplicar migrations no startup.

## ADR-113 — Avaliação de R.H. por integrante e rodada, restrita ao gerente e ao administrador

- **Data:** 2026-11-21.
- **Status:** implementada (1.63.0).
- **Contexto:** os ajustes de 20/11/2026 pedem a Avaliação de R.H. no modelo "15 - Avaliação R.H." do professor, com rodadas no semestre (1ª Avaliação/AC, 2ª Avaliação/AF e, a partir dos ajustes de 21/11/2026, "duas vezes ou mais"), 12 critérios e uma marca por conceito (Fraco, Regular, Bom, Ótimo). A avaliação é um documento do projeto, com rascunho, versões e aprovação como os demais formulários. O conteúdo é dado de gestão de pessoas: o usuário decidiu que só o gerente do projeto e o administrador podem ver e editar.
- **Escolha:** criar o tipo `AVALIACAO_RH` no fluxo único de `DocumentVersion`/`DocumentDraft`, com um documento por integrante ativo em cada rodada. O `resourceId` é `rh:<rodada>:<integranteId>` (rodada de 1 a 10: 1ª = AC, 2ª = AF, as seguintes sem sigla) e o payload segue `avaliacaoRhSchema`; os critérios e as frases do modelo ficam em `lib/avaliacaoRh.ts`. A lista abre o editor em `?doc=avaliacao-rh&integrante=<id>&rodada=<n>` e usa o mesmo `FormularioDocumento` para rascunho, versões, aprovação, histórico e PDF/Word. `podeAvaliarRh` (`services/gerenteProjeto.ts`) libera o administrador e quem tem o papel `gerente` no projeto; a checagem é feita na página, no GET/POST de `/revisions` e nas funções do serviço (`acessoAvaliacaoRh`), inclusive na aprovação.
- **Justificativa:** reaproveitar o fluxo documental existente evita uma segunda tabela de avaliações e mantém histórico, auditoria, rascunho e exportação consistentes. Um documento por integrante/rodada isola as propostas e permite aprovar cada avaliação sem publicar as demais; o catálogo de critérios em um único arquivo preserva a redação do modelo e evita divergência entre tela, validação e PDF/Word. A regra de acesso no servidor não depende da interface.
- **Alternativas consideradas:** um único documento com todos os integrantes (dificulta aprovação e expõe a avaliação de uma pessoa a quem edita a de outra); uma tabela própria de avaliações de RH (duplica versionamento, auditoria, rascunho e exportação); liberar por permissão `documentos:*` (o papel de gerente é a regra pedida; uma permissão ampla poderia ser concedida a outros papéis).
- **Consequências:** a migration `20261120150000_avaliacao_rh` acrescenta `AVALIACAO_RH` ao enum `DocumentType`; a `20261121120000_avaliacao_rh_rodadas` acrescenta `Project.avaliacaoRhRodadas` (padrão 2). A lista mostra o maior valor entre esse campo, 2 e as rodadas que já têm documento; o gerente/administrador abre a próxima rodada por `POST /api/projects/:id/avaliacao-rh/rodadas` (limite de 10) e a gravação recusa rodada ainda não aberta. A folha segue o PDF modelo (quadro com participante, versão, nota final digitada, data e assinatura do gerente; tabela "Lista"; observações no fim) e o item do menu some para quem não é gerente/administrador. A gravação exige que o integrante esteja ativo no projeto (`validarAvaliacaoRh`); depois de desativado, o documento histórico continua no banco, mas não pode ser salvo de novo. A aprovação não altera outros dados do projeto (`aplicarDocumento` não trata o tipo). A lista mostra apenas integrantes ativos e o andamento de cada rodada; a avaliação de quem saiu da equipe não aparece nessa lista. A última rodada, da 3ª em diante, pode ser excluída (`DELETE /api/projects/:id/avaliacao-rh/rodadas`, permissão `documentos:excluir` além de gerente/administrador): `Project.avaliacaoRhRodadas` diminui em 1, as versões da rodada passam a ter o `resourceId` com prefixo `excl:` (a lista ignora e uma rodada reaberta não as enxerga; nada é apagado), as propostas pendentes são recusadas, os rascunhos são descartados e a ação entra no registro. A 1ª e a 2ª não podem ser excluídas.
- **Referências:** `lib/avaliacaoRh.ts`, `lib/validation/formulariosGP.ts`, `lib/validation/documentRevisionSchemas.ts`, `components/projetos/documentacao/formularios/AvaliacaoRh.tsx`, `components/projetos/documentacao/DocumentacaoLayout.tsx`, `components/projetos/documentacao/DocumentSidebar.tsx`, `app/projetos/[projetoId]/documentacao/page.tsx`, `app/api/projects/[projetoId]/revisions/route.ts`, `services/documentRevisionService.ts`, `services/gerenteProjeto.ts`, `prisma/migrations/20261120150000_avaliacao_rh`, `CHANGELOG.md` (1.63.0).
- **Revisar quando:** a regra de acesso mudar (ex.: RH da instituição), a avaliação precisar continuar editável depois de o integrante sair do projeto, ou o modelo do professor for atualizado.

## ADR-114 — Canvas acompanha a Declaração do Escopo até a primeira edição manual

- **Data:** 2026-11-24.
- **Status:** implementada (1.63.0).
- **Contexto:** o cliente pediu que os blocos Estratégia de Condução e Comunicação do Canvas venham da Declaração do Escopo. Na 1.61.0 o preenchimento só valia para um Canvas novo e a rota `/formularios` só lia a versão aprovada da Declaração; um Canvas já criado guardava o campo vazio para sempre.
- **Escolha:** o Canvas guarda a origem do último texto copiado (`origemEscopo`). O bloco acompanha a Declaração enquanto estiver vazio ou igual a essa origem; se a pessoa editar, a edição prevalece até o texto voltar a ser igual à origem. Declaração vazia nunca apaga o Canvas. A rota passa a usar também o rascunho do próprio usuário quando é mais novo que a versão vigente. Comunicação usa uma heurística conservadora: item de 1º nível que cita "comunica" ou "canal", com seus subitens.
- **Justificativa:** evita perder texto escrito à mão e, ao mesmo tempo, mostra a Declaração no Canvas sem exigir aprovação antes. A heurística prefere deixar o bloco vazio a copiar o que não é comunicação.
- **Alternativas consideradas:** copiar só na criação do Canvas (o problema original); sobrescrever sempre (apaga edição manual); campo único compartilhado entre os documentos (acopla versões e aprovações de documentos diferentes).
- **Consequências:** o Canvas só mostra a Declaração de outro usuário depois que ela for aprovada (o rascunho é privado do autor). Cada chamada de `/formularios` faz uma leitura a mais. Esvaziar o bloco o faz voltar a ser preenchido.
- **Referências:** `lib/canvasEstrategia.ts`, `components/projetos/documentacao/CanvasDocumento.tsx`, `app/api/projects/[projetoId]/formularios/route.ts`, `lib/validation/documentRevisionSchemas.ts`.
- **Revisar quando:** a Comunicação precisar de outras palavras-chave ou o cliente pedir vínculo explícito (botão "atualizar a partir da Declaração").

## ADR-115 — Gerente edita o cadastro da equipe do projeto; credenciais ficam com o administrador

- **Data:** 2026-11-24.
- **Status:** implementada (1.63.0); a parte de remuneração e horas foi substituída pela [ADR-128](#adr-128--gerente-altera-remuneração-e-horas-da-equipe-do-projeto) (1.74.0).
- **Contexto:** o pedido de 22/11/2026 (item 2.2) diz que o gerente, tipicamente um aluno, deveria editar os dados dele e dos integrantes da equipe, para não gerar trabalho ao professor (administrador). O gerente já tinha `projeto:equipe`, mas a tela de Stakeholders bloqueava quase todos os campos para quem não era admin, e as ações do servidor não auditavam as edições.
- **Escolha:** quem tem `projeto:equipe` edita nome, foto, telefone, endereço, observações, empresa, departamento e assinatura de membros ativos do mesmo projeto e instituição, os próprios dados e os contatos externos do projeto; cada edição é auditada. E-mail de login, cargos, papel de gerente, remuneração, horas, senha e situação da conta continuam só com o administrador, e a conta de um administrador não é editável pelo gerente.
- **Justificativa:** nome e contatos não concedem acesso; o e-mail é credencial, e trocá-lo sem verificação mudaria quem acessa a conta. Barrar contas de administrador impede que alguém edite o cadastro de quem tem mais poder.
- **Alternativas consideradas:** liberar todos os campos ao gerente (rejeitada: troca de conta sem verificação e autoelevação); manter só o administrador (rejeitada: é o trabalho extra que o pedido quer evitar).
- **Consequências:** nome, telefone e endereço ficam na conta, que pode estar em outros projetos da mesma instituição; por isso há auditoria (visível hoje só em `/audit`, de admin). `updateProjetoMemberAction` ainda não bloqueia no servidor `remuneracao`, `horasDiarias` e `hourlyRate` enviados por não admin (a tela do gerente não os envia); fechar isso exige revisar os outros chamadores.
- **Referências:** `app/actions/projetos.ts`, `app/actions/stakeholders.ts`, `services/auditoriaAdminService.ts`, `components/projetos/ProjetoStakeholdersClient.tsx`, `docs/matriz-acessos.md`, `__tests__/unit/actions/edicaoDePessoaNoProjeto.test.ts`.
- **Revisar quando:** o gerente precisar editar e-mail (exigiria fluxo com verificação) ou houver rótulos amigáveis para a auditoria.

## ADR-116 — Miniaturas de imagem geradas no servidor com sharp e guardadas no storage

- **Data:** 2026-11-26.
- **Status:** implementada (1.64.0).
- **Contexto:** a equipe relatou lentidão em "Fotos e Vídeos". Cada bloco da grade mostrava a foto original (no banco local, PNGs de 22 a 26 MB) por uma URL GET assinada que muda a cada pedido, então o navegador não reaproveitava o cache e baixava todas as fotos de novo a cada visita.
- **Escolha:** `GET /api/projects/:id/arquivos/:arquivoId?previa=1` devolve, pela origem do app, uma miniatura WebP de 480 px de largura (`imagemParaPrevia` em `services/arquivosProjetoService.ts`), com `Cache-Control: private, max-age=86400` e ETag. A miniatura é gerada com `sharp` na primeira visualização e guardada no storage ao lado do original (`<chave>.previa-480.webp`); as seguintes só a leem. Excluir o arquivo apaga também a miniatura. `sharp` passa a ser dependência direta (0.35.5, a mesma versão que o Next já instalava). Se a conversão falhar, a rota envia o original. Vídeos continuam pela URL assinada (precisam de requisições de intervalo) e a grade só monta o `<video>` quando o bloco chega perto da tela.
- **Justificativa:** no banco local a miniatura ficou de 21 a 29 KB contra 22 a 26 MB do original, com cerca de 300 ms de conversão só na primeira vez. Guardar no storage evita refazer a conversão a cada pessoa e a cada deploy. A URL estável na própria origem permite cache no navegador sem estender a validade das URLs assinadas.
- **Alternativas consideradas:** otimizador do `next/image` (rejeitada: busca a imagem sem a sessão do usuário, e a rota exige sessão); URL assinada com data arredondada para ficar estável (rejeitada: exigiria aumentar a validade das URLs para o cache valer); gerar a miniatura no navegador durante o envio (rejeitada: não cobre os arquivos já enviados).
- **Consequências:** o servidor do app lê o original do storage e gasta CPU na primeira visualização de cada foto. O tamanho de entrada fica limitado a 100 milhões de pixels (`limitInputPixels`). O cache privado de 1 dia faz quem perdeu o acesso ainda ver a miniatura já baixada no próprio navegador até expirar. A imagem Docker (Alpine) usa o binário `linuxmusl` do sharp, já listado no lockfile.
- **Referências:** `services/arquivosProjetoService.ts`, `app/api/projects/[projetoId]/arquivos/[arquivoId]/route.ts`, `components/arquivos/GradeArquivos.tsx`, `components/projetos/arquivos/ArquivosProjetoClient.tsx`, `__tests__/unit/services/arquivosProjetoPrevia.test.ts`.
- **Revisar quando:** a primeira visualização de muitas fotos pesar no servidor (gerar a miniatura no registro do envio, em fila) ou o file-service passar a servir os arquivos do projeto.

## ADR-117 — Camada de IA plugável, sem SDK de provedor, para o mapa mental

- **Data:** 2026-12-01.
- **Status:** implementada (1.65.0), fase 1 do SDD `docs/specs/mapa-mental-ia.md`.
- **Contexto:** o cliente usa o Mapify e pediu a mesma experiência no Operum: a IA lê as informações e os documentos do projeto e monta um mapa mental, que serve de base para o usuário montar a EAP à mão. O usuário pediu que a parte de IA seja *plug and play*, para conectar qualquer provedor. Até aqui o Operum não tinha nenhuma integração de IA.
- **Escolha:** um contrato único, `ProvedorIa.gerarTexto(pedido): AsyncIterable<string>` (`lib/ia/tipos.ts`), e um registro de adaptadores (`lib/ia/registro.ts`). Dois protocolos cobrem o mercado: a Messages API da Anthropic e o Chat Completions compatível com OpenAI, usado por OpenAI, Gemini, Groq, OpenRouter, DeepSeek, Mistral, Ollama e LM Studio (presets só mudam a URL base). Os adaptadores usam `fetch` e leem o SSE em `lib/ia/sse.ts`. A configuração vem do ambiente e passa por `resolverConfigIa(tenantId)`, que na fase 2 consultará antes a configuração da instituição. A IA responde em Markdown hierárquico com citações `[Fn]`, guardado em `MapaMental.markdown`; a árvore e o layout são derivados no navegador, enquanto o texto chega.
- **Justificativa:** sem SDKs, não há dependência nova de produção, e um provedor novo é um arquivo. Os dois protocolos atendem praticamente todos os provedores e os modelos locais. Markdown é o formato que os modelos produzem com mais estabilidade e que pode ser interpretado parcialmente durante o streaming; também é exportável e reaproveitável nas fases de chat e edição. Gerar no servidor, gravar o resultado e transmitir mantém a chave fora do navegador e permite guardar o que chegou mesmo se a geração for cancelada.
- **Alternativas consideradas:** Vercel AI SDK ou SDKs oficiais (rejeitada: dependências de produção por provedor e versões a acompanhar, para um uso que só precisa de texto em streaming); saída em JSON estruturado (rejeitada: não pode ser desenhada antes de terminar e falha com mais frequência em modelos menores); usar a API do Mapify (rejeitada: devolve só imagem e link de edição no Mapify, sem o mapa dentro do Operum, e cobra créditos por geração); gerar a EAP direto pela IA (fora do escopo pedido: o usuário monta a EAP).
- **Consequências:** os documentos selecionados saem do Operum para o provedor configurado; a tela informa o provedor antes de gerar, e Avaliação de R.H., Registro de Stakeholders, Capa e EAP nunca são enviados. Recursos específicos de um provedor (ferramentas, cache de prompt, saída estruturada) não são usados enquanto o contrato for só texto. O custo de uso fica com quem contrata o provedor; ainda não há limite por instituição.
- **Referências:** `lib/ia/`, `lib/mapaMental/`, `services/mapaMentalService.ts`, `app/api/projetos/[projetoId]/mapas-mentais/route.ts`, `components/mapaMental/`, `prisma/migrations/20261201120000_mapa_mental`, SDD `docs/specs/mapa-mental-ia.md`.
- **Revisar quando:** a fase 2 (provedor por instituição, com chave cifrada) for implementada; um provedor relevante não tiver API compatível com nenhum dos dois protocolos; o uso exigir limite de custo por instituição.

## ADR-118 — Conexões de IA por instituição em ordem de uso, com reserva, chave cifrada e hosts liberados

- **Data:** 2026-12-01.
- **Status:** implementada (1.65.0), fase 2 do SDD `docs/specs/mapa-mental-ia.md`. O escopo "por instituição" foi substituído pelo "por projeto" na [ADR-133](#adr-133--ia-configurada-por-projeto-e-não-por-instituição); ordem de uso, reserva, cifra e hosts liberados continuam valendo.
- **Contexto:** o usuário pediu para trocar as chaves de IA dentro do sistema, sem editar o `.env` do servidor, e depois para ter mais de um provedor. O Operum é multi-instituição: cada instituição pode querer os próprios provedores e pagar o próprio uso. A ADR-117 já previa que `resolverConfigIa(tenantId)` consultaria a instituição antes do ambiente.
- **Escolha:** tabela `IaConexao` (várias por instituição) com nome, provedor, modelo, URL, limite de tokens, ativo, **ordem de uso**, último teste e a chave de API cifrada com AES-256-GCM (`lib/ia/cifra.ts`). A chave mestra é `IA_CHAVE_CIFRA` (32 bytes) ou, sem ela, derivada de `SESSION_SECRET` por HKDF com contexto próprio. Só o administrador lê e altera, em `/admin/inteligencia-artificial`; a tela só sabe se há chave salva: nem o final dela é exibido. `resolverCandidatosIa(tenantId, { conexaoId })` monta a lista de tentativas: a conexão escolhida (seletor de modelo do Mapa mental, guardada no mapa), as ativas pela ordem de uso e, por último, o ambiente; `gerarComReserva` usa a primeira e passa para a próxima se ela falhar antes de mandar texto. Uma conexão nova do mesmo provedor pode reaproveitar a chave cifrada de outra (outro modelo, sem redigitar). A URL própria (serviço compatível com OpenAI, Ollama, LM Studio) só aceita hosts listados pelo operador em `IA_HOSTS_PERMITIDOS`. Criar, editar, reordenar e excluir entram em `AuditLog` sem a chave. Nesta mesma entrega (não publicada), a configuração única (`TenantIaConfig`) e depois a conexão "padrão" foram substituídas pela ordem; as migrations `20261201170000_ia_conexoes` e `20261201190000_ia_conexoes_ordem` convertem o que estiver salvo.
- **Justificativa:** cifrar no banco evita chaves em claro em backups e consultas; AES-GCM detecta adulteração. Derivar de `SESSION_SECRET` permite usar sem configurar nada novo. A ordem com reserva deixa o Mapa mental funcionando quando um provedor recusa a chave, estoura o limite ou sai do ar, e o administrador decide a preferência (por custo ou qualidade) com um arrastar. Só falhas antes do primeiro texto trocam de provedor: emendar respostas de dois modelos produziria um mapa incoerente. A lista de hosts impede que um administrador de instituição faça o servidor acessar a rede interna (SSRF, por exemplo `169.254.169.254` ou serviços do Docker), já que é o servidor quem chama a URL.
- **Alternativas consideradas:** cofre externo (Vault, KMS) (rejeitada por enquanto: infraestrutura nova para poucos segredos por instituição); chave só no ambiente (rejeitada: o pedido é trocar pelo sistema); configuração única ou uma conexão "padrão" sem reserva (substituídas nesta entrega pelos pedidos de mais provedores e de ordem); permitir qualquer URL com bloqueio de IPs privados por DNS (rejeitada: sujeita a DNS rebinding e mais complexa que uma lista explícita); mostrar a chave salva para conferência (rejeitada: basta o final).
- **Consequências:** trocar `IA_CHAVE_CIFRA` (ou `SESSION_SECRET`, sem ela) invalida as chaves salvas; essas conexões saem da ordem até a chave ser informada de novo. Uma conexão cujo último teste falhou, ou que falhou numa geração real, sai da frente da fila (fica depois do padrão do servidor), sem perder a posição configurada: ao ser corrigida e testada, volta ao lugar. Uma falha passageira (ex.: limite de uso) também a tira da frente até alguém testar. Uma falha da 1ª conexão atrasa a resposta até a próxima responder. Cada uso da IA lê as conexões ativas da instituição. Limite de custo por instituição fica para depois.
- **Referências:** `lib/ia/cifra.ts`, `lib/ia/catalogo.ts`, `lib/ia/config.ts`, `services/iaConfigService.ts`, `app/actions/iaConfig.ts`, `app/admin/inteligencia-artificial/page.tsx`, `components/admin/ia/`, `components/mapaMental/FormNovoMapa.tsx`, `prisma/migrations/20261201150000_tenant_ia_config`, `prisma/migrations/20261201170000_ia_conexoes`.
- **Revisar quando:** houver cofre de segredos na infraestrutura; for preciso limitar custo por instituição; aparecer provedor que exija autenticação diferente de chave estática.

## ADR-119 — Mapa mental com árvore de ids estáveis e importação para a EAP só por acréscimo

- **Data:** 2026-12-02.
- **Status:** implementada (1.66.0), épicos E0, E1 e E2 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md`.
- **Contexto:** o cliente tria o mapa e cria a EAP a partir dele. O mapa era só Markdown, com identificação por posição, o que não permite ligar um tópico a um item da EAP. A EAP do Operum cria sprint para cada fase e card para cada folha. O SDD deixava em aberto D1 (ramo vira fase), D2 (checklist), D3 (forma dos ids) e D8 (onde fica o botão); o usuário mandou seguir o SDD, e foram adotadas as recomendações.
- **Escolha:** `MapaMental.arvore` (JSON) passa a ser a fonte do editor, com o Markdown derivado. A importação calcula um plano puro, mostrado na prévia e recalculado na aplicação: ramos principais viram fases (D1), o que passa do nível máximo vira checklist na descrição (D2), o botão fica na barra do mapa (D8). Só acrescenta nós; mescla por vínculo gravado ou título normalizado; a aplicação roda numa transação com a trava da sincronização EAP ↔ sprints e confere a versão da EAP. A IA não participa.
- **Justificativa:** JSON com ids é o formato que sustenta vínculo, triagem com rastro e comentários sem poluir o texto enviado à IA (D3, alternativa A). Recalcular no servidor evita aplicar um plano desatualizado ou adulterado. Só acrescentar é reversível na tela da EAP e não arrisca custos e tempos existentes.
- **Alternativas consideradas:** Markdown anotado com ids (rejeitada: polui prompts e exportação); sincronização contínua mapa ↔ EAP (rejeitada: a equipe monta a EAP e a ajusta lá); substituir a EAP (rejeitada: destrutivo); criar sprints e cards direto pela importação (rejeitada: a sincronização existente já faz isso com as mesmas regras de quem edita a EAP).
- **Consequências:** levar um mapa cria sprints e cards reais; desfazer é excluir na EAP. Inserir no meio renumera códigos (os dados acompanham o item; textos escritos à mão não). Se a sincronização falhar depois da gravação, os itens ficam na EAP e a tela orienta sincronizar.
- **Referências:** `lib/mapaMental/arvore.ts`, `lib/mapaMental/eapPlano.ts`, `lib/mapaMental/exportar.ts`, `services/mapaEapService.ts`, `services/wbsService.ts` (`acrescentarNosNaEap`), `components/mapaMental/LevarParaEap.tsx`, `prisma/migrations/20261202090000_mapa_mental_arvore`.
- **Revisar quando:** houver aprovação de versões do mapa (E6, decidir se só aprovado vai à EAP); a equipe pedir para o ramo virar item sem sprint; for preciso desfazer uma importação em lote.

## ADR-120 — Histórico do mapa mental por cópias da árvore e estilo gravado na própria árvore

- **Data:** 2026-12-02.
- **Status:** implementada (1.66.0).
- **Contexto:** o cliente pediu para guardar o mapa com as modificações, "como temos nos outros documentos", e o usuário pediu formatos e estilos como os do Mapify. O mapa é salvo sozinho a cada pausa na edição.
- **Escolha:** tabela `MapaMentalVersao` com a árvore inteira por versão; versões automáticas (geração, edição agrupada por autor em 10 min, importação para a EAP, restauração) e versões com nome sujeitas à aprovação de documentos; limite de 100 por mapa, sem descartar as salvas com nome. Restaurar registra uma versão nova e mantém os vínculos com a EAP. O estilo é parte da árvore, então é versionado junto.
- **Justificativa:** a cópia inteira é simples de restaurar e comparar, e a árvore é pequena. O agrupamento evita uma versão por pausa. Os vínculos refletem o que já existe na EAP, que restaurar o mapa não desfaz.
- **Alternativas consideradas:** guardar só diferenças (rejeitada: restauração mais frágil); versionar apenas quando o usuário pedir (rejeitada: o pedido é não perder modificações); estilo em coluna separada (rejeitada: não acompanharia versões nem exportação).
- **Consequências:** o banco cresce com mapas muito editados, dentro do limite. A aprovação de uma versão não bloqueia levar o mapa à EAP.
- **Layout e fontes:** as seis estruturas são calculadas por código próprio (`layout.ts`), sem biblioteca de diagramas, para a tela e a exportação desenharem a mesma coisa. As fontes vêm do `next/font`, servidas pelo próprio Operum, sem chamada do navegador a terceiros.
- **Referências:** `services/mapaVersaoService.ts`, `lib/mapaMental/diferencas.ts`, `lib/mapaMental/estilo.ts`, `components/mapaMental/HistoricoVersoes.tsx`, `prisma/migrations/20261202110000_mapa_mental_versoes`.
- **Revisar quando:** a equipe decidir que só versão aprovada pode ir à EAP; o volume de versões pesar no banco.

## ADR-121 — Autoria da triagem carimbada pelo servidor dentro da árvore do mapa

- **Data:** 2026-12-02.
- **Status:** implementada (1.67.0), épico E3 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md`.
- **Contexto:** a equipe usa a triagem para decidir o que entra no projeto e precisa saber quem decidiu e por quê. O mapa é salvo inteiro pelo navegador.
- **Escolha:** `motivo` e `decisao` ficam no próprio tópico (árvore JSON). O servidor compara com o gravado e carimba autor e hora das decisões novas; o motivo é obrigatório na tela ao descartar.
- **Justificativa:** acompanha o tópico em histórico, restauração e ações da IA sem tabela nova. Carimbar no servidor impede atribuir decisão a outra pessoa.
- **Alternativas consideradas:** tabela `MapaMentalTopicoMeta` (rejeitada por ora: duplicaria o versionamento); confiar no autor enviado pelo navegador (rejeitada: forjável).
- **Consequências:** o motivo obrigatório é regra da tela; marcas anteriores ficam sem autor. Não há registro separado de cada mudança de ideia além das versões do mapa.
- **Referências:** `lib/mapaMental/decisoes.ts`, `services/mapaMentalService.ts`, `components/mapaMental/ResumoTriagemPainel.tsx`.
- **Revisar quando:** entrarem comentários por tópico (E7) ou for exigida a trilha completa de decisões.

## ADR-122 — Texto de PDF extraído no servidor, sob demanda, com cache no storage

- **Data:** 2026-12-02.
- **Status:** implementada (1.69.0), épico E5 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md`.
- **Contexto:** a equipe quer gerar o mapa a partir de pesquisas em PDF e de textos soltos.
- **Escolha:** `pdfjs-dist` (dependência já existente) no processo do app, só para os PDFs escolhidos, com limites de 20 MB, 200 páginas, 150 mil caracteres e 30 s, sem executar conteúdo nem buscar recursos externos. O texto é guardado ao lado do arquivo no storage. Texto colado fica nas opções do mapa. PDFs nunca vêm marcados.
- **Justificativa:** não acrescenta dependência, serviço nem migration; o arquivo é imutável, então o cache não envelhece. Pesquisas podem conter dados pessoais, por isso a escolha é explícita.
- **Alternativas consideradas:** extrair no envio (rejeitada: processaria arquivos que nunca serão usados); tabela de textos no banco (rejeitada por ora: exige migration); OCR para digitalizados (fora de escopo); links da web como fonte (adiada por risco de SSRF, D10).
- **Consequências:** a primeira geração com um PDF grande demora mais e usa memória do app; digitalizações sem texto são recusadas. O conteúdo escolhido é enviado ao provedor de IA configurado.
- **Referências:** `services/textoArquivoService.ts`, `lib/pdf/extrairTexto.ts`, `services/mapaMentalService.ts`.
- **Revisar quando:** houver fila de jobs para extração, pedido de OCR ou de outros formatos (DOCX).

## ADR-123 — Nota e responsável na árvore do mapa; comentários em tabela própria

- **Data:** 2026-12-02.
- **Status:** implementada (1.70.0), épico E7 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md`.
- **Contexto:** a equipe precisa anotar, distribuir e discutir tópicos do mapa.
- **Escolha:** nota e responsável como campos do nó na árvore canônica; comentários em `MapaMentalComentario`, ligados ao id estável do tópico. Comentar exige só ler o mapa; atribuir exige editá-lo, e o servidor confere o membro. O campo de menção dos cards virou componente compartilhado.
- **Justificativa:** nota e responsável são conteúdo do mapa e herdam salvamento, versões e conflito de edição sem código novo. Comentário é conversa: não deve sumir ao desfazer ou restaurar, e quem não edita o mapa precisa participar. O `Comment` dos cards exige um card e pertence ao serviço de sprints.
- **Alternativas consideradas:** generalizar `Comment` (rejeitada: tornaria `cardId` opcional num modelo de outro serviço); comentários dentro da árvore (rejeitada: exigiria permissão de edição e geraria conflitos de versão); tabela própria para nota e responsável (rejeitada: duplicaria o histórico).
- **Consequências:** exige migration. Um tópico excluído, ou reescrito pela IA com outro texto, deixa seus comentários sem lugar na tela (continuam no banco). Comentários não são atualizados em tempo real: recarregam ao abrir o mapa, o painel e depois de comentar.
- **Referências:** `lib/mapaMental/colaboracao.ts`, `services/mapaColaboracaoService.ts`, `components/mapaMental/PainelTopico.tsx`, `components/ui/Mencoes.tsx`.
- **Revisar quando:** houver pedido de resposta em sequência, edição de comentário, atualização em tempo real ou comentários no MCP (E8).

## ADR-124 — Imagens finais dos serviços sem o pnpm do corepack

- **Data:** 2026-12-03.
- **Status:** implementada (1.67.1).
- **Contexto:** o deploy da 1.67.0 falhou no Trivy. O estágio final dos sete serviços roda `pnpm install`, e o corepack deixava em `/root/.cache/node/corepack` o pnpm 12.26.0 com um `tar` 7.5.24 vulnerável. O Alpine da imagem base também trazia um BusyBox com correção já publicada.
- **Escolha:** remover o cache do corepack na mesma camada do install e atualizar `busybox`, `busybox-binsh` e `ssl_client` junto de `libcrypto3` e `libssl3`.
- **Justificativa:** nenhum entrypoint, comando ou healthcheck usa pnpm em runtime. Remover elimina a classe de alertas das dependências embutidas no gerenciador, como já era feito com o npm.
- **Alternativas consideradas:** exceção no `.trivyignore` (rejeitada: há como tirar o arquivo da imagem); trocar a versão do pnpm (não resolve enquanto ele embutir um `tar` afetado).
- **Consequências:** não há `pnpm` utilizável dentro dos contêineres dos serviços. Os `package.json` dos serviços seguem sem `packageManager`, então o build das imagens usa o pnpm mais recente do corepack, diferente do CI; fixar a versão é pendência.
- **Referências:** `*/Dockerfile`, `.github/workflows/services-validation.yml`.
- **Revisar quando:** algum processo precisar de pnpm em runtime ou o `packageManager` dos serviços for fixado.

## ADR-125 — Mapa mental pelo MCP através de rotas internas do app

- **Data:** 2026-12-03.
- **Status:** implementada (1.71.0), épico E8 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md`.
- **Contexto:** o MCP fala só com o api-gateway, e o mapa mental (documentos, fontes, EAP) vive no app, com acesso direto ao banco.
- **Escolha:** rotas internas no app, repassadas pelo gateway, reutilizando os serviços da tela. O assistente envia Markdown; o servidor reconcilia com a árvore gravada. Selo "criado por MCP" (D5); sem fila de pedidos (D6).
- **Justificativa:** permissões, exclusões de fontes, conflito de versão e histórico ficam com uma única implementação. É o mesmo caminho do orçamento e dos custos de tarefa.
- **Alternativas consideradas:** MCP acessar o banco (rejeitada: o MCP só fala com o gateway); mover o mapa para um microsserviço (rejeitada: duplicaria o domínio de documentos); enviar a árvore JSON pelo MCP (rejeitada: grande e fácil de corromper).
- **Consequências:** renomear ou mover um tópico pelo MCP gera tópico novo; por isso a perda de anotações pede confirmação. O texto das fontes sai para o cliente que o usuário conectou.
- **Referências:** `app/api/internal/mind-maps/`, `lib/rotaInternaMapas.ts`, `mcp-server/src/tools/mindMaps.ts`, `services/mapaMentalService.ts`.
- **Revisar quando:** a fila de pedidos (D6) for decidida ou o limite de uso de IA for definido.

## ADR-126 — Conversa do mapa por pessoa, com sugestões aplicadas no navegador

- **Data:** 2026-12-03.
- **Status:** implementada (1.72.0), épico E9 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md`.
- **Contexto:** a equipe quer perguntar sobre o mapa sem risco de alterá-lo e ver uma mudança antes de aceitá-la.
- **Escolha:** conversa própria de cada pessoa em tabela separada, curta; sugestões em texto no fim da resposta, aplicadas só por clique pelo editor; pedido de mudança com prévia local. Perguntar exige `documentos:editar`.
- **Justificativa:** a rota de perguntas não tem caminho de escrita no mapa; aplicar pelo editor reaproveita desfazer, conflito e histórico. A permissão acompanha quem já pode gastar a IA da instituição, enquanto o limite de uso não é decidido.
- **Alternativas consideradas:** conversa compartilhada pela equipe (não escolhida: comentários por tópico já cobrem a discussão); chamada de ferramentas do provedor para sugestões (rejeitada: nem todo provedor suportado oferece); liberar perguntas para quem só visualiza (adiada até existir limite de uso).
- **Consequências:** quem só visualiza não usa o chat. Resposta interrompida não é guardada. Um modelo que ignore o formato responde sem botões de sugestão.
- **Referências:** `lib/mapaMental/chat.ts`, `services/mapaChatService.ts`, `components/mapaMental/ChatMapa.tsx`, `PreviaMudanca.tsx`.
- **Revisar quando:** o limite de uso da IA for definido.

## ADR-127 — Página da web lida pelo servidor, uma vez, com proteção contra SSRF

- **Data:** 2026-12-03.
- **Status:** implementada (1.73.0). Revê a recomendação D10 do SDD `docs/specs/mapa-mental-eap-e-proximos-passos.md` (adiar links), a pedido do usuário.
- **Contexto:** a equipe quer usar páginas públicas como fonte do mapa. O app roda na rede interna, junto dos outros serviços.
- **Escolha:** download no próprio app, com as regras já usadas no anexo por URL do mcp-server, e cópia do texto no mapa na hora da geração. Extração própria de texto, sem navegador.
- **Justificativa:** conferir o IP na conexão resiste a DNS rebinding; guardar a cópia mantém as citações verificáveis mesmo se a página mudar.
- **Alternativas consideradas:** continuar só com texto colado (era a recomendação D10); reler a página a cada ação (rejeitada: conteúdo mudaria sob as citações e repetiria o risco); navegador sem interface para páginas com JavaScript (rejeitada: peso e superfície de ataque).
- **Consequências:** páginas com login ou renderizadas só no navegador não funcionam. A regra de SSRF existe em dois pacotes (app e mcp-server) e precisa ser mantida nos dois. O conteúdo da página vai para o provedor de IA como dado delimitado, sujeito às mesmas ressalvas de injeção de instruções das outras fontes.
- **Referências:** `lib/web/baixarPagina.ts`, `lib/web/textoDaPagina.ts`, `services/textoPaginaService.ts`, `__tests__/unit/security/paginaWeb.test.ts`.
- **Revisar quando:** for exigida lista de domínios permitidos por instituição ou leitura de páginas que dependem de JavaScript.

## ADR-128 — Gerente altera remuneração e horas da equipe do projeto

- **Data:** 2026-12-04.
- **Status:** implementada (1.74.0). Substitui, na [ADR-115](#adr-115--gerente-edita-o-cadastro-da-equipe-do-projeto-credenciais-ficam-com-o-administrador), a regra de que remuneração e horas eram só do administrador.
- **Contexto:** pedido do cliente em 04/12/2026: permitir que o gerente altere os valores de remuneração da equipe. A tela bloqueava os campos; `updateProjetoMemberAction` já não os barrava no servidor.
- **Escolha:** quem tem `projeto:equipe` altera remuneração mensal e horas por dia (de que saem os valores por dia, hora e minuto) da equipe ativa, inclusive os próprios, e dos externos do projeto. A conta de um administrador continua fora. Toda mudança de valor é auditada com antes e depois.
- **Justificativa:** atende o pedido sem dar acesso a credenciais ou papéis; a auditoria permite ao administrador conferir, já que os valores entram no custo da planilha.
- **Alternativas consideradas:** liberar só a remuneração, sem as horas (rejeitada: os dois definem o valor/hora e ficam na mesma seção); permissão separada para valores (não pedida).
- **Consequências:** o gerente influencia o custo do projeto, inclusive pelo próprio valor/hora.
- **Referências:** `components/projetos/ProjetoStakeholdersClient.tsx`, `app/actions/projetos.ts`, `app/actions/stakeholders.ts`, `docs/matriz-acessos.md`.
- **Revisar quando:** for exigida aprovação do administrador ou uma permissão própria para valores.

## ADR-129 — Gerente atribui os cargos (funções) da equipe do projeto

- **Data:** 2026-12-09.
- **Status:** implementada (1.75.0). Substitui, na [ADR-115](#adr-115--gerente-edita-o-cadastro-da-equipe-do-projeto-credenciais-ficam-com-o-administrador), a regra de que cargos eram só do administrador.
- **Contexto:** pedido do usuário em 09/12/2026: o gerente de projeto deve poder alterar as funções dos membros da equipe. A tela desabilitava o campo e tanto `updateProjetoMemberAction` quanto o gateway (`services/apiAuthorization.ts`) recusavam `cargos` de quem não era admin.
- **Escolha:** quem tem `projeto:equipe` atribui os cargos dos membros ativos do projeto e dos externos, pela tela, pela server action e pela API (`/projects/:id/members`). O papel de gerente (`isGerente`, `projectRole`, `role`) continua só do administrador, e "Gerente de Projeto" é descartado da lista de cargos (acompanha o papel). A conta de um administrador continua fora.
- **Justificativa:** as funções ligam-se ao membro por projeto (`UserProjectFuncao`) e o gerente já tem todas as permissões nesse projeto; atribuí-las não escala o acesso dele nem alcança outros projetos. O que concede gerência segue barrado.
- **Alternativas consideradas:** manter só o administrador (rejeitada: é o pedido); liberar também o papel de gerente (não pedido e é autoelevação).
- **Consequências:** o gerente pode criar uma função nova no catálogo da instituição, ao digitar um nome inexistente; ela nasce sem permissões e o administrador as define depois. Uma função existente com permissões definidas passa a valer, neste projeto, para quem o gerente a atribuir.
- **Referências:** `components/projetos/ProjetoStakeholdersClient.tsx`, `app/actions/projetos.ts`, `services/apiAuthorization.ts`, `docs/matriz-acessos.md`, `__tests__/unit/actions/edicaoDePessoaNoProjeto.test.ts`, `__tests__/unit/services/apiAuthorization.test.ts`.
- **Revisar quando:** o gerente não puder criar funções novas no catálogo ou houver permissão própria para cargos.

## ADR-130 — Gerente ajusta as permissões dos membros no próprio projeto

- **Data:** 2026-12-09.
- **Status:** implementada (1.76.0). Altera a regra de 30/09/2026 (SDD 5.1) de que só o administrador define permissões, apenas para o ajuste por usuário dentro de um projeto.
- **Contexto:** pedido do usuário em 09/12/2026 para o gerente poder modificar as permissões dos usuários do projeto. As actions de `app/actions/permissoes.ts` exigiam administrador em tudo.
- **Escolha:** quem tem `projeto:equipe` lê e grava os ajustes (GRANT/DENY/herdar) do escopo do projeto, de membros ativos da mesma instituição. O gerente é um cargo de confiança que atua apenas no próprio projeto (o sistema não limita a quantidade de gerentes por projeto); por isso não há trava para a própria conta nem para conceder o que ele tem. Fica fora a conta de administrador. As permissões das funções e os ajustes gerais (sem projeto) continuam só do administrador. Cada ajuste é auditado com `porGerente`.
- **Justificativa:** as permissões das funções e os ajustes globais valem fora do projeto; o ajuste do projeto fica contido nele, onde o gerente já tem todas as permissões. O gerente é de confiança e já tem todas as permissões no projeto, então travar a própria conta ou limitar o que ele concede só atrapalharia; a conta de administrador fica fora porque tem mais poder que ele.
- **Alternativas consideradas:** liberar também as funções (rejeitada: afeta a instituição inteira); travas contra autoajuste, outro gerente e concessão do que ele não tem (propostas inicialmente e retiradas a pedido: o gerente é um cargo de confiança).
- **Consequências:** o ajuste do projeto é aplicado por último na resolução e vence um GRANT/DENY global do administrador sobre aquele membro, naquele projeto. O gerente também pode retirar (DENY) permissões de membros comuns. A API/MCP não expõe esse ajuste; só a tela.
- **Referências:** `app/actions/permissoes.ts`, `components/projetos/ProjetoStakeholdersClient.tsx`, `components/permissoes/PermissoesUsuario.tsx`, `docs/matriz-acessos.md`, `__tests__/unit/app/actions/permissoes.test.ts`.
- **Revisar quando:** o administrador precisar travar permissões que o gerente não pode sobrescrever.

## ADR-131 — Pacote de projeto (.zip) para levar projetos entre instituições

- **Data:** 2026-12-11.
- **Status:** implementada (1.77.0).
- **Contexto:** pedido do usuário em 11/12/2026: exportar projetos com todas as dependências (usuários, partes interessadas, documentos etc.) e importá-los em outra instituição. O MCP já tinha `operum_export_project`/`operum_import_project`, mas só com tarefas, sprints, equipe e metadados de anexos (formato `operum-project/v1`), sem documentos, atas, EAP, planilha, mapas mentais nem arquivos.
- **Escolha:** pacote `.zip` (`operum-pacote/v1`) com `dados.json` (linhas com os ids de origem, catálogos de pessoas, funções, departamentos, tags, contatos e modelos de EAP) e os arquivos do MinIO em `arquivos/`. Feito no monolito, direto no Prisma (`services/pacoteProjeto/`), com uma lista única de tabelas (`tabelas.ts`) que guia a exportação e a importação. Só o operador da plataforma (ADR-060), conferido no banco a cada chamada. A importação cria ids novos para tudo, casa pessoas pelo e-mail e funções/departamentos/modelos pelo nome, grava os arquivos no storage antes e o banco numa transação única (falha no banco apaga o que foi enviado). Contas novas entram como `member`, `forcePasswordChange` e hash de senha aleatório descartado; nunca como admin. Referências a ids e URLs do storage dentro de JSON/textos são reescritas.
- **Justificativa:** o usuário escolheu a abrangência completa, as contas criadas por e-mail e os arquivos dentro do pacote. Os dados vivem em tabelas do monolito, então ler/gravar pelo Prisma evita dezenas de chamadas pelo gateway e permite a transação única. Exportar sem exigir que a instituição de destino já tenha tudo evita um passo manual.
- **Alternativas consideradas:** estender o JSON do MCP (rejeitada: sem arquivos e dependente de permissões por projeto, não cobre documentos); só metadados de arquivos (rejeitada pelo usuário); só casar pessoas existentes ou importar como contatos externos (rejeitadas pelo usuário em favor de criar as contas que faltam). Não houve comparação com outra tecnologia de zip além de `fflate`, escolhida por rodar em fluxo e sem dependências nativas.
- **Consequências:** a rota `/api/admin/pacotes-projeto/*` fica fora do `proxy.ts` (que armazena o corpo em memória até 10 MB e truncaria o upload) e faz a própria autenticação. O corpo do import vai para um arquivo temporário em `/tmp`. Ficam fora do pacote: rascunhos, notificações, auditoria, recibos de salvamento, estado da sincronização EAP↔planilha (refeito no destino), conexões de IA e tudo que estava excluído. Cronômetros em andamento viram lançamentos encerrados. A importação não é idempotente: repetir cria uma segunda cópia ("(importado)"). Mapas mentais e documentos guardam ids dentro de JSON; só ids no formato `cuid` presentes no pacote são trocados. Avatares e assinaturas só são copiados para contas criadas; quem já existe no destino mantém os seus.
- **Referências:** `lib/pacoteProjeto.ts`, `services/pacoteProjeto/`, `app/api/admin/pacotes-projeto/`, `app/admin/transferencia/`, `components/admin/AdminTransferenciaClient.tsx`, `__tests__/unit/pacoteProjeto.test.ts`.
- **Revisar quando:** houver necessidade de reimportar sem duplicar (idempotência por id de origem), de pacotes acima de 1 GB (envio direto ao storage em vez de passar pelo app) ou de exportação/importação pelo operador via MCP.

## ADR-132 — Administrador e gerente redefinem a senha de quem está na equipe do projeto

- **Data:** 2026-12-22.
- **Status:** implementada (1.78.0).
- **Contexto:** pedido do usuário em 21/12/2026 (lista de ajustes): a pessoa perde o acesso ao e-mail, esquece a senha ou sai do curso, e a instituição precisa trocar a senha sem a autorização dela. Até então só o administrador alterava senha, pela tela de usuários (e-mail de login, senha e conta eram do administrador, `docs/matriz-acessos.md`).
- **Escolha:** nova action `redefinirSenhaDaEquipeAction` (`app/actions/senhaEquipe.ts`). Quem tem `projeto:equipe` no projeto (administrador e gerente) define uma nova senha para membro interno ou externo com login (`Stakeholder.userId`) daquele projeto, da mesma instituição. A troca usa o caminho administrativo do auth-service (`PATCH /auth/admin/users/:id`, com chave interna), que grava o hash, incrementa `tokenVersion` e revoga PATs e conexões OAuth; o schema ganhou `forcePasswordChange`, que por padrão fica ligado. O gerente não age sobre administrador nem sobre o operador da plataforma, e ninguém age sobre a própria conta por esse caminho. A senha não entra na auditoria (`USUARIO_SENHA_REDEFINIR`, com `porGerente`).
- **Justificativa:** o gerente já gerencia a equipe e as permissões dela (ADR-128 a 130); sem este caminho, o administrador precisa ser acionado a cada aluno que sai. Limitar o alvo à equipe do projeto e barrar contas com mais poder impede usar a troca para assumir uma conta de administrador.
- **Alternativas consideradas:** liberar o PATCH de usuário do auth-service ao gerente (rejeitada: o serviço não conhece papéis de projeto e abriria todos os campos); enviar link de redefinição (não atende o caso em que a pessoa não tem mais o e-mail); senha gerada só pelo servidor, sem o gerente escolher (não há envio por e-mail para entregá-la, então o gerente copia e repassa).
- **Consequências:** o gerente passa a conhecer a senha provisória que definiu até a pessoa trocá-la (por isso a troca no próximo acesso vem ligada). Externo sem login continua sem senha: precisa antes de um login, criado pelo administrador. A ação vale só pelas telas; API e MCP não a expõem.
- **Referências:** `app/actions/senhaEquipe.ts`, `lib/authClient.ts`, `auth-service/src/admin/admin.dto.ts`, `components/projetos/RedefinirSenhaEquipe.tsx`, `docs/matriz-acessos.md`, `__tests__/unit/app/actions/senhaEquipe.test.ts`.
- **Revisar quando:** houver envio de e-mail para a pessoa (link de redefinição ou aviso de que a senha mudou) ou necessidade de aprovação do administrador para a troca feita por gerente.

## ADR-133 — IA configurada por projeto, e não por instituição

- **Data:** 2026-12-22.
- **Status:** implementada (1.78.0). Substitui o escopo de instituição da [ADR-118](#adr-118--conexões-de-ia-por-instituição-em-ordem-de-uso-com-reserva-chave-cifrada-e-hosts-liberados).
- **Contexto:** a lista de ajustes de 21/12/2026 pediu que o menu de Inteligência artificial fosse uma configuração por projeto. O usuário confirmou em 22/12/2026: a configuração do projeto **substitui** a da instituição (não é exceção sobre um padrão), o **gerente** também configura e as conexões já cadastradas podem ser **removidas**.
- **Escolha:** `IaConexao` ganha `projectId` (obrigatório, `ON DELETE CASCADE`). Cada projeto tem as próprias conexões, ordem de uso, testes e chaves cifradas. A tela passa para `/projetos/:id/inteligencia-artificial` (menu do projeto, ao lado de "Editar projeto"); o endereço antigo `/admin/inteligencia-artificial` redireciona para `/projetos` e o item sai do menu de Administração. `resolverCandidatosIa(projectId)` lê só as conexões do projeto; o padrão do servidor (`IA_*`) segue como último recurso. Quem configura é quem tem `projeto:editar` (administrador e gerente, pelos padrões; uma função personalizada com essa permissão também). A migration `20261222120000_ia_conexoes_por_projeto` apaga as conexões existentes, que eram da instituição e não têm projeto, e com elas as chaves cifradas.
- **Justificativa:** projetos diferentes podem usar provedores, modelos e cobranças diferentes (cada projeto paga o seu uso); o gerente é quem responde pelo projeto e não deve depender do administrador da instituição para trocar uma chave. Sem herança, o que o projeto usa fica evidente numa só tela.
- **Alternativas consideradas:** manter a da instituição e permitir sobrescrever por projeto (não escolhida pelo usuário; mais fontes para entender "qual IA está em uso"); migrar as conexões antigas copiando-as para cada projeto (rejeitada: multiplicaria chaves sem decisão de ninguém; o usuário autorizou remover); permissão própria `projeto:ia` (adiada: `projeto:editar` já cobre admin e gerente sem mexer no catálogo de permissões).
- **Consequências:** cada projeto precisa conectar o seu provedor; sem isso o Mapa mental usa só o padrão do servidor, se existir, ou avisa que a IA não está configurada. Mapas já gerados que guardam a conexão usada não se afetam (o registro é histórico). Excluir o projeto (exclusão lógica) mantém as conexões ocultas. Auditoria das ações `IA_CONEXAO_*` leva o `projectId`. Exportar/importar projeto entre instituições não leva conexões nem chaves.
- **Referências:** `prisma/migrations/20261222120000_ia_conexoes_por_projeto`, `lib/ia/config.ts`, `services/iaConfigService.ts`, `app/actions/iaConfig.ts`, `app/projetos/[projetoId]/inteligencia-artificial/page.tsx`, `components/layout/ProjectSidebar.tsx`.
- **Revisar quando:** várias instituições quiserem um provedor comum a todos os projetos (volta a pergunta do padrão por instituição); o custo por projeto precisar de limite.


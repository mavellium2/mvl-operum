import prisma from '@/lib/prisma'
import type { Linha } from '@/lib/pacoteProjeto'

/**
 * Tabelas que pertencem a um projeto, na ordem de inserção (pais antes dos filhos).
 * A mesma lista guia a exportação (`buscar`) e a importação (`fks`, `tenant`).
 *
 * Referências (`fks`):
 *  - tipo 'interno' = outra linha do mesmo pacote (id novo na importação);
 *  - os demais tipos apontam para os catálogos (usuário, função, departamento, tag,
 *    stakeholder, modelo de EAP), que casam com o destino antes das linhas do projeto;
 *  - modo `req`: sem correspondente a linha é descartada; `opt`: vira nulo; `keep`: mantém o
 *    valor original (texto sem chave estrangeira, usado só para exibir).
 */
export type TipoRef = 'interno' | 'usuario' | 'funcao' | 'departamento' | 'tag' | 'stakeholder' | 'modeloEap'
export type ModoRef = 'req' | 'opt' | 'keep'

export interface ContextoBusca {
  projetoId: string
  tenantId: string
  /** Ids já exportados de uma tabela anterior (para buscar os filhos). */
  ids: (tabela: string) => string[]
}

export interface TabelaSpec {
  chave: string
  /** Nome do delegate do Prisma (`prisma.<modelo>`). */
  modelo: string
  fks: Record<string, readonly [TipoRef, ModoRef]>
  /** Coluna com o id da instituição, preenchida com a de destino. */
  tenant?: string
  /** Colunas que não vão para o destino (geradas lá). */
  remover?: string[]
  buscar: (ctx: ContextoBusca) => Promise<Linha[]>
}

interface Delegado { findMany(args: { where: object; orderBy?: object; include?: object }): Promise<Linha[]> }
const delegado = (modelo: unknown) => modelo as Delegado

const LOTE = 5000
async function porIds(modelo: unknown, campo: string, ids: string[], extra: object = {}, orderBy?: object): Promise<Linha[]> {
  const saida: Linha[] = []
  for (let i = 0; i < ids.length; i += LOTE) {
    saida.push(...await delegado(modelo).findMany({ where: { [campo]: { in: ids.slice(i, i + LOTE) }, ...extra }, ...(orderBy ? { orderBy } : {}) }))
  }
  return saida
}

const doProjeto = (modelo: unknown, campo: string, extra: object = {}, orderBy?: object) =>
  (ctx: ContextoBusca) => delegado(modelo).findMany({ where: { [campo]: ctx.projetoId, ...extra }, ...(orderBy ? { orderBy } : {}) })
const dosPais = (modelo: unknown, campo: string, pai: string, extra: object = {}, orderBy?: object) =>
  (ctx: ContextoBusca) => porIds(modelo, campo, ctx.ids(pai), extra, orderBy)

const vivo = { deletedAt: null }
const P = { projeto: ['interno', 'req'], usuarioReq: ['usuario', 'req'], usuarioOpt: ['usuario', 'opt'], usuarioKeep: ['usuario', 'keep'] } as const

export const TABELAS: TabelaSpec[] = [
  { chave: 'project', modelo: 'project', fks: {}, tenant: 'tenantId', remover: ['deletedAt'],
    buscar: ctx => delegado(prisma.project).findMany({ where: { id: ctx.projetoId, tenantId: ctx.tenantId, deletedAt: null } }) },
  { chave: 'macroFases', modelo: 'projectMacroFase', fks: { projectId: P.projeto }, buscar: doProjeto(prisma.projectMacroFase, 'projectId', {}, { position: 'asc' }) },
  { chave: 'versoes', modelo: 'projetoVersao', fks: { projectId: P.projeto, autorId: P.usuarioKeep }, tenant: 'tenantId',
    buscar: doProjeto(prisma.projetoVersao, 'projectId', {}, { numero: 'asc' }) },
  { chave: 'planilhaVersoes', modelo: 'planilhaVersao', fks: { projectId: P.projeto, autorId: P.usuarioKeep }, tenant: 'tenantId',
    buscar: doProjeto(prisma.planilhaVersao, 'projectId', {}, { numero: 'asc' }) },
  { chave: 'userProjects', modelo: 'userProject', fks: { userId: P.usuarioReq, projectId: P.projeto, departmentId: ['departamento', 'opt'] },
    buscar: doProjeto(prisma.userProject, 'projectId') },
  { chave: 'userProjectFuncoes', modelo: 'userProjectFuncao', fks: { userProjectId: ['interno', 'req'], roleId: ['funcao', 'req'] },
    buscar: dosPais(prisma.userProjectFuncao, 'userProjectId', 'userProjects') },
  { chave: 'userProjectRoles', modelo: 'userProjectRole', fks: { userId: P.usuarioReq, projectId: P.projeto, roleId: ['funcao', 'req'] },
    buscar: doProjeto(prisma.userProjectRole, 'projectId', vivo) },
  // `permissaoNome` é preenchido na exportação e resolvido pelo nome no destino (o id da permissão é global).
  { chave: 'userPermissions', modelo: 'userPermission', fks: { userId: P.usuarioReq, projectId: P.projeto }, remover: ['permissaoNome'],
    buscar: async ctx => {
      const linhas = await prisma.userPermission.findMany({ where: { projectId: ctx.projetoId }, include: { permission: { select: { name: true } } } })
      return linhas.map(({ permission, ...l }) => ({ ...l, permissaoNome: permission.name }))
    } },
  { chave: 'projetoDepartamentos', modelo: 'projetoDepartamento', fks: { projetoId: P.projeto, departamentoId: ['departamento', 'req'] },
    buscar: doProjeto(prisma.projetoDepartamento, 'projetoId') },
  { chave: 'projetoFuncoes', modelo: 'projetoFuncao', fks: { projetoId: P.projeto, funcaoId: ['funcao', 'req'] },
    buscar: doProjeto(prisma.projetoFuncao, 'projetoId') },
  { chave: 'projectStakeholders', modelo: 'projectStakeholder', fks: { projectId: P.projeto, stakeholderId: ['stakeholder', 'req'] },
    buscar: doProjeto(prisma.projectStakeholder, 'projectId', {}, { order: 'asc' }) },
  { chave: 'projectStakeholderFuncoes', modelo: 'projectStakeholderFuncao', fks: { projectStakeholderId: ['interno', 'req'], roleId: ['funcao', 'req'] },
    buscar: dosPais(prisma.projectStakeholderFuncao, 'projectStakeholderId', 'projectStakeholders') },
  { chave: 'sprints', modelo: 'sprint', fks: { projectId: P.projeto, createdBy: P.usuarioOpt },
    buscar: doProjeto(prisma.sprint, 'projectId', vivo, { createdAt: 'asc' }) },
  { chave: 'sprintColumns', modelo: 'sprintColumn', fks: { sprintId: ['interno', 'req'] },
    buscar: dosPais(prisma.sprintColumn, 'sprintId', 'sprints', vivo, { position: 'asc' }) },
  { chave: 'cards', modelo: 'card', fks: { sprintId: ['interno', 'opt'], sprintColumnId: ['interno', 'opt'], projectId: P.projeto },
    buscar: doProjeto(prisma.card, 'projectId', vivo, { createdAt: 'asc' }) },
  { chave: 'cardTags', modelo: 'cardTag', fks: { cardId: ['interno', 'req'], tagId: ['tag', 'req'] }, buscar: dosPais(prisma.cardTag, 'cardId', 'cards') },
  { chave: 'cardResponsibles', modelo: 'cardResponsible', fks: { cardId: ['interno', 'req'], userId: P.usuarioReq },
    buscar: dosPais(prisma.cardResponsible, 'cardId', 'cards') },
  { chave: 'cardMovements', modelo: 'cardMovement', fks: { cardId: ['interno', 'req'], userId: P.usuarioOpt, fromColumnId: ['interno', 'opt'], toColumnId: ['interno', 'opt'] },
    buscar: dosPais(prisma.cardMovement, 'cardId', 'cards', {}, { movedAt: 'asc' }) },
  { chave: 'comments', modelo: 'comment', fks: { cardId: ['interno', 'req'], userId: P.usuarioReq },
    buscar: dosPais(prisma.comment, 'cardId', 'cards', vivo, { createdAt: 'asc' }) },
  { chave: 'timeEntries', modelo: 'timeEntry', fks: { cardId: ['interno', 'req'], userId: P.usuarioReq },
    buscar: dosPais(prisma.timeEntry, 'cardId', 'cards', vivo, { startedAt: 'asc' }) },
  // Anexos dos cards ficam no schema `files` (file-service): lidos e gravados por SQL em `exportar.ts`/`importar.ts`.
  { chave: 'anexosCard', modelo: '$anexo', fks: { cardId: ['interno', 'req'] }, buscar: async () => [] },
  { chave: 'dashboardMetrics', modelo: 'dashboardMetric', fks: { sprintId: ['interno', 'req'], userId: P.usuarioReq },
    buscar: dosPais(prisma.dashboardMetric, 'sprintId', 'sprints') },
  { chave: 'sprintFeedbacks', modelo: 'sprintFeedback', fks: { sprintId: ['interno', 'req'], userId: P.usuarioReq },
    buscar: dosPais(prisma.sprintFeedback, 'sprintId', 'sprints') },
  { chave: 'atas', modelo: 'ata', fks: { projetoId: P.projeto, elaboradoPorUserId: P.usuarioOpt, aprovadoPorUserId: P.usuarioOpt }, tenant: 'tenantId',
    buscar: doProjeto(prisma.ata, 'projetoId', vivo, { numero: 'asc' }) },
  { chave: 'ataPresentes', modelo: 'ataPresente', fks: { ataId: ['interno', 'req'], userId: P.usuarioOpt }, buscar: dosPais(prisma.ataPresente, 'ataId', 'atas') },
  { chave: 'ataAcoes', modelo: 'ataAcao', fks: { ataId: ['interno', 'req'], responsavelUserId: P.usuarioOpt }, buscar: dosPais(prisma.ataAcao, 'ataId', 'atas') },
  { chave: 'ataAnexos', modelo: 'ataAnexo', fks: { ataId: ['interno', 'req'] }, buscar: dosPais(prisma.ataAnexo, 'ataId', 'atas') },
  { chave: 'riscos', modelo: 'risco', fks: { projetoId: P.projeto }, tenant: 'tenantId', buscar: doProjeto(prisma.risco, 'projetoId', vivo, { numero: 'asc' }) },
  // `resourceId` aponta para a ata ou o risco do documento (vazio nos demais): vira o id novo quando existir.
  { chave: 'documentVersions', modelo: 'documentVersion',
    fks: { projectId: P.projeto, authorId: P.usuarioOpt, approvedById: P.usuarioOpt, previousVersionId: ['interno', 'opt'], resourceId: ['interno', 'keep'] },
    remover: ['sequence'], buscar: doProjeto(prisma.documentVersion, 'projectId', {}, { sequence: 'asc' }) },
  { chave: 'wbsNodes', modelo: 'wbsNode', fks: { projectId: P.projeto, parentId: ['interno', 'opt'] }, tenant: 'tenantId',
    buscar: doProjeto(prisma.wbsNode, 'projectId', {}, [{ order: 'asc' }]) },
  { chave: 'eapDocument', modelo: 'eapDocument', fks: { projectId: P.projeto, templateId: ['modeloEap', 'req'] }, tenant: 'tenantId',
    buscar: doProjeto(prisma.eapDocument, 'projectId') },
  { chave: 'arquivosProjeto', modelo: 'arquivoProjeto', fks: { projetoId: P.projeto, enviadoPorId: P.usuarioOpt }, tenant: 'tenantId',
    buscar: doProjeto(prisma.arquivoProjeto, 'projetoId', vivo, { createdAt: 'asc' }) },
  { chave: 'arquivosFavoritos', modelo: 'arquivoProjetoFavorito', fks: { arquivoId: ['interno', 'req'], userId: P.usuarioReq }, tenant: 'tenantId',
    buscar: dosPais(prisma.arquivoProjetoFavorito, 'arquivoId', 'arquivosProjeto') },
  { chave: 'mapas', modelo: 'mapaMental', fks: { projectId: P.projeto, criadoPorId: P.usuarioOpt }, tenant: 'tenantId',
    buscar: doProjeto(prisma.mapaMental, 'projectId', vivo, { createdAt: 'asc' }) },
  { chave: 'mapaVersoes', modelo: 'mapaMentalVersao', fks: { mapaId: ['interno', 'req'], autorId: P.usuarioKeep, aprovadoPorId: P.usuarioKeep }, tenant: 'tenantId',
    buscar: dosPais(prisma.mapaMentalVersao, 'mapaId', 'mapas', {}, { numero: 'asc' }) },
  { chave: 'mapaComentarios', modelo: 'mapaMentalComentario', fks: { mapaId: ['interno', 'req'], autorId: P.usuarioOpt }, tenant: 'tenantId',
    buscar: dosPais(prisma.mapaMentalComentario, 'mapaId', 'mapas', vivo, { createdAt: 'asc' }) },
  { chave: 'mapaMensagens', modelo: 'mapaMentalMensagem', fks: { mapaId: ['interno', 'req'], userId: P.usuarioReq }, tenant: 'tenantId',
    buscar: dosPais(prisma.mapaMentalMensagem, 'mapaId', 'mapas', {}, { createdAt: 'asc' }) },
]

export const TABELA_ANEXOS = 'anexosCard'

/** Rótulos para o relatório da importação. */
export const ROTULOS_TABELAS: Record<string, [string, string]> = {
  sprints: ['sprint', 'sprints'], cards: ['card', 'cards'], comments: ['comentário', 'comentários'], timeEntries: ['lançamento de tempo', 'lançamentos de tempo'],
  atas: ['ata', 'atas'], riscos: ['risco', 'riscos'], documentVersions: ['versão de documento', 'versões de documentos'],
  wbsNodes: ['item da EAP', 'itens da EAP'], arquivosProjeto: ['arquivo do projeto', 'arquivos do projeto'], mapas: ['mapa mental', 'mapas mentais'],
  userProjects: ['membro', 'membros'], projectStakeholders: ['parte interessada externa', 'partes interessadas externas'],
  anexosCard: ['anexo de card', 'anexos de cards'],
}

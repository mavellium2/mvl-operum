'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { verifySession } from '@/lib/dal'
import { isPermissao, type Permissao } from '@/lib/permissoes'
import { registrarAcao } from '@/services/auditoriaService'
import { permissoesNoProjeto } from '@/services/authz'
import { requireProjectPermission } from '@/services/projectAccess'
import prisma from '@/lib/prisma'
import {
  listarAjustesDoUsuario,
  listarFuncoesComPermissoes,
  restaurarPadraoDaFuncao,
  salvarAjusteDoUsuario,
  salvarPermissoesDaFuncao,
  type AjustesDoUsuario,
  type FuncaoComPermissoes,
} from '@/services/permissoesService'

/**
 * Permissões (SDD 5.1). Só o admin altera as funções e os ajustes globais por usuário
 * (30/09). Desde a 1.76.0 o gerente (`projeto:equipe`, cargo de confiança) também ajusta,
 * NO PROJETO DELE, as permissões dos membros ativos que não são administradores (ADR-130). Qualquer um consulta as próprias permissões
 * num projeto (para a interface esconder o que não pode fazer).
 */

const ID = z.string().regex(/^[a-z0-9]{20,32}$/i, 'id inválido')
const PERMISSAO = z.string().refine(isPermissao, 'permissão desconhecida')

async function exigirAdmin() {
  const sessao = await verifySession()
  if (sessao.role !== 'admin') throw new Error('Apenas o administrador pode alterar permissões.')
  return sessao
}

/**
 * Quem pode ver/alterar os ajustes de um usuário. Admin: qualquer escopo. Gerente: só o
 * escopo de um projeto onde tem `projeto:equipe`, sobre um membro ativo que não seja administrador.
 */
async function exigirAcessoAoUsuario(userId: string, projectId: string | null) {
  const sessao = await verifySession()
  if (sessao.role === 'admin') return sessao
  if (projectId === null) throw new Error('Apenas o administrador altera as permissões gerais.')
  await requireProjectPermission({ role: sessao.role, tenantId: sessao.tenantId, userId: sessao.userId }, projectId, 'projeto:equipe')
  const alvo = await prisma.userProject.findFirst({
    where: { projectId, userId, active: true, user: { tenantId: sessao.tenantId, deletedAt: null } },
    select: { user: { select: { role: true } } },
  })
  if (!alvo) throw new Error('Membro não encontrado neste projeto.')
  if (alvo.user?.role === 'admin') throw new Error('Só o administrador altera as permissões de um administrador.')
  return sessao
}

function erro(err: unknown, padrao: string) {
  return { error: err instanceof Error ? err.message : padrao }
}

export async function listarPermissoesFuncoesAction(): Promise<{ funcoes: FuncaoComPermissoes[] } | { error: string }> {
  try {
    const { tenantId } = await exigirAdmin()
    return { funcoes: await listarFuncoesComPermissoes(tenantId) }
  } catch (err) {
    return erro(err, 'Erro ao carregar as permissões.')
  }
}

const SalvarFuncaoSchema = z.object({
  roleId: ID.nullable(),
  permissoes: z.array(PERMISSAO).max(100),
}).strict()

export async function salvarPermissoesFuncaoAction(input: { roleId: string | null; permissoes: string[] }) {
  try {
    const { tenantId, userId } = await exigirAdmin()
    const dados = SalvarFuncaoSchema.parse(input)
    const permissoes = [...new Set(dados.permissoes)] as Permissao[]
    const role = await salvarPermissoesDaFuncao(tenantId, dados.roleId, permissoes)
    await registrarAcao({
      tenantId, userId, action: 'PERMISSOES_FUNCAO', entity: 'role', entityId: role.id,
      details: { funcao: role.name, permissoes },
    })
    revalidatePath('/admin/cadastros', 'layout')
    return { success: true as const, roleId: role.id, funcoes: await listarFuncoesComPermissoes(tenantId) }
  } catch (err) {
    return erro(err, 'Erro ao salvar as permissões da função.')
  }
}

export async function restaurarPadraoFuncaoAction(roleId: string) {
  try {
    const { tenantId, userId } = await exigirAdmin()
    const role = await restaurarPadraoDaFuncao(tenantId, ID.parse(roleId))
    await registrarAcao({
      tenantId, userId, action: 'PERMISSOES_FUNCAO_PADRAO', entity: 'role', entityId: role.id,
      details: { funcao: role.name },
    })
    revalidatePath('/admin/cadastros', 'layout')
    return { success: true as const, funcoes: await listarFuncoesComPermissoes(tenantId) }
  } catch (err) {
    return erro(err, 'Erro ao restaurar o padrão da função.')
  }
}

export async function listarAjustesUsuarioAction(
  userId: string,
  projectId: string | null,
): Promise<AjustesDoUsuario | { error: string }> {
  try {
    const ID_USUARIO = ID.parse(userId)
    const { tenantId } = await exigirAcessoAoUsuario(ID_USUARIO, projectId === null ? null : ID.parse(projectId))
    return await listarAjustesDoUsuario(tenantId, ID.parse(userId), projectId === null ? null : ID.parse(projectId))
  } catch (err) {
    return erro(err, 'Erro ao carregar as permissões do usuário.')
  }
}

const SalvarAjusteSchema = z.object({
  userId: ID,
  projectId: ID.nullable(),
  permissao: PERMISSAO,
  efeito: z.enum(['GRANT', 'DENY']).nullable(),
}).strict()

export async function salvarAjusteUsuarioAction(input: {
  userId: string
  projectId: string | null
  permissao: string
  efeito: 'GRANT' | 'DENY' | null
}) {
  try {
    const d = SalvarAjusteSchema.parse(input)
    const sessao = await exigirAcessoAoUsuario(d.userId, d.projectId)
    const { tenantId, userId: adminId } = sessao
    await salvarAjusteDoUsuario(tenantId, d.userId, d.projectId, d.permissao as Permissao, d.efeito)
    await registrarAcao({
      tenantId, userId: adminId, action: 'PERMISSAO_USUARIO', entity: 'user', entityId: d.userId,
      details: { projeto: d.projectId, permissao: d.permissao, efeito: d.efeito ?? 'HERDAR', porGerente: sessao.role !== 'admin' },
    })
    if (d.projectId) revalidatePath(`/projetos/${d.projectId}`, 'layout')
    return { success: true as const }
  } catch (err) {
    return erro(err, 'Erro ao salvar a permissão do usuário.')
  }
}

/** Permissões do usuário logado no projeto, para a interface. */
export async function minhasPermissoesAction(projectId: string): Promise<Permissao[]> {
  const { userId, tenantId, role } = await verifySession()
  if (!ID.safeParse(projectId).success) return []
  return [...(await permissoesNoProjeto(userId, tenantId, role, projectId))]
}

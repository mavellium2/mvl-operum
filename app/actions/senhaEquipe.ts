'use server'

import { verifySession } from '@/lib/dal'
import prisma from '@/lib/prisma'
import { authServiceRedefinirSenhaDaEquipe } from '@/lib/authClient'
import { requireProjectPermission } from '@/services/projectAccess'
import { auditarAdmin } from '@/services/auditoriaAdminService'
import { PasswordSchema } from '@/lib/validation/authSchemas'

/**
 * Administrador ou gerente do projeto (permissão `projeto:equipe`) define uma nova senha para
 * qualquer pessoa da equipe, interna ou externa com login, sem depender dela (e-mail perdido,
 * pessoa que saiu do projeto). A conta só é alterada se pertencer à equipe deste projeto.
 * Contas de administrador e do operador da plataforma ficam fora para o gerente: senão a troca
 * serviria para assumir uma conta com mais poder do que o dele.
 */
export async function redefinirSenhaDaEquipeAction(input: {
  projectId: string
  /** Conta do sistema da pessoa: `userId` (interno) ou `contaId` (externo com login). */
  alvoUserId: string
  senha: string
  trocarNoProximoAcesso?: boolean
}): Promise<{ success: true } | { error: string }> {
  try {
    const sessao = await verifySession()
    await requireProjectPermission(sessao, input.projectId, 'projeto:equipe')

    const senha = PasswordSchema.safeParse(input.senha)
    if (!senha.success) return { error: senha.error.issues[0].message }
    if (input.alvoUserId === sessao.userId) return { error: 'Para a sua própria senha, use Configurações → Segurança.' }

    const projeto = await prisma.project.findFirst({ where: { id: input.projectId, tenantId: sessao.tenantId, deletedAt: null }, select: { id: true } })
    if (!projeto) return { error: 'Projeto não encontrado.' }
    const alvo = await prisma.user.findFirst({
      where: {
        id: input.alvoUserId, tenantId: sessao.tenantId, deletedAt: null,
        // Equipe do projeto: membro (mesmo inativo no projeto) ou externo com login vinculado a ele.
        OR: [
          { projects: { some: { projectId: input.projectId } } },
          { contato: { is: { projects: { some: { projectId: input.projectId } } } } },
        ],
      },
      select: { id: true, name: true, role: true, platformOperator: true },
    })
    if (!alvo) return { error: 'Essa pessoa não faz parte da equipe deste projeto ou não tem login no sistema.' }
    if (alvo.platformOperator) return { error: 'A senha do operador da plataforma não pode ser redefinida por aqui.' }
    const ehAdmin = sessao.role === 'admin'
    if (!ehAdmin && alvo.role === 'admin') return { error: 'Só um administrador redefine a senha de outro administrador.' }

    await authServiceRedefinirSenhaDaEquipe({
      executorId: sessao.userId, tenantId: sessao.tenantId, alvoId: alvo.id, senha: input.senha, trocarNoProximoAcesso: input.trocarNoProximoAcesso !== false,
    })
    // A senha nunca entra no registro de auditoria.
    await auditarAdmin({
      tenantId: sessao.tenantId, autorId: sessao.userId, action: 'USUARIO_SENHA_REDEFINIR', entity: 'User', entityId: alvo.id,
      details: { projectId: input.projectId, porGerente: !ehAdmin, trocarNoProximoAcesso: input.trocarNoProximoAcesso !== false },
    })
    return { success: true }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Não foi possível redefinir a senha.' }
  }
}

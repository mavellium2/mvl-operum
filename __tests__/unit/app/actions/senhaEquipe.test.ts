// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/dal', () => ({ verifySession: vi.fn() }))
vi.mock('@/services/projectAccess', () => ({ requireProjectPermission: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/authClient', () => ({ authServiceRedefinirSenhaDaEquipe: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/services/auditoriaAdminService', () => ({ auditarAdmin: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/prisma', () => ({ default: { project: { findFirst: vi.fn() }, user: { findFirst: vi.fn() } } }))

import { verifySession } from '@/lib/dal'
import prisma from '@/lib/prisma'
import { requireProjectPermission } from '@/services/projectAccess'
import { authServiceRedefinirSenhaDaEquipe } from '@/lib/authClient'
import { auditarAdmin } from '@/services/auditoriaAdminService'
import { redefinirSenhaDaEquipeAction } from '@/app/actions/senhaEquipe'

const SENHA = 'Nova#Senha42'
const gerente = { userId: 'g1', tenantId: 't1', role: 'member' }
const admin = { userId: 'a1', tenantId: 't1', role: 'admin' }
const entrada = (o: object = {}) => ({ projectId: 'p1', alvoUserId: 'u2', senha: SENHA, ...o })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireProjectPermission).mockResolvedValue(undefined)
  vi.mocked(prisma.project.findFirst).mockResolvedValue({ id: 'p1' } as never)
  vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'u2', name: 'Aluno', role: 'member', platformOperator: false } as never)
})

describe('redefinirSenhaDaEquipeAction', () => {
  it('gerente redefine a senha de um membro e a troca fica obrigatória por padrão', async () => {
    vi.mocked(verifySession).mockResolvedValue(gerente as never)
    expect(await redefinirSenhaDaEquipeAction(entrada())).toEqual({ success: true })
    expect(requireProjectPermission).toHaveBeenCalledWith(gerente, 'p1', 'projeto:equipe')
    expect(authServiceRedefinirSenhaDaEquipe).toHaveBeenCalledWith({ executorId: 'g1', tenantId: 't1', alvoId: 'u2', senha: SENHA, trocarNoProximoAcesso: true })
  })

  it('só procura a conta entre a equipe do projeto, na mesma instituição', async () => {
    vi.mocked(verifySession).mockResolvedValue(gerente as never)
    await redefinirSenhaDaEquipeAction(entrada())
    const where = vi.mocked(prisma.user.findFirst).mock.calls[0][0]!.where as Record<string, unknown>
    expect(where).toMatchObject({ id: 'u2', tenantId: 't1', deletedAt: null })
    expect(JSON.stringify(where.OR)).toContain('"projectId":"p1"')
  })

  it('pessoa fora da equipe ou externa sem login: recusa sem chamar o auth-service', async () => {
    vi.mocked(verifySession).mockResolvedValue(gerente as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue(null)
    expect(await redefinirSenhaDaEquipeAction(entrada())).toMatchObject({ error: expect.stringContaining('não faz parte da equipe') })
    expect(authServiceRedefinirSenhaDaEquipe).not.toHaveBeenCalled()
  })

  it('gerente não redefine senha de administrador nem do operador da plataforma', async () => {
    vi.mocked(verifySession).mockResolvedValue(gerente as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'u2', name: 'Admin', role: 'admin', platformOperator: false } as never)
    expect(await redefinirSenhaDaEquipeAction(entrada())).toMatchObject({ error: expect.stringContaining('administrador') })
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'u2', name: 'Op', role: 'member', platformOperator: true } as never)
    expect(await redefinirSenhaDaEquipeAction(entrada())).toMatchObject({ error: expect.stringContaining('operador') })
    expect(authServiceRedefinirSenhaDaEquipe).not.toHaveBeenCalled()
  })

  it('administrador redefine a senha de outro administrador, mas nunca a do operador', async () => {
    vi.mocked(verifySession).mockResolvedValue(admin as never)
    vi.mocked(prisma.user.findFirst).mockResolvedValue({ id: 'u2', name: 'Admin 2', role: 'admin', platformOperator: false } as never)
    expect(await redefinirSenhaDaEquipeAction(entrada({ trocarNoProximoAcesso: false }))).toEqual({ success: true })
    expect(authServiceRedefinirSenhaDaEquipe).toHaveBeenCalledWith(expect.objectContaining({ trocarNoProximoAcesso: false }))
  })

  it('senha fraca ou a própria conta: recusa', async () => {
    vi.mocked(verifySession).mockResolvedValue(gerente as never)
    expect(await redefinirSenhaDaEquipeAction(entrada({ senha: 'curta' }))).toHaveProperty('error')
    expect(await redefinirSenhaDaEquipeAction(entrada({ alvoUserId: 'g1' }))).toMatchObject({ error: expect.stringContaining('própria senha') })
    expect(authServiceRedefinirSenhaDaEquipe).not.toHaveBeenCalled()
  })

  it('sem a permissão de equipe no projeto, não chega a procurar a conta', async () => {
    vi.mocked(verifySession).mockResolvedValue({ ...gerente, userId: 'm9' } as never)
    vi.mocked(requireProjectPermission).mockRejectedValue(new Error('Sem permissão'))
    expect(await redefinirSenhaDaEquipeAction(entrada())).toEqual({ error: 'Sem permissão' })
    expect(prisma.user.findFirst).not.toHaveBeenCalled()
  })

  it('audita sem gravar a senha', async () => {
    vi.mocked(verifySession).mockResolvedValue(gerente as never)
    await redefinirSenhaDaEquipeAction(entrada())
    const registro = vi.mocked(auditarAdmin).mock.calls[0][0]
    expect(registro).toMatchObject({ action: 'USUARIO_SENHA_REDEFINIR', entityId: 'u2', details: { projectId: 'p1', porGerente: true } })
    expect(JSON.stringify(registro)).not.toContain(SENHA)
  })
})

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import prisma from '@/lib/prisma'
import { GET, POST } from '@/app/api/internal/mind-maps/route'
import { PATCH } from '@/app/api/internal/mind-maps/[mapaId]/route'
import { atualizarMapaDeMarkdown, criarMapaDeMarkdown, listarMapas } from '@/services/mapaMentalService'
import { MapaMentalError } from '@/services/mapaMentalErro'
import { SemPermissaoError } from '@/services/authz'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ default: { user: { findFirst: vi.fn() } } }))
vi.mock('@/services/mapaMentalService', () => ({ LIMITE_MARKDOWN: 300000, listarMapas: vi.fn(), criarMapaDeMarkdown: vi.fn(), atualizarMapaDeMarkdown: vi.fn(), obterMapa: vi.fn() }))

const pedido = (url: string, method = 'GET', body?: object, key = 'internal-test') => new Request(`http://localhost${url}`, {
  method, headers: { 'x-internal-api-key': key, 'x-user-id': 'u1', 'x-tenant-id': 't1', 'Content-Type': 'application/json' },
  ...(body ? { body: JSON.stringify(body) } : {}),
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('INTERNAL_API_KEY', 'internal-test')
  vi.mocked(prisma.user.findFirst).mockResolvedValue({ role: 'member' } as never)
  vi.mocked(listarMapas).mockResolvedValue([])
})

describe('rotas internas do mapa mental', () => {
  it('rejeita chave forjada antes de olhar o banco', async () => {
    expect((await GET(pedido('/api/internal/mind-maps?projectId=p1', 'GET', undefined, 'forjada'))).status).toBe(401)
    expect(prisma.user.findFirst).not.toHaveBeenCalled()
  })
  it('exige usuário ativo no tenant e usa o papel gravado', async () => {
    expect((await GET(pedido('/api/internal/mind-maps?projectId=p1'))).status).toBe(200)
    expect(listarMapas).toHaveBeenCalledWith({ userId: 'u1', tenantId: 't1', role: 'member' }, 'p1')
    vi.mocked(prisma.user.findFirst).mockResolvedValue(null)
    expect((await GET(pedido('/api/internal/mind-maps?projectId=p1'))).status).toBe(403)
  })
  it('recusa corpo com campo desconhecido e traduz os erros do serviço', async () => {
    expect((await POST(pedido('/api/internal/mind-maps', 'POST', { projectId: 'p1', markdown: '# A', provedor: 'x' }))).status).toBe(400)
    expect(criarMapaDeMarkdown).not.toHaveBeenCalled()
    vi.mocked(criarMapaDeMarkdown).mockRejectedValue(new SemPermissaoError('documentos:editar'))
    expect((await POST(pedido('/api/internal/mind-maps', 'POST', { projectId: 'p1', markdown: '# A' }))).status).toBe(403)
    vi.mocked(atualizarMapaDeMarkdown).mockRejectedValue(new MapaMentalError('Outra pessoa salvou.', 409))
    const r = await PATCH(pedido('/api/internal/mind-maps/m1', 'PATCH', { projectId: 'p1', markdown: '# A', versao: 'v' }), { params: Promise.resolve({ mapaId: 'm1' }) })
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: 'Outra pessoa salvou.' })
  })
})

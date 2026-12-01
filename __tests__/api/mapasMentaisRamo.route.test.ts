// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const svc = vi.hoisted(() => ({ prepararAcaoRamo: vi.fn() }))
vi.mock('server-only', () => ({}))
// Sem configuração de IA da instituição: vale a do ambiente (IA_PROVEDOR).
vi.mock('@/lib/prisma', () => ({ default: { tenantIaConfig: { findUnique: async () => null } } }))
vi.mock('@/lib/dal', () => ({ verifySession: vi.fn().mockResolvedValue({ userId: 'u', tenantId: 't', role: 'ADMIN' }) }))
vi.mock('@/services/mapaMentalService', () => {
  class MapaMentalError extends Error { constructor(m: string, readonly status = 400) { super(m) } }
  return { ...svc, MapaMentalError, LIMITE_MARKDOWN: 300_000 }
})
vi.mock('@/services/authz', () => ({ SemPermissaoError: class extends Error {} }))
import { POST } from '@/app/api/projetos/[projetoId]/mapas-mentais/[mapaId]/ramo/route'

const params = { params: Promise.resolve({ projetoId: 'p', mapaId: 'm1' }) }
const pedir = (body: unknown) => POST(new Request('http://x/api', { method: 'POST', body: JSON.stringify(body) }), params)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('IA_PROVEDOR', 'fake')
  vi.stubEnv('NODE_ENV', 'test')
  svc.prepararAcaoRamo.mockResolvedValue({ sistema: 'S', mensagens: [], maxTokens: 3000 })
})

describe('POST /api/projetos/:id/mapas-mentais/:mapaId/ramo', () => {
  it('transmite a resposta da IA e não grava nada', async () => {
    const res = await pedir({ markdown: '# R\n## A', alvo: '0.0', acao: 'expandir' })
    const eventos = (await res.text()).trim().split('\n').map(l => JSON.parse(l))
    expect(eventos.at(-1)).toEqual({ t: 'fim' })
    expect(eventos.filter(e => e.t === 'texto').length).toBeGreaterThan(1)
    expect(svc.prepararAcaoRamo).toHaveBeenCalledWith(expect.anything(), 'p', 'm1', { markdown: '# R\n## A', alvo: '0.0', acao: 'expandir' })
  })

  it('valida ação e alvo; erro do serviço mantém o status', async () => {
    expect((await pedir({ markdown: '# R', alvo: '0.0', acao: 'apagar' })).status).toBe(400)
    expect((await pedir({ markdown: '# R', alvo: '1;drop', acao: 'resumir' })).status).toBe(400)
    const { MapaMentalError } = await import('@/services/mapaMentalService')
    svc.prepararAcaoRamo.mockRejectedValueOnce(new MapaMentalError('O ramo escolhido não existe mais no mapa.'))
    const res = await pedir({ markdown: '# R', alvo: '0.3', acao: 'resumir' })
    expect(res.status).toBe(400)
  })
})

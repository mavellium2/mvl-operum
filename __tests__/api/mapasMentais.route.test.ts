// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const svc = vi.hoisted(() => ({ iniciarGeracao: vi.fn(), concluirGeracao: vi.fn() }))
vi.mock('server-only', () => ({}))
// Sem configuração de IA da instituição: vale a do ambiente (IA_PROVEDOR).
vi.mock('@/lib/prisma', () => ({ default: { iaConexao: { findMany: async () => [] } } }))
vi.mock('@/lib/dal', () => ({ verifySession: vi.fn().mockResolvedValue({ userId: 'u', tenantId: 't', role: 'ADMIN' }) }))
vi.mock('@/services/mapaMentalService', async () => {
  class MapaMentalError extends Error { constructor(m: string, readonly status = 400) { super(m) } }
  return { ...svc, MapaMentalError }
})
vi.mock('@/services/authz', () => ({ SemPermissaoError: class extends Error {} }))
import { POST } from '@/app/api/projetos/[projetoId]/mapas-mentais/route'

const params = { params: Promise.resolve({ projetoId: 'p' }) }
const pedir = (body: unknown) => POST(new Request('http://x/api', { method: 'POST', body: JSON.stringify(body) }), params)

async function eventos(res: Response) {
  const texto = await res.text()
  return texto.trim().split('\n').map(l => JSON.parse(l))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('IA_PROVEDOR', 'fake')
  vi.stubEnv('NODE_ENV', 'test')
  svc.iniciarGeracao.mockResolvedValue({ mapaId: 'm1', truncado: false, fontes: [{ ref: 'F1', id: 'projeto', titulo: 'Cadastro' }], pedidoIa: { sistema: 'S', mensagens: [] } })
})

describe('POST /api/projetos/:id/mapas-mentais', () => {
  it('transmite o mapa em NDJSON e grava o resultado como PRONTO', async () => {
    const res = await pedir({ fontes: ['projeto'] })
    expect(res.headers.get('content-type')).toMatch(/ndjson/)
    const lista = await eventos(res)
    expect(lista[0]).toMatchObject({ t: 'inicio', mapaId: 'm1', provedor: 'Exemplo (sem IA)' })
    expect(lista.at(-1)).toEqual({ t: 'fim' })
    const markdown = lista.filter(e => e.t === 'texto').map(e => e.v).join('')
    expect(markdown.startsWith('# Mapa de exemplo')).toBe(true)
    expect(svc.iniciarGeracao).toHaveBeenCalledWith(expect.anything(), 'p', { fontes: ['projeto'], detalhe: 'medio', estrutura: 'livre' }, expect.objectContaining({ id: 'fake' }))
    expect(svc.concluirGeracao).toHaveBeenCalledWith('m1', { markdown, situacao: 'PRONTO', usado: { provedor: 'fake', modelo: '' } })
  })

  it('sem IA configurada responde 503; pedido inválido 400; erro do serviço mantém o status', async () => {
    vi.stubEnv('IA_PROVEDOR', '')
    expect((await pedir({ fontes: ['projeto'] })).status).toBe(503)
    vi.stubEnv('IA_PROVEDOR', 'fake')
    expect((await pedir({ fontes: 'projeto' })).status).toBe(400)
    expect((await pedir({ detalhe: 'enorme' })).status).toBe(400)
    const { MapaMentalError } = await import('@/services/mapaMentalService')
    svc.iniciarGeracao.mockRejectedValueOnce(new MapaMentalError('Já gerando', 409))
    const res = await pedir({ fontes: ['projeto'] })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'Já gerando' })
  })
})

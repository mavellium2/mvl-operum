// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => ({ tenantIaConfig: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() }, user: { findFirst: vi.fn() } }))
const auditoria = vi.hoisted(() => ({ registrarAcao: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/auditoriaService', () => auditoria)
import { salvarConfigIa, testarConfigIa, obterConfigIa, removerConfigIa } from '@/services/iaConfigService'
import { cifrar, decifrar } from '@/lib/ia/cifra'

const admin = { userId: 'u', tenantId: 't', role: 'admin' }
const membro = { ...admin, role: 'member' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('SESSION_SECRET', 'z'.repeat(40))
  vi.stubEnv('IA_PROVEDOR', '')
  db.tenantIaConfig.findUnique.mockResolvedValue(null)
  db.user.findFirst.mockResolvedValue({ name: 'Ana' })
})

describe('iaConfigService', () => {
  it('só o administrador da instituição lê, salva, remove e testa', async () => {
    await expect(obterConfigIa(membro)).rejects.toMatchObject({ status: 403 })
    await expect(salvarConfigIa(membro, { provedor: 'gemini', modelo: 'm', apiKey: 'k', ativo: true })).rejects.toMatchObject({ status: 403 })
    await expect(removerConfigIa(membro)).rejects.toMatchObject({ status: 403 })
    await expect(testarConfigIa(membro, { provedor: 'gemini', modelo: 'm', apiKey: 'k', ativo: true })).rejects.toMatchObject({ status: 403 })
  })

  it('salva a chave cifrada com o final visível; a auditoria não leva a chave', async () => {
    await salvarConfigIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: ' g-chave-9876 ', ativo: true })
    const { create } = db.tenantIaConfig.upsert.mock.calls[0][0]
    expect(create).toMatchObject({ tenantId: 't', provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKeyFinal: '9876', ativo: true, atualizadoPorId: 'u' })
    expect(create.apiKeyCifrada).not.toContain('g-chave')
    expect(decifrar(create.apiKeyCifrada)).toBe('g-chave-9876')
    const detalhes = JSON.stringify(auditoria.registrarAcao.mock.calls[0][0])
    expect(detalhes).toContain('"chave":"alterada"')
    expect(detalhes).not.toContain('g-chave')
  })

  it('campo de chave vazio mantém a chave salva; provedor que exige chave sem nenhuma é recusado', async () => {
    db.tenantIaConfig.findUnique.mockResolvedValue({ provedor: 'anthropic', modelo: 'claude', apiKeyCifrada: cifrar('antiga-1111'), apiKeyFinal: '1111', baseUrl: null, maxTokens: null, ativo: true, atualizadoPorId: 'u', updatedAt: new Date() })
    await salvarConfigIa(admin, { provedor: 'anthropic', modelo: 'claude-sonnet-5-5', ativo: true })
    expect(db.tenantIaConfig.upsert.mock.calls[0][0].update).not.toHaveProperty('apiKeyCifrada')
    db.tenantIaConfig.findUnique.mockResolvedValue(null)
    await expect(salvarConfigIa(admin, { provedor: 'anthropic', modelo: 'claude', ativo: true })).rejects.toThrow(/Informe a chave de API/)
    await expect(salvarConfigIa(admin, { provedor: 'xpto', modelo: 'm', ativo: true })).rejects.toThrow(/provedor da lista/)
    await expect(salvarConfigIa(admin, { provedor: 'ollama', modelo: 'qwen', baseUrl: 'http://10.1.1.1/v1', ativo: true })).rejects.toThrow(/IA_HOSTS_PERMITIDOS/)
  })

  it('apagar a chave salva grava nulo', async () => {
    await salvarConfigIa(admin, { provedor: 'openai-compativel', modelo: 'm', removerChave: true, baseUrl: 'https://ia.exemplo.com/v1', ativo: true }).catch(e => e)
    vi.stubEnv('IA_HOSTS_PERMITIDOS', 'ia.exemplo.com')
    await salvarConfigIa(admin, { provedor: 'openai-compativel', modelo: 'm', removerChave: true, baseUrl: 'https://ia.exemplo.com/v1', ativo: true })
    expect(db.tenantIaConfig.upsert.mock.calls.at(-1)![0].update).toMatchObject({ apiKeyCifrada: null, apiKeyFinal: null, baseUrl: 'https://ia.exemplo.com/v1' })
  })

  it('testar conexão usa a chave salva quando o campo está vazio e não grava nada', async () => {
    db.tenantIaConfig.findUnique.mockResolvedValue({ apiKeyCifrada: cifrar('salva-2222') })
    const fetchMock = vi.fn().mockResolvedValue(new Response('data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const r = await testarConfigIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-flash', ativo: true })
      expect(r).toMatchObject({ ok: true, mensagem: expect.stringMatching(/Google Gemini · gemini-2.5-flash respondeu/) })
      expect(fetchMock.mock.calls[0][1].headers.authorization).toBe('Bearer salva-2222')
      expect(db.tenantIaConfig.upsert).not.toHaveBeenCalled()
      fetchMock.mockResolvedValue(new Response('{"error":{"message":"API key not valid"}}', { status: 400 }))
      expect(await testarConfigIa(admin, { provedor: 'gemini', modelo: 'x', ativo: true })).toMatchObject({ ok: false, mensagem: expect.stringMatching(/API key not valid/) })
    } finally { vi.unstubAllGlobals() }
  })
})

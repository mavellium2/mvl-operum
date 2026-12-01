// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => {
  const iaConexao = { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), count: vi.fn() }
  return {
    iaConexao,
    user: { findMany: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) => (typeof arg === 'function' ? (arg as (tx: unknown) => unknown)({ iaConexao }) : Promise.all(arg as unknown[]))),
  }
})
const auditoria = vi.hoisted(() => ({ registrarAcao: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/auditoriaService', () => auditoria)
import { definirPadraoIa, excluirConexaoIa, listarModelosIa, obterConfigIa, salvarConexaoIa, testarConexaoSalvaIa, testarEntradaIa } from '@/services/iaConfigService'
import { cifrar, decifrar } from '@/lib/ia/cifra'

const admin = { userId: 'u', tenantId: 't', role: 'admin' }
const membro = { ...admin, role: 'member' }
const conexao = (c: Record<string, unknown> = {}) => ({
  id: 'c1', tenantId: 't', nome: 'Claude', provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKeyCifrada: cifrar('antiga-1111'), apiKeyFinal: '1111',
  baseUrl: null, maxTokens: null, ativo: true, padrao: true, ultimoTesteEm: null, ultimoTesteOk: null, ultimoTesteErro: null,
  atualizadoPorId: 'u', createdAt: new Date(), updatedAt: new Date(), ...c,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('SESSION_SECRET', 'z'.repeat(40))
  vi.stubEnv('IA_PROVEDOR', '')
  db.iaConexao.findMany.mockResolvedValue([])
  db.iaConexao.findFirst.mockResolvedValue(null)
  db.iaConexao.count.mockResolvedValue(0)
  db.iaConexao.create.mockResolvedValue({ id: 'nova' })
  db.user.findMany.mockResolvedValue([{ id: 'u', name: 'Ana' }])
})

describe('conexões de IA da instituição', () => {
  it('só o administrador lê e altera', async () => {
    await expect(obterConfigIa(membro)).rejects.toMatchObject({ status: 403 })
    await expect(salvarConexaoIa(membro, { provedor: 'gemini', modelo: 'm', apiKey: 'k' })).rejects.toMatchObject({ status: 403 })
    await expect(definirPadraoIa(membro, 'c1')).rejects.toMatchObject({ status: 403 })
    await expect(excluirConexaoIa(membro, 'c1')).rejects.toMatchObject({ status: 403 })
    await expect(testarEntradaIa(membro, { provedor: 'gemini', modelo: 'm' })).rejects.toMatchObject({ status: 403 })
  })

  it('a primeira conexão vira padrão; a chave é cifrada e a auditoria não a leva', async () => {
    await salvarConexaoIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: ' g-chave-9876 ' })
    const { data } = db.iaConexao.create.mock.calls[0][0]
    expect(data).toMatchObject({ tenantId: 't', nome: 'Google Gemini · gemini-2.5-pro', provedor: 'gemini', apiKeyFinal: '9876', ativo: true, padrao: true })
    expect(decifrar(data.apiKeyCifrada)).toBe('g-chave-9876')
    const auditado = JSON.stringify(auditoria.registrarAcao.mock.calls[0][0])
    expect(auditado).toContain('IA_CONEXAO_CRIAR')
    expect(auditado).not.toContain('g-chave')
  })

  it('a segunda conexão não tira a padrão', async () => {
    db.iaConexao.count.mockResolvedValue(1)
    await salvarConexaoIa(admin, { nome: 'Barata', provedor: 'groq', modelo: 'llama', apiKey: 'k' })
    expect(db.iaConexao.create.mock.calls[0][0].data).toMatchObject({ nome: 'Barata', padrao: false })
  })

  it('editar com a chave em branco mantém a salva (mesmo provedor); trocar de provedor exige chave nova', async () => {
    db.iaConexao.findFirst.mockResolvedValue(conexao())
    await salvarConexaoIa(admin, { id: 'c1', provedor: 'anthropic', modelo: 'claude-opus-5-5' })
    const { data } = db.iaConexao.update.mock.calls[0][0]
    expect(data).not.toHaveProperty('apiKeyCifrada')
    expect(data).toMatchObject({ modelo: 'claude-opus-5-5', ultimoTesteEm: null })
    await expect(salvarConexaoIa(admin, { id: 'c1', provedor: 'openai', modelo: 'gpt-5' })).rejects.toThrow(/Informe a chave de API do OpenAI/)
  })

  it('URL própria só para hosts liberados', async () => {
    await expect(salvarConexaoIa(admin, { provedor: 'ollama', modelo: 'qwen', baseUrl: 'http://10.1.1.1/v1' })).rejects.toThrow(/IA_HOSTS_PERMITIDOS/)
    vi.stubEnv('IA_HOSTS_PERMITIDOS', 'localhost')
    await salvarConexaoIa(admin, { provedor: 'ollama', modelo: 'qwen', baseUrl: 'http://localhost:11434/v1' })
    expect(db.iaConexao.create.mock.calls[0][0].data).toMatchObject({ provedor: 'ollama', baseUrl: 'http://localhost:11434/v1', apiKeyCifrada: null })
  })

  it('definir padrão troca a anterior; desativada não pode ser padrão', async () => {
    db.iaConexao.findFirst.mockResolvedValue(conexao({ id: 'c2', padrao: false }))
    await definirPadraoIa(admin, 'c2')
    expect(db.iaConexao.updateMany).toHaveBeenCalledWith({ where: { tenantId: 't', padrao: true }, data: { padrao: false } })
    expect(db.iaConexao.update).toHaveBeenCalledWith({ where: { id: 'c2' }, data: { padrao: true } })
    db.iaConexao.findFirst.mockResolvedValue(conexao({ id: 'c3', ativo: false, padrao: false }))
    await expect(definirPadraoIa(admin, 'c3')).rejects.toThrow(/Ative a conexão/)
  })

  it('excluir a padrão promove a ativa mais antiga', async () => {
    db.iaConexao.findFirst.mockResolvedValueOnce(conexao()).mockResolvedValueOnce({ id: 'c2' })
    await excluirConexaoIa(admin, 'c1')
    expect(db.iaConexao.delete).toHaveBeenCalledWith({ where: { id: 'c1' } })
    expect(db.iaConexao.update).toHaveBeenCalledWith({ where: { id: 'c2' }, data: { padrao: true } })
  })

  it('testar a conexão salva grava o resultado no cartão; testar o formulário não grava', async () => {
    db.iaConexao.findFirst.mockResolvedValue(conexao({ provedor: 'gemini', modelo: 'gemini-2.5-flash', apiKeyCifrada: cifrar('salva-2222') }))
    const fetchMock = vi.fn().mockImplementation(async () => new Response('data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const r = await testarConexaoSalvaIa(admin, 'c1')
      expect(r.resultado).toMatchObject({ ok: true })
      expect(fetchMock.mock.calls[0][1].headers.authorization).toBe('Bearer salva-2222')
      expect(db.iaConexao.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: expect.objectContaining({ ultimoTesteOk: true, ultimoTesteErro: null }) })
      db.iaConexao.update.mockClear()
      expect(await testarEntradaIa(admin, { id: 'c1', provedor: 'gemini', modelo: 'gemini-2.5-pro' })).toMatchObject({ ok: true })
      expect(db.iaConexao.update).not.toHaveBeenCalled()
    } finally { vi.unstubAllGlobals() }
  })

  it('modelos para o Mapa mental: conexões utilizáveis e o servidor quando não há padrão', async () => {
    vi.stubEnv('IA_PROVEDOR', 'fake')
    db.iaConexao.findMany.mockResolvedValue([conexao({ padrao: false }), conexao({ id: 'x', provedor: 'xpto' })])
    const modelos = await listarModelosIa('t')
    expect(modelos.map(m => [m.id, m.nome, m.padrao])).toEqual([['', 'Padrão do servidor', true], ['c1', 'Claude', false]])
    expect(JSON.stringify(modelos)).not.toContain('apiKey')
  })
})

describe('conectar (salvar e testar numa ação só)', () => {
  it('salva a conexão nova e grava o resultado do teste nela', async () => {
    const { conectarIa } = await import('@/services/iaConfigService')
    db.iaConexao.findMany.mockResolvedValueOnce([]).mockResolvedValue([conexao({ id: 'nova', provedor: 'gemini', modelo: 'gemini-2.5-flash', apiKeyCifrada: cifrar('g-1') })])
    db.iaConexao.findFirst.mockResolvedValue(conexao({ id: 'nova', provedor: 'gemini', modelo: 'gemini-2.5-flash', apiKeyCifrada: cifrar('g-1') }))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":{"message":"API key not valid"}}', { status: 400 })))
    try {
      const r = await conectarIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-flash', apiKey: 'g-1' })
      expect(db.iaConexao.create).toHaveBeenCalled()
      expect(r.resultado).toMatchObject({ ok: false, mensagem: expect.stringMatching(/API key not valid/) })
      expect(db.iaConexao.update).toHaveBeenCalledWith({ where: { id: 'nova' }, data: expect.objectContaining({ ultimoTesteOk: false }) })
    } finally { vi.unstubAllGlobals() }
  })
})

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => {
  const iaConexao = { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), count: vi.fn(), aggregate: vi.fn() }
  return {
    iaConexao,
    user: { findMany: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) => (typeof arg === 'function' ? (arg as (tx: unknown) => unknown)({ iaConexao }) : Promise.all(arg as unknown[]))),
  }
})
const auditoria = vi.hoisted(() => ({ registrarAcao: vi.fn() }))
// Administrador e gerente passam; quem não edita o projeto (role 'member' aqui) é barrado.
const acesso = vi.hoisted(() => ({ requireProjectPermission: vi.fn() }))
vi.mock('@/services/projectAccess', () => acesso)
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/auditoriaService', () => auditoria)
import { SemPermissaoError } from '@/services/authz'
import { excluirConexaoIa, listarModelosIa, obterConfigIa, registrarFalhaConexao, reordenarIa, salvarConexaoIa, testarConexaoSalvaIa, testarEntradaIa } from '@/services/iaConfigService'
import { cifrar, decifrar } from '@/lib/ia/cifra'

const admin = { userId: 'u', tenantId: 't', role: 'admin', projectId: 'p1' }
const membro = { ...admin, role: 'member' }
const conexao = (c: Record<string, unknown> = {}) => ({
  id: 'c1', tenantId: 't', nome: 'Claude', provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKeyCifrada: cifrar('antiga-1111'),
  baseUrl: null, maxTokens: null, ativo: true, ordem: 0, ultimoTesteEm: null, ultimoTesteOk: null, ultimoTesteErro: null,
  atualizadoPorId: 'u', createdAt: new Date(), updatedAt: new Date(), ...c,
})

beforeEach(() => {
  vi.clearAllMocks()
  acesso.requireProjectPermission.mockImplementation(async (sessao: { role: string }) => { if (sessao.role === 'member') throw new SemPermissaoError('projeto:editar') })
  vi.stubEnv('SESSION_SECRET', 'z'.repeat(40))
  vi.stubEnv('IA_PROVEDOR', '')
  db.iaConexao.findMany.mockResolvedValue([])
  db.iaConexao.findFirst.mockResolvedValue(null)
  db.iaConexao.count.mockResolvedValue(0)
  db.iaConexao.create.mockResolvedValue({ id: 'nova' })
  db.iaConexao.aggregate.mockResolvedValue({ _max: { ordem: null } })
  db.user.findMany.mockResolvedValue([{ id: 'u', name: 'Ana' }])
})

describe('conexões de IA do projeto', () => {
  it('só quem edita o projeto (admin e gerente) lê e altera', async () => {
    await expect(obterConfigIa(membro)).rejects.toMatchObject({ status: 403 })
    await expect(salvarConexaoIa(membro, { provedor: 'gemini', modelo: 'm', apiKey: 'k' })).rejects.toMatchObject({ status: 403 })
    await expect(reordenarIa(membro, ['c1'])).rejects.toMatchObject({ status: 403 })
    await expect(excluirConexaoIa(membro, 'c1')).rejects.toMatchObject({ status: 403 })
    await expect(testarEntradaIa(membro, { provedor: 'gemini', modelo: 'm' })).rejects.toMatchObject({ status: 403 })
  })

  it('lê, ordena e cria só no escopo do projeto', async () => {
    await obterConfigIa(admin)
    expect(db.iaConexao.findMany.mock.calls[0][0].where).toMatchObject({ tenantId: 't', projectId: 'p1' })
    await salvarConexaoIa(admin, { provedor: 'groq', modelo: 'llama', apiKey: 'k' })
    expect(db.iaConexao.aggregate.mock.calls[0][0].where).toEqual({ projectId: 'p1' })
    expect(acesso.requireProjectPermission).toHaveBeenCalledWith(admin, 'p1', 'projeto:editar')
  })

  it('a primeira conexão entra na posição 0; a chave é cifrada e a auditoria não a leva', async () => {
    await salvarConexaoIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: ' g-chave-9876 ' })
    const { data } = db.iaConexao.create.mock.calls[0][0]
    expect(data).toMatchObject({ tenantId: 't', projectId: 'p1', nome: 'Google Gemini · gemini-2.5-pro', provedor: 'gemini', ativo: true, ordem: 0 })
    expect(decifrar(data.apiKeyCifrada)).toBe('g-chave-9876')
    const auditado = JSON.stringify(auditoria.registrarAcao.mock.calls[0][0])
    expect(auditado).toContain('IA_CONEXAO_CRIAR')
    expect(auditado).not.toContain('g-chave')
  })

  it('conexão nova entra no fim da ordem', async () => {
    db.iaConexao.aggregate.mockResolvedValue({ _max: { ordem: 2 } })
    await salvarConexaoIa(admin, { nome: 'Barata', provedor: 'groq', modelo: 'llama', apiKey: 'k' })
    expect(db.iaConexao.create.mock.calls[0][0].data).toMatchObject({ nome: 'Barata', ordem: 3 })
  })

  it('outro modelo do mesmo provedor reaproveita a chave salva; de outro provedor, não', async () => {
    db.iaConexao.findFirst.mockResolvedValue(conexao())
    await salvarConexaoIa(admin, { provedor: 'anthropic', modelo: 'claude-haiku-5-5', copiarChaveDe: 'c1' })
    const { data } = db.iaConexao.create.mock.calls[0][0]
    expect(data).toMatchObject({ modelo: 'claude-haiku-5-5' })
    expect(decifrar(data.apiKeyCifrada)).toBe('antiga-1111')
    await expect(salvarConexaoIa(admin, { provedor: 'openai', modelo: 'gpt-5', copiarChaveDe: 'c1' })).rejects.toThrow(/Informe a chave de API do OpenAI/)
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

  it('reordenar grava a posição de cada uma; lista desatualizada é recusada', async () => {
    const ids = [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }]
    db.iaConexao.findMany.mockImplementation(async (args: { select?: unknown }) => (args.select ? ids : []))
    await reordenarIa(admin, ['c3', 'c1', 'c2'])
    expect(db.iaConexao.update.mock.calls.map(c => [c[0].where.id, c[0].data.ordem])).toEqual([['c3', 0], ['c1', 1], ['c2', 2]])
    expect(auditoria.registrarAcao).toHaveBeenCalledWith(expect.objectContaining({ action: 'IA_CONEXAO_ORDEM' }))
    await expect(reordenarIa(admin, ['c1', 'c2'])).rejects.toMatchObject({ status: 409 })
    await expect(reordenarIa(admin, ['c1', 'c1', 'c2'])).rejects.toMatchObject({ status: 409 })
  })

  it('excluir apaga a conexão', async () => {
    db.iaConexao.findFirst.mockResolvedValue(conexao())
    await excluirConexaoIa(admin, 'c1')
    expect(db.iaConexao.delete).toHaveBeenCalledWith({ where: { id: 'c1' } })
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

  it('modelos para o Mapa mental: utilizáveis na ordem (a 1ª é a padrão); servidor só sem conexões', async () => {
    vi.stubEnv('IA_PROVEDOR', 'fake')
    db.iaConexao.findMany.mockResolvedValue([conexao(), conexao({ id: 'x', provedor: 'xpto' }), conexao({ id: 'c2', nome: 'Haiku', ordem: 1 })])
    const modelos = await listarModelosIa('p1')
    expect(modelos.map(m => [m.id, m.nome, m.padrao])).toEqual([['c1', 'Claude', true], ['c2', 'Haiku', false]])
    db.iaConexao.findMany.mockResolvedValue([])
    expect((await listarModelosIa('p1')).map(m => [m.id, m.nome])).toEqual([['', 'Padrão do servidor']])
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

describe('chave restrita e falhas', () => {
  it('a visão da tela nunca leva a chave, nem o final dela', async () => {
    db.iaConexao.findMany.mockResolvedValue([conexao()])
    const visao = await obterConfigIa(admin)
    expect(visao.conexoes[0]).toMatchObject({ temChave: true })
    expect(JSON.stringify(visao)).not.toMatch(/antiga-1111|1111|apiKey|finalChave/)
  })

  it('a chave salva não grava mais o final dela', async () => {
    await salvarConexaoIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: 'g-chave-9876' })
    expect(db.iaConexao.create.mock.calls[0][0].data).not.toHaveProperty('apiKeyFinal')
  })

  it('falha numa geração real marca a conexão; corrigir (editar) limpa a marca', async () => {
    await registrarFalhaConexao('c1', 'chave de API recusada')
    expect(db.iaConexao.updateMany).toHaveBeenCalledWith({ where: { id: 'c1' }, data: expect.objectContaining({ ultimoTesteOk: false, ultimoTesteErro: 'chave de API recusada' }) })
    db.iaConexao.findFirst.mockResolvedValue(conexao({ ultimoTesteOk: false }))
    await salvarConexaoIa(admin, { id: 'c1', provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKey: 'nova-chave' })
    expect(db.iaConexao.update.mock.calls.at(-1)![0].data).toMatchObject({ ultimoTesteEm: null, ultimoTesteOk: null, ultimoTesteErro: null })
  })

  it('modelos do Mapa mental: a conexão que falhou vai para o fim e não é a padrão', async () => {
    db.iaConexao.findMany.mockResolvedValue([conexao({ ultimoTesteOk: false }), conexao({ id: 'c2', nome: 'Haiku', ordem: 1, ultimoTesteOk: true })])
    expect((await listarModelosIa('p1')).map(m => [m.id, m.padrao])).toEqual([['c2', true], ['c1', false]])
  })
})

describe('teste de conexão com modelos de raciocínio (Gemini 2.5)', () => {
  it('pede um limite folgado de tokens e aceita a conexão mesmo se o texto voltar vazio', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('data: {"choices":[{"delta":{"role":"assistant"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const r = await testarEntradaIa(admin, { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: 'g-1' })
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).max_tokens).toBeGreaterThanOrEqual(512)
      expect(r).toMatchObject({ ok: true, mensagem: expect.stringMatching(/aceitou a chave e o modelo/) })
    } finally { vi.unstubAllGlobals() }
  })
})

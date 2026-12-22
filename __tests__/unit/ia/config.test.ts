// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: {} }))
import { resolverCandidatosIa, resolverConfigIa, resolverConfigIaComOrigem, validarUrlPropria, type RegistroTenantIa } from '@/lib/ia/config'
import { cifrar } from '@/lib/ia/cifra'

const ENV = { SESSION_SECRET: 'x'.repeat(40) } as unknown as NodeJS.ProcessEnv
const env = (extra: Record<string, string>) => ({ ...ENV, ...extra }) as unknown as NodeJS.ProcessEnv
const nada = async () => []
const registro = (r: Partial<RegistroTenantIa>): RegistroTenantIa => ({ id: 'c1', nome: 'Gemini', provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKeyCifrada: cifrar('g-key', ENV), baseUrl: null, maxTokens: null, ativo: true, ordem: 0, ...r })

describe('resolverConfigIa (servidor)', () => {
  it('sem IA_PROVEDOR e sem configuração da instituição, a IA fica desligada', async () => {
    expect(await resolverConfigIa('t', { env: ENV, carregar: nada })).toBeNull()
  })
  it('lê provedor, modelo, chave, URL e limite de tokens do ambiente', async () => {
    expect(await resolverConfigIa('t', { env: env({ IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude-sonnet-5-5', IA_API_KEY: ' k ', IA_BASE_URL: '', IA_MAX_TOKENS: '4000' }), carregar: nada }))
      .toEqual({ provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKey: 'k', baseUrl: undefined, maxTokens: 4000 })
  })
  it('provedor de exemplo nunca liga em produção', async () => {
    expect(await resolverConfigIa('t', { env: env({ IA_PROVEDOR: 'fake', NODE_ENV: 'production' }), carregar: nada })).toBeNull()
  })
})

describe('resolverConfigIa (projeto)', () => {
  const servidor = env({ IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude', IA_API_KEY: 'k' })
  it('a configuração do projeto vale antes da do servidor, com a chave decifrada', async () => {
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => [registro({})] })).toEqual({
      origem: 'projeto', conexaoId: 'c1', nome: 'Gemini', config: { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: 'g-key', baseUrl: undefined, maxTokens: undefined },
    })
  })
  it('carrega só as conexões do projeto pedido (a instituição não entra mais)', async () => {
    const carregar = vi.fn(async () => [registro({})])
    await resolverCandidatosIa('projeto-9', { env: servidor, carregar })
    expect(carregar).toHaveBeenCalledWith('projeto-9')
  })
  it('inativa, com chave ilegível ou URL não liberada: volta ao servidor', async () => {
    expect((await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => [registro({ ativo: false })] }))?.origem).toBe('servidor')
    expect((await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => [registro({ apiKeyCifrada: 'v1.a.b.c' })] }))?.origem).toBe('servidor')
    expect((await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => [registro({ provedor: 'ollama', apiKeyCifrada: null, baseUrl: 'http://10.0.0.5:11434/v1' })] }))?.origem).toBe('servidor')
    expect((await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => { throw new Error('db fora') } }))?.origem).toBe('servidor')
  })
  it('URL própria só para hosts liberados em IA_HOSTS_PERMITIDOS', async () => {
    const liberado = env({ IA_HOSTS_PERMITIDOS: 'ollama.interno, ia.exemplo.com' })
    expect(validarUrlPropria('http://ollama.interno:11434/v1', liberado)).toBeNull()
    expect(validarUrlPropria('http://169.254.169.254/latest', liberado)).toMatch(/não está liberado/)
    expect(validarUrlPropria('ftp://ia.exemplo.com', liberado)).toMatch(/https:\/\//)
    expect(validarUrlPropria('https://user:pw@ia.exemplo.com', liberado)).toMatch(/usuário ou senha/)
    const r = await resolverConfigIaComOrigem('t', { env: liberado, carregar: async () => [registro({ provedor: 'ollama', apiKeyCifrada: null, baseUrl: 'http://ollama.interno:11434/v1', modelo: 'qwen2.5:7b' })] })
    expect(r).toMatchObject({ origem: 'projeto', config: { provedor: 'ollama', modelo: 'qwen2.5:7b', apiKey: undefined, baseUrl: 'http://ollama.interno:11434/v1', maxTokens: undefined } })
  })
})

describe('ordem de uso', () => {
  const servidor = env({ IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude', IA_API_KEY: 'k' })
  const conexoes = () => [
    registro({ id: 'oai', nome: 'OpenAI', provedor: 'openai', modelo: 'gpt-5', apiKeyCifrada: cifrar('o-key', ENV), ordem: 1 }),
    registro({ id: 'gem', nome: 'Gemini', ordem: 0 }),
    registro({ id: 'ruim', nome: 'Sem chave', provedor: 'groq', apiKeyCifrada: null, ordem: 2 }),
  ]
  it('candidatos na ordem, sem os inutilizáveis, e o servidor por último', async () => {
    const c = await resolverCandidatosIa('t', { env: servidor, carregar: async () => conexoes() })
    expect(c.map(x => x.conexaoId ?? x.origem)).toEqual(['gem', 'oai', 'servidor'])
  })
  it('a conexão escolhida vai primeiro; se não existe mais, vale a ordem', async () => {
    expect((await resolverCandidatosIa('t', { env: servidor, carregar: async () => conexoes(), conexaoId: 'oai' })).map(x => x.conexaoId ?? x.origem)).toEqual(['oai', 'gem', 'servidor'])
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => conexoes(), conexaoId: 'sumiu' })).toMatchObject({ conexaoId: 'gem' })
  })
})

describe('conexão que falhou não é a primeira opção', () => {
  const servidor = env({ IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude', IA_API_KEY: 'k' })
  const lista = () => [
    registro({ id: 'quebrada', nome: 'Claude', ordem: 0, ultimoTesteOk: false }),
    registro({ id: 'gem', nome: 'Gemini', ordem: 1, ultimoTesteOk: true }),
    registro({ id: 'oai', nome: 'OpenAI', provedor: 'openai', modelo: 'gpt-5', apiKeyCifrada: cifrar('o', ENV), ordem: 2, ultimoTesteOk: null }),
  ]
  it('as que funcionam vêm primeiro (na ordem), depois o servidor e, por último, as que falharam', async () => {
    const c = await resolverCandidatosIa('t', { env: servidor, carregar: async () => lista() })
    expect(c.map(x => x.conexaoId ?? x.origem)).toEqual(['gem', 'oai', 'servidor', 'quebrada'])
  })
  it('a conexão escolhida que falhou também não vai na frente', async () => {
    const c = await resolverCandidatosIa('t', { env: servidor, carregar: async () => lista(), conexaoId: 'quebrada' })
    expect(c.map(x => x.conexaoId ?? x.origem)).toEqual(['gem', 'oai', 'servidor', 'quebrada'])
  })
  it('corrigida (teste ok ou sem falha registrada), volta à posição configurada', async () => {
    const c = await resolverCandidatosIa('t', { env: servidor, carregar: async () => lista().map(r => ({ ...r, ultimoTesteOk: r.id === 'quebrada' ? true : r.ultimoTesteOk })) })
    expect(c.map(x => x.conexaoId ?? x.origem)).toEqual(['quebrada', 'gem', 'oai', 'servidor'])
  })
})

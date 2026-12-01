// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: {} }))
import { resolverConfigIa, resolverConfigIaComOrigem, validarUrlPropria, type RegistroTenantIa } from '@/lib/ia/config'
import { cifrar } from '@/lib/ia/cifra'

const ENV = { SESSION_SECRET: 'x'.repeat(40) } as unknown as NodeJS.ProcessEnv
const env = (extra: Record<string, string>) => ({ ...ENV, ...extra }) as unknown as NodeJS.ProcessEnv
const nada = async () => []
const registro = (r: Partial<RegistroTenantIa>): RegistroTenantIa => ({ id: 'c1', nome: 'Gemini', provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKeyCifrada: cifrar('g-key', ENV), baseUrl: null, maxTokens: null, ativo: true, padrao: true, ...r })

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

describe('resolverConfigIa (instituição)', () => {
  const servidor = env({ IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude', IA_API_KEY: 'k' })
  it('a configuração da instituição vale antes da do servidor, com a chave decifrada', async () => {
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => [registro({})] })).toEqual({
      origem: 'instituicao', conexaoId: 'c1', nome: 'Gemini', config: { provedor: 'gemini', modelo: 'gemini-2.5-pro', apiKey: 'g-key', baseUrl: undefined, maxTokens: undefined },
    })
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
    expect(r).toMatchObject({ origem: 'instituicao', config: { provedor: 'ollama', modelo: 'qwen2.5:7b', apiKey: undefined, baseUrl: 'http://ollama.interno:11434/v1', maxTokens: undefined } })
  })
})

describe('várias conexões', () => {
  const servidor = env({ IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude', IA_API_KEY: 'k' })
  const conexoes = () => [
    registro({ id: 'gem', nome: 'Gemini', padrao: true }),
    registro({ id: 'oai', nome: 'OpenAI', provedor: 'openai', modelo: 'gpt-5', apiKeyCifrada: cifrar('o-key', ENV), padrao: false }),
  ]
  it('usa a conexão escolhida; sem escolha, a padrão', async () => {
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => conexoes(), conexaoId: 'oai' })).toMatchObject({ conexaoId: 'oai', config: { provedor: 'openai', apiKey: 'o-key' } })
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => conexoes() })).toMatchObject({ conexaoId: 'gem' })
  })
  it('conexão escolhida que não existe mais cai na padrão; sem padrão, no servidor', async () => {
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => conexoes(), conexaoId: 'sumiu' })).toMatchObject({ conexaoId: 'gem' })
    expect(await resolverConfigIaComOrigem('t', { env: servidor, carregar: async () => conexoes().map(c => ({ ...c, padrao: false })) })).toMatchObject({ origem: 'servidor' })
  })
})

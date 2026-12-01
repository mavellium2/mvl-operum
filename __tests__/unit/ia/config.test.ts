// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { resolverConfigIa } from '@/lib/ia/config'

describe('resolverConfigIa', () => {
  it('sem IA_PROVEDOR a IA fica desligada', async () => {
    expect(await resolverConfigIa('t', {} as NodeJS.ProcessEnv)).toBeNull()
  })
  it('lê provedor, modelo, chave, URL e limite de tokens', async () => {
    expect(await resolverConfigIa('t', { IA_PROVEDOR: 'anthropic', IA_MODELO: 'claude-sonnet-5-5', IA_API_KEY: ' k ', IA_BASE_URL: '', IA_MAX_TOKENS: '4000' } as unknown as NodeJS.ProcessEnv))
      .toEqual({ provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKey: 'k', baseUrl: undefined, maxTokens: 4000 })
  })
  it('provedor de exemplo nunca liga em produção', async () => {
    expect(await resolverConfigIa('t', { IA_PROVEDOR: 'fake', NODE_ENV: 'production' } as unknown as NodeJS.ProcessEnv)).toBeNull()
  })
})

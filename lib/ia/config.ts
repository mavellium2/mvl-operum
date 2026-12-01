import 'server-only'
import type { ConfigIa } from './tipos'

/**
 * Configuração de IA usada por um tenant. Fase 1: variáveis de ambiente.
 * Fase 2 (SDD mapa-mental-ia, seção 3.3): consultar antes a configuração do tenant.
 * `null` = IA desligada.
 */
export async function resolverConfigIa(_tenantId: string, env: NodeJS.ProcessEnv = process.env): Promise<ConfigIa | null> {
  const provedor = env.IA_PROVEDOR?.trim()
  if (!provedor) return null
  if (provedor.toLowerCase() === 'fake' && env.NODE_ENV === 'production') return null
  const max = Number(env.IA_MAX_TOKENS)
  return {
    provedor,
    modelo: env.IA_MODELO?.trim() ?? '',
    apiKey: env.IA_API_KEY?.trim() || undefined,
    baseUrl: env.IA_BASE_URL?.trim() || undefined,
    maxTokens: Number.isFinite(max) && max > 0 ? Math.min(max, 64000) : undefined,
  }
}

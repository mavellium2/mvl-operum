import 'server-only'
import prisma from '@/lib/prisma'
import { decifrar } from './cifra'
import { provedorDoCatalogo } from './catalogo'
import type { ConfigIa } from './tipos'

/**
 * Configuração de IA usada por um tenant (SDD mapa-mental-ia, seção 3.3; ADR-118):
 * 1. a da instituição, cadastrada em Administração → Inteligência artificial;
 * 2. senão, a do servidor (variáveis IA_*).
 * `null` = IA desligada.
 */
export type OrigemConfigIa = 'instituicao' | 'servidor'

export interface RegistroTenantIa {
  provedor: string
  modelo: string
  apiKeyCifrada: string | null
  baseUrl: string | null
  maxTokens: number | null
  ativo: boolean
}

export function configDoAmbiente(env: NodeJS.ProcessEnv = process.env): ConfigIa | null {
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

/** Hosts liberados para URL própria (serviço compatível, Ollama, LM Studio). Proteção contra SSRF. */
export function hostsPermitidos(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.IA_HOSTS_PERMITIDOS ?? '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean)
}

/** Confere a URL própria de uma instituição; devolve a mensagem de erro ou null se for válida. */
export function validarUrlPropria(url: string, env: NodeJS.ProcessEnv = process.env): string | null {
  let alvo: URL
  try { alvo = new URL(url) } catch { return 'URL inválida.' }
  if (alvo.protocol !== 'https:' && alvo.protocol !== 'http:') return 'A URL deve começar com https:// ou http://.'
  if (alvo.username || alvo.password) return 'A URL não pode conter usuário ou senha.'
  const host = alvo.hostname.toLowerCase()
  const liberados = hostsPermitidos(env)
  if (!liberados.includes(host) && !liberados.includes(`${host}:${alvo.port}`)) {
    return `O host ${host} não está liberado neste servidor. Peça ao operador da plataforma para incluí-lo em IA_HOSTS_PERMITIDOS.`
  }
  return null
}

/** Registro da instituição → ConfigIa; null se inativo, incompleto ou com URL não liberada. */
export function configDoRegistro(r: RegistroTenantIa, env: NodeJS.ProcessEnv = process.env): ConfigIa | null {
  if (!r.ativo) return null
  const catalogo = provedorDoCatalogo(r.provedor)
  if (!catalogo) return null
  if (catalogo.urlPersonalizada && (!r.baseUrl || validarUrlPropria(r.baseUrl, env))) return null
  let apiKey: string | undefined
  if (r.apiKeyCifrada) {
    try { apiKey = decifrar(r.apiKeyCifrada, env) } catch { return null }
  }
  return {
    provedor: r.provedor,
    modelo: r.modelo,
    apiKey,
    baseUrl: catalogo.urlPersonalizada ? r.baseUrl ?? undefined : undefined,
    maxTokens: r.maxTokens ?? undefined,
  }
}

export async function resolverConfigIaComOrigem(
  tenantId: string,
  env: NodeJS.ProcessEnv = process.env,
  carregar: (tenantId: string) => Promise<RegistroTenantIa | null> = id => prisma.tenantIaConfig.findUnique({ where: { tenantId: id } }),
): Promise<{ config: ConfigIa; origem: OrigemConfigIa } | null> {
  const registro = await carregar(tenantId).catch(() => null)
  const daInstituicao = registro ? configDoRegistro(registro, env) : null
  if (daInstituicao) return { config: daInstituicao, origem: 'instituicao' }
  const doServidor = configDoAmbiente(env)
  return doServidor ? { config: doServidor, origem: 'servidor' } : null
}

export async function resolverConfigIa(
  tenantId: string,
  env: NodeJS.ProcessEnv = process.env,
  carregar?: (tenantId: string) => Promise<RegistroTenantIa | null>,
): Promise<ConfigIa | null> {
  return (await resolverConfigIaComOrigem(tenantId, env, carregar))?.config ?? null
}

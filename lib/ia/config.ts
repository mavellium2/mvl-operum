import 'server-only'
import prisma from '@/lib/prisma'
import { decifrar } from './cifra'
import { provedorDoCatalogo } from './catalogo'
import type { ConfigIa } from './tipos'

/**
 * Configuração de IA usada por um projeto (SDD mapa-mental-ia, seção 3.3; ADR-118, ADR-133), em ordem:
 * 1. a conexão pedida (ex.: a escolhida no Mapa mental), se ativa e válida;
 * 2. as conexões ativas do projeto, na ordem de uso (menu Inteligência artificial do projeto);
 * 3. a do servidor (variáveis IA_*).
 * Se uma falhar antes de responder, quem chama passa para a próxima (`gerarComReserva`).
 */
export type OrigemConfigIa = 'projeto' | 'servidor'

export interface RegistroTenantIa {
  id?: string
  nome?: string
  provedor: string
  modelo: string
  apiKeyCifrada: string | null
  baseUrl: string | null
  maxTokens: number | null
  ativo: boolean
  ordem?: number
  /** Resultado do último teste: false = falhou (a conexão fica fora da frente da fila). */
  ultimoTesteOk?: boolean | null
}

export interface CandidatoIa { config: ConfigIa; origem: OrigemConfigIa; conexaoId?: string; nome?: string }

/** A conexão falhou no último teste ou numa geração real: não pode ser a primeira opção. */
export const falhou = (r: Pick<RegistroTenantIa, 'ultimoTesteOk'>) => r.ultimoTesteOk === false

/**
 * Ordem efetiva de uso: as conexões que funcionam, na ordem configurada; as que falharam saem da
 * frente (a posição configurada continua guardada: ao corrigir e testar, voltam ao lugar).
 */
export function ordemEfetiva<T extends Pick<RegistroTenantIa, 'ultimoTesteOk' | 'ordem'>>(registros: T[]): T[] {
  const ordenadas = [...registros].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
  return [...ordenadas.filter(r => !falhou(r)), ...ordenadas.filter(falhou)]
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
  // Provedor que exige chave, sem chave: falharia em toda chamada, então fica fora da ordem.
  if (catalogo.exigeChave && !apiKey) return null
  return {
    provedor: r.provedor,
    modelo: r.modelo,
    apiKey,
    baseUrl: catalogo.urlPersonalizada ? r.baseUrl ?? undefined : undefined,
    maxTokens: r.maxTokens ?? undefined,
  }
}

export interface OpcoesResolver {
  /** Conexão escolhida pelo usuário; vai primeiro, antes da ordem de uso. */
  conexaoId?: string | null
  env?: NodeJS.ProcessEnv
  /** Conexões ativas do projeto (injetável nos testes). */
  carregar?: (projectId: string) => Promise<RegistroTenantIa[]>
}

const carregarConexoes = (projectId: string) => prisma.iaConexao.findMany({ where: { projectId, ativo: true }, orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }] })

/**
 * Todas as configurações utilizáveis, na ordem em que devem ser tentadas: a escolhida, as
 * conexões que funcionam (ordem de uso), o padrão do servidor e, por último, as que falharam
 * (só como último recurso: a falha pode ter sido passageira).
 */
export async function resolverCandidatosIa(projectId: string, opcoes: OpcoesResolver = {}): Promise<CandidatoIa[]> {
  const env = opcoes.env ?? process.env
  const conexoes = await (opcoes.carregar ?? carregarConexoes)(projectId).catch(() => [] as RegistroTenantIa[])
  const ordenadas = ordemEfetiva(conexoes)
  const escolhida = opcoes.conexaoId ? ordenadas.filter(c => c.id === opcoes.conexaoId && !falhou(c)) : []
  const montar = (c: RegistroTenantIa): CandidatoIa | null => {
    const config = configDoRegistro(c, env)
    return config ? { config, origem: 'projeto', conexaoId: c.id, nome: c.nome } : null
  }
  const saudaveis = [...escolhida, ...ordenadas.filter(c => !falhou(c) && !escolhida.includes(c))].map(montar).filter((c): c is CandidatoIa => !!c)
  const quebradas = ordenadas.filter(falhou).map(montar).filter((c): c is CandidatoIa => !!c)
  const doServidor = configDoAmbiente(env)
  return [...saudaveis, ...(doServidor ? [{ config: doServidor, origem: 'servidor' as const }] : []), ...quebradas]
}

export async function resolverConfigIaComOrigem(projectId: string, opcoes: OpcoesResolver = {}): Promise<CandidatoIa | null> {
  return (await resolverCandidatosIa(projectId, opcoes))[0] ?? null
}

export async function resolverConfigIa(projectId: string, opcoes: OpcoesResolver = {}): Promise<ConfigIa | null> {
  return (await resolverConfigIaComOrigem(projectId, opcoes))?.config ?? null
}

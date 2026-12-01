import 'server-only'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'

/**
 * Cifra das chaves de API guardadas por instituição (ADR-118): AES-256-GCM.
 * Chave mestra: IA_CHAVE_CIFRA (32 bytes em base64); sem ela, derivada de SESSION_SECRET
 * por HKDF com contexto próprio. Formato: "v1.<iv>.<tag>.<texto cifrado>" em base64url.
 */
function chaveMestra(env: NodeJS.ProcessEnv = process.env): Buffer {
  const propria = env.IA_CHAVE_CIFRA?.trim()
  if (propria) {
    const chave = Buffer.from(propria, 'base64')
    if (chave.length !== 32) throw new Error('IA_CHAVE_CIFRA deve ter 32 bytes em base64 (gere com: openssl rand -base64 32).')
    return chave
  }
  const segredo = env.SESSION_SECRET
  if (!segredo || segredo.length < 32) throw new Error('Defina IA_CHAVE_CIFRA (ou SESSION_SECRET com 32+ caracteres) para guardar chaves de IA.')
  return Buffer.from(hkdfSync('sha256', segredo, 'operum', 'operum:ia:chaves-de-api:v1', 32))
}

export function cifrar(texto: string, env?: NodeJS.ProcessEnv): string {
  const iv = randomBytes(12)
  const cifra = createCipheriv('aes-256-gcm', chaveMestra(env), iv)
  const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()])
  return ['v1', iv.toString('base64url'), cifra.getAuthTag().toString('base64url'), dados.toString('base64url')].join('.')
}

export function decifrar(valor: string, env?: NodeJS.ProcessEnv): string {
  const [versao, iv, tag, dados] = valor.split('.')
  if (versao !== 'v1' || !iv || !tag || !dados) throw new Error('Chave de IA guardada em formato desconhecido.')
  const decifra = createDecipheriv('aes-256-gcm', chaveMestra(env), Buffer.from(iv, 'base64url'))
  decifra.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decifra.update(Buffer.from(dados, 'base64url')), decifra.final()]).toString('utf8')
}

/** Final visível da chave na tela ("…abcd"); nunca a chave inteira. */
export const finalDaChave = (chave: string) => chave.slice(-4)

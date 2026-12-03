import 'server-only'
import { lookup as consultarDns, type LookupAddress } from 'node:dns'
import https from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib'

/**
 * Baixa uma página pública informada pelo usuário (fonte "link" do mapa mental), protegido
 * contra SSRF: o app roda na rede interna do Docker, onde uma URL qualquer alcançaria os
 * outros serviços. Mesmas regras do download de anexos do mcp-server (`mcp-server/src/download.ts`):
 * só HTTPS na 443, IP conferido no `lookup` da própria conexão (resiste a DNS rebinding),
 * redirecionamentos conferidos a cada salto, limite de bytes (também descomprimidos) e prazo total.
 */

const BLOQUEADOS = new BlockList()
for (const [rede, prefixo] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) BLOQUEADOS.addSubnet(rede, prefixo, 'ipv4')
// O BlockList aplica as regras IPv4 também a ::ffff:a.b.c.d.
for (const [rede, prefixo] of [
  ['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['2001:db8::', 32],
  ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
] as const) BLOQUEADOS.addSubnet(rede, prefixo, 'ipv6')

export function enderecoPublico(ip: string): boolean {
  const familia = isIP(ip)
  return familia !== 0 && !BLOQUEADOS.check(ip, familia === 4 ? 'ipv4' : 'ipv6')
}

export class PaginaError extends Error {}

const SALTOS = 3
const PRAZO_MS = 15_000
export const LIMITE_BYTES = 2 * 1024 * 1024
const SIMULTANEAS = 4
const TIPOS = ['text/html', 'application/xhtml+xml', 'text/plain']

export interface Pagina { url: string; tipo: string; bytes: Buffer }

export interface OpcoesDownload {
  /** Só para testes: aceita o servidor local, com certificado próprio e fora da 443. */
  teste?: { permitir: (ip: string) => boolean; ca?: string | Buffer }
}

const recusado = () => new PaginaError('O endereço não é público. Use um link https acessível pela internet.')

export function conferirUrl(bruta: string, opcoes: OpcoesDownload = {}): URL {
  let url: URL
  try { url = new URL(bruta) } catch { throw new PaginaError('Link inválido.') }
  if (url.protocol !== 'https:') throw new PaginaError('Só links https são aceitos.')
  if (url.username || url.password) throw new PaginaError('O link não pode conter usuário ou senha.')
  if (url.port && !opcoes.teste) throw new PaginaError('O link deve usar a porta padrão do https.')
  // IP literal não passa pelo lookup: confere aqui.
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && !(opcoes.teste?.permitir ?? enderecoPublico)(host)) throw recusado()
  return url
}

function consultaSegura(permitir: (ip: string) => boolean): LookupFunction {
  return ((host: string, opcoes: { all?: boolean }, retorno: (...args: unknown[]) => void) => {
    consultarDns(host, { all: true }, (erro, enderecos: LookupAddress[]) => {
      if (erro) return retorno(erro)
      if (!enderecos.length || enderecos.some(e => !permitir(e.address))) return retorno(recusado())
      if (opcoes?.all) return retorno(null, enderecos)
      retorno(null, enderecos[0].address, enderecos[0].family)
    })
  }) as LookupFunction
}

function descomprimir(bytes: Buffer, codificacao: string): Buffer {
  const limite = { maxOutputLength: LIMITE_BYTES }
  try {
    if (!codificacao || codificacao === 'identity') return bytes
    if (codificacao === 'gzip') return gunzipSync(bytes, limite)
    if (codificacao === 'deflate') return inflateSync(bytes, limite)
    if (codificacao === 'br') return brotliDecompressSync(bytes, limite)
  } catch { throw new PaginaError('A página é grande demais ou veio corrompida.') }
  throw new PaginaError('A página veio numa codificação não suportada.')
}

function umaVez(url: URL, opcoes: OpcoesDownload, prazo: number): Promise<{ destino?: string; pagina?: Pagina }> {
  return new Promise((resolver, rejeitar) => {
    const falhar = (erro: Error) => {
      if (erro instanceof PaginaError) return rejeitar(erro)
      // Detalhes de rede não voltam para o usuário: serviriam para sondar a rede.
      rejeitar(new PaginaError(erro.name === 'AbortError' || erro.name === 'TimeoutError' ? 'A página demorou demais para responder.' : 'Não foi possível abrir a página.'))
    }
    const req = https.get(url, {
      lookup: consultaSegura(opcoes.teste?.permitir ?? enderecoPublico),
      // Sem pool: toda conexão passa pelo lookup acima.
      agent: false,
      headers: { 'user-agent': 'Operum/1.0', accept: TIPOS.join(', '), 'accept-encoding': 'identity' },
      signal: AbortSignal.timeout(Math.max(1, prazo - Date.now())),
      ...(opcoes.teste?.ca ? { ca: opcoes.teste.ca } : {}),
    }, res => {
      const status = res.statusCode ?? 0
      const desistir = (erro: PaginaError) => { res.destroy(); rejeitar(erro) }
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        try { return resolver({ destino: new URL(res.headers.location, url).toString() }) } catch { return rejeitar(new PaginaError('A página redirecionou para um link inválido.')) }
      }
      if (status < 200 || status >= 300) return desistir(new PaginaError(`A página respondeu HTTP ${status}.`))
      const tipo = res.headers['content-type'] ?? ''
      if (!TIPOS.includes(tipo.split(';')[0].trim().toLowerCase())) return desistir(new PaginaError('O link não é uma página de texto. Para PDF, use "Enviar PDF".'))
      const grande = () => desistir(new PaginaError('A página passa de 2 MB.'))
      if (Number(res.headers['content-length']) > LIMITE_BYTES) return grande()
      const pedacos: Buffer[] = []
      let total = 0
      res.on('data', (p: Buffer) => { total += p.length; if (total > LIMITE_BYTES) grande(); else pedacos.push(p) })
      res.on('end', () => {
        try { resolver({ pagina: { url: url.toString(), tipo, bytes: descomprimir(Buffer.concat(pedacos), String(res.headers['content-encoding'] ?? '').toLowerCase()) } }) }
        catch (e) { falhar(e as Error) }
      })
      res.on('error', falhar)
    })
    req.on('error', falhar)
  })
}

let emAndamento = 0

export async function baixarPagina(bruta: string, opcoes: OpcoesDownload = {}): Promise<Pagina> {
  let url = conferirUrl(bruta, opcoes)
  if (emAndamento >= SIMULTANEAS) throw new PaginaError('Há muitos links sendo lidos agora. Tente de novo em instantes.')
  emAndamento++
  try {
    const prazo = Date.now() + PRAZO_MS
    for (let salto = 0; salto <= SALTOS; salto++) {
      const { destino, pagina } = await umaVez(url, opcoes, prazo)
      if (pagina) return pagina
      url = conferirUrl(destino!, opcoes)
    }
    throw new PaginaError('A página redirecionou vezes demais.')
  } finally {
    emAndamento--
  }
}

// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import https from 'node:https'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { baixarPagina, conferirUrl, enderecoPublico, LIMITE_BYTES } from '@/lib/web/baixarPagina'
import { textoDaPagina } from '@/lib/web/textoDaPagina'

describe('fonte por link: o que é recusado', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.18.0.2', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', '::127.0.0.1', '::ffff:7f00:1', 'fd00::1', 'fe80::1', '64:ff9b::a00:1', '2002:a00:1::', 'nao-e-ip'])('%s não é público', ip => {
    expect(enderecoPublico(ip)).toBe(false)
  })
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('%s é público', ip => { expect(enderecoPublico(ip)).toBe(true) })
  it.each([
    ['http://exemplo.com', /https/], ['file:///etc/passwd', /https/], ['https://exemplo.com:6379/', /porta/],
    ['https://127.0.0.1/', /não é público/], ['https://[::1]/', /não é público/], ['https://2130706433/', /não é público/], ['nada', /inválido/],
  ])('%s', (url, erro) => { expect(() => conferirUrl(url)).toThrow(erro) })
  it('nome que resolve para a rede local é barrado na conexão', async () => {
    await expect(baixarPagina('https://localhost/')).rejects.toThrow(/não é público/)
  })
})

describe('texto da página', () => {
  it('fica com o título e o texto, sem scripts, menus nem rodapé', () => {
    const r = textoDaPagina('<html><head><title>Horta &amp; Escola</title><style>p{}</style></head><body><nav><a>Menu</a></nav><h1>Plantio</h1><p>Regar 2&#215; por dia</p><ul><li>Alface</li></ul><script>var a = "<p>não</p>"</script><footer>Rodapé</footer></body></html>')
    expect(r).toEqual({ titulo: 'Horta & Escola', texto: 'Plantio\nRegar 2× por dia\n- Alface' })
  })
  it('não vaza o que está dentro de atributos com ">"', () => {
    expect(textoDaPagina(`<div data-x='{"a":"<b>não</b>"}' title="x > y">Sim</div><SCRIPT>1</SCRIPT><p>fim</p>`).texto).toBe('Sim\nfim')
  })
  it('prefere o conteúdo principal quando ele é substancial', () => {
    const miolo = 'Conteúdo principal. '.repeat(40)
    expect(textoDaPagina(`<div>Propaganda</div><main><p>${miolo}</p></main>`).texto).toBe(miolo.trim())
  })
  it('não trava com marcação quebrada em volume', () => {
    const inicio = Date.now()
    textoDaPagina('<script '.repeat(50_000) + '<a '.repeat(100_000) + '<!--'.repeat(50_000))
    textoDaPagina('<nav>'.repeat(50_000) + '</aside>'.repeat(50_000))
    expect(Date.now() - inicio).toBeLessThan(4000)
  })
})

// Servidor HTTPS local com certificado gerado na hora (sem chave commitada).
const temOpenssl = (() => { try { execFileSync('openssl', ['version'], { stdio: 'ignore' }); return true } catch { return false } })()

describe.skipIf(!temOpenssl)('baixar página', () => {
  let pasta = '', base = '', ca = Buffer.alloc(0), servidor: https.Server
  const baixar = (caminho: string, permitir = (ip: string) => ip === '127.0.0.1' || ip === '::1') => baixarPagina(`${base}${caminho}`, { teste: { permitir, ca } })
  beforeAll(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'pagina-'))
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', join(pasta, 'k.pem'), '-out', join(pasta, 'c.pem')], { stdio: 'ignore' })
    ca = readFileSync(join(pasta, 'c.pem'))
    servidor = https.createServer({ key: readFileSync(join(pasta, 'k.pem')), cert: ca }, (req, res) => {
      if (req.url === '/ir') return res.writeHead(302, { location: '/ok' }).end()
      if (req.url === '/dentro') return res.writeHead(302, { location: 'https://10.0.0.1/' }).end()
      if (req.url === '/volta') return res.writeHead(302, { location: '/volta' }).end()
      if (req.url === '/pdf') return res.writeHead(200, { 'content-type': 'application/pdf' }).end('%PDF')
      if (req.url === '/grande') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(Buffer.alloc(LIMITE_BYTES + 1, 'a')) }
      if (req.url === '/bomba') return res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }).end(gzipSync(Buffer.alloc(LIMITE_BYTES * 4, 'a')))
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip' }).end(gzipSync('<p>olá</p>'))
    })
    await new Promise<void>(r => servidor.listen(0, '127.0.0.1', r))
    base = `https://localhost:${(servidor.address() as AddressInfo).port}`
  })
  afterAll(async () => { servidor.closeAllConnections(); await new Promise(r => servidor.close(r)); rmSync(pasta, { recursive: true, force: true }) })

  it('segue o redirecionamento e descomprime', async () => {
    const p = await baixar('/ir')
    expect(p.bytes.toString()).toBe('<p>olá</p>')
    expect(p.url).toBe(`${base}/ok`)
  })
  it.each([['/dentro', /não é público/], ['/volta', /vezes demais/], ['/pdf', /Enviar PDF/], ['/grande', /2 MB/], ['/bomba', /grande demais/]])('recusa %s', async (caminho, erro) => {
    await expect(baixar(caminho)).rejects.toThrow(erro)
  })
})

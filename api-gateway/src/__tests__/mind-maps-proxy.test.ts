import { afterEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import type { Server } from 'http'
import type { AddressInfo } from 'net'

vi.mock('../middleware/auth', () => ({
  sameSecret: () => false, isPublicAuthAllowed: () => true,
  authMiddleware: () => (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    req.headers['x-user-id'] = 'verified-user'
    req.headers['x-tenant-id'] = 'verified-tenant'
    next()
  },
}))
vi.mock('../middleware/authorization', () => ({ authorizationMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next() }))
import { createGatewayApp } from '../app'

const servers: Server[] = []
async function listen(app: express.Express) {
  const server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  servers.push(server)
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
afterEach(async () => {
  for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())) }
  vi.unstubAllEnvs()
})

describe('proxy do mapa mental para o app', () => {
  it('repassa caminho, consulta e corpo com a identidade verificada e a chave interna', async () => {
    const upstream = express()
    upstream.use(express.json())
    upstream.use((req, res) => res.json({ url: req.originalUrl, body: req.body, key: req.headers['x-internal-api-key'], user: req.headers['x-user-id'] }))
    vi.stubEnv('AUTHORIZATION_SERVICE_URL', await listen(upstream))
    vi.stubEnv('INTERNAL_API_KEY', 'trusted-key')
    const base = await listen(createGatewayApp())
    const lista = await (await fetch(`${base}/mind-maps?projectId=p1`, { headers: { 'X-Internal-Api-Key': 'forged' } })).json()
    expect(lista).toMatchObject({ url: '/api/internal/mind-maps?projectId=p1', key: 'trusted-key', user: 'verified-user' })
    const eap = await (await fetch(`${base}/mind-maps/m1/eap/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"projectId":"p1"}' })).json()
    expect(eap).toMatchObject({ url: '/api/internal/mind-maps/m1/eap', body: { projectId: 'p1' } })
    expect((await fetch(`${base}/mind-maps/m1`, { method: 'DELETE' })).status).toBe(405)
    expect((await fetch(`${base}/mind-maps/m1/outra-coisa`)).status).toBe(404)
  })
})

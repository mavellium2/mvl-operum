import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { registerMindMapTools } from '../tools/mindMaps'

const registered = vi.hoisted(() => new Map<string, { schema: z.ZodRawShape; run: (a: unknown, c: unknown) => Promise<unknown> }>())
vi.mock('../tool.js', async importOriginal => ({
  ...await importOriginal<typeof import('../tool.js')>(),
  defineTool: (_s: unknown, _r: unknown, name: string, def: { inputSchema: z.ZodRawShape }, run: never) => registered.set(name, { schema: def.inputSchema, run }),
}))
beforeEach(() => { registered.clear(); registerMindMapTools({} as never, {} as never) })

const contexto = () => ({ gw: { get: vi.fn().mockResolvedValue({}), post: vi.fn().mockResolvedValue({ mapaId: 'm1' }), patch: vi.fn().mockResolvedValue({}) } })

describe('ferramentas do mapa mental', () => {
  it('lê mapas e fontes pelo gateway, com os ids na ordem pedida', async () => {
    const ctx = contexto()
    await registered.get('operum_get_mapa_mental')!.run({ project_id: 'p1', mapa_id: 'm1' }, ctx)
    expect(ctx.gw.get).toHaveBeenCalledWith('/mind-maps/m1', { projectId: 'p1' })
    await registered.get('operum_get_fontes_do_projeto')!.run({ project_id: 'p1', fontes: ['doc:CHARTER', 'projeto'] }, ctx)
    expect(ctx.gw.get).toHaveBeenCalledWith('/mind-maps/sources', { projectId: 'p1', ids: 'doc:CHARTER,projeto' })
  })
  it('grava e registra na auditoria', async () => {
    const ctx = contexto()
    await registered.get('operum_create_mapa_mental')!.run({ project_id: 'p1', markdown: '# A\n## B', fontes: ['projeto'] }, ctx)
    expect(ctx.gw.post).toHaveBeenCalledWith('/mind-maps', { projectId: 'p1', markdown: '# A\n## B', fontes: ['projeto'], titulo: undefined })
    expect(ctx.gw.post).toHaveBeenCalledWith('/audit', expect.objectContaining({ entity: 'MapaMental', entityId: 'm1' }))
    await registered.get('operum_update_mapa_mental')!.run({ project_id: 'p1', mapa_id: 'm1', markdown: '# A', versao: 'v1' }, ctx)
    expect(ctx.gw.patch).toHaveBeenCalledWith('/mind-maps/m1', { projectId: 'p1', markdown: '# A', versao: 'v1', confirmarPerdas: undefined })
  })
  it('só leva para a EAP com confirmação, aplicando as versões da prévia', async () => {
    const ctx = contexto()
    const entrada = { project_id: 'p1', mapa_id: 'm1', incluir: 'todos', versao_eap: 3, versao_mapa: 'v1' }
    await expect(registered.get('operum_levar_para_eap')!.run(entrada, ctx)).rejects.toThrow(/confirm/)
    expect(ctx.gw.post).not.toHaveBeenCalled()
    await registered.get('operum_levar_para_eap')!.run({ ...entrada, confirm: true }, ctx)
    expect(ctx.gw.post).toHaveBeenCalledWith('/mind-maps/m1/eap', { projectId: 'p1', opcoes: { incluir: 'todos' }, aplicar: { versaoEap: 3, versaoMapa: 'v1' } })
  })
})

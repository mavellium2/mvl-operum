// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

interface Linha { id: string; parentId: string | null; order: number; title: string; code: string; version: number; properties: unknown }
const banco = vi.hoisted(() => ({ linhas: [] as Linha[], seq: 0 }))
/** Banco simulado que aplica a restrição única (parentId, order) a cada escrita, como o PostgreSQL. */
const tx = vi.hoisted(() => {
  const conferir = (l: Linha) => {
    if (l.parentId && banco.linhas.some(o => o !== l && o.id !== l.id && o.parentId === l.parentId && o.order === l.order)) throw new Error(`ordem repetida em ${l.parentId}: ${l.order}`)
  }
  return {
    $executeRaw: async () => 0,
    wbsNode: {
      findMany: async () => [...banco.linhas].sort((a, b) => a.order - b.order).map(l => ({ ...l })),
      findFirst: async (a: { where: { parentId?: string | null } }) => banco.linhas.find(l => a.where.parentId === undefined || l.parentId === a.where.parentId) ?? null,
      update: async (a: { where: { id: string }; data: Partial<Linha> }) => {
        const l = banco.linhas.find(x => x.id === a.where.id)!
        const novo = { ...l, ...a.data }
        conferir(novo)
        Object.assign(l, a.data)
        return { ...l }
      },
      create: async (a: { data: Omit<Linha, 'id' | 'version'> }) => {
        const l = { ...a.data, id: `n${++banco.seq}`, version: 0 }
        conferir(l)
        banco.linhas.push(l)
        return { id: l.id }
      },
    },
  }
})
const db = vi.hoisted(() => ({ $transaction: vi.fn(), project: { findFirst: vi.fn() }, mapaMental: { findFirst: vi.fn(), update: vi.fn() } }))
const mapaSvc = vi.hoisted(() => ({ obterMapa: vi.fn() }))
const sync = vi.hoisted(() => ({ sincronizarEapSprintSePermitido: vi.fn() }))
const authz = vi.hoisted(() => ({ exigirPermissao: vi.fn() }))
const auditoria = vi.hoisted(() => ({ registrarAcao: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/services/mapaVersaoService', () => ({ registrarVersao: vi.fn(async () => {}) }))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/authz', () => authz)
vi.mock('@/services/auditoriaService', () => auditoria)
vi.mock('@/services/eapSprintSyncService', () => sync)
vi.mock('@/services/mapaMentalService', () => ({ ...mapaSvc, MapaMentalError: class extends Error { constructor(m: string, readonly status = 400) { super(m) } } }))
import { levarParaEap } from '@/services/mapaEapService'
import { acrescentarNosNaEap, WbsConflictError } from '@/services/wbsService'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { montarPlanoEap, OPCOES_PADRAO } from '@/lib/mapaMental/eapPlano'

const s = { userId: 'u', tenantId: 't', role: 'admin' }
const linha = (id: string, parentId: string | null, order: number, title: string, code: string): Linha => ({ id, parentId, order, title, code, version: 7, properties: {} })
const codigos = () => banco.linhas.filter(l => l.parentId).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })).map(l => `${l.code} ${l.title}`)

beforeEach(() => {
  vi.clearAllMocks()
  banco.seq = 0
  banco.linhas = [linha('r', null, 0, 'Projeto', '1'), linha('a', 'r', 0, 'Concepção', '1.1'), linha('b', 'r', 1, 'Compras', '1.2'), linha('c', 'r', 2, 'Entrega', '1.3'), linha('a1', 'a', 0, 'Estudo', '1.1.1')]
  db.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx))
  sync.sincronizarEapSprintSePermitido.mockResolvedValue({ cardsCriados: 1 })
})

describe('acrescentarNosNaEap', () => {
  it('insere no meio sem colidir a ordem entre irmãos e recalcula os códigos', async () => {
    const mapa = arvoreNova('# H\n## Projetos\n### [x] Planta\n')
    const criados = await acrescentarNosNaEap({ projectId: 'p', tenantId: 't', versaoEsperada: 7 }, nos =>
      montarPlanoEap(mapa, nos, { ...OPCOES_PADRAO, inserirDepois: { [mapa.filhos[0].id]: 'a' } }))
    expect(Object.keys(criados)).toHaveLength(2)
    expect(codigos()).toEqual(['1.1 Concepção', '1.1.1 Estudo', '1.2 Projetos', '1.2.1 Planta', '1.3 Compras', '1.4 Entrega'])
    expect(banco.linhas.find(l => l.id === 'r')!.version).toBe(8)
  })

  it('EAP alterada desde a prévia: conflito, sem gravar', async () => {
    await expect(acrescentarNosNaEap({ projectId: 'p', tenantId: 't', versaoEsperada: 6 }, () => ({ insercoes: [], novos: {} }))).rejects.toBeInstanceOf(WbsConflictError)
    expect(banco.linhas).toHaveLength(5)
  })
})

describe('levarParaEap', () => {
  const mapa = () => ({ id: 'm', versao: 'v1', situacao: 'PRONTO', arvore: arvoreNova('# H\n## Compras\n### [x] Cotar peças\n## Testes\n### [x] Testar\n') })

  it('mescla na fase existente, cria a nova no fim, marca o mapa, audita e sincroniza', async () => {
    const m = mapa()
    mapaSvc.obterMapa.mockResolvedValue(m)
    db.mapaMental.findFirst.mockResolvedValue({ markdown: '', arvore: m.arvore, titulo: 'H' })
    const r = await levarParaEap(s, 'p', 'm', OPCOES_PADRAO, 7, 'v1')
    expect(r).toEqual({ fases: 1, cards: 2, itens: 0, criacoes: 3, sincronizado: true })
    expect(codigos()).toEqual(['1.1 Concepção', '1.1.1 Estudo', '1.2 Compras', '1.2.1 Cotar peças', '1.3 Entrega', '1.4 Testes', '1.4.1 Testar'])
    const gravada = db.mapaMental.update.mock.calls[0][0].data.arvore
    expect(gravada.filhos[0].eap).toMatchObject({ noId: 'b' })
    expect(gravada.filhos[1].filhos[0].eap.noId).toMatch(/^n/)
    expect(auditoria.registrarAcao).toHaveBeenCalledWith(expect.objectContaining({ action: 'MAPA_MENTAL_PARA_EAP', entityId: 'm' }))
    expect(sync.sincronizarEapSprintSePermitido).toHaveBeenCalledWith(s, 'p')
    expect(authz.exigirPermissao.mock.calls.map(c => c[2])).toEqual(expect.arrayContaining(['projeto:editar', 'quadro:cards', 'planilha:orcado']))

    // Levar de novo o mesmo mapa não cria nada.
    mapaSvc.obterMapa.mockResolvedValue({ ...m, arvore: gravada })
    await expect(levarParaEap(s, 'p', 'm', OPCOES_PADRAO, 8, 'v1')).rejects.toThrow(/nada novo/)
    expect(banco.linhas).toHaveLength(8)
  })

  it('mapa ou EAP alterados depois da prévia: 409', async () => {
    mapaSvc.obterMapa.mockResolvedValue(mapa())
    await expect(levarParaEap(s, 'p', 'm', OPCOES_PADRAO, 7, 'outra')).rejects.toMatchObject({ status: 409 })
    await expect(levarParaEap(s, 'p', 'm', OPCOES_PADRAO, 1, 'v1')).rejects.toMatchObject({ status: 409 })
    expect(banco.linhas).toHaveLength(5)
  })
})

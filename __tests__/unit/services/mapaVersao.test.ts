// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => ({
  mapaMentalVersao: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn(), count: vi.fn() },
  mapaMental: { findFirst: vi.fn(), updateMany: vi.fn() },
  user: { findMany: vi.fn() },
}))
const authz = vi.hoisted(() => ({ exigirPermissao: vi.fn(), can: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/authz', () => authz)
vi.mock('@/services/auditoriaService', () => ({ registrarAcao: vi.fn() }))
import { JANELA_EDICAO_MS, listarVersoes, registrarVersao, restaurarVersao, revisarVersao, salvarVersaoNomeada } from '@/services/mapaVersaoService'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { compararArvores, resumirDiferencas } from '@/lib/mapaMental/diferencas'
import { definirSituacao, editarTexto, remover } from '@/lib/mapaMental/edicao'

const s = { userId: 'u', tenantId: 't', role: 'member' }
const arvore = arvoreNova('# H\n## A\n## B\n')
const base = { tenantId: 't', mapaId: 'm', arvore, autorId: 'u' }
const agora = new Date('2026-12-02T12:00:00Z')
const mapa = (extra = {}) => ({ id: 'm', markdown: '', arvore, titulo: 'H', situacao: 'PRONTO', updatedAt: new Date('2026-12-02T11:00:00Z'), ...extra })

beforeEach(() => {
  vi.clearAllMocks()
  db.mapaMentalVersao.count.mockResolvedValue(1)
  db.mapaMental.findFirst.mockResolvedValue(mapa())
  db.mapaMental.updateMany.mockResolvedValue({ count: 1 })
  authz.can.mockResolvedValue(false)
})

describe('versões do mapa', () => {
  it('edições seguidas do mesmo autor viram uma versão; outro autor ou fora da janela abre outra', async () => {
    const ultima = { id: 'v1', numero: 3, origem: 'edicao', status: null, autorId: 'u', updatedAt: new Date(agora.getTime() - 60_000) }
    db.mapaMentalVersao.findFirst.mockResolvedValue(ultima)
    await registrarVersao({ ...base, origem: 'edicao' }, agora)
    expect(db.mapaMentalVersao.update).toHaveBeenCalledWith({ where: { id: 'v1' }, data: { arvore } })
    expect(db.mapaMentalVersao.create).not.toHaveBeenCalled()
    await registrarVersao({ ...base, origem: 'edicao', autorId: 'outro' }, agora)
    db.mapaMentalVersao.findFirst.mockResolvedValue({ ...ultima, updatedAt: new Date(agora.getTime() - JANELA_EDICAO_MS - 1) })
    await registrarVersao({ ...base, origem: 'edicao' }, agora)
    expect(db.mapaMentalVersao.create.mock.calls.map(c => c[0].data.numero)).toEqual([4, 4])
  })

  it('salvar versão com nome: pendente para quem só edita, aprovada para quem aprova', async () => {
    db.mapaMentalVersao.findFirst.mockResolvedValue(null)
    await salvarVersaoNomeada(s, 'p', 'm', '  Após a reunião ')
    expect(db.mapaMentalVersao.create.mock.calls[0][0].data).toMatchObject({ titulo: 'Após a reunião', origem: 'manual', status: 'PENDING', numero: 1 })
    authz.can.mockResolvedValue(true)
    await salvarVersaoNomeada(s, 'p', 'm', 'Final')
    expect(db.mapaMentalVersao.create.mock.calls[1][0].data).toMatchObject({ status: 'APPROVED', aprovadoPorId: 'u' })
    await expect(salvarVersaoNomeada(s, 'p', 'm', '   ')).rejects.toThrow(/Dê um nome/)
  })

  it('aprovar exige documentos:aprovar e versão pendente', async () => {
    db.mapaMentalVersao.updateMany.mockResolvedValue({ count: 0 })
    await expect(revisarVersao(s, 'p', 'm', 'v', 'APPROVED')).rejects.toMatchObject({ status: 409 })
    expect(authz.exigirPermissao).toHaveBeenCalledWith(s, 'p', 'documentos:aprovar')
  })

  it('restaurar guarda o estado atual, mantém o vínculo com a EAP e não apaga versões', async () => {
    const atual = { ...arvore, filhos: [{ ...arvore.filhos[0], texto: 'A novo', eap: { noId: 'wbs', em: 'x' } }, arvore.filhos[1]] }
    db.mapaMental.findFirst.mockResolvedValue(mapa({ arvore: atual }))
    db.mapaMentalVersao.findFirst
      .mockResolvedValueOnce({ id: 'v1', numero: 1, titulo: 'x', arvore })
      .mockResolvedValue({ id: 'v2', numero: 2, titulo: 'y', arvore, origem: 'manual', status: 'APPROVED', autorId: 'u', updatedAt: agora })
    await restaurarVersao(s, 'p', 'm', 'v1', '2026-12-02T11:00:00.000Z')
    expect(db.mapaMentalVersao.create.mock.calls.map(c => c[0].data.titulo)).toEqual(['Antes de restaurar', 'Restaurada a versão 1'])
    const gravada = db.mapaMental.updateMany.mock.calls[0][0].data.arvore
    expect(gravada.filhos[0]).toMatchObject({ texto: 'A', eap: { noId: 'wbs' } })
    expect(db.mapaMentalVersao.deleteMany).not.toHaveBeenCalled()
    await expect(restaurarVersao(s, 'p', 'm', 'v1', 'antiga')).rejects.toMatchObject({ status: 409 })
  })

  it('a lista resume o que mudou em relação à anterior', async () => {
    let nova = editarTexto(arvore, arvore.filhos[0].id, 'A revisto')
    nova = definirSituacao(remover(nova, arvore.filhos[1].id), arvore.filhos[0].id, 'aceito')
    db.mapaMentalVersao.findMany.mockResolvedValue([
      { id: 'v2', numero: 2, titulo: 't', origem: 'edicao', arvore: nova, autorId: 'u', aprovadoPorId: null, status: null, updatedAt: agora },
      { id: 'v1', numero: 1, titulo: 'o', origem: 'original', arvore, autorId: 'u', aprovadoPorId: null, status: null, updatedAt: agora },
    ])
    db.user.findMany.mockResolvedValue([{ id: 'u', name: 'Ana' }])
    const { versoes } = await listarVersoes(s, 'p', 'm')
    expect(versoes[0]).toMatchObject({ autor: 'Ana', resumo: '1 removido · 1 renomeado · 1 decisão de triagem' })
    expect(versoes[1].resumo).toBe('primeira versão')
    expect(resumirDiferencas(compararArvores(arvore, arvore))).toBe('sem mudanças')
  })
})

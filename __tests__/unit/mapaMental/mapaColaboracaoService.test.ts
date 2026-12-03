import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  mapaMental: { findFirst: vi.fn() },
  userProject: { findMany: vi.fn() },
  user: { findFirst: vi.fn() },
  notification: { createMany: vi.fn() },
  mapaMentalComentario: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
}))
const authz = vi.hoisted(() => ({ exigirPermissao: vi.fn(), permissoesNoProjeto: vi.fn(), can: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/authz', () => authz)

import { comentarTopico, conferirResponsaveis, excluirComentarioDoMapa } from '@/services/mapaColaboracaoService'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { definirResponsavel } from '@/lib/mapaMental/edicao'

const sessao = { tenantId: 't', userId: 'eu', role: 'member' }
const arvore = arvoreNova('# Robô\n## Entregas\n')
const topico = arvore.filhos[0].id
const membro = (id: string, name: string) => ({ user: { id, name, role: 'member' } })

beforeEach(() => {
  vi.clearAllMocks()
  authz.exigirPermissao.mockResolvedValue(undefined)
  authz.permissoesNoProjeto.mockImplementation(async (id: string) => new Set(id === 'sem' ? ['projeto:ver'] : ['projeto:ver', 'documentos:ver']))
  db.userProject.findMany.mockResolvedValue([membro('eu', 'Eu Mesmo'), membro('ana', 'Ana'), membro('sem', 'Sem Acesso'), membro('bia', 'Bia')])
  db.user.findFirst.mockResolvedValue({ name: 'Eu Mesmo' })
  db.mapaMental.findFirst.mockResolvedValue({ id: 'm', titulo: 'Robô', markdown: '', arvore: definirResponsavel(arvore, topico, { id: 'bia', nome: 'Bia' }) })
})

describe('comentários do mapa', () => {
  it('avisa quem foi mencionado com acesso e o responsável pelo tópico', async () => {
    await comentarTopico(sessao, 'p', 'm', topico, ' Oi @Ana e @Sem Acesso ', ['ana', 'sem', 'eu'])
    expect(db.mapaMentalComentario.create).toHaveBeenCalledWith({ data: { tenantId: 't', mapaId: 'm', topicoId: topico, autorId: 'eu', texto: 'Oi @Ana e @Sem Acesso' } })
    const avisos = db.notification.createMany.mock.calls[0][0].data
    expect(avisos.map((a: { userId: string; type: string }) => [a.userId, a.type])).toEqual([['ana', 'MENTIONED'], ['bia', 'COMMENT']])
    expect(avisos[0].reference).toBe(`/projetos/p/mapa-mental?mapa=m&topico=${topico}`)
  })

  it('recusa comentário vazio ou em tópico que não está no mapa salvo', async () => {
    await expect(comentarTopico(sessao, 'p', 'm', topico, '  ', [])).rejects.toThrow('Escreva o comentário')
    await expect(comentarTopico(sessao, 'p', 'm', 'outro', 'oi', [])).rejects.toThrow('não está mais no mapa')
    expect(db.mapaMentalComentario.create).not.toHaveBeenCalled()
  })

  it('excluir o comentário de outra pessoa exige editar o mapa', async () => {
    db.mapaMentalComentario.findFirst.mockResolvedValue({ autorId: 'ana' })
    authz.exigirPermissao.mockImplementation(async (_s: unknown, _p: string, perm: string) => { if (perm === 'documentos:editar') throw new Error('Sem permissão') })
    await expect(excluirComentarioDoMapa(sessao, 'p', 'm', 'c')).rejects.toThrow('Sem permissão')
    expect(db.mapaMentalComentario.update).not.toHaveBeenCalled()
    db.mapaMentalComentario.findFirst.mockResolvedValue({ autorId: 'eu' })
    await excluirComentarioDoMapa(sessao, 'p', 'm', 'c')
    expect(db.mapaMentalComentario.update).toHaveBeenCalledWith({ where: { id: 'c' }, data: { deletedAt: expect.any(Date) } })
  })
})

describe('responsáveis', () => {
  it('grava o nome do cadastro e avisa só os outros', async () => {
    const nova = definirResponsavel(arvore, topico, { id: 'ana', nome: 'Nome falso' })
    const r = await conferirResponsaveis(sessao, 'p', arvore, nova)
    expect(r.arvore.filhos[0].responsavel).toEqual({ id: 'ana', nome: 'Ana' })
    expect(r.avisar).toHaveLength(1)
    expect((await conferirResponsaveis(sessao, 'p', arvore, definirResponsavel(arvore, topico, { id: 'eu', nome: '' }))).avisar).toEqual([])
  })

  it('recusa atribuir a quem não abre o mapa, mas mantém quem já estava gravado', async () => {
    await expect(conferirResponsaveis(sessao, 'p', arvore, definirResponsavel(arvore, topico, { id: 'sem', nome: 'x' }))).rejects.toThrow('"Entregas"')
    const antiga = definirResponsavel(arvore, topico, { id: 'saiu', nome: 'Ex Membro' })
    const r = await conferirResponsaveis(sessao, 'p', antiga, definirResponsavel(arvore, topico, { id: 'saiu', nome: 'outro' }))
    expect(r.arvore.filhos[0].responsavel).toEqual({ id: 'saiu', nome: 'Ex Membro' })
  })
})

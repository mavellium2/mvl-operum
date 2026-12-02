// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'

vi.mock('server-only', () => ({}))
import prisma from '@/lib/prisma'
import { levarParaEap, previaEap } from '@/services/mapaEapService'
import { obterMapa } from '@/services/mapaMentalService'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { OPCOES_PADRAO } from '@/lib/mapaMental/eapPlano'

const testUrl = process.env.OPERUM_MAPA_TEST_DATABASE_URL

describe.skipIf(!testUrl)('levar o mapa mental para a EAP — PostgreSQL real', () => {
  let tenantId = '', projectId = '', userId = '', mapaId = ''
  const sessao = () => ({ userId, tenantId, role: 'admin' })
  const eap = async () => (await prisma.wbsNode.findMany({ where: { projectId }, orderBy: { code: 'asc' } })).filter(n => n.parentId).map(n => `${n.code} ${n.title}`)
  const quadro = async () => (await prisma.card.findMany({ where: { projectId, deletedAt: null }, include: { sprint: true, sprintColumn: true } }))
    .map(c => ({ titulo: c.title, sprint: c.sprint?.name, coluna: c.sprintColumn?.title, descricao: c.description }))
    .sort((a, b) => a.titulo.localeCompare(b.titulo))

  beforeAll(async () => {
    const url = new URL(testUrl!)
    if (url.pathname !== '/operum_mapa_test' || !['localhost', '127.0.0.1'].includes(url.hostname) || process.env.DATABASE_URL !== testUrl) throw new Error('Use exclusivamente o banco local operum_mapa_test com as duas variáveis iguais')
    const key = randomUUID()
    tenantId = (await prisma.tenant.create({ data: { name: key, subdomain: `mapa-${key}` } })).id
    projectId = (await prisma.project.create({ data: { tenantId, name: 'Horta', departamentos: [] } })).id
    userId = (await prisma.user.create({ data: { tenantId, name: 'Admin', email: `${key}@mapa.test`, passwordHash: 'x', role: 'admin' } })).id
    const arvore = arvoreNova('# Horta\n## Aplicativo\n### [x] Protótipo\n### [x] Backend\n- [x] Criar API\n- [x] Banco de dados\n### [-] Login social\n## Divulgação\n### [x] Cartazes\n')
    mapaId = (await prisma.mapaMental.create({ data: { tenantId, projectId, titulo: 'Horta', markdown: '', arvore: arvore as object, situacao: 'PRONTO', fontes: [], opcoes: {}, provedor: 'fake', modelo: '' } })).id
  })
  afterAll(async () => { await prisma.$disconnect() })

  it('cria fases, sprints e cards em "A Fazer", com o checklist na descrição, e não duplica ao repetir', async () => {
    const opcoes = { ...OPCOES_PADRAO, nivelMaximo: 2 }
    const previa = await previaEap(sessao(), projectId, mapaId, opcoes)
    expect(previa.plano.resumo).toMatchObject({ fases: 2, cards: 3, criacoes: 5 })
    const r = await levarParaEap(sessao(), projectId, mapaId, opcoes, previa.versaoEap, previa.versaoMapa)
    expect(r).toMatchObject({ criacoes: 5, sincronizado: true })
    expect(await eap()).toEqual(['1.1 Aplicativo', '1.1.1 Protótipo', '1.1.2 Backend', '1.2 Divulgação', '1.2.1 Cartazes'])
    const cards = await quadro()
    expect(cards.map(c => [c.titulo, c.sprint, c.coluna])).toEqual([['Backend', '1.1 Aplicativo', 'A Fazer'], ['Cartazes', '1.2 Divulgação', 'A Fazer'], ['Protótipo', '1.1 Aplicativo', 'A Fazer']])
    expect(cards[0].descricao).toBe('Checklist (do mapa mental):\n- [ ] Criar API\n- [ ] Banco de dados')

    const depois = await previaEap(sessao(), projectId, mapaId, opcoes)
    expect(depois.plano.resumo.criacoes).toBe(0)
    expect((await obterMapa(sessao(), projectId, mapaId)).arvore.filhos[0].eap?.noId).toBeTruthy()
  })

  it('inserir uma fase no meio renumera as seguintes sem violar a ordem única, mantendo os cards', async () => {
    const mapa = await obterMapa(sessao(), projectId, mapaId)
    const arvore = { ...mapa.arvore, filhos: [...mapa.arvore.filhos, arvoreNova('# x\n## Pesquisa\n### [x] Entrevistas\n').filhos[0]] }
    await prisma.mapaMental.update({ where: { id: mapaId }, data: { arvore: arvore as object } })
    const base = await previaEap(sessao(), projectId, mapaId, OPCOES_PADRAO)
    const aplicativo = base.fasesExistentes.find(f => f.titulo === 'Aplicativo')!
    const nova = arvore.filhos.at(-1)!.id
    const opcoes = { ...OPCOES_PADRAO, inserirDepois: { [nova]: aplicativo.id } }
    const previa = await previaEap(sessao(), projectId, mapaId, opcoes)
    expect(previa.plano.resumo.renumerados).toBeGreaterThan(0)
    await levarParaEap(sessao(), projectId, mapaId, opcoes, previa.versaoEap, previa.versaoMapa)
    const nos = await eap()
    expect(nos).toEqual(expect.arrayContaining(['1.1 Aplicativo', '1.2 Pesquisa', '1.2.1 Entrevistas', '1.3 Divulgação', '1.3.1 Cartazes']))
    const cards = await quadro()
    expect(cards.find(c => c.titulo === 'Cartazes')!.sprint).toBe('1.3 Divulgação')
    // Só o card novo: o que tinha ido como checklist ("Criar API"…) não volta como item.
    expect(cards.map(c => c.titulo)).toEqual(['Backend', 'Cartazes', 'Entrevistas', 'Protótipo'])
  })
})

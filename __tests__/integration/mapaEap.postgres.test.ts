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

describe.skipIf(!testUrl)('histórico do mapa mental — PostgreSQL real', () => {
  it('guarda original e modificações, salva versão aprovada e restaura', async () => {
    const { listarVersoes, restaurarVersao, salvarVersaoNomeada } = await import('@/services/mapaVersaoService')
    const { salvarMapa } = await import('@/services/mapaMentalService')
    const key = randomUUID()
    const tenantId = (await prisma.tenant.create({ data: { name: key, subdomain: `hist-${key}` } })).id
    const projectId = (await prisma.project.create({ data: { tenantId, name: 'H', departamentos: [] } })).id
    const userId = (await prisma.user.create({ data: { tenantId, name: 'Admin', email: `${key}@hist.test`, passwordHash: 'x', role: 'admin' } })).id
    const s = { userId, tenantId, role: 'admin' }
    const arvore = arvoreNova('# Plano\n## Antes\n')
    const m = await prisma.mapaMental.create({ data: { tenantId, projectId, titulo: 'Plano', markdown: '', arvore: arvore as object, situacao: 'PRONTO', fontes: [], opcoes: {}, provedor: 'fake', modelo: '' } })
    const mudada = { ...arvore, filhos: [{ ...arvore.filhos[0], texto: 'Depois' }] }
    await salvarMapa(s, projectId, m.id, mudada, m.updatedAt.toISOString())
    await salvarVersaoNomeada(s, projectId, m.id, 'Fechada')
    let { versoes } = await listarVersoes(s, projectId, m.id)
    expect(versoes.map(v => [v.numero, v.origem, v.status])).toEqual([[3, 'manual', 'APPROVED'], [2, 'edicao', null], [1, 'original', null]])
    const atual = await prisma.mapaMental.findUniqueOrThrow({ where: { id: m.id } })
    await restaurarVersao(s, projectId, m.id, versoes.at(-1)!.id, atual.updatedAt.toISOString())
    expect((await prisma.mapaMental.findUniqueOrThrow({ where: { id: m.id } })).markdown).toContain('## Antes')
    ;({ versoes } = await listarVersoes(s, projectId, m.id))
    expect(versoes[0]).toMatchObject({ numero: 4, origem: 'restauracao' })
    expect(versoes).toHaveLength(4)
  })
})

describe.skipIf(!testUrl)('notas, responsáveis e comentários — PostgreSQL real', () => {
  it('atribui, notifica, comenta e exclui', async () => {
    const { colaboracaoDoMapa, comentarTopico, excluirComentarioDoMapa } = await import('@/services/mapaColaboracaoService')
    const { salvarMapa } = await import('@/services/mapaMentalService')
    const key = randomUUID()
    const tenantId = (await prisma.tenant.create({ data: { name: key, subdomain: `colab-${key}` } })).id
    const projectId = (await prisma.project.create({ data: { tenantId, name: 'C', departamentos: [] } })).id
    const pessoa = async (name: string) => (await prisma.user.create({ data: { tenantId, name, email: `${name}-${key}@colab.test`, passwordHash: 'x', role: 'admin' } })).id
    const eu = await pessoa('Eu'), ana = await pessoa('Ana')
    await prisma.userProject.create({ data: { userId: ana, projectId } })
    const s = { userId: eu, tenantId, role: 'admin' }
    const arvore = arvoreNova('# Plano\n## Entregas\n')
    const m = await prisma.mapaMental.create({ data: { tenantId, projectId, titulo: 'Plano', markdown: '', arvore: arvore as object, situacao: 'PRONTO', fontes: [], opcoes: {}, provedor: 'fake', modelo: '' } })
    const topico = arvore.filhos[0].id
    await salvarMapa(s, projectId, m.id, { ...arvore, filhos: [{ ...arvore.filhos[0], nota: 'Contexto', responsavel: { id: ana, nome: 'falso' } }] }, m.updatedAt.toISOString())
    expect((await obterMapa(s, projectId, m.id)).arvore.filhos[0]).toMatchObject({ nota: 'Contexto', responsavel: { id: ana, nome: 'Ana' } })
    await comentarTopico(s, projectId, m.id, topico, 'Pode ver, @Ana?', [ana])
    const colab = await colaboracaoDoMapa(s, projectId, m.id)
    expect(colab.pessoas).toEqual([{ id: ana, nome: 'Ana' }])
    expect(colab.comentarios).toMatchObject([{ topicoId: topico, autor: 'Eu', texto: 'Pode ver, @Ana?', podeExcluir: true }])
    expect((await prisma.notification.findMany({ where: { userId: ana }, orderBy: { createdAt: 'asc' } })).map(n => n.type)).toEqual(['ASSIGNMENT', 'MENTIONED'])
    await excluirComentarioDoMapa(s, projectId, m.id, colab.comentarios[0].id)
    expect((await colaboracaoDoMapa(s, projectId, m.id)).comentarios).toEqual([])
  })
})

describe.skipIf(!testUrl)('mapa mental pelo MCP — PostgreSQL real', () => {
  it('cria com fontes, atualiza preservando anotações e recusa versão antiga', async () => {
    const { atualizarMapaDeMarkdown, criarMapaDeMarkdown, lerFontes, salvarMapa } = await import('@/services/mapaMentalService')
    const key = randomUUID()
    const tenantId = (await prisma.tenant.create({ data: { name: key, subdomain: `mcp-${key}` } })).id
    const projectId = (await prisma.project.create({ data: { tenantId, name: 'Estufa', departamentos: [] } })).id
    const userId = (await prisma.user.create({ data: { tenantId, name: 'Admin', email: `${key}@mcp.test`, passwordHash: 'x', role: 'admin' } })).id
    const s = { userId, tenantId, role: 'admin' }
    expect((await lerFontes(s, projectId, ['projeto'])).texto).toContain('Estufa')
    const { mapaId } = await criarMapaDeMarkdown(s, projectId, { markdown: '# Estufa\n## Sensores [F1]\n## [x] Irrigação', fontes: ['projeto'] })
    let mapa = await obterMapa(s, projectId, mapaId)
    expect(mapa).toMatchObject({ provedor: 'mcp', titulo: 'Estufa', fontes: [{ ref: 'F1', id: 'projeto' }] })
    expect(mapa.arvore.filhos[1].decisao?.por).toBe('Admin')
    await salvarMapa(s, projectId, mapaId, { ...mapa.arvore, filhos: [{ ...mapa.arvore.filhos[0], nota: 'comprar' }, mapa.arvore.filhos[1]] }, mapa.versao)
    mapa = await obterMapa(s, projectId, mapaId)
    await expect(atualizarMapaDeMarkdown(s, projectId, mapaId, { markdown: '# Estufa\n## Irrigação', versao: mapa.versao })).rejects.toMatchObject({ status: 422 })
    await atualizarMapaDeMarkdown(s, projectId, mapaId, { markdown: '# Estufa\n## Sensores [F1]\n## Irrigação\n## Energia', versao: mapa.versao })
    const depois = await obterMapa(s, projectId, mapaId)
    expect(depois.arvore.filhos.map(f => [f.texto, f.nota, f.situacao])).toEqual([['Sensores', 'comprar', undefined], ['Irrigação', undefined, 'aceito'], ['Energia', undefined, undefined]])
    await expect(atualizarMapaDeMarkdown(s, projectId, mapaId, { markdown: '# Estufa\n## Sensores', versao: mapa.versao, confirmarPerdas: true })).rejects.toMatchObject({ status: 409 })
  })
})

describe.skipIf(!testUrl)('conversa do mapa mental — PostgreSQL real', () => {
  it('guarda a troca por pessoa, mantém o histórico curto e limpa', async () => {
    const { conversaDoMapa, limparConversa, registrarTroca } = await import('@/services/mapaChatService')
    const key = randomUUID()
    const tenantId = (await prisma.tenant.create({ data: { name: key, subdomain: `chat-${key}` } })).id
    const projectId = (await prisma.project.create({ data: { tenantId, name: 'C', departamentos: [] } })).id
    const userId = (await prisma.user.create({ data: { tenantId, name: 'Admin', email: `${key}@chat.test`, passwordHash: 'x', role: 'admin' } })).id
    const s = { userId, tenantId, role: 'admin' }
    const m = await prisma.mapaMental.create({ data: { tenantId, projectId, titulo: 'C', markdown: '', arvore: arvoreNova('# C\n## A') as object, situacao: 'PRONTO', fontes: [], opcoes: {}, provedor: 'fake', modelo: '' } })
    for (let i = 0; i < 22; i++) await registrarTroca(s, m.id, `p${i}`, `r${i}`)
    const conversa = await conversaDoMapa(s, projectId, m.id)
    expect(conversa).toHaveLength(40)
    expect([conversa[0], conversa.at(-1)]).toEqual([{ papel: 'user', texto: 'p2' }, { papel: 'assistant', texto: 'r21' }])
    await limparConversa(s, projectId, m.id)
    expect(await conversaDoMapa(s, projectId, m.id)).toEqual([])
  })
})

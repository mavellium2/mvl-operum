// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  mapaMental: { findFirst: vi.fn() },
  mapaMentalMensagem: { findMany: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn() },
}))
const authz = vi.hoisted(() => ({ exigirPermissao: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/authz', () => authz)
vi.mock('@/services/mapaMentalService', () => ({ LIMITE_MARKDOWN: 300000, textoDasFontesDoMapa: vi.fn().mockResolvedValue({ texto: '<fonte>Termo</fonte>' }) }))

import { conversaDoMapa, prepararPergunta, registrarTroca } from '@/services/mapaChatService'
import { lugarDaSugestao, separarResposta } from '@/lib/mapaMental/chat'
import { arvoreNova } from '@/lib/mapaMental/arvore'

const s = { userId: 'u', tenantId: 't', role: 'MEMBER' }

beforeEach(() => {
  vi.clearAllMocks()
  db.mapaMental.findFirst.mockResolvedValue({ fontes: [], opcoes: { conexaoId: 'c1' }, situacao: 'PRONTO' })
  db.mapaMentalMensagem.findMany.mockResolvedValue([])
})

describe('resposta do chat', () => {
  it('separa o texto das sugestões, com caminho e citações', () => {
    const r = separarResposta('Falta divulgação [F1].\n\n**SUGESTÕES:**\n- Riscos > Prazo :: Atraso da feira [F1]\n- :: Divulgação\nfim')
    expect(r.resposta).toBe('Falta divulgação [F1].')
    expect(r.sugestoes).toEqual([{ caminho: ['Riscos', 'Prazo'], texto: 'Atraso da feira', refs: ['F1'] }, { caminho: [], texto: 'Divulgação', refs: [] }])
    expect(separarResposta('Só texto').sugestoes).toEqual([])
  })
  it('coloca a sugestão no tópico mais fundo que existe e reconhece o que já está no mapa', () => {
    const arvore = arvoreNova('# Robô\n## Riscos\n- Motor\n')
    const lugar = lugarDaSugestao(arvore, { caminho: ['Robô', 'riscos', 'Inexistente'], texto: 'MOTOR', refs: [] })
    expect([lugar.pai.texto, lugar.trilha, lugar.existe]).toEqual(['Riscos', ['Riscos'], true])
  })
})

describe('perguntas ao mapa', () => {
  it('exige a permissão de gerar e leva o histórico, o mapa e as fontes', async () => {
    db.mapaMentalMensagem.findMany.mockResolvedValue([{ papel: 'assistant', texto: 'r2' }, { papel: 'user', texto: 'p2' }, { papel: 'assistant', texto: 'solta' }])
    const r = await prepararPergunta(s, 'p', 'm', { markdown: '# Robô', pergunta: ' O que falta? ' })
    expect(authz.exigirPermissao).toHaveBeenCalledWith(s, 'p', 'documentos:editar')
    expect(r.conexaoId).toBe('c1')
    expect(r.pedidoIa.mensagens.map(m => m.role)).toEqual(['user', 'assistant', 'user'])
    expect(r.pedidoIa.mensagens.at(-1)!.content).toContain('<fonte>Termo</fonte>')
    expect(r.pedidoIa.mensagens.at(-1)!.content).toContain('Pergunta: O que falta?')
  })
  it('cada pessoa vê só a própria conversa, e a troca é guardada na ordem', async () => {
    await conversaDoMapa(s, 'p', 'm')
    expect(db.mapaMentalMensagem.findMany.mock.calls[0][0].where).toEqual({ tenantId: 't', mapaId: 'm', userId: 'u' })
    await registrarTroca(s, 'm', 'pergunta', 'resposta')
    const dados = db.mapaMentalMensagem.createMany.mock.calls[0][0].data
    expect(dados.map((d: { papel: string }) => d.papel)).toEqual(['user', 'assistant'])
    expect(dados[1].createdAt > dados[0].createdAt).toBe(true)
  })
  it('não prepara pergunta para mapa de outro projeto', async () => {
    db.mapaMental.findFirst.mockResolvedValue(null)
    await expect(prepararPergunta(s, 'p', 'x', { markdown: '# a', pergunta: 'oi' })).rejects.toMatchObject({ status: 404 })
  })
})

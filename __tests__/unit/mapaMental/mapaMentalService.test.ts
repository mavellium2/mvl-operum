// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => ({
  project: { findFirst: vi.fn(), findUniqueOrThrow: vi.fn() },
  documentVersion: { findMany: vi.fn() },
  risco: { findMany: vi.fn() },
  ata: { findMany: vi.fn() },
  mapaMental: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
}))
const authz = vi.hoisted(() => ({ exigirPermissao: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/prisma', () => ({ default: db }))
vi.mock('@/services/authz', () => authz)
import { concluirGeracao, iniciarGeracao, listarFontes } from '@/services/mapaMentalService'

const s = { userId: 'u', tenantId: 't', role: 'MEMBER' }
const provedor = { id: 'anthropic', modelo: 'claude', async *gerarTexto() { yield '' } }

beforeEach(() => {
  vi.clearAllMocks()
  db.project.findFirst.mockResolvedValue({ name: 'Robô', description: null, justificativa: '<p>Feira</p>', objetivos: null, metodologia: null, descricaoProduto: null, premissas: null, restricoes: null, limitesAutoridade: null, startDate: null, endDate: null })
  db.project.findUniqueOrThrow.mockResolvedValue({ name: 'Robô' })
  db.documentVersion.findMany.mockResolvedValue([
    { documentType: 'CHARTER', resourceId: '', versao: '1.0', payload: { objetivos: 'Construir o robô' } },
    { documentType: 'RISCOS', resourceId: 'r1', versao: '1.0', payload: { denominacao: 'Atraso de peças', descricao: 'Fornecedor' } },
  ])
  db.risco.findMany.mockResolvedValue([{ id: 'r1', numero: 1 }])
  db.ata.findMany.mockResolvedValue([{ id: 'a1', numero: 2, data: new Date('2026-11-10T12:00:00Z'), assuntosTratados: 'Kickoff', decisoesTomadas: null, observacoes: null, acoes: [{ acao: 'Comprar motor', responsavel: 'Ana', prazo: null }] }])
  db.mapaMental.findFirst.mockResolvedValue(null)
  db.mapaMental.create.mockResolvedValue({ id: 'm1' })
})

describe('mapaMentalService', () => {
  it('lista cadastro, documentos aprovados, riscos e atas, exigindo ver documentos', async () => {
    const fontes = await listarFontes(s, 'p')
    expect(fontes.map(f => [f.id, f.titulo, f.padrao])).toEqual([
      ['projeto', 'Cadastro do projeto', true],
      ['doc:CHARTER', 'Termo de Abertura (v1.0)', true],
      ['risco:r1', 'Risco 1 – Atraso de peças', true],
      ['ata:a1', 'Ata 2 – 10/11/2026', false],
    ])
    expect(authz.exigirPermissao).toHaveBeenCalledWith(s, 'p', 'documentos:ver')
    // Só tipos permitidos são consultados (nunca Avaliação de R.H., Stakeholders, Capa ou EAP).
    expect(db.documentVersion.findMany.mock.calls[0][0].where.documentType.in).toEqual(['CHARTER', 'ESCOPO', 'CANVAS', 'LICOES', 'RISCOS'])
  })

  it('inicia a geração com as fontes numeradas e o registro GERANDO', async () => {
    const r = await iniciarGeracao(s, 'p', { fontes: ['doc:CHARTER', 'ata:a1', 'inexistente'], detalhe: 'medio', estrutura: 'eap' }, provedor)
    expect(authz.exigirPermissao).toHaveBeenCalledWith(s, 'p', 'documentos:editar')
    expect(r.fontes).toEqual([
      { ref: 'F1', id: 'doc:CHARTER', tipo: 'CHARTER', titulo: 'Termo de Abertura (v1.0)' },
      { ref: 'F2', id: 'ata:a1', tipo: 'ATA', titulo: 'Ata 2 – 10/11/2026' },
    ])
    const prompt = r.pedidoIa.mensagens[0].content
    expect(prompt).toContain('<fonte ref="F1" titulo="Termo de Abertura (v1.0)">\nObjetivos: Construir o robô')
    expect(prompt).toContain('- Comprar motor (responsável: Ana)')
    expect(db.mapaMental.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ tenantId: 't', projectId: 'p', provedor: 'anthropic', modelo: 'claude', criadoPorId: 'u' }) }))
  })

  it('bloqueia uma segunda geração do mesmo usuário e fontes vazias', async () => {
    db.mapaMental.findFirst.mockResolvedValueOnce({ id: 'outro' })
    await expect(iniciarGeracao(s, 'p', { fontes: ['projeto'], detalhe: 'medio', estrutura: 'eap' }, provedor)).rejects.toMatchObject({ status: 409 })
    await expect(iniciarGeracao(s, 'p', { fontes: ['inexistente'], detalhe: 'medio', estrutura: 'eap' }, provedor)).rejects.toThrow(/ao menos uma fonte/)
  })

  it('ao concluir, o título vem da raiz do mapa', async () => {
    await concluirGeracao('m1', { markdown: '# Robô de feira\n## Entregas', situacao: 'PRONTO' })
    expect(db.mapaMental.update).toHaveBeenCalledWith({ where: { id: 'm1' }, data: { markdown: '# Robô de feira\n## Entregas', situacao: 'PRONTO', erro: null, titulo: 'Robô de feira' } })
  })
})

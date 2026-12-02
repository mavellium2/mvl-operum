import { describe, expect, it } from 'vitest'
import { arvoreDoRegistro, arvoreNova, normalizarTexto, preservarIds, validarArvore, LIMITE_PROFUNDIDADE } from '@/lib/mapaMental/arvore'
import { arvoreParaMarkdown } from '@/lib/mapaMental/edicao'
import { markdownParaArvore, type NoMapa } from '@/lib/mapaMental/markdown'

const MD = '# Horta\n## [x] App [F1]\n### Login\n## Riscos\n'

describe('árvore canônica com ids estáveis (E0)', () => {
  it('mapa antigo (sem árvore) ganha ids iguais a cada leitura; depois de salvo, vale a árvore gravada', () => {
    const a = arvoreDoRegistro(MD, null), b = arvoreDoRegistro(MD, null)
    expect(a).toEqual(b)
    expect(a.filhos[0].filhos[0].id).toBe('m0.0.0')
    const gravada = arvoreNova(MD)
    expect(arvoreDoRegistro('# outro', gravada)).toEqual(gravada)
    expect(arvoreDoRegistro(MD, { lixo: true }).texto).toBe('Horta')
  })

  it('round-trip não perde texto, citações nem triagem', () => {
    expect(arvoreParaMarkdown(arvoreNova(MD))).toBe(MD)
  })

  it('recusa ids repetidos, tema vazio e profundidade absurda', () => {
    const base: NoMapa = { id: 'a', texto: 'R', refs: [], filhos: [{ id: 'a', texto: 'x', refs: [], filhos: [] }] }
    expect(() => validarArvore(base)).toThrow(/mesmo identificador/)
    expect(() => validarArvore({ ...base, texto: '  ', filhos: [] })).toThrow(/tema central/)
    let fundo: NoMapa = { id: 'n0', texto: 'x', refs: [], filhos: [] }
    for (let i = 1; i <= LIMITE_PROFUNDIDADE + 2; i++) fundo = { id: `n${i}`, texto: 'x', refs: [], filhos: [fundo] }
    expect(() => validarArvore(fundo)).toThrow(/níveis/)
  })

  it('depois de uma ação de IA, tópicos que continuam mantêm id, marca e vínculo com a EAP', () => {
    const antiga = arvoreNova(MD)
    antiga.filhos[0].eap = { noId: 'wbs1', em: '2026-12-02T10:00:00.000Z' }
    const nova = markdownParaArvore('# Horta\n## Novo ramo\n## app\n### Login\n### Cadastro\n')
    const r = preservarIds(antiga, { ...nova, filhos: nova.filhos.map(f => ({ ...f, id: `ia-${f.id}`, filhos: f.filhos.map(g => ({ ...g, id: `ia-${g.id}` })) })) })
    expect(r.id).toBe(antiga.id)
    const [novoRamo, app] = r.filhos
    expect(novoRamo.id).toBe('ia-0.0')
    expect(app).toMatchObject({ id: antiga.filhos[0].id, situacao: 'aceito', eap: { noId: 'wbs1' } })
    expect(app.filhos.map(f => f.id)).toEqual([antiga.filhos[0].filhos[0].id, 'ia-0.1.1'])
  })

  it('normaliza títulos para comparação (acentos, caixa, espaços e ponto final)', () => {
    expect(normalizarTexto('  Execução  do   App. ')).toBe(normalizarTexto('execucao do app'))
  })
})

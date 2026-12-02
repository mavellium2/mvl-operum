import { describe, expect, it } from 'vitest'
import { arvoreNova, preservarIds, validarArvore } from '@/lib/mapaMental/arvore'
import { definirDestaque, definirVisual } from '@/lib/mapaMental/edicao'
import { ESTILO_PADRAO, estiloDoMapa, PALETAS } from '@/lib/mapaMental/estilo'
import { calcularLayout } from '@/lib/mapaMental/layout'
import { paraSvg } from '@/lib/mapaMental/exportar'
import { markdownParaArvore } from '@/lib/mapaMental/markdown'

const MD = '# Pizza\n## Massa\n### Farinha\n## Montagem\n## Assar\n## Servir\n'

describe('estilos do mapa', () => {
  it('padrão; formato, direção e paleta gravados na raiz; valores desconhecidos caem no padrão', () => {
    const r = arvoreNova(MD)
    expect(estiloDoMapa(r)).toEqual(ESTILO_PADRAO)
    const l = definirVisual(r, { formato: 'linhas', direcao: 'direita', paleta: 'mapify' })
    expect(estiloDoMapa(l)).toEqual({ formato: 'linhas', direcao: 'direita', paleta: 'mapify' })
    expect(definirVisual(l, { formato: 'linhas' })).toBe(l)
    expect(validarArvore(l).visual).toEqual(l.visual)
    expect(estiloDoMapa({ visual: { paleta: 'x' as never } })).toEqual(ESTILO_PADRAO)
    expect(() => validarArvore({ ...r, cor: 'javascript:1' })).toThrow()
  })

  it('para a direita, todos os ramos ficam à direita; no formato linhas a ligação chega pela base', () => {
    const r = definirVisual(arvoreNova(MD), { formato: 'linhas', direcao: 'direita', paleta: 'mapify' })
    const { nos, ligacoes } = calcularLayout(r)
    expect(nos.slice(1).every(n => n.lado === 'direita')).toBe(true)
    expect(nos.find(n => n.texto === 'Massa')!.cor).toBe(PALETAS.mapify.cores[0])
    const farinha = nos.find(n => n.texto === 'Farinha')!
    expect(ligacoes.find(l => l.para === farinha.id)!.d.endsWith(`${farinha.x},${farinha.y + farinha.h}`)).toBe(true)
    expect(calcularLayout(arvoreNova(MD)).nos.some(n => n.lado === 'esquerda')).toBe(true)
  })

  it('cor do tópico vale para os descendentes; negrito; voltar à paleta', () => {
    let r = arvoreNova(MD)
    const massa = r.filhos[0].id
    r = definirDestaque(r, massa, { cor: '#dc2626', negrito: true })
    const nos = calcularLayout(r).nos
    expect(nos.find(n => n.texto === 'Farinha')!.cor).toBe('#dc2626')
    expect(nos.find(n => n.texto === 'Massa')!.negrito).toBe(true)
    const limpo = definirDestaque(r, massa, { cor: null, negrito: false })
    expect(limpo.filhos[0]).not.toHaveProperty('cor')
    expect(limpo.filhos[0]).not.toHaveProperty('negrito')
  })

  it('a IA não apaga o estilo; a exportação respeita o formato', () => {
    const r = definirDestaque(definirVisual(arvoreNova(MD), { formato: 'linhas' }), '', {})
    const com = definirDestaque(r, r.filhos[0].id, { cor: '#dc2626' })
    const reescrito = preservarIds(com, markdownParaArvore(MD))
    expect(reescrito.visual?.formato).toBe('linhas')
    expect(reescrito.filhos[0].cor).toBe('#dc2626')
    const { svg } = paraSvg(com)
    expect(svg).toContain('stroke="#dc2626" stroke-width="1.6"')
    expect((svg.match(/<rect/g) ?? []).length).toBe(1)
  })
})

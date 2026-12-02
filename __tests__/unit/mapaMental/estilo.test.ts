import { describe, expect, it } from 'vitest'
import { arvoreNova, preservarIds, validarArvore } from '@/lib/mapaMental/arvore'
import { definirDestaque, definirVisual } from '@/lib/mapaMental/edicao'
import { ESTILO_PADRAO, estiloDoMapa, ESTRUTURAS, FORMATOS, PALETAS } from '@/lib/mapaMental/estilo'
import { calcularLayout } from '@/lib/mapaMental/layout'
import { paraSvg } from '@/lib/mapaMental/exportar'
import { markdownParaArvore } from '@/lib/mapaMental/markdown'

const MD = '# Pizza\n## Massa\n### Farinha\n## Montagem\n## Assar\n## Servir\n'

describe('estilos do mapa', () => {
  it('padrão; formato, direção e paleta gravados na raiz; valores desconhecidos caem no padrão', () => {
    const r = arvoreNova(MD)
    expect(estiloDoMapa(r)).toEqual(ESTILO_PADRAO)
    const l = definirVisual(r, { formato: 'linhas', paleta: 'mapify' })
    // "para a direita" de mapas anteriores vira gráfico lógico.
    expect(estiloDoMapa(l)).toEqual({ ...ESTILO_PADRAO, formato: 'linhas', paleta: 'mapify' })
    expect(estiloDoMapa({ visual: { direcao: 'direita' } }).estrutura).toBe('logico')
    expect(definirVisual(l, { formato: 'linhas' })).toBe(l)
    expect(validarArvore(l).visual).toEqual(l.visual)
    expect(estiloDoMapa({ visual: { paleta: 'x' as never } })).toEqual(ESTILO_PADRAO)
    expect(() => validarArvore({ ...r, cor: 'javascript:1' })).toThrow()
  })

  it('para a direita, todos os ramos ficam à direita; no formato linhas a ligação chega pela base', () => {
    const r = definirVisual(arvoreNova(MD), { estrutura: 'logico', formato: 'linhas', paleta: 'mapify' })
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

  it('numeração por posição, sem duplicar a digitada; alinhamento iguala a largura do nível', () => {
    const r = definirVisual(arvoreNova('# P\n## 1. Massa\n### Farinha de trigo especial para pizza\n### Sal\n## Montagem\n'), { numeracao: true, alinhar: true })
    const nos = calcularLayout(r).nos
    const massa = nos.find(n => n.texto === '1. Massa')!
    expect([massa.numero, massa.exibido]).toEqual(['1.', 'Massa'])
    expect(nos.find(n => n.texto === 'Sal')!.numero).toBe('1.2')
    expect(new Set(nos.filter(n => n.nivel === 2).map(n => n.w)).size).toBe(1)
    expect(paraSvg(r).svg).toContain('>1.2 Sal<')
  })

  it.each(Object.keys(ESTRUTURAS) as (keyof typeof ESTRUTURAS)[])('estrutura %s: todos os tópicos, sem sobreposição, em todos os estilos', estrutura => {
    const base = arvoreNova('# Projeto\n## Um\n### a\n#### a1\n### b\n## Dois\n### c\n## Três\n## Quatro\n### d\n### e\n## Cinco\n')
    for (const formato of Object.keys(FORMATOS) as (keyof typeof FORMATOS)[]) {
      const { nos, ligacoes, limites } = calcularLayout(definirVisual(base, { estrutura, formato }))
      expect(nos).toHaveLength(12)
      expect(ligacoes.every(l => !l.d.includes('NaN'))).toBe(true)
      expect(Number.isFinite(limites.minX + limites.maxY)).toBe(true)
      const colisoes = nos.flatMap((a, i) => nos.slice(i + 1).filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map(b => `${a.texto}×${b.texto}`))
      expect(colisoes).toEqual([])
    }
  })

  it('na espinha de peixe, os subtópicos de cima continuam em ordem de leitura', () => {
    const { nos } = calcularLayout(definirVisual(arvoreNova('# P\n## Um\n### a\n#### a1\n### b\n## Dois\n'), { estrutura: 'peixe' }))
    const y = (t: string) => nos.find(n => n.texto === t)!.y
    expect([y('a'), y('a1'), y('b'), y('Um')]).toEqual([y('a'), y('a1'), y('b'), y('Um')].sort((m, n) => m - n))
    expect(y('Um')).toBeLessThan(0)
  })

  it('fundo cinza do Mapify por padrão; o escolhido vale na imagem exportada', () => {
    expect(paraSvg(arvoreNova(MD)).svg).toContain('fill="#f2f2f2"')
    expect(paraSvg(definirVisual(arvoreNova(MD), { fundo: 'creme' })).svg).toContain('fill="#faf6ec"')
  })

  it('formatação do texto: gravada, preservada pela IA e exportada', () => {
    const r = arvoreNova(MD)
    const com = definirDestaque(r, r.filhos[0].id, { italico: true, sublinhado: true, riscado: true, maiusculas: true, tamanho: 'gg' })
    expect(validarArvore(com).filhos[0]).toMatchObject({ italico: true, tamanho: 'gg' })
    expect(preservarIds(com, markdownParaArvore(MD)).filhos[0]).toMatchObject({ sublinhado: true, maiusculas: true, tamanho: 'gg' })
    const { svg } = paraSvg(com)
    expect(svg).toContain('font-style="italic"')
    expect(svg).toContain('text-decoration="underline line-through"')
    expect(svg).toContain('>MASSA<')
    expect(definirDestaque(com, r.filhos[0].id, { tamanho: null, italico: false }).filhos[0]).not.toHaveProperty('tamanho')
  })
})

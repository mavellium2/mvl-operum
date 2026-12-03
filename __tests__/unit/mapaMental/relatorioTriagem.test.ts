import { describe, expect, it } from 'vitest'
import { arvoreNova, preservarIds, validarArvore } from '@/lib/mapaMental/arvore'
import { buscarTexto } from '@/lib/mapaMental/busca'
import { definirSituacao } from '@/lib/mapaMental/edicao'
import { markdownParaArvore } from '@/lib/mapaMental/markdown'
import { relatorioEmMarkdown, relatorioTriagem } from '@/lib/mapaMental/relatorioTriagem'

const MD = '# Horta\n## Plantio\n### Mudas\n### Estufa\n#### Vidro\n## Venda\n'

describe('triagem com rastro', () => {
  const base = arvoreNova(MD)
  const [plantio, venda] = base.filhos
  const marcada = definirSituacao(definirSituacao(base, plantio.id, 'aceito'), plantio.filhos[1].id, 'descartado', '  Caro demais  ')

  it('motivo gravado, limpo ao desmarcar e preservado quando a IA reescreve', () => {
    expect(validarArvore(marcada).filhos[0].filhos[1].motivo).toBe('Caro demais')
    expect(definirSituacao(marcada, plantio.filhos[1].id, undefined).filhos[0].filhos[1]).not.toHaveProperty('motivo')
    expect(preservarIds(marcada, markdownParaArvore(MD)).filhos[0].filhos[1].motivo).toBe('Caro demais')
  })

  it('resumo por ramo: só o topo do descarte, com o motivo; o ramo "entra" leva o resto', () => {
    const [r1, r2] = relatorioTriagem(marcada)
    expect(r1).toMatchObject({ titulo: 'Plantio', entram: 2, descartados: 2, pendentes: 0 })
    expect(r1.lista.map(d => [d.caminho, d.motivo])).toEqual([['Plantio › Estufa', 'Caro demais']])
    expect(r2).toMatchObject({ id: venda.id, pendentes: 1, lista: [] })
    expect(relatorioEmMarkdown(marcada)).toContain('- Plantio › Estufa\n  - Motivo: Caro demais')
  })

  it('busca sem diferenciar acento e caixa', () => {
    expect(buscarTexto(base, 'ÉSTUF')).toEqual([plantio.filhos[1].id])
    expect(buscarTexto(base, '   ')).toEqual([])
  })
})

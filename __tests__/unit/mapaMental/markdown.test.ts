import { describe, expect, it } from 'vitest'
import { contarNos, limparTexto, markdownParaArvore, type NoMapa } from '@/lib/mapaMental/markdown'

const textos = (n: NoMapa): unknown => n.filhos.length ? { [n.texto]: n.filhos.map(textos) } : n.texto

describe('markdownParaArvore', () => {
  it('títulos e listas aninhadas viram a árvore, com ids pelo caminho', () => {
    const raiz = markdownParaArvore(`# Projeto X
## Entregas [F1]
### Software
- Backend
  - API
  - Banco [F2, F3]
- Frontend
## Riscos
- Prazo`)
    expect(textos(raiz)).toEqual({ 'Projeto X': [{ Entregas: [{ Software: [{ Backend: ['API', 'Banco'] }, 'Frontend'] }] }, { Riscos: ['Prazo'] }] })
    expect(raiz.filhos[0].refs).toEqual(['F1'])
    expect(raiz.filhos[0].filhos[0].filhos[0].filhos[1]).toMatchObject({ id: '0.0.0.0.1', texto: 'Banco', refs: ['F2', 'F3'] })
    expect(contarNos(raiz)).toBe(9)
  })

  it('texto parcial do streaming não quebra e ids anteriores continuam iguais', () => {
    const antes = markdownParaArvore('# P\n## A\n- a1\n- a')
    const depois = markdownParaArvore('# P\n## A\n- a1\n- a2\n## B')
    expect(antes.filhos[0].filhos.map(f => f.id)).toEqual(['0.0.0', '0.0.1'])
    expect(depois.filhos[0].filhos.map(f => f.id)).toEqual(['0.0.0', '0.0.1'])
    expect(depois.filhos[1].id).toBe('0.1')
  })

  it('sem título #, usa o padrão; recuo irregular e listas numeradas são aceitos', () => {
    const raiz = markdownParaArvore('- um\n    - dois\n  - três\n1. quatro', 'Mapa')
    expect(textos(raiz)).toEqual({ Mapa: [{ um: ['dois', 'três'] }, 'quatro'] })
  })

  it('remove ênfase, código e links; ignora cercas de código e linhas vazias', () => {
    expect(limparTexto('**Escopo** do `app` [site](http://x) [F1]')).toEqual({ texto: 'Escopo do app site', refs: ['F1'] })
    const raiz = markdownParaArvore('```markdown\n# P\n\n## A\n```')
    expect(textos(raiz)).toEqual({ P: ['A'] })
  })
})

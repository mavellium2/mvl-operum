import { describe, expect, it } from 'vitest'
import { calcularLayout, dividirLados, FOLGA_BOLA } from '@/lib/mapaMental/layout'
import { markdownParaArvore } from '@/lib/mapaMental/markdown'

const sobrepoe = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('layout do mapa mental', () => {
  it('divide os ramos pelo peso e sempre usa os dois lados', () => {
    expect(dividirLados([10, 1])).toEqual(['direita', 'esquerda'])
    expect(dividirLados([1, 10])).toEqual(['direita', 'esquerda'])
    expect(dividirLados([3, 3, 3, 3])).toEqual(['direita', 'direita', 'esquerda', 'esquerda'])
    expect(dividirLados([5])).toEqual(['direita'])
    // O quarto ramo passaria da metade: vai para a esquerda, e o mapa fica mais baixo.
    expect(dividirLados([100, 170, 190, 155, 180, 50, 50, 50])).toEqual(['direita', 'direita', 'direita', 'esquerda', 'esquerda', 'esquerda', 'esquerda', 'esquerda'])
  })

  it('raiz no centro, ramos à direita e à esquerda, sem nós sobrepostos', () => {
    const md = ['# Projeto', ...Array.from({ length: 6 }, (_, i) => `## Ramo ${i}\n- item a do ramo ${i}\n- item b com um texto bem mais comprido para quebrar a linha ${i}\n  - sub`)].join('\n')
    const { nos, ligacoes } = calcularLayout(markdownParaArvore(md))
    const raiz = nos[0]
    expect(raiz.x + raiz.w / 2).toBeCloseTo(0)
    expect(nos.filter(n => n.nivel === 1 && n.lado === 'direita').length).toBe(3)
    expect(nos.filter(n => n.nivel === 1 && n.lado === 'esquerda').length).toBe(3)
    for (const n of nos.filter(n => n.lado === 'direita')) expect(n.x).toBeGreaterThan(raiz.x + raiz.w)
    for (const n of nos.filter(n => n.lado === 'esquerda')) expect(n.x + n.w).toBeLessThan(raiz.x)
    for (let i = 0; i < nos.length; i++) for (let j = i + 1; j < nos.length; j++) expect(sobrepoe(nos[i], nos[j])).toBe(false)
    expect(ligacoes).toHaveLength(nos.length - 1)
    // Cada ramo de 1º nível mantém a cor nos descendentes.
    const ramo0 = nos.find(n => n.id === '0.0')!
    expect(nos.filter(n => n.id.startsWith('0.0.')).every(n => n.cor === ramo0.cor)).toBe(true)
  })

  it('ramo recolhido esconde os descendentes e fica marcado', () => {
    const raiz = markdownParaArvore('# P\n## A\n- a1\n- a2\n## B')
    const { nos } = calcularLayout(raiz, { recolhidos: new Set(['0.0']) })
    expect(nos.map(n => n.id)).toEqual(['0', '0.0', '0.1'])
    expect(nos[1]).toMatchObject({ recolhido: true, temFilhos: true })
  })
})

describe('altura do tópico com etiquetas de fonte', () => {
  it('as etiquetas entram na medida: o tópico não cresce depois do layout', () => {
    const sem = calcularLayout(markdownParaArvore('# P\n## Atraso de fornecedores'))
    const com = calcularLayout(markdownParaArvore('# P\n## Atraso de fornecedores [F1, F2]'))
    const a = sem.nos.find(n => n.nivel === 1)!, b = com.nos.find(n => n.nivel === 1)!
    expect(b.w >= a.w || b.h > a.h).toBe(true)
    // A ligação chega ao meio vertical da caixa calculada (a mesma altura usada no navegador).
    const ligacao = com.ligacoes.find(l => l.para === b.id)!
    expect(ligacao.d.endsWith(`${b.x},${b.y + b.h / 2}`)).toBe(true)
  })

  it('quem tem subtópicos ganha folga para a bolinha de recolher', () => {
    const { nos } = calcularLayout(markdownParaArvore('# P\n## Igual\n- x\n## Igual\n'))
    const [com, sem] = nos.filter(n => n.texto === 'Igual')
    expect(com.w - sem.w).toBe(FOLGA_BOLA)
  })
})

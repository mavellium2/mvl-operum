import { describe, expect, it } from 'vitest'
import { markdownParaArvore, type NoMapa } from '@/lib/mapaMental/markdown'
import {
  adicionarFilho, adicionarIrmao, anexarFilhos, arvoreParaMarkdown, buscar, comIdsEstaveis, editarTexto, idPosicional,
  mover, moverEntreIrmaos, ramoParaLista, remover, substituir,
} from '@/lib/mapaMental/edicao'

const forma = (n: NoMapa): unknown => n.filhos.length ? { [n.texto]: n.filhos.map(forma) } : n.texto
const MD = `# Projeto
## Entregas [F1]
### Software
- Backend
  - API [F2]
- Frontend
## Riscos
- Prazo
`
const arvore = () => comIdsEstaveis(markdownParaArvore(MD))
const id = (r: NoMapa, texto: string) => { const p = [r]; while (p.length) { const n = p.pop()!; if (n.texto === texto) return n.id; p.push(...n.filhos) } throw new Error(texto) }

describe('edição do mapa mental', () => {
  it('Markdown → árvore → Markdown preserva estrutura e citações', () => {
    expect(forma(markdownParaArvore(arvoreParaMarkdown(markdownParaArvore(MD))))).toEqual(forma(markdownParaArvore(MD)))
    expect(arvoreParaMarkdown(markdownParaArvore(MD))).toContain('## Entregas [F1]\n### Software\n- Backend\n  - API [F2]')
    const r = arvore()
    expect(forma(markdownParaArvore(arvoreParaMarkdown(r)))).toEqual(forma(r))
  })

  it('ids estáveis e id posicional igual ao do Markdown serializado', () => {
    const r = arvore()
    expect(r.id).not.toBe('0')
    const api = id(r, 'API')
    expect(idPosicional(r, api)).toBe('0.0.0.0.0')
    expect(markdownParaArvore(arvoreParaMarkdown(r)).filhos[0].filhos[0].filhos[0].filhos[0].texto).toBe('API')
  })

  it('editar, adicionar filho e irmão, remover', () => {
    let r = arvore()
    r = editarTexto(r, id(r, 'Prazo'), '  Prazo   apertado ')
    expect(buscar(r, id(r, 'Prazo apertado'))?.texto).toBe('Prazo apertado')
    expect(editarTexto(r, id(r, 'Riscos'), '   ')).toBe(r)
    const f = adicionarFilho(r, id(r, 'Riscos'), 'Custo')
    expect(buscar(f.raiz, f.id)?.texto).toBe('Custo')
    const irmao = adicionarIrmao(f.raiz, id(f.raiz, 'Backend'), 'Mobile')
    expect(forma(irmao.raiz)).toMatchObject({ Projeto: [{ Entregas: [{ Software: [{ Backend: ['API'] }, 'Mobile', 'Frontend'] }] }, { Riscos: ['Prazo apertado', 'Custo'] }] })
    expect(forma(remover(irmao.raiz, id(irmao.raiz, 'Software')))).toEqual({ Projeto: ['Entregas', { Riscos: ['Prazo apertado', 'Custo'] }] })
    expect(remover(r, r.id)).toBe(r)
  })

  it('mover para outro ramo, nunca para dentro de si; trocar ordem entre irmãos', () => {
    const r = arvore()
    expect(forma(mover(r, id(r, 'Frontend'), id(r, 'Riscos')))).toEqual({ Projeto: [{ Entregas: [{ Software: [{ Backend: ['API'] }] }] }, { Riscos: ['Prazo', 'Frontend'] }] })
    expect(mover(r, id(r, 'Software'), id(r, 'API'))).toBe(r)
    expect(mover(r, r.id, id(r, 'Riscos'))).toBe(r)
    expect(forma(moverEntreIrmaos(r, id(r, 'Riscos'), -1))).toMatchObject({ Projeto: [{ Riscos: ['Prazo'] }, expect.anything()] })
    expect(moverEntreIrmaos(r, id(r, 'Entregas'), -1)).toBe(r)
  })

  it('substituir e anexar filhos (resultado das ações de IA); ramo como lista', () => {
    const r = arvore()
    const novo: NoMapa = { id: 'x', texto: 'Riscos revistos', refs: [], filhos: [{ id: 'y', texto: 'Fornecedor', refs: ['F1'], filhos: [] }] }
    expect(forma(substituir(r, id(r, 'Riscos'), novo))).toMatchObject({ Projeto: [expect.anything(), { 'Riscos revistos': ['Fornecedor'] }] })
    expect(forma(anexarFilhos(r, id(r, 'Riscos'), [novo.filhos[0]]))).toMatchObject({ Projeto: [expect.anything(), { Riscos: ['Prazo', 'Fornecedor'] }] })
    expect(ramoParaLista(buscar(r, id(r, 'Software'))!)).toBe('- Software\n  - Backend\n    - API [F2]\n  - Frontend')
  })
})

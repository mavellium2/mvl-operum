import { describe, expect, it } from 'vitest'
import { lerSituacao, markdownParaArvore } from '@/lib/mapaMental/markdown'
import { arvoreParaMarkdown, comIdsEstaveis, definirSituacao, resumoTriagem, semDescartados } from '@/lib/mapaMental/edicao'
import { calcularLayout } from '@/lib/mapaMental/layout'
import { montarPromptSistemaRamo, montarPromptUsuario } from '@/lib/mapaMental/prompt'

const MD = `# Horta
## [x] App [F1]
### [-] Login social
- Facebook
### Cadastro de canteiros
- [x] Tela de canteiros
- [ ] Mapa da horta
## Manual impresso
`

describe('triagem do mapa mental', () => {
  it('lê e grava as marcas [x] e [-] em títulos e listas, sem afetar texto e citações', () => {
    expect(lerSituacao('[x] Tela')).toEqual({ resto: 'Tela', situacao: 'aceito' })
    expect(lerSituacao('[-] Tela')).toEqual({ resto: 'Tela', situacao: 'descartado' })
    expect(lerSituacao('[ ] Tela')).toEqual({ resto: 'Tela', situacao: undefined })
    expect(lerSituacao('[F1] não é marca')).toEqual({ resto: '[F1] não é marca' })
    const r = markdownParaArvore(MD)
    expect(r.filhos[0]).toMatchObject({ texto: 'App', refs: ['F1'], situacao: 'aceito' })
    expect(r.filhos[0].filhos[0]).toMatchObject({ texto: 'Login social', situacao: 'descartado' })
    expect(r.filhos[0].filhos[1].filhos[1].situacao).toBeUndefined()
    const md = arvoreParaMarkdown(r)
    expect(md).toContain('## [x] App [F1]')
    expect(md).toContain('### [-] Login social')
    expect(md).toContain('- [x] Tela de canteiros')
    expect(markdownParaArvore(md)).toEqual(r)
  })

  it('marcar, desmarcar; a raiz não é triada', () => {
    const r = comIdsEstaveis(markdownParaArvore(MD))
    const manual = r.filhos[1]
    const marcado = definirSituacao(r, manual.id, 'descartado')
    expect(marcado.filhos[1].situacao).toBe('descartado')
    expect(definirSituacao(marcado, manual.id, undefined).filhos[1]).not.toHaveProperty('situacao')
    expect(definirSituacao(r, r.id, 'aceito')).toBe(r)
  })

  it('progresso conta descendentes de ramo descartado como descartados; ocultar remove os ramos', () => {
    const r = markdownParaArvore(MD)
    // Sob um ramo "entra", o que não foi descartado também entra.
    expect(resumoTriagem(r)).toEqual({ total: 7, aceitos: 4, descartados: 2, pendentes: 1 })
    const textos = JSON.stringify(semDescartados(r))
    expect(textos).not.toContain('Login social')
    expect(textos).not.toContain('Facebook')
    expect(semDescartados(markdownParaArvore('# A\n## B'))).toEqual(markdownParaArvore('# A\n## B'))
  })

  it('layout marca os descendentes de um ramo descartado', () => {
    const { nos } = calcularLayout(markdownParaArvore(MD))
    expect(nos.find(n => n.texto === 'Facebook')).toMatchObject({ descartadoAcima: true })
    expect(nos.find(n => n.texto === 'Tela de canteiros')).toMatchObject({ situacao: 'aceito', descartadoAcima: false })
  })

  it('prompts: geração termina em tarefas; ações por ramo respeitam o que foi descartado', () => {
    const u = montarPromptUsuario({ nomeProjeto: 'Horta', textoFontes: '', detalhe: 'medio', estrutura: 'eap' })
    expect(u).toMatch(/tarefas concretas/)
    expect(u).toMatch(/descartar os que não serão implementados/)
    expect(montarPromptSistemaRamo()).toMatch(/Não sugira de novo o que foi descartado/)
  })
})

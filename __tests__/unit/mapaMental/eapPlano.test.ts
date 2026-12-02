import { describe, expect, it } from 'vitest'
import { montarPlanoEap, semNumeracao, OPCOES_PADRAO, type ItemPlano, type NoEap, type OpcoesEap } from '@/lib/mapaMental/eapPlano'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import type { NoMapa } from '@/lib/mapaMental/markdown'

/** EAP do pedido: fases 1.1 a 1.5. */
const eap = (extra: NoEap[] = []): NoEap[] => [
  { id: 'r', parentId: null, order: 0, title: 'Projeto', code: '1' },
  ...['Concepção', 'Planejamento', 'Compras', 'Obra', 'Entrega'].map((title, i) => ({ id: `f${i + 1}`, parentId: 'r', order: i, title, code: `1.${i + 1}` })),
  ...extra,
]
const MD = `# Horta
## Desenvolvimento
### [x] Montar protótipo
### Backend
- [x] Criar API
- [-] Login social
## [x] Testes
### [x] Testar com usuários
## [-] Manual impresso
### Imprimir
## Divulgação
`
const plano = (opcoes: Partial<OpcoesEap> = {}, md = MD, nos = eap()) => montarPlanoEap(arvoreNova(md), nos, { ...OPCOES_PADRAO, ...opcoes })
const forma = (i: ItemPlano): string => `${i.codigo} ${i.titulo} (${i.acao}${i.estrutura ? ', estrutura' : ''})${i.filhos.length ? ` > [${i.filhos.map(forma).join('; ')}]` : ''}`
const idDe = (m: NoMapa, texto: string) => { const p = [m]; while (p.length) { const n = p.pop()!; if (n.texto === texto) return n.id; p.push(...n.filhos) } throw new Error(texto) }

describe('plano de Levar para a EAP', () => {
  it('EAP 1.1 a 1.5 + ramos novos: entram no fim como 1.6 e 1.7, sem mexer nos existentes', () => {
    const p = plano()
    expect(p.itens.map(forma)).toEqual([
      '1.6 Desenvolvimento (fase, estrutura) > [1.6.1 Montar protótipo (card); 1.6.2 Backend (item, estrutura) > [1.6.2.1 Criar API (card)]]',
      '1.7 Testes (fase) > [1.7.1 Testar com usuários (card)]',
    ])
    expect(p.resumo).toEqual({ fases: 2, cards: 3, itens: 1, existentes: 0, criacoes: 6, renumerados: 0 })
    expect(p.insercoes[0].filhos.slice(0, 5)).toEqual([{ existente: 'f1' }, { existente: 'f2' }, { existente: 'f3' }, { existente: 'f4' }, { existente: 'f5' }])
    expect(p.bloqueio).toBeNull()
  })

  it('tira a numeração escrita no tópico (o código da EAP é automático), sem mexer em quantidades', () => {
    expect(['1. Ingredientes', '2) Preparo', '1.2 Fase', '3 - Forno', '3 pizzas grandes', '2.5 kg de farinha'].map(semNumeracao))
      .toEqual(['Ingredientes', 'Preparo', 'Fase', 'Forno', '3 pizzas grandes', '2.5 kg de farinha'])
    const p = plano({ incluir: 'todos' }, '# H\n## 2. Planejamento\n### 1. Cronograma\n')
    expect(p.itens.map(forma)).toEqual(['1.2 Planejamento (existente) > [1.2.1 Cronograma (card)]'])
  })

  it('marcar só o ramo leva tudo o que está abaixo, menos o descartado', () => {
    const p = plano({}, '# H\n## [x] Serviço\n### Como servir\n- Fatiar\n- [-] Reaquecer no micro-ondas\n### Sobras\n## Outro\n### Item\n')
    expect(p.itens.map(forma)).toEqual(['1.6 Serviço (fase) > [1.6.1 Como servir (item) > [1.6.1.1 Fatiar (card)]; 1.6.2 Sobras (card)]'])
    expect(p.resumo).toMatchObject({ fases: 1, cards: 2 })
  })

  it('descartados nunca entram; "todos" inclui os não analisados', () => {
    const p = plano({ incluir: 'todos' })
    const texto = p.itens.map(forma).join(' | ')
    expect(texto).not.toMatch(/Login social|Manual impresso|Imprimir/)
    // "Divulgação" não tem nada abaixo: não vira fase vazia.
    expect(texto).not.toContain('Divulgação')
    expect(p.avisos.join(' ')).toMatch(/não viram fase: .*"Divulgação"/)
  })

  it('mescla com fase existente (sem diferenciar acento e caixa) e continua a numeração dela', () => {
    const nos = eap([{ id: 't1', parentId: 'f2', order: 0, title: 'Cronograma', code: '1.2.1' }, { id: 't2', parentId: 'f2', order: 1, title: 'Orçamento', code: '1.2.2' }])
    const p = plano({ incluir: 'todos' }, '# H\n## PLANEJAMENTO\n### orcamento\n### Riscos\n', nos)
    expect(p.itens.map(forma)).toEqual(['1.2 PLANEJAMENTO (existente) > [1.2.2 orcamento (existente); 1.2.3 Riscos (card)]'])
    expect(p.resumo).toMatchObject({ criacoes: 1, existentes: 2, renumerados: 0 })
    expect(p.insercoes).toEqual([{ pai: { existente: 'f2' }, filhos: [{ existente: 't1' }, { existente: 't2' }, { novo: expect.any(String) }] }])
  })

  it('inserir no meio renumera os seguintes (e descendentes) e avisa', () => {
    const m = arvoreNova(MD)
    const nos = eap([{ id: 'c1', parentId: 'f4', order: 0, title: 'Fundação', code: '1.4.1' }])
    const p = montarPlanoEap(m, nos, { ...OPCOES_PADRAO, inserirDepois: { [idDe(m, 'Desenvolvimento')]: 'f3', [idDe(m, 'Testes')]: 'f3' } })
    expect(p.itens.map(i => i.codigo)).toEqual(['1.4', '1.5'])
    expect(p.itens[0].filhos[0].codigo).toBe('1.4.1')
    // f4 (com 1 filho) e f5 mudam de código.
    expect(p.resumo.renumerados).toBe(3)
    expect(p.avisos.join(' ')).toMatch(/3 itens existentes mudam de código/)
  })

  it('ordem escolhida entre as fases novas; tirar um tópico na prévia', () => {
    const m = arvoreNova(MD)
    const p = montarPlanoEap(m, eap(), { ...OPCOES_PADRAO, ordemFases: [idDe(m, 'Testes'), idDe(m, 'Desenvolvimento')], excluidos: [idDe(m, 'Backend')] })
    expect(p.itens.map(i => `${i.codigo} ${i.titulo}`)).toEqual(['1.6 Testes', '1.7 Desenvolvimento'])
    expect(JSON.stringify(p.itens)).not.toContain('Criar API')
  })

  it('nível máximo dobra o que passa em checklist na descrição do card', () => {
    const p = plano({ nivelMaximo: 2 })
    const backend = p.itens[0].filhos[1]
    expect(backend).toMatchObject({ titulo: 'Backend', acao: 'card', filhos: [] })
    expect(backend.checklist).toBe('Checklist (do mapa mental):\n- [ ] Criar API')
    expect(p.novos[backend.mapaId].descricao).toBe(backend.checklist)
  })

  it('o que foi levado como checklist não volta como item numa segunda importação sem limite de nível', () => {
    const m = arvoreNova('# H\n## F\n### [x] Backend\n- [x] Criar API\n')
    const primeiro = montarPlanoEap(m, eap(), { ...OPCOES_PADRAO, nivelMaximo: 2 })
    const backend = m.filhos[0].filhos[0]
    expect(primeiro.novos[backend.id].dobrados).toEqual([backend.filhos[0].id])
    m.filhos[0].eap = { noId: 'x', em: 'x' }
    backend.eap = { noId: 'y', em: 'x' }
    backend.filhos[0].eap = { noId: 'y', em: 'x' }
    const nos = eap([{ id: 'x', parentId: 'r', order: 5, title: 'F', code: '1.6' }, { id: 'y', parentId: 'x', order: 0, title: 'Backend', code: '1.6.1' }])
    expect(montarPlanoEap(m, nos, OPCOES_PADRAO).resumo.criacoes).toBe(0)
  })

  it('levar de novo não duplica: pelo vínculo gravado ou pelo mesmo título', () => {
    const m = arvoreNova('# H\n## Testes\n### [x] Testar com usuários\n')
    m.filhos[0].eap = { noId: 'f5', em: 'x' }
    const nos = eap([{ id: 'u', parentId: 'f5', order: 0, title: 'Testar com usuários', code: '1.5.1' }])
    const p = montarPlanoEap(m, nos, OPCOES_PADRAO)
    expect(p.resumo.criacoes).toBe(0)
    expect(p.insercoes).toEqual([])
    expect(p.itens[0]).toMatchObject({ acao: 'existente', eapId: 'f5', jaLevado: true })
  })

  it('sem EAP ou acima dos limites, bloqueia', () => {
    expect(montarPlanoEap(arvoreNova(MD), [], OPCOES_PADRAO).bloqueio).toMatch(/ainda não tem EAP/)
    let md = '# P\n## F\n'
    for (let i = 0; i < 22; i++) md += `${'  '.repeat(i)}- [x] n${i}\n`
    expect(plano({}, md).bloqueio).toMatch(/20 níveis/)
  })
})

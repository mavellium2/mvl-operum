import { describe, expect, it } from 'vitest'
import { arvoreNova, preservarIds, validarArvore } from '@/lib/mapaMental/arvore'
import { buscarTexto } from '@/lib/mapaMental/busca'
import { enderecoDoTopico, filtrarMeus, iniciais, novasAtribuicoes, semResponsaveis, temResponsavel } from '@/lib/mapaMental/colaboracao'
import { compararArvores, resumirDiferencas } from '@/lib/mapaMental/diferencas'
import { definirNota, definirResponsavel } from '@/lib/mapaMental/edicao'
import { montarPlanoEap } from '@/lib/mapaMental/eapPlano'
import { calcularLayout, textoParaMedir } from '@/lib/mapaMental/layout'

const base = () => arvoreNova('# Robô\n## Entregas\n### Chassi\n- Motor\n## Riscos\n- Prazo\n')
const ana = { id: 'u1', nome: 'Ana Souza' }

describe('colaboração no mapa', () => {
  it('nota e responsável entram na árvore, passam na validação e podem ser apagados', () => {
    const a = base()
    const id = a.filhos[0].id
    const com = definirResponsavel(definirNota(a, id, 'Ver fornecedor '), id, ana)
    expect(validarArvore(com).filhos[0]).toMatchObject({ nota: 'Ver fornecedor ', responsavel: ana })
    const sem = definirResponsavel(definirNota(com, id, '   '), id, undefined)
    expect(sem.filhos[0]).not.toHaveProperty('nota')
    expect(sem.filhos[0]).not.toHaveProperty('responsavel')
  })

  it('a nota e o responsável sobrevivem quando a IA reescreve o ramo', () => {
    const a = base()
    const com = definirResponsavel(definirNota(a, a.filhos[0].id, 'manter'), a.filhos[0].id, ana)
    const reescrito = arvoreNova('# Robô\n## Entregas\n- Rodas\n')
    expect(preservarIds(com, reescrito).filhos[0]).toMatchObject({ id: a.filhos[0].id, nota: 'manter', responsavel: ana })
  })

  it('"meus tópicos" mantém o ramo atribuído e o caminho até ele', () => {
    const a = base()
    const chassi = a.filhos[0].filhos[0]
    const com = definirResponsavel(a, chassi.id, ana)
    const meus = filtrarMeus(com, 'u1')
    expect(meus.filhos.map(f => f.texto)).toEqual(['Entregas'])
    expect(meus.filhos[0].filhos[0].filhos[0].texto).toBe('Motor')
    expect(temResponsavel(com, 'u1')).toBe(true)
    expect(temResponsavel(com, 'u2')).toBe(false)
    expect(temResponsavel(semResponsaveis(com))).toBe(false)
  })

  it('só avisa atribuições que mudaram', () => {
    const a = base()
    const um = definirResponsavel(a, a.filhos[0].id, ana)
    const dois = definirResponsavel(um, a.filhos[1].id, ana)
    expect(novasAtribuicoes(um, dois).map(n => n.texto)).toEqual(['Riscos'])
    expect(novasAtribuicoes(null, um)).toHaveLength(1)
  })

  it('a busca acha pela nota e o histórico conta a mudança', () => {
    const a = base()
    const com = definirNota(a, a.filhos[1].id, 'Falar com o patrocinador')
    expect(buscarTexto(com, 'patrocinador')).toEqual([a.filhos[1].id])
    expect(resumirDiferencas(compararArvores(a, com))).toBe('1 nota ou responsável alterado')
  })

  it('a etiqueta da equipe entra na medida do tópico', () => {
    const a = base()
    const no = a.filhos[0]
    expect(textoParaMedir({ ...no, nota: 'x' }, undefined, 2).length).toBeGreaterThan(textoParaMedir(no).length)
    const layout = calcularLayout(a, { comentarios: { [no.id]: 3 } })
    expect(layout.nos.find(n => n.id === no.id)!.comentarios).toBe(3)
  })

  it('a nota vai para a descrição do item levado à EAP, inclusive a dos níveis em checklist', () => {
    const a = base()
    const chassi = a.filhos[0].filhos[0]
    const com = definirNota(definirNota(a, chassi.id, 'Alumínio'), chassi.filhos[0].id, '12 V')
    const eap = [{ id: 'raiz', parentId: null, title: 'Projeto', code: '1', order: 0 }]
    const plano = montarPlanoEap(com, eap, { incluir: 'todos', nivelMaximo: 2, excluidos: [], inserirDepois: {}, ordemFases: [] })
    expect(plano.novos[chassi.id].descricao).toBe('Alumínio\n\nChecklist (do mapa mental):\n- [ ] Motor (12 V)')
  })

  it('iniciais e endereço do tópico', () => {
    expect(iniciais('Ana de Souza')).toBe('AS')
    expect(iniciais('Ana')).toBe('A')
    expect(enderecoDoTopico('p', 'm', 'n.1 2')).toBe('/projetos/p/mapa-mental?mapa=m&topico=n.1%202')
  })
})

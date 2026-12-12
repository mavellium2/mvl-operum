import { describe, expect, it } from 'vitest'
import { chaveNova, nomeLivre, novoId, trocarIds, trocarIdsNoJson, trocarUrls, urlsDoStorage, validarPacote } from '@/lib/pacoteProjeto'

const A = 'cabcdefghijklmnopqrstuvwx'
const B = 'c123456789012345678901234'

describe('pacote de projetos', () => {
  it('gera ids no formato do cuid', () => {
    const id = novoId()
    expect(id).toMatch(/^c[a-z0-9]{24}$/)
    expect(novoId()).not.toBe(id)
  })

  it('troca só ids conhecidos, inclusive em JSON e em chaves de storage', () => {
    const ids = new Map([[A, B]])
    expect(trocarIds(`ata:${A} e outro cxxxxxxxxxxxxxxxxxxxxxxxx`, ids)).toBe(`ata:${B} e outro cxxxxxxxxxxxxxxxxxxxxxxxx`)
    expect(trocarIdsNoJson({ [A]: [A], texto: `x/${A}/y` }, ids)).toEqual({ [B]: [B], texto: `x/${B}/y` })
    expect(chaveNova(`projetos/${A}/fotos/arq.png`, ids)).toBe(`projetos/${B}/fotos/arq.png`)
    // Um id maior que 25 caracteres não é casado por pedaço.
    expect(trocarIds(`${A}zz`, ids)).toBe(`${A}zz`)
  })

  it('acha e reescreve URLs do storage de origem', () => {
    const origem = 'https://a.example/bucket/'
    const texto = `<img src="${origem}uploads/x/a b.png"> e ${origem}logos/y/l.svg.`
    expect(urlsDoStorage(texto, origem)).toEqual([`${origem}uploads/x/a`, `${origem}logos/y/l.svg.`])
    const novo = trocarUrls({ logo: `${origem}logos/y/l.svg`, lista: [`${origem}logos/y/l.svg?x=1`] }, new Map([[`${origem}logos/y/l.svg`, 'https://b.example/bkt/importados/l.svg']]))
    expect(novo).toEqual({ logo: 'https://b.example/bkt/importados/l.svg', lista: ['https://b.example/bkt/importados/l.svg?x=1'] })
  })

  it('escolhe um nome livre sem diferenciar maiúsculas', () => {
    expect(nomeLivre('Casa', new Set(['Outro']))).toBe('Casa')
    expect(nomeLivre('Casa', new Set(['casa']))).toBe('Casa (importado)')
    expect(nomeLivre('Casa', new Set(['Casa', 'Casa (importado)']))).toBe('Casa (importado 2)')
  })

  it('recusa arquivo que não é pacote do Operum', () => {
    expect(() => validarPacote({ formato: 'outro' })).toThrow(/não é um pacote/)
    expect(() => validarPacote({ formato: 'operum-pacote/v1', projetos: [{ id: 'x', nome: 'n', tabelas: {} }], catalogos: {}, arquivos: [], origem: {} })).toThrow(/projeto inválido/)
  })
})

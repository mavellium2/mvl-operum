import { describe, expect, it } from 'vitest'
import { formatTelefone, posicaoAposFormatar } from '@/lib/contato'
import { gerarSenhaProvisoria } from '@/lib/senhaProvisoria'
import { PasswordSchema } from '@/lib/validation/authSchemas'

/** Simula a digitação numa caixa com máscara: o cursor volta para onde `posicaoAposFormatar` manda. */
function digitar(texto: string, inicio = ''): string {
  let valor = inicio
  let cursor = valor.length
  for (const c of texto) {
    const bruto = valor.slice(0, cursor) + c + valor.slice(cursor)
    valor = formatTelefone(bruto)
    cursor = posicaoAposFormatar(bruto, cursor + 1, valor)
  }
  return valor
}

describe('cursor da máscara de telefone', () => {
  it('digitar do começo mantém a ordem (14 não vira 41, 98 não vira 89)', () => {
    expect(digitar('14')).toBe('(14')
    expect(digitar('98')).toBe('(98')
    expect(digitar('14997654321')).toBe('(14) 99765-4321')
    expect(digitar('1433334444')).toBe('(14) 3333-4444')
  })

  it('digitar no meio de um número já formatado não pula o cursor para o fim', () => {
    // "(14) 9765-4321" com o cursor logo após o 9, digitando "9"
    const bruto = '(14) 99765-4321'
    const cursor = '(14) 9'.length + 1
    const formatado = formatTelefone(bruto)
    expect(posicaoAposFormatar(bruto, cursor, formatado)).toBe('(14) 99'.length)
  })

  it('número internacional mantém o "+"', () => {
    expect(digitar('+351912345678')).toBe('+351912345678')
    expect(posicaoAposFormatar('+3', 2, '+3')).toBe(2)
  })

  it('cursor no início continua no início', () => {
    expect(posicaoAposFormatar('x14', 0, '(14')).toBe(0)
  })
})

describe('senha provisória', () => {
  it('cumpre a regra de senha do sistema e não repete', () => {
    const vistas = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const s = gerarSenhaProvisoria()
      expect(s).toHaveLength(14)
      expect(PasswordSchema.safeParse(s).success).toBe(true)
      expect(s).toMatch(/[a-z]/); expect(s).toMatch(/[A-Z]/)
      expect(s).not.toMatch(/[0O1lI]/)
      vistas.add(s)
    }
    expect(vistas.size).toBe(200)
  })
})

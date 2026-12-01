import { describe, expect, it } from 'vitest'
import { jsonParaScript } from '@/lib/jsonParaScript'

const LS = String.fromCharCode(0x2028)
const PS = String.fromCharCode(0x2029)

describe('jsonParaScript', () => {
  it('escapa o que poderia fechar o <script> e continua sendo JSON equivalente', () => {
    const valor = { a: '</script><script>alert(1)</script>', b: '<!-- x -->', c: 'a & b', d: `linha${LS}nova${PS}fim` }
    const saida = jsonParaScript(valor)
    expect(saida).not.toMatch(new RegExp(`[<>&${LS}${PS}]`))
    expect(JSON.parse(saida)).toEqual(valor)
  })
})

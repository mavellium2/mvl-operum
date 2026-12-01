// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { gerarComReserva } from '@/lib/ia/reserva'
import { ErroIa, type ProvedorIa } from '@/lib/ia/tipos'
import type { CandidatoIa } from '@/lib/ia/config'

const candidato = (nome: string): CandidatoIa => ({ config: { provedor: 'openai', modelo: nome }, origem: 'instituicao', conexaoId: nome, nome })
const pedido = { sistema: 'S', mensagens: [] }
function fabrica(comportamento: Record<string, 'ok' | 'falha' | 'falha-no-meio'>) {
  return ((config: { modelo: string }) => ({
    id: 'x', modelo: config.modelo,
    async *gerarTexto() {
      const c = comportamento[config.modelo]
      if (c === 'falha') throw new ErroIa(`${config.modelo} recusou`)
      yield `${config.modelo}:a`
      if (c === 'falha-no-meio') throw new ErroIa('caiu')
      yield 'b'
    },
  }) as ProvedorIa) as never
}
async function rodar(g: AsyncGenerator<string, CandidatoIa>) {
  let texto = ''
  let r = await g.next()
  while (!r.done) { texto += r.value; r = await g.next() }
  return { texto, usado: r.value }
}

describe('gerarComReserva (ordem de uso)', () => {
  it('usa o primeiro que responde e avisa cada troca', async () => {
    const aoFalhar = vi.fn()
    const { texto, usado } = await rodar(gerarComReserva([candidato('A'), candidato('B'), candidato('C')], pedido, aoFalhar, fabrica({ A: 'falha', B: 'falha', C: 'ok' })))
    expect(texto).toBe('C:ab')
    expect(usado.nome).toBe('C')
    expect(aoFalhar.mock.calls.map(c => [c[0].nome, c[1], c[2]?.nome])).toEqual([['A', 'A recusou', 'B'], ['B', 'B recusou', 'C']])
  })
  it('falha depois de começar o texto não troca de provedor', async () => {
    await expect(rodar(gerarComReserva([candidato('A'), candidato('B')], pedido, undefined, fabrica({ A: 'falha-no-meio', B: 'ok' })))).rejects.toThrow('caiu')
  })
  it('todos falharam: repassa o último erro', async () => {
    const aoFalhar = vi.fn()
    await expect(rodar(gerarComReserva([candidato('A'), candidato('B')], pedido, aoFalhar, fabrica({ A: 'falha', B: 'falha' })))).rejects.toThrow('B recusou')
    // A última também é avisada (sem próximo), para marcar a falha nela.
    expect(aoFalhar.mock.calls.map(c => [c[0].nome, c[2]?.nome ?? null])).toEqual([['A', 'B'], ['B', null]])
  })
})

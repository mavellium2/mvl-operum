/**
 * Bug de 10/12/2026: o Termo de Abertura caía com "Maximum update depth exceeded"
 * quando a medida de uma folha mudava conforme a própria distribuição.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Folha } from '@/components/documentos/editor/folha'
import ErroDocumento from '@/components/projetos/documentacao/ErroDocumento'

afterEach(() => vi.restoreAllMocks())

describe('paginação da folha', () => {
  it('para de repaginar quando as medidas nunca se estabilizam', () => {
    // O 2º bloco é "alto" quando divide a folha com o 1º e "baixo" quando está sozinho.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.dataset.sonda === 'util') return 1000
      if (this.dataset.peca === '0') return 500
      if (this.dataset.peca === '1') return this.parentElement?.querySelector('[data-peca="0"]') ? 800 : 100
      return 0
    })
    expect(() => render(<Folha><p>um</p><p>dois</p></Folha>)).not.toThrow()
    expect(screen.getByText('dois')).toBeInTheDocument()
  })
})

describe('erro num documento', () => {
  it('mostra o aviso no lugar do documento, sem derrubar a página', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Quebra = (): never => { throw new Error('dado inválido') }
    render(<><nav>menu</nav><ErroDocumento><Quebra /></ErroDocumento></>)
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível abrir este documento.')
    expect(screen.getByText('menu')).toBeInTheDocument()
  })
})

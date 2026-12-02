import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PainelFormato, { CorDoTopico, TextoDoTopico } from '@/components/mapaMental/PainelFormato'
import { ESTILO_PADRAO } from '@/lib/mapaMental/estilo'

describe('painel Formato', () => {
  it('estilo, cor única, numeração e alinhamento; Esc fecha', () => {
    const onChange = vi.fn(), onFechar = vi.fn()
    render(<PainelFormato estilo={ESTILO_PADRAO} onChange={onChange} onFechar={onFechar} />)
    for (const nome of ['Blocos', 'Linhas', 'Contorno', 'Pílulas', 'Ângulos', 'Colchetes']) expect(screen.getByRole('radio', { name: nome })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Ângulos' }))
    expect(onChange).toHaveBeenLastCalledWith({ formato: 'angulos' })
    fireEvent.click(screen.getByRole('radio', { name: 'Só verde' }))
    expect(onChange).toHaveBeenLastCalledWith({ paleta: 'verde' })
    fireEvent.click(screen.getByRole('radio', { name: /Clássicas/ }))
    expect(onChange).toHaveBeenLastCalledWith({ paleta: 'mapify' })
    fireEvent.click(screen.getByRole('radio', { name: 'Fundo creme' }))
    expect(onChange).toHaveBeenLastCalledWith({ fundo: 'creme' })
    fireEvent.click(screen.getByRole('switch', { name: 'Adicionar numeração' }))
    expect(onChange).toHaveBeenLastCalledWith({ numeracao: true })
    fireEvent.click(screen.getByRole('switch', { name: 'Justificar alinhamento dos tópicos' }))
    expect(onChange).toHaveBeenLastCalledWith({ alinhar: true })
    fireEvent.keyDown(screen.getByRole('complementary'), { key: 'Escape' })
    expect(onFechar).toHaveBeenCalled()
  })

  it('direção só aparece no gráfico lógico', () => {
    const onChange = vi.fn()
    render(<PainelFormato estilo={{ ...ESTILO_PADRAO, estrutura: 'logico' }} onChange={onChange} onFechar={vi.fn()} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Para a esquerda' }))
    expect(onChange).toHaveBeenLastCalledWith({ direcao: 'esquerda' })
  })

  it('formata o texto do tópico', () => {
    const onChange = vi.fn()
    render(<TextoDoTopico no={{ id: 'a', texto: 'A', refs: [], filhos: [], italico: true }} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Formatar texto' }))
    fireEvent.click(screen.getByRole('button', { name: 'Itálico (Ctrl+I)' }))
    expect(onChange).toHaveBeenLastCalledWith({ italico: false })
    fireEvent.click(screen.getByRole('radio', { name: 'Grande' }))
    expect(onChange).toHaveBeenLastCalledWith({ tamanho: 'g' })
  })

  it('escolhe uma cor para o tópico', () => {
    const onChange = vi.fn()
    render(<CorDoTopico onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cor do tópico' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Cor #dc2626' }))
    expect(onChange).toHaveBeenCalledWith('#dc2626')
  })
})

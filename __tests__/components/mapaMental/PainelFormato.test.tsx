import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PainelFormato, { CorDoTopico } from '@/components/mapaMental/PainelFormato'
import { ESTILO_PADRAO } from '@/lib/mapaMental/estilo'

describe('painel Formato', () => {
  it('"Linhas" aplica o desenho do Mapify (para a direita); paleta e cor do tópico', () => {
    const onChange = vi.fn()
    render(<PainelFormato estilo={ESTILO_PADRAO} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /Formato/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Linhas' }))
    expect(onChange).toHaveBeenLastCalledWith({ formato: 'linhas', direcao: 'direita' })
    fireEvent.click(screen.getByRole('radio', { name: /Clássicas/ }))
    expect(onChange).toHaveBeenLastCalledWith({ paleta: 'mapify' })
  })

  it('escolhe uma cor para o tópico', () => {
    const onChange = vi.fn()
    render(<CorDoTopico onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cor do tópico' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Cor #dc2626' }))
    expect(onChange).toHaveBeenCalledWith('#dc2626')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import FormNovoMapa from '@/components/mapaMental/FormNovoMapa'

const fontes = [
  { id: 'projeto', tipo: 'PROJETO' as const, grupo: 'Projeto', titulo: 'Cadastro do projeto', caracteres: 289, padrao: true },
  { id: 'doc:CHARTER', tipo: 'CHARTER' as const, grupo: 'Documentos aprovados', titulo: 'Termo de Abertura (v1.0)', caracteres: 548, padrao: true },
  { id: 'ata:a1', tipo: 'ATA' as const, grupo: 'Atas de reunião', titulo: 'Ata 1', caracteres: 100, padrao: false },
]

describe('FormNovoMapa (caixa de chat)', () => {
  it('Gerar fica na linha do pedido; Enter gera, Shift+Enter não', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={fontes} gerando={false} onGerar={onGerar} />)
    const gerar = screen.getByRole('button', { name: 'Gerar mapa' })
    expect(gerar).toBeDisabled()
    const campo = screen.getByLabelText('O que você quer mapear?')
    expect(campo.closest('.mm-composer')).toContainElement(gerar)
    fireEvent.change(campo, { target: { value: 'Pizza de calabresa' } })
    fireEvent.keyDown(campo, { key: 'Enter', shiftKey: true })
    expect(onGerar).not.toHaveBeenCalled()
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(onGerar).toHaveBeenCalledWith({ fontes: [], detalhe: 'medio', estrutura: 'livre', instrucoes: 'Pizza de calabresa' })
    expect(screen.queryByText(/Enviado a/)).not.toBeInTheDocument()
  })

  it('sugestão preenche o pedido, a organização e os documentos principais', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={fontes} gerando={false} onGerar={onGerar} />)
    fireEvent.click(screen.getByRole('button', { name: /Tarefas para montar a EAP/ }))
    expect((screen.getByLabelText('O que você quer mapear?') as HTMLTextAreaElement).value).toMatch(/entregas, fases e tarefas/)
    expect(screen.getByRole('button', { name: /Documentos/ })).toHaveTextContent('2')
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ estrutura: 'eap', fontes: ['projeto', 'doc:CHARTER'] }))
  })

  it('documentos são escolhidos no popover da pílula', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={fontes} gerando={false} onGerar={onGerar} />)
    fireEvent.click(screen.getByRole('button', { name: /Documentos/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Ata 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ fontes: ['ata:a1'] }))
  })
})

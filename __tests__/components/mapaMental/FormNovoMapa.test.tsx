import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

describe('FormNovoMapa — seletor de modelo (várias conexões de IA)', () => {
  const modelos = [
    { id: 'c1', nome: 'Claude', rotulo: 'Anthropic (Claude)', modelo: 'claude-sonnet-5-5', padrao: true },
    { id: 'c2', nome: 'Gemini barato', rotulo: 'Google Gemini', modelo: 'gemini-2.5-flash', padrao: false },
  ]
  it('com uma conexão só, não mostra o seletor e usa a padrão', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={fontes} modelos={[modelos[0]]} gerando={false} onGerar={onGerar} />)
    expect(screen.queryByRole('combobox', { name: 'Modelo de IA' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('O que você quer mapear?'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ conexaoId: 'c1' }))
  })
  it('com várias, mostra o seletor com a padrão escolhida', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={fontes} modelos={modelos} gerando={false} onGerar={onGerar} />)
    expect(screen.getByLabelText('Modelo de IA')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('O que você quer mapear?'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ conexaoId: 'c1' }))
  })
})

describe('FormNovoMapa — texto colado e PDF', () => {
  it('o texto colado vira fonte, pode ser removido e libera a geração sem pedido', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={[]} gerando={false} onGerar={onGerar} />)
    expect(screen.getByRole('button', { name: 'Gerar mapa' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Colar texto/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Texto' }), { target: { value: 'Notas da entrevista' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar texto' }))
    expect(screen.getByRole('list', { name: 'Textos colados' })).toHaveTextContent('Texto colado 1')
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ textos: [{ titulo: 'Texto colado 1', texto: 'Notas da entrevista' }] }))
    fireEvent.click(screen.getByRole('button', { name: 'Remover "Texto colado 1"' }))
    expect(screen.queryByRole('list', { name: 'Textos colados' })).not.toBeInTheDocument()
  })

  it('o PDF enviado já entra marcado como fonte', async () => {
    const onGerar = vi.fn(), onEnviarPdf = vi.fn().mockResolvedValue('arquivo:novo')
    render(<FormNovoMapa fontes={[]} gerando={false} onGerar={onGerar} onEnviarPdf={onEnviarPdf} />)
    fireEvent.change(screen.getByLabelText('Arquivo PDF'), { target: { files: [new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })] } })
    await waitFor(() => expect(screen.getByRole('button', { name: /Documentos/ })).toHaveTextContent('1'))
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ fontes: ['arquivo:novo'] }))
  })
})

describe('FormNovoMapa — links', () => {
  it('o link vira fonte, ganha https quando falta e libera a geração', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={[]} gerando={false} onGerar={onGerar} />)
    fireEvent.click(screen.getByRole('button', { name: /^Link/ }))
    const campo = screen.getByRole('textbox', { name: 'Endereço da página' })
    fireEvent.change(campo, { target: { value: 'ftp://exemplo.com' } })
    expect(screen.getByRole('button', { name: 'Adicionar link' })).toBeDisabled()
    fireEvent.change(campo, { target: { value: 'exemplo.com/horta' } })
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(screen.getByRole('list', { name: 'Links' })).toHaveTextContent('exemplo.com/horta')
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ links: ['https://exemplo.com/horta'] }))
  })
  it('um pedido recusado volta preenchido', () => {
    render(<FormNovoMapa fontes={[]} gerando={false} onGerar={vi.fn()} inicial={{ fontes: [], detalhe: 'medio', estrutura: 'livre', instrucoes: 'meu pedido', links: ['https://a.com/x'] }} />)
    expect(screen.getByLabelText('O que você quer mapear?')).toHaveValue('meu pedido')
    expect(screen.getByRole('list', { name: 'Links' })).toHaveTextContent('a.com/x')
  })
})

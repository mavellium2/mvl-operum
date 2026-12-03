import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ salvarMapaMentalAction: vi.fn() }))
const colab = vi.hoisted(() => ({ colaboracaoDoMapaAction: vi.fn(), comentarTopicoAction: vi.fn(), excluirComentarioMapaAction: vi.fn() }))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/mapaMental', () => acoes)
vi.mock('@/app/actions/mapaColaboracao', () => colab)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast }) }))
import MapaMentalEditor from '@/components/mapaMental/MapaMentalEditor'
import MapaMentalCanvas from '@/components/mapaMental/MapaMentalCanvas'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { definirNota, definirResponsavel } from '@/lib/mapaMental/edicao'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const arvore = arvoreNova('# Robô\n## Entregas\n- Motor\n## Riscos\n')
const entregas = arvore.filhos[0].id
const props = { projetoId: 'p', mapaId: 'm1', arvoreInicial: arvore, versaoInicial: '2026-12-01T12:00:00.000Z', titulosFontes: {}, provedor: null }
const no = (texto: string) => screen.getByText(texto).closest<HTMLElement>('[data-no-id]')!

beforeEach(() => {
  vi.clearAllMocks()
  acoes.salvarMapaMentalAction.mockResolvedValue({ success: true, versao: '2026-12-01T12:01:00.000Z', titulo: 'Robô' })
  colab.colaboracaoDoMapaAction.mockResolvedValue({
    success: true,
    colaboracao: { usuarioId: 'eu', pessoas: [{ id: 'eu', nome: 'Eu' }, { id: 'ana', nome: 'Ana' }], comentarios: [{ id: 'c1', topicoId: entregas, autor: 'Ana', texto: 'Falta o prazo', criadoEm: '2026-12-01T12:00:00.000Z', podeExcluir: false }] },
  })
  colab.comentarTopicoAction.mockResolvedValue({ success: true })
})

describe('nota, responsável e comentários no editor', () => {
  it('N abre o painel; a nota é salva sozinha e se desfaz de uma vez', async () => {
    vi.useFakeTimers()
    try {
      render(<MapaMentalEditor {...props} />)
      await act(async () => { await vi.advanceTimersByTimeAsync(10) })
      fireEvent.pointerDown(no('Entregas'), { button: 0, pointerId: 1 })
      fireEvent.keyDown(screen.getByRole('tree'), { key: 'n' })
      expect(screen.getByText('Falta o prazo')).toBeInTheDocument()
      const nota = screen.getByRole('textbox', { name: 'Nota do tópico' })
      fireEvent.change(nota, { target: { value: 'Ver' } })
      fireEvent.change(nota, { target: { value: 'Ver fornecedor' } })
      await act(async () => { await vi.advanceTimersByTimeAsync(1300) })
      expect((acoes.salvarMapaMentalAction.mock.calls.at(-1)![2] as NoMapa).filhos[0].nota).toBe('Ver fornecedor')
      fireEvent.click(screen.getByRole('button', { name: 'Desfazer (Ctrl+Z)' }))
      expect(nota).toHaveValue('')
    } finally { vi.useRealTimers() }
  })

  it('comenta com menção e limpa o campo', async () => {
    render(<MapaMentalEditor {...props} topicoInicial={entregas} />)
    await screen.findByText('Falta o prazo')
    const campo = screen.getByRole('textbox', { name: 'Escreva um comentário' })
    fireEvent.change(campo, { target: { value: 'Oi @An', selectionStart: 6 } })
    fireEvent.click(screen.getByRole('option', { name: 'Ana' }))
    expect(campo).toHaveValue('Oi @Ana ')
    fireEvent.keyDown(campo, { key: 'Enter' })
    await waitFor(() => expect(colab.comentarTopicoAction).toHaveBeenCalledWith('p', 'm1', entregas, 'Oi @Ana ', ['ana']))
    await waitFor(() => expect(campo).toHaveValue(''))
  })

  it('"Meus tópicos" mostra só o que está comigo', async () => {
    render(<MapaMentalEditor {...props} arvoreInicial={definirResponsavel(arvore, entregas, { id: 'eu', nome: 'Eu' })} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Meus tópicos' }))
    expect(screen.getByText('Entregas')).toBeInTheDocument()
    expect(screen.queryByText('Riscos')).not.toBeInTheDocument()
  })
})

describe('leitura', () => {
  it('clicar num tópico sem arrastar abre o painel; a etiqueta mostra nota e responsável', () => {
    const abrir = vi.fn()
    render(<MapaMentalCanvas raiz={definirResponsavel(definirNota(arvore, entregas, 'Contexto'), entregas, { id: 'ana', nome: 'Ana Lima' })} onAbrirTopico={abrir} />)
    const alvo = no('Riscos')
    const mapa = screen.getByRole('region')
    mapa.setPointerCapture = () => {}
    fireEvent.pointerDown(alvo, { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerUp(alvo, { button: 0, pointerId: 1, clientX: 11, clientY: 10 })
    expect(abrir).toHaveBeenCalledWith(arvore.filhos[1].id)
    fireEvent.click(screen.getByRole('button', { name: /Nota: Contexto/ }))
    expect(abrir).toHaveBeenLastCalledWith(entregas)
  })
})

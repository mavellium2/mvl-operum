import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ salvarMapaMentalAction: vi.fn() }))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/mapaMental', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast }) }))
import MapaMentalEditor from '@/components/mapaMental/MapaMentalEditor'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { arvoreParaMarkdown } from '@/lib/mapaMental/edicao'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const MD = '# Robô\n## Entregas\n- Motor\n## Riscos\n'
const props = { projetoId: 'p', mapaId: 'm1', arvoreInicial: arvoreNova(MD), versaoInicial: '2026-12-01T12:00:00.000Z', titulosFontes: {}, provedor: 'Exemplo' }
const no = (texto: string) => screen.getByText(texto).closest<HTMLElement>('[data-no-id]')!
const mapa = () => screen.getByRole('tree')
const salvoComoTexto = () => arvoreParaMarkdown(acoes.salvarMapaMentalAction.mock.calls.at(-1)![2] as NoMapa)

function ndjson(eventos: unknown[]) {
  const enc = new TextEncoder()
  return new Response(new ReadableStream({ start(c) { for (const e of eventos) c.enqueue(enc.encode(JSON.stringify(e) + '\n')); c.close() } }))
}

beforeEach(() => {
  vi.clearAllMocks()
  acoes.salvarMapaMentalAction.mockResolvedValue({ success: true, versao: '2026-12-01T12:01:00.000Z', titulo: 'Robô' })
})

describe('MapaMentalEditor', () => {
  it('selecionar mostra a barra; Tab cria subtópico em edição; Enter confirma; Ctrl+Z desfaz', async () => {
    render(<MapaMentalEditor {...props} />)
    fireEvent.pointerDown(no('Riscos'), { button: 0, pointerId: 1 })
    expect(no('Riscos')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Expandir com IA' })).toBeInTheDocument()
    fireEvent.keyDown(mapa(), { key: 'Tab' })
    const campo = screen.getByRole('textbox', { name: 'Texto do tópico' })
    fireEvent.change(campo, { target: { value: 'Prazo curto' } })
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(screen.getByText('Prazo curto')).toBeInTheDocument()
    expect(screen.getByText('Alterações não salvas')).toBeInTheDocument()
    fireEvent.keyDown(mapa(), { key: 'z', ctrlKey: true })
    expect(screen.queryByText('Prazo curto')).not.toBeInTheDocument()
    expect(screen.queryByText('Novo tópico')).toBeInTheDocument()
  })

  it('salva sozinho depois da pausa, com a versão lida', async () => {
    vi.useFakeTimers()
    try {
      render(<MapaMentalEditor {...props} />)
      fireEvent.pointerDown(no('Motor'), { button: 0, pointerId: 1 })
      fireEvent.keyDown(mapa(), { key: 'Delete' })
      expect(screen.queryByText('Motor')).not.toBeInTheDocument()
      await act(async () => { await vi.advanceTimersByTimeAsync(1300) })
      expect(acoes.salvarMapaMentalAction).toHaveBeenCalledWith('p', 'm1', expect.anything(), '2026-12-01T12:00:00.000Z')
      expect(salvoComoTexto()).toBe('# Robô\n## Entregas\n## Riscos\n')
      expect(screen.getByText('Salvo')).toBeInTheDocument()
    } finally { vi.useRealTimers() }
  })

  it('conflito ao salvar oferece recarregar em vez de sobrescrever', async () => {
    vi.useFakeTimers()
    const onRecarregar = vi.fn()
    acoes.salvarMapaMentalAction.mockResolvedValue({ error: 'Outra pessoa salvou', conflito: true })
    try {
      render(<MapaMentalEditor {...props} onRecarregar={onRecarregar} />)
      fireEvent.pointerDown(no('Motor'), { button: 0, pointerId: 1 })
      fireEvent.keyDown(mapa(), { key: 'Delete' })
      await act(async () => { await vi.advanceTimersByTimeAsync(1300) })
      expect(screen.getByText('Salvo por outra pessoa')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Recarregar' }))
      expect(onRecarregar).toHaveBeenCalled()
      await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
      expect(acoes.salvarMapaMentalAction).toHaveBeenCalledTimes(1)
    } finally { vi.useRealTimers() }
  })

  it('Expandir com IA mostra os tópicos enquanto chegam e aplica com desfazer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ndjson([{ t: 'texto', v: '- Bateria [F1]\n' }, { t: 'texto', v: '- Sensores\n  - Ultrassom\n' }, { t: 'fim' }]))
    vi.stubGlobal('fetch', fetchMock)
    try {
      render(<MapaMentalEditor {...props} />)
      fireEvent.pointerDown(no('Entregas'), { button: 0, pointerId: 1 })
      fireEvent.click(screen.getByRole('button', { name: 'Expandir com IA' }))
      await waitFor(() => expect(screen.getByText('Ultrassom')).toBeInTheDocument())
      const corpo = JSON.parse(fetchMock.mock.calls[0][1].body)
      expect(fetchMock.mock.calls[0][0]).toBe('/api/projetos/p/mapas-mentais/m1/ramo')
      expect(corpo).toEqual({ markdown: '# Robô\n## Entregas\n### Motor\n## Riscos\n', alvo: '0.0', acao: 'expandir' })
      expect(screen.getByText('Bateria')).toBeInTheDocument()
      await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/Expandir: pronto/), 'success'))
      fireEvent.keyDown(mapa(), { key: 'z', ctrlKey: true })
      expect(screen.queryByText('Bateria')).not.toBeInTheDocument()
    } finally { vi.unstubAllGlobals() }
  })

  it('erro da IA devolve o mapa como estava', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ndjson([{ t: 'texto', v: '- Parcial\n' }, { t: 'erro', v: 'limite de uso atingido' }])))
    try {
      render(<MapaMentalEditor {...props} />)
      fireEvent.pointerDown(no('Riscos'), { button: 0, pointerId: 1 })
      fireEvent.click(screen.getByRole('button', { name: 'Regenerar com IA' }))
      await waitFor(() => expect(toast).toHaveBeenCalledWith('limite de uso atingido', 'error'))
      expect(screen.queryByText('Parcial')).not.toBeInTheDocument()
      expect(screen.getByText('Riscos')).toBeInTheDocument()
    } finally { vi.unstubAllGlobals() }
  })
})

describe('MapaMentalEditor — triagem da equipe', () => {
  it('M marca que entra, D descarta; o progresso e o Markdown acompanham; ocultar esconde os descartados', async () => {
    vi.useFakeTimers()
    try {
      render(<MapaMentalEditor {...props} />)
      const selo = screen.getByRole('button', { name: /Análise da equipe/ })
      expect(selo).toHaveAccessibleName('Análise da equipe: 0 de 3 tópicos')
      fireEvent.pointerDown(no('Motor'), { button: 0, pointerId: 1 })
      fireEvent.keyDown(mapa(), { key: 'm' })
      expect(screen.getByRole('button', { name: 'Entra no projeto (M)' })).toHaveAttribute('aria-pressed', 'true')
      fireEvent.pointerDown(no('Riscos'), { button: 0, pointerId: 1 })
      fireEvent.click(screen.getByRole('button', { name: 'Descartar: não será implementado (D)' }))
      expect(no('Riscos')).toHaveAttribute('data-descartado', 'true')
      expect(selo).toHaveAccessibleName('Análise da equipe: 2 de 3 tópicos')
      await act(async () => { await vi.advanceTimersByTimeAsync(1300) })
      expect(salvoComoTexto()).toBe('# Robô\n## Entregas\n### [x] Motor\n## [-] Riscos\n')
      fireEvent.click(selo)
      fireEvent.click(screen.getByRole('switch', { name: 'Ocultar descartados' }))
      expect(screen.queryByText('Riscos')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('switch', { name: 'Ocultar descartados' }))
      expect(screen.getByText('Riscos')).toBeInTheDocument()
    } finally { vi.useRealTimers() }
  })
})

describe('MapaMentalEditor — barra do assistente (mapa inteiro, como no Mapify)', () => {
  it('"Mais conciso" refaz o mapa inteiro com a resposta da IA; Ctrl+Z volta', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ndjson([{ t: 'texto', v: '# Robô enxuto\n## Entregas\n' }, { t: 'fim' }]))
    vi.stubGlobal('fetch', fetchMock)
    try {
      render(<MapaMentalEditor {...props} />)
      expect(screen.queryByRole('button', { name: /Mais conciso/ })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Ações no mapa inteiro' }))
      fireEvent.click(screen.getByRole('button', { name: /Mais conciso/ }))
      await waitFor(() => expect(screen.getByText('Robô enxuto')).toBeInTheDocument())
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ alvo: '0', acao: 'resumir' })
      await waitFor(() => expect(screen.queryByText('Riscos')).not.toBeInTheDocument())
      fireEvent.keyDown(mapa(), { key: 'z', ctrlKey: true })
      expect(screen.getByText('Riscos')).toBeInTheDocument()
    } finally { vi.unstubAllGlobals() }
  })

  it('pedido livre envia o texto e limpa o campo quando aplicado', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ndjson([{ t: 'texto', v: '# Robô\n## 1º semestre\n## 2º semestre\n' }, { t: 'fim' }]))
    vi.stubGlobal('fetch', fetchMock)
    try {
      render(<MapaMentalEditor {...props} />)
      const campo = screen.getByRole('textbox', { name: 'Peça uma mudança no mapa' })
      fireEvent.change(campo, { target: { value: 'separe por semestre' } })
      fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
      await waitFor(() => expect(screen.getByText('1º semestre')).toBeInTheDocument())
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ alvo: '0', acao: 'pedido', pedido: 'separe por semestre' })
      await waitFor(() => expect(campo).toHaveValue(''))
    } finally { vi.unstubAllGlobals() }
  })
})

describe('MapaMentalEditor — topo enxuto', () => {
  it('histórico, exportar e tela cheia ficam no menu "⋯"', () => {
    const alternar = vi.fn()
    render(<MapaMentalEditor {...props} telaCheia={{ ativa: false, alternar }} />)
    expect(screen.queryByRole('button', { name: /Exportar/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções do mapa' }))
    expect(screen.getByRole('button', { name: 'Histórico de versões' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Exportar' }))
    expect(screen.getByRole('button', { name: /Imagem \(PNG\)/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tela cheia' }))
    expect(alternar).toHaveBeenCalled()
  })
})

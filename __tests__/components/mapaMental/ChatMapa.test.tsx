import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
const chat = vi.hoisted(() => ({ conversaDoMapaAction: vi.fn(), limparConversaMapaAction: vi.fn() }))
const colab = vi.hoisted(() => ({ colaboracaoDoMapaAction: vi.fn(), comentarTopicoAction: vi.fn(), excluirComentarioMapaAction: vi.fn() }))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/mapaMental', () => ({ salvarMapaMentalAction: vi.fn() }))
vi.mock('@/app/actions/mapaColaboracao', () => colab)
vi.mock('@/app/actions/mapaChat', () => chat)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast }) }))
import MapaMentalEditor from '@/components/mapaMental/MapaMentalEditor'
import { arvoreNova } from '@/lib/mapaMental/arvore'

const props = { projetoId: 'p', mapaId: 'm1', arvoreInicial: arvoreNova('# Robô\n## Riscos\n'), versaoInicial: '2026-12-01T12:00:00.000Z', titulosFontes: { F1: 'Termo de Abertura' }, provedor: 'Exemplo' }
const ndjson = (eventos: object[]) => new Response(eventos.map(e => JSON.stringify(e)).join('\n') + '\n')

beforeEach(() => {
  vi.clearAllMocks()
  chat.conversaDoMapaAction.mockResolvedValue({ success: true, mensagens: [] })
  colab.colaboracaoDoMapaAction.mockResolvedValue({ success: true, colaboracao: { usuarioId: 'eu', pessoas: [], comentarios: [] } })
})

describe('perguntar ao mapa', () => {
  it('responde sem alterar o mapa; a sugestão só entra pelo botão e pode ser desfeita', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ndjson([{ t: 'texto', v: 'Falta o prazo [F1].\nSUGESTÕES:\n- Riscos :: Atraso de peças' }, { t: 'fim' }]))
    vi.stubGlobal('fetch', fetchMock)
    try {
      render(<MapaMentalEditor {...props} />)
      fireEvent.change(screen.getByRole('textbox', { name: 'Peça uma mudança no mapa' }), { target: { value: 'o que falta?' } })
      fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }))
      expect(await screen.findByText('Falta o prazo [F1].')).toBeInTheDocument()
      expect(fetchMock.mock.calls[0][0]).toBe('/api/projetos/p/mapas-mentais/m1/chat')
      expect(screen.getByRole('button', { name: /F1 · Termo de Abertura/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Desfazer (Ctrl+Z)' })).toBeDisabled()
      const adicionar = await screen.findByRole('button', { name: 'Adicionar ao mapa' })
      await waitFor(() => expect(adicionar).toBeEnabled())
      fireEvent.click(adicionar)
      expect(screen.getByRole('button', { name: 'No mapa' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Desfazer (Ctrl+Z)' })).toBeEnabled()
    } finally { vi.unstubAllGlobals() }
  })
  it('se a IA falha, a pergunta volta para o campo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ndjson([{ t: 'erro', v: 'Limite de uso.' }])))
    try {
      render(<MapaMentalEditor {...props} />)
      fireEvent.click(screen.getByRole('button', { name: 'Perguntar' }))
      const campo = screen.getByRole('textbox', { name: 'Pergunta sobre o mapa' })
      fireEvent.change(campo, { target: { value: 'oi?' } })
      fireEvent.keyDown(campo, { key: 'Enter' })
      await waitFor(() => expect(toast).toHaveBeenCalledWith('Limite de uso.', 'error'))
      await waitFor(() => expect(campo).toHaveValue('oi?'))
    } finally { vi.unstubAllGlobals() }
  })
})

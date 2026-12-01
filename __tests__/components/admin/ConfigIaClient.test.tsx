import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ salvarConfigIaAction: vi.fn(), removerConfigIaAction: vi.fn(), testarConfigIaAction: vi.fn() }))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/iaConfig', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast }) }))
import ConfigIaClient from '@/components/admin/ConfigIaClient'

const salvo = {
  instituicao: { provedor: 'anthropic', modelo: 'claude-sonnet-5-5', baseUrl: null, maxTokens: null, ativo: true, temChave: true, finalChave: 'ab12', atualizadoEm: '2026-12-01T12:00:00.000Z', atualizadoPor: 'Ana' },
  servidor: { provedor: 'fake', rotulo: 'Exemplo (sem IA)', modelo: '' },
  emUso: { origem: 'instituicao' as const, rotulo: 'Anthropic (Claude)', modelo: 'claude-sonnet-5-5' },
}

beforeEach(() => {
  vi.clearAllMocks()
  acoes.salvarConfigIaAction.mockResolvedValue({ success: true, config: salvo })
})

describe('ConfigIaClient', () => {
  it('mostra o que está em uso e a chave salva só pelo final', () => {
    render(<ConfigIaClient inicial={salvo} hostsLiberados={[]} />)
    expect(screen.getByRole('region', { name: 'Em uso agora' })).toHaveTextContent('Anthropic (Claude) · claude-sonnet-5-5')
    expect(screen.getByText('configuração da instituição')).toBeInTheDocument()
    expect(screen.getByLabelText(/Chave de API/)).toHaveAttribute('placeholder', expect.stringContaining('…ab12'))
    expect(screen.getByLabelText(/Chave de API/)).toHaveValue('')
  })

  it('salvar com a chave em branco mantém a salva; trocar a chave envia a nova', async () => {
    render(<ConfigIaClient inicial={salvo} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(acoes.salvarConfigIaAction).toHaveBeenCalledWith({ provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKey: undefined, removerChave: undefined, baseUrl: undefined, maxTokens: null, ativo: true }))
    fireEvent.change(screen.getByLabelText(/Chave de API/), { target: { value: 'sk-nova' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(acoes.salvarConfigIaAction).toHaveBeenLastCalledWith(expect.objectContaining({ apiKey: 'sk-nova' })))
    expect(toast).toHaveBeenCalledWith('Configuração de IA salva.', 'success')
  })

  it('testar conexão mostra o resultado sem salvar', async () => {
    acoes.testarConfigIaAction.mockResolvedValue({ ok: false, mensagem: 'O provedor de IA (anthropic) respondeu: chave de API recusada.' })
    render(<ConfigIaClient inicial={salvo} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Testar conexão/ }))
    expect(await screen.findByText(/chave de API recusada/)).toBeInTheDocument()
    expect(acoes.salvarConfigIaAction).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
const acoes = vi.hoisted(() => ({
  salvarConexaoIaAction: vi.fn(), definirPadraoIaAction: vi.fn(), excluirConexaoIaAction: vi.fn(), testarConexaoSalvaIaAction: vi.fn(), testarEntradaIaAction: vi.fn(),
}))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/iaConfig', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast }) }))
import ConfigIaClient from '@/components/admin/ia/ConfigIaClient'
import type { ConexaoIaVisao, VisaoConfigIa } from '@/services/iaConfigService'

const conexao = (c: Partial<ConexaoIaVisao>): ConexaoIaVisao => ({
  id: 'c1', nome: 'Claude', provedor: 'anthropic', modelo: 'claude-sonnet-5-5', baseUrl: null, maxTokens: null, ativo: true, padrao: true,
  temChave: true, finalChave: 'ab12', ultimoTeste: null, atualizadoEm: '2026-12-01T12:00:00.000Z', atualizadoPor: 'Ana', ...c,
})
const vazio: VisaoConfigIa = { conexoes: [], servidor: null, emUso: null }
const duas: VisaoConfigIa = {
  conexoes: [conexao({}), conexao({ id: 'c2', nome: 'Gemini barato', provedor: 'gemini', modelo: 'gemini-2.5-flash', padrao: false, finalChave: '9876', ultimoTeste: { em: new Date().toISOString(), ok: true, erro: null } })],
  servidor: { provedor: 'fake', rotulo: 'Exemplo (sem IA)', modelo: '' },
  emUso: { origem: 'instituicao', rotulo: 'Anthropic (Claude)', modelo: 'claude-sonnet-5-5', nome: 'Claude' },
}

beforeEach(() => vi.clearAllMocks())

describe('Administração → Inteligência artificial', () => {
  it('estado vazio convida a conectar e a galeria abre o formulário do provedor', () => {
    render(<ConfigIaClient inicial={vazio} hostsLiberados={[]} />)
    expect(screen.getByRole('heading', { name: 'Conecte o primeiro provedor de IA' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Anthropic \(Claude\)/ }))
    expect(screen.getByRole('dialog', { name: 'Adicionar provedor de IA' })).toBeInTheDocument()
    expect(screen.getByLabelText('Modelo')).toHaveValue('claude-sonnet-5-5')
  })

  it('lista as conexões com a padrão marcada, a chave só pelo final e o último teste', () => {
    render(<ConfigIaClient inicial={duas} hostsLiberados={[]} />)
    const cartoes = screen.getAllByRole('listitem').filter(li => li.classList.contains('ia-cartao'))
    expect(cartoes).toHaveLength(2)
    expect(within(cartoes[0]).getByText('Padrão')).toBeInTheDocument()
    expect(within(cartoes[0]).getByText('chave …ab12')).toBeInTheDocument()
    expect(within(cartoes[1]).getByText(/Funcionando · testada agora/)).toBeInTheDocument()
  })

  it('tornar padrão chama a ação e atualiza a lista', async () => {
    acoes.definirPadraoIaAction.mockResolvedValue({ success: true, config: { ...duas, conexoes: duas.conexoes.map(c => ({ ...c, padrao: c.id === 'c2' })) } })
    render(<ConfigIaClient inicial={duas} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tornar "Gemini barato" a conexão padrão' }))
    await waitFor(() => expect(acoes.definirPadraoIaAction).toHaveBeenCalledWith('c2'))
    expect(await screen.findByRole('button', { name: 'É a conexão padrão' })).toBeInTheDocument()
  })

  it('editar abre a gaveta com a chave salva só pelo final; salvar em branco mantém a chave', async () => {
    acoes.salvarConexaoIaAction.mockResolvedValue({ success: true, config: duas })
    render(<ConfigIaClient inicial={duas} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar "Claude"' }))
    const gaveta = screen.getByRole('dialog', { name: 'Editar conexão de IA' })
    expect(within(gaveta).getByLabelText(/Chave de API/)).toHaveAttribute('placeholder', expect.stringContaining('…ab12'))
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(acoes.salvarConexaoIaAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', provedor: 'anthropic', apiKey: undefined })))
    expect(toast).toHaveBeenCalledWith('Conexão atualizada.', 'success')
  })

  it('testar na gaveta mostra o resultado sem salvar', async () => {
    acoes.testarEntradaIaAction.mockResolvedValue({ ok: false, mensagem: 'O provedor de IA (gemini) respondeu: chave de API recusada.' })
    render(<ConfigIaClient inicial={vazio} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Google Gemini/ }))
    fireEvent.change(screen.getByLabelText(/Chave de API/), { target: { value: 'errada' } })
    fireEvent.click(screen.getByRole('button', { name: /Testar conexão/ }))
    expect(await screen.findByText(/chave de API recusada/)).toBeInTheDocument()
    expect(acoes.salvarConexaoIaAction).not.toHaveBeenCalled()
  })
})

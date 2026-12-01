import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
const acoes = vi.hoisted(() => ({
  conectarIaAction: vi.fn(), salvarConexaoIaAction: vi.fn(), definirPadraoIaAction: vi.fn(), excluirConexaoIaAction: vi.fn(), testarConexaoSalvaIaAction: vi.fn(),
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
const vazio: VisaoConfigIa = { conexoes: [], servidor: { provedor: 'fake', rotulo: 'Exemplo (sem IA)', modelo: '' }, emUso: null }
const duas: VisaoConfigIa = {
  conexoes: [conexao({}), conexao({ id: 'c2', nome: 'Gemini barato', provedor: 'gemini', modelo: 'gemini-2.5-flash', padrao: false, finalChave: '9876', ultimoTeste: { em: new Date().toISOString(), ok: true, erro: null } })],
  servidor: null, emUso: { origem: 'instituicao', rotulo: 'Anthropic (Claude)', modelo: 'claude-sonnet-5-5', nome: 'Claude' },
}
const linha = (nome: string) => screen.getByRole('form', { name: nome })

beforeEach(() => vi.clearAllMocks())

describe('Administração → Inteligência artificial (lista de provedores)', () => {
  it('sem conexões: todos os provedores numa lista, prontos para colar a chave', () => {
    render(<ConfigIaClient inicial={vazio} hostsLiberados={[]} />)
    expect(screen.getByRole('heading', { name: 'Conecte um provedor' })).toBeInTheDocument()
    expect(screen.getAllByRole('form')).toHaveLength(10)
    expect(within(linha('Conectar Anthropic (Claude)')).getByLabelText('Modelo (Anthropic (Claude))')).toHaveValue('claude-sonnet-5-5')
    expect(screen.getByRole('status')).toHaveTextContent('Usando o padrão do servidor: Exemplo (sem IA)')
  })

  it('colar a chave e Enter conecta e testa numa ação só', async () => {
    acoes.conectarIaAction.mockResolvedValue({ success: true, config: duas, resultado: { ok: true, mensagem: 'Conectado: Anthropic (Claude) · claude-sonnet-5-5 respondeu.', ms: 800 } })
    render(<ConfigIaClient inicial={vazio} hostsLiberados={[]} />)
    const form = linha('Conectar Anthropic (Claude)')
    const chave = within(form).getByLabelText('Chave de API (Anthropic (Claude))')
    expect(within(form).getByRole('button', { name: 'Conectar' })).toBeDisabled()
    fireEvent.change(chave, { target: { value: 'sk-ant-1' } })
    fireEvent.submit(form)
    await waitFor(() => expect(acoes.conectarIaAction).toHaveBeenCalledWith(expect.objectContaining({ provedor: 'anthropic', modelo: 'claude-sonnet-5-5', apiKey: 'sk-ant-1' })))
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/^Conectado:/), 'success')
    expect(await screen.findByRole('heading', { name: 'Conectados' })).toBeInTheDocument()
  })

  it('conectados em cima com padrão, final da chave e último teste; os demais em Adicionar provedor', () => {
    render(<ConfigIaClient inicial={duas} hostsLiberados={[]} />)
    const claude = linha('Claude')
    expect(within(claude).getByText('Padrão')).toBeInTheDocument()
    expect(within(claude).getByLabelText('Chave de API (Anthropic (Claude))')).toHaveAttribute('placeholder', 'Salva …ab12')
    expect(within(linha('Gemini barato')).getByText(/Funcionando · testada agora/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Adicionar provedor' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Conectar Anthropic (Claude)' })).not.toBeInTheDocument()
  })

  it('mudar o modelo de uma conectada mostra Salvar; a estrela torna padrão', async () => {
    acoes.definirPadraoIaAction.mockResolvedValue({ success: true, config: duas })
    render(<ConfigIaClient inicial={duas} hostsLiberados={[]} />)
    const claude = linha('Claude')
    expect(within(claude).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
    fireEvent.change(within(claude).getByLabelText('Modelo (Anthropic (Claude))'), { target: { value: 'claude-opus-5-5' } })
    expect(within(claude).getByRole('button', { name: 'Salvar' })).toBeEnabled()
    fireEvent.click(within(linha('Gemini barato')).getByRole('button', { name: 'Tornar "Gemini barato" a conexão padrão' }))
    await waitFor(() => expect(acoes.definirPadraoIaAction).toHaveBeenCalledWith('c2'))
  })
})

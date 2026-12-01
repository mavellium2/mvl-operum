import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
const acoes = vi.hoisted(() => ({
  conectarIaAction: vi.fn(), salvarConexaoIaAction: vi.fn(), reordenarIaAction: vi.fn(), excluirConexaoIaAction: vi.fn(), testarConexaoSalvaIaAction: vi.fn(),
}))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/iaConfig', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast }) }))
import ConfigIaClient from '@/components/admin/ia/ConfigIaClient'
import type { ConexaoIaVisao, VisaoConfigIa } from '@/services/iaConfigService'

const conexao = (c: Partial<ConexaoIaVisao>): ConexaoIaVisao => ({
  id: 'c1', nome: 'Claude Sonnet', provedor: 'anthropic', modelo: 'claude-sonnet-5-5', baseUrl: null, maxTokens: null, ativo: true, ordem: 0,
  temChave: true, finalChave: 'ab12', ultimoTeste: null, atualizadoEm: '2026-12-01T12:00:00.000Z', atualizadoPor: 'Ana', ...c,
})
const servidor = { provedor: 'fake', rotulo: 'Exemplo (sem IA)', modelo: '' }
const vazio: VisaoConfigIa = { conexoes: [], servidor, emUso: null }
const tres: VisaoConfigIa = {
  conexoes: [
    conexao({}),
    conexao({ id: 'c2', nome: 'Gemini barato', provedor: 'gemini', modelo: 'gemini-2.5-flash', ordem: 1, finalChave: '9876', ultimoTeste: { em: new Date().toISOString(), ok: true, erro: null } }),
    conexao({ id: 'c3', nome: 'Groq', provedor: 'groq', modelo: 'llama', ordem: 2, ativo: false }),
  ],
  servidor, emUso: null,
}
const linhas = () => within(screen.getByRole('list', { name: 'Conexões de IA em ordem de uso' })).getAllByRole('listitem')

beforeEach(() => vi.clearAllMocks())

describe('Administração → Inteligência artificial (ordem de uso)', () => {
  it('sem conexões: só a linha de adicionar (nada parece cadastrado) e o servidor por último', () => {
    render(<ConfigIaClient inicial={vazio} hostsLiberados={[]} />)
    expect(screen.queryByRole('list', { name: 'Conexões de IA em ordem de uso' })).not.toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Adicionar conexão de IA' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Modelo' })).not.toBeInTheDocument()
    expect(screen.getByText(/Por último:/)).toHaveTextContent('padrão do servidor · Exemplo (sem IA)')
    expect(screen.queryByRole('button', { name: /Adicionar provedor ou modelo/ })).not.toBeInTheDocument()
  })

  it('mostra a ordem: 1ª usada primeiro, desativada sem posição', () => {
    render(<ConfigIaClient inicial={tres} hostsLiberados={[]} />)
    const [a, b, c] = linhas()
    expect(within(a).getByLabelText('1ª na ordem de uso')).toBeInTheDocument()
    expect(within(a).getByText('Usada primeiro')).toBeInTheDocument()
    expect(within(b).getByLabelText('2ª na ordem de uso')).toBeInTheDocument()
    expect(within(b).getByText(/Funcionando/)).toBeInTheDocument()
    expect(within(c).getByText('Desativada')).toBeInTheDocument()
  })

  it('subir uma conexão reordena na hora e grava a ordem', async () => {
    acoes.reordenarIaAction.mockImplementation(async (ids: string[]) => ({ success: true, config: { ...tres, conexoes: ids.map((id, ordem) => ({ ...tres.conexoes.find(c => c.id === id)!, ordem })) } }))
    render(<ConfigIaClient inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Subir "Gemini barato" na ordem' }))
    expect(within(linhas()[0]).getByText('Gemini barato')).toBeInTheDocument()
    await waitFor(() => expect(acoes.reordenarIaAction).toHaveBeenCalledWith(['c2', 'c1', 'c3']))
  })

  it('adicionar outro modelo de um provedor já conectado reaproveita a chave salva', async () => {
    acoes.conectarIaAction.mockResolvedValue({ success: true, config: tres, resultado: { ok: true, mensagem: 'Conectado: Anthropic (Claude) · claude-opus-5-5 respondeu.', ms: 500 } })
    render(<ConfigIaClient inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Adicionar provedor ou modelo/ }))
    const nova = screen.getByRole('form', { name: 'Adicionar conexão de IA' })
    fireEvent.click(within(nova).getByRole('combobox', { name: 'Provedor' }))
    fireEvent.click(screen.getByRole('option', { name: /Anthropic \(Claude\)/ }))
    expect(within(nova).getByText('Outro modelo de Anthropic (Claude)')).toBeInTheDocument()
    expect(within(nova).getByRole('combobox', { name: 'Modelo' })).toHaveTextContent('claude-opus-5-5')
    expect(within(nova).getByLabelText(/Chave de API/)).toHaveAttribute('placeholder', 'Usar a chave salva (…ab12)')
    fireEvent.click(within(nova).getByRole('button', { name: 'Conectar' }))
    await waitFor(() => expect(acoes.conectarIaAction).toHaveBeenCalledWith(expect.objectContaining({ provedor: 'anthropic', modelo: 'claude-opus-5-5', copiarChaveDe: 'c1', apiKey: undefined })))
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/^Conectado/), 'success')
  })

  it('editar abre o formulário na própria linha; Salvar e testar envia a conexão', async () => {
    acoes.conectarIaAction.mockResolvedValue({ success: true, config: tres, resultado: null })
    render(<ConfigIaClient inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar "Claude Sonnet"' }))
    const edicao = screen.getByRole('form', { name: 'Editar Claude Sonnet' })
    fireEvent.click(within(edicao).getByRole('combobox', { name: 'Modelo' }))
    fireEvent.click(screen.getByRole('option', { name: /claude-opus-5-5/ }))
    fireEvent.click(within(edicao).getByRole('button', { name: 'Salvar e testar' }))
    await waitFor(() => expect(acoes.conectarIaAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', modelo: 'claude-opus-5-5', apiKey: undefined })))
  })

  it('com conexões, a linha fixa "Adicionar provedor ou modelo" abre o formulário no fim da lista', () => {
    render(<ConfigIaClient inicial={tres} hostsLiberados={[]} />)
    expect(screen.queryByRole('form', { name: 'Adicionar conexão de IA' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Adicionar provedor ou modelo/ }))
    expect(screen.getByRole('form', { name: 'Adicionar conexão de IA' })).toHaveTextContent('Conectar provedor')
  })

  it('o modelo vem explicado; "Outro modelo…" permite digitar um nome fora da lista', () => {
    render(<ConfigIaClient inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Adicionar provedor ou modelo/ }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Provedor' }))
    fireEvent.click(screen.getByRole('option', { name: /Anthropic \(Claude\)/ }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Modelo' }))
    expect(screen.getByRole('option', { name: /claude-sonnet-5-5 · recomendado/ })).toHaveTextContent('Equilibrado entre qualidade e custo')
    expect(screen.getByRole('option', { name: /claude-haiku-5-5/ })).toHaveTextContent('Rápido e barato')
    fireEvent.click(screen.getByRole('option', { name: /Outro modelo/ }))
    const campo = screen.getByPlaceholderText('Nome exato do modelo na API')
    fireEvent.change(campo, { target: { value: 'claude-sonnet-4-5' } })
    expect(campo).toHaveValue('claude-sonnet-4-5')
  })

  it('tabela com rótulos de coluna; modelo e chave em colunas próprias; o motivo da falha aparece no teste', () => {
    const comErro: VisaoConfigIa = { ...tres, conexoes: [conexao({ nome: 'Anthropic (Claude) · claude-sonnet-5-5', ultimoTeste: { em: new Date().toISOString(), ok: false, erro: 'chave de API recusada — invalid x-api-key' } }), ...tres.conexoes.slice(1)] }
    const { container } = render(<ConfigIaClient inicial={comErro} hostsLiberados={[]} />)
    const cabecalho = container.querySelector('.ia-cabecalho-tabela')!
    for (const r of ['Ordem', 'Conexão', 'Modelo', 'Chave', 'Último teste', 'Ações']) expect(cabecalho).toHaveTextContent(r)
    const claude = linhas()[0]
    // O nome automático não repete o modelo, que tem coluna própria.
    expect(within(claude).getByText('Anthropic (Claude)', { selector: 'span' })).toBeInTheDocument()
    expect(within(claude).getByText('claude-sonnet-5-5')).toBeInTheDocument()
    expect(within(claude).getByText('…ab12')).toBeInTheDocument()
    expect(within(claude).getByText('Falhou · agora')).toBeInTheDocument()
    expect(within(claude).getByText('chave de API recusada — invalid x-api-key')).toBeInTheDocument()
    expect(within(claude).queryByRole('button', { name: /outro modelo/i })).not.toBeInTheDocument()
  })
})

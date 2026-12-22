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
  temChave: true, ultimoTeste: null, atualizadoEm: '2026-12-01T12:00:00.000Z', atualizadoPor: 'Ana', ...c,
})
const servidor = { provedor: 'fake', rotulo: 'Exemplo (sem IA)', modelo: '' }
const vazio: VisaoConfigIa = { conexoes: [], servidor, emUso: null }
const tres: VisaoConfigIa = {
  conexoes: [
    conexao({}),
    conexao({ id: 'c2', nome: 'Gemini barato', provedor: 'gemini', modelo: 'gemini-2.5-flash', ordem: 1, ultimoTeste: { em: new Date().toISOString(), ok: true, erro: null } }),
    conexao({ id: 'c3', nome: 'Groq', provedor: 'groq', modelo: 'llama', ordem: 2, ativo: false }),
  ],
  servidor, emUso: null,
}
const linhas = () => within(screen.getByRole('list', { name: 'Conexões de IA em ordem de uso' })).getAllByRole('listitem')

beforeEach(() => vi.clearAllMocks())

describe('Projeto → Inteligência artificial (ordem de uso)', () => {
  it('sem conexões: só a linha de adicionar (nada parece cadastrado) e o servidor por último', () => {
    render(<ConfigIaClient projetoId="p1" inicial={vazio} hostsLiberados={[]} />)
    expect(screen.queryByRole('list', { name: 'Conexões de IA em ordem de uso' })).not.toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Adicionar conexão de IA' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Modelo' })).not.toBeInTheDocument()
    expect(screen.getByText(/Por último:/)).toHaveTextContent('padrão do servidor · Exemplo (sem IA)')
    expect(screen.queryByRole('button', { name: /Adicionar provedor ou modelo/ })).not.toBeInTheDocument()
  })

  it('mostra a ordem: 1ª usada primeiro, desativada sem posição', () => {
    render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
    const [a, b, c] = linhas()
    expect(within(a).getByLabelText('1ª na ordem de uso')).toBeInTheDocument()
    expect(within(a).getByText('Usada primeiro')).toBeInTheDocument()
    expect(within(b).getByLabelText('2ª na ordem de uso')).toBeInTheDocument()
    expect(within(b).getByRole('button', { name: /Último teste de Gemini barato: Funcionando/ })).toBeInTheDocument()
    expect(within(c).getByText('Desativada')).toBeInTheDocument()
  })

  it('subir uma conexão reordena na hora e grava a ordem', async () => {
    acoes.reordenarIaAction.mockImplementation(async (_p: string, ids: string[]) => ({ success: true, config: { ...tres, conexoes: ids.map((id, ordem) => ({ ...tres.conexoes.find(c => c.id === id)!, ordem })) } }))
    render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Subir "Gemini barato" na ordem' }))
    expect(within(linhas()[0]).getByText('Gemini barato')).toBeInTheDocument()
    await waitFor(() => expect(acoes.reordenarIaAction).toHaveBeenCalledWith('p1', ['c2', 'c1', 'c3']))
  })

  it('adicionar outro modelo de um provedor já conectado reaproveita a chave salva', async () => {
    acoes.conectarIaAction.mockResolvedValue({ success: true, config: tres, resultado: { ok: true, mensagem: 'Conectado: Anthropic (Claude) · claude-opus-5-5 respondeu.', ms: 500 } })
    render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Adicionar provedor ou modelo/ }))
    const nova = screen.getByRole('form', { name: 'Adicionar conexão de IA' })
    fireEvent.click(within(nova).getByRole('combobox', { name: 'Provedor' }))
    fireEvent.click(screen.getByRole('option', { name: /Anthropic \(Claude\)/ }))
    expect(within(nova).getByText('Outro modelo de Anthropic (Claude)')).toBeInTheDocument()
    expect(within(nova).getByRole('combobox', { name: 'Modelo' })).toHaveTextContent('claude-opus-5-5')
    expect(within(nova).getByLabelText(/Chave de API/)).toHaveAttribute('placeholder', 'Usar a chave já salva deste provedor')
    fireEvent.click(within(nova).getByRole('button', { name: 'Conectar' }))
    await waitFor(() => expect(acoes.conectarIaAction).toHaveBeenCalledWith('p1', expect.objectContaining({ provedor: 'anthropic', modelo: 'claude-opus-5-5', copiarChaveDe: 'c1', apiKey: undefined })))
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/^Conectado/), 'success')
  })

  it('editar abre o formulário na própria linha; Salvar e testar envia a conexão', async () => {
    acoes.conectarIaAction.mockResolvedValue({ success: true, config: tres, resultado: null })
    render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar "Claude Sonnet"' }))
    const edicao = screen.getByRole('form', { name: 'Editar Claude Sonnet' })
    fireEvent.click(within(edicao).getByRole('combobox', { name: 'Modelo' }))
    fireEvent.click(screen.getByRole('option', { name: /claude-opus-5-5/ }))
    fireEvent.click(within(edicao).getByRole('button', { name: 'Salvar e testar' }))
    await waitFor(() => expect(acoes.conectarIaAction).toHaveBeenCalledWith('p1', expect.objectContaining({ id: 'c1', modelo: 'claude-opus-5-5', apiKey: undefined })))
  })

  it('com conexões, a linha fixa "Adicionar provedor ou modelo" abre o formulário no fim da lista', () => {
    render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
    expect(screen.queryByRole('form', { name: 'Adicionar conexão de IA' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Adicionar provedor ou modelo/ }))
    expect(screen.getByRole('form', { name: 'Adicionar conexão de IA' })).toHaveTextContent('Conectar provedor')
  })

  it('o modelo vem explicado; "Outro modelo…" permite digitar um nome fora da lista', () => {
    render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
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

  it('tabela com rótulos de coluna; modelo em coluna própria; nome automático sem repetir o modelo', () => {
    const auto: VisaoConfigIa = { ...tres, conexoes: [conexao({ nome: 'Anthropic (Claude) · claude-sonnet-5-5' }), ...tres.conexoes.slice(1)] }
    const { container } = render(<ConfigIaClient projetoId="p1" inicial={auto} hostsLiberados={[]} />)
    const cabecalho = container.querySelector('.ia-cabecalho-tabela')!
    for (const r of ['Ordem', 'Conexão', 'Modelo', 'Chave', 'Último teste', 'Ações']) expect(cabecalho).toHaveTextContent(r)
    const claude = linhas()[0]
    expect(within(claude).getByText('Anthropic (Claude)', { selector: 'span' })).toBeInTheDocument()
    expect(within(claude).getByText('claude-sonnet-5-5')).toBeInTheDocument()
    expect(within(claude).queryByRole('button', { name: /outro modelo/i })).not.toBeInTheDocument()
  })

  it('a chave nunca é exibida: só "Protegida", sem o final dela', () => {
    const { container } = render(<ConfigIaClient projetoId="p1" inicial={tres} hostsLiberados={[]} />)
    expect(within(linhas()[0]).getByText('Protegida')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/ab12|9876|…/)
    expect(container.querySelector('input[type="text"][value*="sk-"]')).toBeNull()
  })

  describe('conexão que falhou', () => {
    const quebrada: VisaoConfigIa = { ...tres, conexoes: [
      conexao({ ultimoTeste: { em: new Date().toISOString(), ok: false, erro: 'O provedor de IA (anthropic) respondeu: chave de API recusada — invalid x-api-key.' } }),
      ...tres.conexoes.slice(1),
    ] }
    it('linha avermelhada, selo "Fora de uso" e "Usada primeiro" passa para a primeira que funciona', () => {
      render(<ConfigIaClient projetoId="p1" inicial={quebrada} hostsLiberados={[]} />)
      const [a, b] = linhas()
      expect(a).toHaveAttribute('data-falhou', 'true')
      expect(within(a).getByText('Fora de uso')).toBeInTheDocument()
      expect(within(a).queryByText('Usada primeiro')).not.toBeInTheDocument()
      expect(within(b).getByText('Usada primeiro')).toBeInTheDocument()
      // A posição configurada continua a mesma (1ª): volta a valer quando for corrigida.
      expect(within(a).getByLabelText('1ª na ordem de uso')).toBeInTheDocument()
    })

    it('o ícone de alerta abre o painel com a mensagem completa, a dica e "Testar de novo"', async () => {
      acoes.testarConexaoSalvaIaAction.mockResolvedValue({ success: true, resultado: { ok: true, mensagem: 'Conectado.', ms: 1 }, visao: tres })
      render(<ConfigIaClient projetoId="p1" inicial={quebrada} hostsLiberados={[]} />)
      fireEvent.click(within(linhas()[0]).getByRole('button', { name: /Último teste de Claude Sonnet: Falhou/ }))
      const painel = screen.getByRole('dialog', { name: 'Resultado do teste de conexão' })
      expect(painel).toHaveTextContent('O teste falhou')
      expect(painel).toHaveTextContent('chave de API recusada — invalid x-api-key')
      expect(painel).toHaveTextContent('A chave foi recusada pelo provedor')
      expect(painel).toHaveTextContent('volta à posição dela')
      fireEvent.click(within(painel).getByRole('button', { name: /Testar de novo/ }))
      await waitFor(() => expect(acoes.testarConexaoSalvaIaAction).toHaveBeenCalledWith('p1', 'c1'))
    })

    it('corrigida (teste ok), volta a ser a primeira', async () => {
      const corrigida = { ...quebrada, conexoes: quebrada.conexoes.map(c => c.id === 'c1' ? { ...c, ultimoTeste: { em: new Date().toISOString(), ok: true, erro: null } } : c) }
      acoes.testarConexaoSalvaIaAction.mockResolvedValue({ success: true, resultado: { ok: true, mensagem: 'Conectado: ok.', ms: 1 }, visao: corrigida })
      render(<ConfigIaClient projetoId="p1" inicial={quebrada} hostsLiberados={[]} />)
      fireEvent.click(within(linhas()[0]).getByRole('button', { name: 'Testar "Claude Sonnet"' }))
      await waitFor(() => expect(within(linhas()[0]).getByText('Usada primeiro')).toBeInTheDocument())
      expect(linhas()[0]).not.toHaveAttribute('data-falhou')
    })
  })
})

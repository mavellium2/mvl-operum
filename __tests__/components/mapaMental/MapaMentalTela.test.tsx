import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
const acoes = vi.hoisted(() => ({
  listarMapasMentaisAction: vi.fn(), obterMapaMentalAction: vi.fn(), excluirMapaMentalAction: vi.fn(), salvarMapaMentalAction: vi.fn(),
}))
vi.mock('@/app/actions/mapaMental', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import MapaMentalTela from '@/components/mapaMental/MapaMentalTela'
import { arvoreNova } from '@/lib/mapaMental/arvore'

const mapas = [
  { id: 'm1', titulo: 'Pizza de calabresa', situacao: 'PRONTO' as const, criadoPor: 'Ana', createdAt: '2026-12-01T12:00:00.000Z', provedor: 'fake', modelo: '' },
  { id: 'm2', titulo: 'App da horta', situacao: 'PRONTO' as const, criadoPor: 'Ana', createdAt: '2026-11-30T12:00:00.000Z', provedor: 'fake', modelo: '' },
]

beforeEach(() => {
  vi.clearAllMocks()
  acoes.obterMapaMentalAction.mockImplementation(async (_p: string, id: string) => ({
    success: true,
    mapa: { ...mapas.find(m => m.id === id)!, markdown: `# ${mapas.find(m => m.id === id)!.titulo}\n## Massa\n`, arvore: arvoreNova(`# ${mapas.find(m => m.id === id)!.titulo}\n## Massa\n`), versao: '2026-12-01T12:00:00.000Z', erro: null, fontes: [], opcoes: { detalhe: 'medio', estrutura: 'livre' } },
  }))
})

describe('MapaMentalTela', () => {
  it('histórico lateral lista os mapas por data e troca de mapa', async () => {
    render(<MapaMentalTela projetoId="p" fontes={[]} mapasIniciais={mapas} podeGerar provedor="Exemplo" />)
    await waitFor(() => expect(screen.getByText('Massa')).toBeInTheDocument())
    const historico = screen.getByRole('navigation', { name: 'Mapas mentais do projeto' })
    expect(historico).toHaveTextContent('Pizza de calabresa')
    expect(screen.getByRole('button', { name: 'Pizza de calabresa' })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(screen.getByRole('button', { name: 'App da horta' }))
    await waitFor(() => expect(acoes.obterMapaMentalAction).toHaveBeenLastCalledWith('p', 'm2'))
  })

  it('recolher o histórico deixa abrir e Novo mapa no topo, e é lembrado', async () => {
    window.localStorage.clear()
    const { unmount } = render(<MapaMentalTela projetoId="p" fontes={[]} mapasIniciais={mapas} podeGerar provedor="Exemplo" />)
    await waitFor(() => expect(screen.getByText('Massa')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Recolher a lista de mapas' }))
    expect(screen.queryByRole('navigation', { name: 'Mapas mentais do projeto' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Novo mapa' })).toBeInTheDocument()
    unmount()
    render(<MapaMentalTela projetoId="p" fontes={[]} mapasIniciais={mapas} podeGerar provedor="Exemplo" />)
    expect(screen.queryByRole('navigation', { name: 'Mapas mentais do projeto' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir a lista de mapas' }))
    expect(screen.getByRole('navigation', { name: 'Mapas mentais do projeto' })).toBeInTheDocument()
  })

  it('Novo mapa abre o formulário com "Voltar ao mapa"; tela cheia cobre a janela', async () => {
    const { container } = render(<MapaMentalTela projetoId="p" fontes={[]} mapasIniciais={mapas} podeGerar provedor="Exemplo" />)
    await waitFor(() => expect(screen.getByText('Massa')).toBeInTheDocument())
    const menu = (item: string) => { fireEvent.click(screen.getByRole('button', { name: 'Mais opções do mapa' })); fireEvent.click(screen.getByRole('button', { name: item })) }
    menu('Tela cheia')
    expect(container.querySelector('.mm-tela')).toHaveClass('mm-tela--foco')
    menu('Sair da tela cheia')
    expect(container.querySelector('.mm-tela')).not.toHaveClass('mm-tela--foco')
    fireEvent.click(screen.getAllByRole('button', { name: /Novo mapa/ })[0])
    expect(screen.getByLabelText('O que você quer mapear?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Voltar ao mapa/ })).toBeInTheDocument()
  })
})

describe('MapaMentalTela — quem só visualiza', () => {
  it('tem histórico, análise e busca, sem edição', async () => {
    render(<MapaMentalTela projetoId="p" fontes={[]} mapasIniciais={mapas} podeGerar={false} provedor={null} />)
    await waitFor(() => expect(screen.getByText('Massa')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Análise da equipe/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Buscar no mapa' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções do mapa' }))
    expect(screen.getByRole('button', { name: 'Histórico de versões' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /Levar para a EAP/ })).not.toBeInTheDocument()
  })
})

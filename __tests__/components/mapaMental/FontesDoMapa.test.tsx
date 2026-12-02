import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ salvarMapaMentalAction: vi.fn(), obterFontesDoMapaAction: vi.fn() }))
vi.mock('@/app/actions/mapaMental', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import MapaMentalEditor from '@/components/mapaMental/MapaMentalEditor'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { contarCitacoes, enderecoDaFonte } from '@/lib/mapaMental/fontes'

const arvore = arvoreNova('# R\n## Prazo [F1]\n## Motor [F1, F2]\n')
const fontes = [
  { ref: 'F1', id: 'doc:CHARTER', tipo: 'CHARTER', titulo: 'Termo de Abertura', situacao: 'alterada' },
  { ref: 'F2', id: 'ata:a1', tipo: 'ATA', titulo: 'Ata 2', situacao: 'removida' },
]

describe('fontes do mapa', () => {
  it('conta citações e monta o endereço de cada tipo', () => {
    expect(contarCitacoes(arvore)).toEqual({ F1: 2, F2: 1 })
    expect(enderecoDaFonte('p', 'doc:ESCOPO')).toBe('/projetos/p/documentacao?doc=escopo')
    expect(enderecoDaFonte('p', 'risco:r1')).toBe('/projetos/p/documentacao?doc=riscos&risco=r1')
    expect(enderecoDaFonte('p', 'ata:a1')).toBe('/projetos/p/atas/a1')
    expect(enderecoDaFonte('p', 'doc:JAVASCRIPT')).toBeNull()
  })

  it('o ícone do tópico abre o painel com a fonte em destaque e avisa o que mudou', async () => {
    acoes.obterFontesDoMapaAction.mockResolvedValue({ success: true, fontes })
    render(<MapaMentalEditor projetoId="p" mapaId="m" arvoreInicial={arvore} versaoInicial="v" titulosFontes={{ F1: 'Termo de Abertura', F2: 'Ata 2' }} provedor={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Fonte: Termo de Abertura' }))
    const lista = await screen.findByRole('list', { name: 'Fontes citadas' })
    expect(await screen.findByText('Alterada depois da geração')).toBeInTheDocument()
    expect(lista.querySelector('[data-destaque]')).toHaveTextContent('Termo de Abertura')
    expect(screen.getByText(/pode estar desatualizado/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Abrir no Operum/ })).toHaveAttribute('href', '/projetos/p/documentacao?doc=charter')
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})

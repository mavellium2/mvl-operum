import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ listarVersoesMapaAction: vi.fn(), restaurarVersaoMapaAction: vi.fn(), revisarVersaoMapaAction: vi.fn(), salvarVersaoMapaAction: vi.fn() }))
vi.mock('@/app/actions/mapaMental', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import HistoricoVersoes from '@/components/mapaMental/HistoricoVersoes'
import { arvoreNova } from '@/lib/mapaMental/arvore'

const versao = (n: number, extra = {}) => ({ id: `v${n}`, numero: n, titulo: `Título ${n}`, origem: 'edicao', autor: 'Ana', criadaEm: '2026-12-02T12:00:00.000Z', status: null, aprovadoPor: null, resumo: '1 tópico novo', diferencas: null, arvore: arvoreNova(`# Mapa\n## Ramo ${n}\n`), ...extra })

beforeEach(() => {
  vi.clearAllMocks()
  acoes.listarVersoesMapaAction.mockResolvedValue({ success: true, versoes: [versao(2, { status: 'PENDING' }), versao(1)], podeEditar: true, podeAprovar: true })
  for (const a of [acoes.restaurarVersaoMapaAction, acoes.revisarVersaoMapaAction, acoes.salvarVersaoMapaAction]) a.mockResolvedValue({ success: true })
})

describe('histórico do mapa', () => {
  it('lista versões, mostra a prévia, aprova e salva com nome', async () => {
    render(<HistoricoVersoes projetoId="p" mapaId="m" versaoMapa="vm" onFechar={vi.fn()} onRestaurado={vi.fn()} />)
    expect(await screen.findByText('Título 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ver a v1' }))
    expect(screen.getByText('Ramo 1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar' }))
    await waitFor(() => expect(acoes.revisarVersaoMapaAction).toHaveBeenCalledWith('p', 'm', 'v2', 'APPROVED'))
    fireEvent.change(screen.getByLabelText('Nome da versão'), { target: { value: 'Reunião' } })
    fireEvent.click(screen.getByRole('button', { name: /Salvar versão/ }))
    await waitFor(() => expect(acoes.salvarVersaoMapaAction).toHaveBeenCalledWith('p', 'm', 'Reunião'))
  })

  it('restaurar pede confirmação e recarrega o mapa', async () => {
    const onRestaurado = vi.fn()
    render(<HistoricoVersoes projetoId="p" mapaId="m" versaoMapa="vm" onFechar={vi.fn()} onRestaurado={onRestaurado} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar a v1' }))
    expect(acoes.restaurarVersaoMapaAction).not.toHaveBeenCalled()
    const dialogo = screen.getByText('Restaurar a versão 1?').closest('[role="dialog"]') as HTMLElement
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Restaurar' }))
    await waitFor(() => expect(acoes.restaurarVersaoMapaAction).toHaveBeenCalledWith('p', 'm', 'v1', 'vm'))
    await waitFor(() => expect(onRestaurado).toHaveBeenCalled())
  })
})

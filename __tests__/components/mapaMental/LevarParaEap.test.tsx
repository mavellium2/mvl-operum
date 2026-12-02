import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ previaEapMapaAction: vi.fn(), levarMapaParaEapAction: vi.fn() }))
vi.mock('@/app/actions/mapaMental', () => acoes)
import LevarParaEap from '@/components/mapaMental/LevarParaEap'
import { montarPlanoEap, type NoEap, type OpcoesEap } from '@/lib/mapaMental/eapPlano'
import { arvoreNova } from '@/lib/mapaMental/arvore'

const mapa = arvoreNova('# H\n## Testes\n### [x] Testar\n## Divulgar\n### [x] Postar\n')
const eap: NoEap[] = [{ id: 'r', parentId: null, order: 0, title: 'P', code: '1' }, { id: 'a', parentId: 'r', order: 0, title: 'Compras', code: '1.1' }]
const previa = (o: OpcoesEap) => ({ success: true, previa: { plano: montarPlanoEap(mapa, eap, o), fasesExistentes: [{ id: 'a', codigo: '1.1', titulo: 'Compras' }], versaoEap: 3, versaoMapa: 'v1' } })

beforeEach(() => {
  vi.clearAllMocks()
  acoes.previaEapMapaAction.mockImplementation(async (_p: string, _m: string, o: OpcoesEap) => previa(o))
})

describe('gaveta Levar para a EAP', () => {
  it('mostra a prévia com códigos, tira um item (e devolve) e leva com a versão da prévia', async () => {
    const onLevado = vi.fn(), onFechar = vi.fn()
    acoes.levarMapaParaEapAction.mockResolvedValue({ success: true, resultado: { fases: 2, cards: 2, itens: 0, criacoes: 4, sincronizado: true } })
    render(<LevarParaEap projetoId="p" mapaId="m" onFechar={onFechar} onLevado={onLevado} />)
    expect(await screen.findByText('1.2')).toBeInTheDocument()
    expect(screen.getByText('1.3.1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Levar "Divulgar"' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Levar 2 itens' })).toBeEnabled())
    expect(screen.getByText('Tirados desta importação')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Divulgar/ }))
    const levar = await screen.findByRole('button', { name: 'Levar 4 itens' })
    await waitFor(() => expect(levar).toBeEnabled())
    fireEvent.click(levar)
    expect(await screen.findByText('Levado para a EAP')).toBeInTheDocument()
    expect(acoes.levarMapaParaEapAction).toHaveBeenCalledWith('p', 'm', expect.objectContaining({ incluir: 'aprovados', excluidos: [] }), 3, 'v1')
    expect(screen.getByRole('link', { name: 'Abrir a EAP' })).toHaveAttribute('href', '/projetos/p/wbs')
    expect(onLevado).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao mapa' }))
    expect(onLevado).toHaveBeenCalled()
    expect(onFechar).toHaveBeenCalled()
  })

  it('conflito: mostra o aviso e refaz a prévia, sem fechar', async () => {
    acoes.levarMapaParaEapAction.mockResolvedValue({ error: 'A EAP mudou depois da prévia.', conflito: true })
    render(<LevarParaEap projetoId="p" mapaId="m" onFechar={vi.fn()} onLevado={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Levar 4 itens' }))
    expect(await screen.findByText('A EAP mudou depois da prévia.')).toBeInTheDocument()
    await waitFor(() => expect(acoes.previaEapMapaAction).toHaveBeenCalledTimes(2))
  })
})

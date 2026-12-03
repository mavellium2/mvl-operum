import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
const acoes = vi.hoisted(() => ({ salvarMapaMentalAction: vi.fn() }))
vi.mock('@/app/actions/mapaMental', () => acoes)
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import MapaMentalEditor from '@/components/mapaMental/MapaMentalEditor'
import FormNovoMapa from '@/components/mapaMental/FormNovoMapa'
import ImportarMapa from '@/components/mapaMental/ImportarMapa'
import { telasDaApresentacao } from '@/lib/mapaMental/apresentacao'
import { filtrarTriagem } from '@/lib/mapaMental/filtros'
import { arvoreNova } from '@/lib/mapaMental/arvore'
import { arvoreParaMarkdown } from '@/lib/mapaMental/edicao'

const arvore = arvoreNova('# Horta\n## [x] Plantio\n### Mudas\n### [-] Estufa\n## Venda\n### Feira\n## [-] Site\n### Loja\n')
const props = { projetoId: 'p', mapaId: 'm', arvoreInicial: arvore, versaoInicial: 'v', titulosFontes: {}, provedor: null }
const menu = (item: string) => { fireEvent.click(screen.getByRole('button', { name: 'Mais opções do mapa' })); fireEvent.click(screen.getByRole('button', { name: item })) }

beforeEach(() => vi.clearAllMocks())

describe('apresentação, lista, atalhos e cópia', () => {
  it('apresenta a visão geral e um ramo por vez, sem o que foi descartado', () => {
    expect(telasDaApresentacao(arvore).map(t => t.texto)).toEqual(['Horta', 'Plantio', 'Venda'])
    render(<MapaMentalEditor {...props} />)
    menu('Apresentar')
    const tela = screen.getByRole('dialog', { name: 'Apresentação: Horta' })
    expect(within(tela).getByRole('status')).toHaveTextContent('Visão geral · 1 de 3')
    expect(within(tela).queryByText('Mudas')).not.toBeInTheDocument()
    fireEvent.keyDown(tela, { key: 'ArrowRight' })
    expect(within(tela).getByRole('status')).toHaveTextContent('Plantio · 2 de 3')
    expect(within(tela).getByText('Mudas')).toBeInTheDocument()
    expect(within(tela).queryByText('Estufa')).not.toBeInTheDocument()
    fireEvent.click(within(tela).getByRole('button', { name: 'Encerrar a apresentação' }))
    expect(screen.queryByRole('dialog', { name: 'Apresentação: Horta' })).not.toBeInTheDocument()
  })

  it('a lista leva ao tópico; atalhos e duplicar ficam no menu', async () => {
    const onDuplicar = vi.fn()
    const { container } = render(<MapaMentalEditor {...props} onDuplicar={onDuplicar} />)
    menu('Ver em lista')
    fireEvent.click(screen.getByRole('button', { name: /Feira/ }))
    await waitFor(() => expect(container.querySelector('[data-selecionado="true"]')).toHaveTextContent('Feira'))
    menu('Atalhos do teclado')
    expect(screen.getByRole('region', { name: 'Triagem' })).toHaveTextContent('Descartar')
    fireEvent.keyDown(document, { key: 'Escape' })
    menu('Duplicar mapa')
    expect(onDuplicar).toHaveBeenCalled()
  })

  it('filtra o que entra e o que falta analisar, mantendo o caminho', () => {
    expect(arvoreParaMarkdown(filtrarTriagem(arvore, 'entram'))).toBe('# Horta\n## [x] Plantio\n### Mudas\n')
    expect(arvoreParaMarkdown(filtrarTriagem(arvore, 'pendentes'))).toBe('# Horta\n## Venda\n### Feira\n')
    expect(filtrarTriagem(arvore, 'tudo')).toBe(arvore)
    render(<MapaMentalEditor {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Análise da equipe/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Só o que entra' }))
    expect(screen.queryByText('Feira')).not.toBeInTheDocument()
    expect(screen.getByText('Mudas')).toBeInTheDocument()
  })

  it('anota o motivo de um tópico que entra', () => {
    render(<MapaMentalEditor {...props} />)
    const plantio = screen.getByText('Plantio').closest<HTMLElement>('[data-no-id]')!
    fireEvent.pointerDown(plantio, { button: 0, pointerId: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Anotar o motivo da decisão' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Motivo da decisão' }), { target: { value: 'É o produto' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar motivo' }))
    expect(plantio.title).toContain('Motivo: É o produto')
  })
})

describe('importar e idioma', () => {
  it('lê o arquivo Markdown e recusa os grandes demais', async () => {
    const onTexto = vi.fn(), onErro = vi.fn()
    render(<ImportarMapa onTexto={onTexto} onErro={onErro} />)
    const campo = screen.getByLabelText('Arquivo Markdown')
    fireEvent.change(campo, { target: { files: [new File(['# A\n## B'], 'a.md', { type: 'text/markdown' })] } })
    await waitFor(() => expect(onTexto).toHaveBeenCalledWith('# A\n## B'))
    fireEvent.change(campo, { target: { files: [new File(['x'.repeat(400_001)], 'g.md')] } })
    await waitFor(() => expect(onErro).toHaveBeenCalledWith(expect.stringMatching(/grande demais/)))
  })

  it('o idioma escolhido vai no pedido de geração', () => {
    const onGerar = vi.fn()
    render(<FormNovoMapa fontes={[]} gerando={false} onGerar={onGerar} />)
    fireEvent.change(screen.getByLabelText('O que você quer mapear?'), { target: { value: 'Horta' } })
    fireEvent.click(screen.getByRole('combobox', { name: 'Idioma do mapa' }))
    fireEvent.click(screen.getByRole('option', { name: 'Inglês' }))
    fireEvent.click(screen.getByRole('button', { name: 'Gerar mapa' }))
    expect(onGerar).toHaveBeenCalledWith(expect.objectContaining({ idioma: 'en' }))
  })
})

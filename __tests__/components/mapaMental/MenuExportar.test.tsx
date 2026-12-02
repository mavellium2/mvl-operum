import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import MenuExportar from '@/components/mapaMental/MenuExportar'
import { arvoreNova } from '@/lib/mapaMental/arvore'

describe('MenuExportar', () => {
  it('baixa o Markdown sem os descartados; ligando a opção, inclui', async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return 'blob:x' }) as never
    URL.revokeObjectURL = vi.fn()
    const nomes: string[] = []
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { nomes.push(this.download) })
    try {
      render(<MenuExportar arvore={arvoreNova('# Plano\n## [-] Fora\n## Dentro\n')} />)
      fireEvent.click(screen.getByRole('button', { name: /Exportar/ }))
      fireEvent.click(screen.getByRole('button', { name: /Texto \(Markdown\)/ }))
      await waitFor(() => expect(blobs).toHaveLength(1))
      expect(await blobs[0].text()).not.toContain('Fora')
      expect(nomes[0]).toMatch(/^Plano_.*\.md$/)
      fireEvent.click(screen.getByRole('button', { name: /Exportar/ }))
      fireEvent.click(screen.getByRole('switch', { name: 'Incluir tópicos descartados' }))
      fireEvent.click(screen.getByRole('button', { name: /Texto \(Markdown\)/ }))
      await waitFor(() => expect(blobs).toHaveLength(2))
      expect(await blobs[1].text()).toContain('## [-] Fora')
    } finally { clique.mockRestore() }
  })
})

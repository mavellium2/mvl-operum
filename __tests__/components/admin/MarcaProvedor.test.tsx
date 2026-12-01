import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import MarcaProvedor from '@/components/admin/ia/MarcaProvedor'
import { CATALOGO_PROVEDORES } from '@/lib/ia/catalogo'
import { LOGOS_PROVEDORES } from '@/lib/ia/logos'

describe('logo dos provedores', () => {
  it('todo provedor com marca própria tem logo; o compatível usa o ícone de servidor', () => {
    const semLogo = CATALOGO_PROVEDORES.filter(p => !LOGOS_PROVEDORES[p.nome]).map(p => p.nome)
    expect(semLogo).toEqual(['openai-compativel'])
  })
  it('desenha o logo em SVG (currentColor) na cor da marca', () => {
    const { container } = render(<MarcaProvedor provedor="anthropic" tamanho={34} />)
    const selo = container.querySelector('.ia-marca') as HTMLElement
    expect(selo.style.getPropertyValue('--ia-cor')).toBe('#d97757')
    expect(selo.querySelector('svg path')).toHaveAttribute('d', expect.stringMatching(/^M13\.827/))
    expect(selo).toHaveAttribute('aria-hidden', 'true')
  })
})

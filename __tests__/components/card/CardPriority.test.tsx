import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CardPriority from '@/components/card/CardPriority'

describe('CardPriority', () => {
  it('marca a prioridade escolhida (aria-pressed) e permite trocar', async () => {
    const onChange = vi.fn()
    render(<CardPriority priority="media" onChange={onChange} />)
    expect(screen.getByRole('button', { name: 'Média' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Alta' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Média' })).toHaveAttribute('data-priority', 'media')
    await userEvent.click(screen.getByRole('button', { name: 'Alta' }))
    expect(onChange).toHaveBeenCalledWith('alta')
  })
})

import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useMenuRecolhidoNaTela, useSidebarMode } from '@/hooks/useSidebarMode'

describe('menu recolhido enquanto a tela está aberta', () => {
  beforeEach(() => localStorage.clear())

  it('recolhe sem gravar preferência e volta ao sair; a escolha da pessoa prevalece', () => {
    const menu = renderHook(() => useSidebarMode())
    const tela = renderHook(() => useMenuRecolhidoNaTela())
    expect(menu.result.current.mode).toBe('compact')
    expect(localStorage.getItem('operum.sidebar.mode')).toBeNull()
    tela.unmount()
    menu.rerender()
    expect(menu.result.current.mode).toBe('expanded')
    const outra = renderHook(() => useMenuRecolhidoNaTela())
    act(() => menu.result.current.setMode('expanded'))
    expect(menu.result.current.mode).toBe('expanded')
    outra.unmount()
  })
})

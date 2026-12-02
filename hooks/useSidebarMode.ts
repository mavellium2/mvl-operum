'use client'
import { useEffect, useSyncExternalStore } from 'react'
export type SidebarMode = 'expanded' | 'compact' | 'hidden'
const key = 'operum.sidebar.mode'
const listeners = new Set<() => void>()
let memory: SidebarMode = 'expanded'
/** Recolhimento pedido por uma tela que precisa de espaço; não é gravado como preferência. */
let temporario: SidebarMode | null = null
const avisar = () => listeners.forEach(fn => fn())
const read = (): SidebarMode => temporario ?? preferido()
function preferido(): SidebarMode {
  try { const value = localStorage.getItem(key); if (value === 'expanded' || value === 'compact' || value === 'hidden') return value; if (!value && (localStorage.getItem('wbs-global-sidebar-collapsed') === '1' || localStorage.getItem('wbs-project-sidebar-collapsed') === '1')) return 'compact' } catch { /* Preferência em memória. */ }
  return memory
}
function subscribe(listener: () => void) { listeners.add(listener); window.addEventListener('storage', listener); return () => { listeners.delete(listener); window.removeEventListener('storage', listener) } }
export function useSidebarMode() {
  const mode = useSyncExternalStore(subscribe, read, () => 'expanded' as SidebarMode)
  const setMode = (next: SidebarMode) => { temporario = null; memory = next; try { localStorage.setItem(key, next) } catch { /* Armazenamento bloqueado não impede usar o menu. */ } avisar() }
  return { mode, setMode }
}

/**
 * Menu recolhido enquanto a tela está aberta (ex.: Mapa mental), voltando ao que era ao sair.
 * Se a pessoa mexer no menu, vale a escolha dela.
 */
export function useMenuRecolhidoNaTela() {
  useEffect(() => {
    if (preferido() !== 'expanded') return
    temporario = 'compact'
    avisar()
    return () => { temporario = null; avisar() }
  }, [])
}

import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
vi.mock('next/navigation', () => ({ usePathname: () => '/projetos/p1/mapa-mental', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/components/layout/SidebarLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <nav>{children}</nav> }))
vi.mock('@/components/permissoes/ProjectPermissions', () => ({ useProjectPermissions: () => ({ has: () => true }) }))
vi.mock('@/components/projetos/documentacao/DocumentSidebar', () => ({ default: () => null }))
import ProjectSidebar from '@/components/layout/ProjectSidebar'

describe('menu do projeto: Inteligência artificial', () => {
  it('aparece em Administração só para o administrador', () => {
    const { unmount } = render(<ProjectSidebar projetoId="p1" canManageMembers canManageGlobalCatalogs />)
    expect(screen.getByRole('link', { name: 'Inteligência artificial' })).toHaveAttribute('href', '/admin/inteligencia-artificial')
    unmount()
    render(<ProjectSidebar projetoId="p1" canManageMembers={false} canManageGlobalCatalogs={false} />)
    expect(screen.queryByRole('link', { name: 'Inteligência artificial' })).not.toBeInTheDocument()
  })
})

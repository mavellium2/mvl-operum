import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
vi.mock('next/navigation', () => ({ usePathname: () => '/projetos/p1/mapa-mental', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/components/layout/SidebarLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <nav>{children}</nav> }))
vi.mock('@/components/permissoes/ProjectPermissions', () => ({ useProjectPermissions: () => ({ has: (p: string) => p !== 'projeto:editar' ? true : editar }) }))
vi.mock('@/components/projetos/documentacao/DocumentSidebar', () => ({ default: () => null }))
import ProjectSidebar from '@/components/layout/ProjectSidebar'

let editar = true

describe('menu do projeto: Inteligência artificial', () => {
  it('abre a configuração do próprio projeto para quem edita o projeto (admin e gerente)', () => {
    editar = true
    render(<ProjectSidebar projetoId="p1" canManageMembers={false} canManageGlobalCatalogs={false} />)
    expect(screen.getByRole('link', { name: 'Inteligência artificial' })).toHaveAttribute('href', '/projetos/p1/inteligencia-artificial')
  })

  it('não aparece para quem não edita o projeto', () => {
    editar = false
    render(<ProjectSidebar projetoId="p1" canManageMembers={false} canManageGlobalCatalogs={false} />)
    expect(screen.queryByRole('link', { name: 'Inteligência artificial' })).not.toBeInTheDocument()
  })
})

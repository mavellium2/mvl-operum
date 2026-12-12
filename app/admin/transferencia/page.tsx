import { verifySession } from '@/lib/dal'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import prisma from '@/lib/prisma'
import { ehOperadorDaPlataforma } from '@/lib/platformOperator'
import ProjectAppearance from '@/components/aparencia/ProjectAppearance'
import AdminTransferenciaClient from '@/components/admin/AdminTransferenciaClient'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Exportar e importar projetos' }

export default async function AdminTransferenciaPage({ searchParams }: { searchParams: Promise<{ instituicao?: string }> }) {
  const { userId } = await verifySession()
  // Levar projetos entre instituições é do operador da plataforma (ADR-060).
  if (!(await ehOperadorDaPlataforma(userId))) redirect('/projetos')

  const { instituicao } = await searchParams
  const tenants = await prisma.tenant.findMany({
    where: { deletedAt: null }, select: { id: true, name: true, status: true }, orderBy: { name: 'asc' },
  })
  const origemId = tenants.find(t => t.id === instituicao)?.id ?? null
  const projetos = origemId
    ? await prisma.project.findMany({
      where: { tenantId: origemId, deletedAt: null },
      select: { id: true, name: true, status: true, _count: { select: { cards: { where: { deletedAt: null } }, members: true } } },
      orderBy: { name: 'asc' },
    })
    : []

  return <ProjectAppearance enabled>
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <AdminTransferenciaClient
        tenants={tenants.map(t => ({ id: t.id, name: t.name, ativa: t.status === 'ACTIVE' }))}
        origemId={origemId}
        projetos={projetos.map(p => ({ id: p.id, nome: p.name, status: p.status, cards: p._count.cards, membros: p._count.members }))}
      />
    </div>
  </ProjectAppearance>
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { verifySession } from '@/lib/dal'
import { canProjectPermission } from '@/services/projectAccess'
import ConfigIaClient from '@/components/admin/ia/ConfigIaClient'
import { obterConfigIa } from '@/services/iaConfigService'
import { hostsPermitidos } from '@/lib/ia/config'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Inteligência artificial' }

/** Projeto → Inteligência artificial: provedor, modelo e chave de API do projeto (ADR-118, ADR-133). Administrador e gerente. */
export default async function InteligenciaArtificialPage({ params }: { params: Promise<{ projetoId: string }> }) {
  const { projetoId } = await params
  const sessao = await verifySession()
  if (!(await canProjectPermission(sessao, projetoId, 'projeto:editar'))) notFound()
  const config = await obterConfigIa({ ...sessao, projectId: projetoId })
  return <ConfigIaClient projetoId={projetoId} inicial={config} hostsLiberados={hostsPermitidos()} />
}

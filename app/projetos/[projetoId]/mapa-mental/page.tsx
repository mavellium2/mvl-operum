import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { verifySession } from '@/lib/dal'
import { canProjectPermission, findById } from '@/services/projectAccess'
import { listarFontes, listarMapas } from '@/services/mapaMentalService'
import { resolverConfigIa } from '@/lib/ia/config'
import { rotuloProvedor } from '@/lib/ia/registro'
import MapaMentalTela from '@/components/mapaMental/MapaMentalTela'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Mapa mental' }

export default async function MapaMentalPage({ params }: { params: Promise<{ projetoId: string }> }) {
  const { projetoId } = await params
  const sessao = await verifySession()
  const projeto = await findById(projetoId)
  if (!projeto) notFound()
  const autorizacao = { tenantId: sessao.tenantId, role: sessao.role, userId: sessao.userId }
  if (!(await canProjectPermission(autorizacao, projetoId, 'documentos:ver'))) notFound()

  const [fontes, mapas, podeGerar, config] = await Promise.all([
    listarFontes(sessao, projetoId),
    listarMapas(sessao, projetoId),
    canProjectPermission(autorizacao, projetoId, 'documentos:editar'),
    resolverConfigIa(sessao.tenantId),
  ])

  return (
    <MapaMentalTela
      projetoId={projetoId}
      fontes={fontes}
      mapasIniciais={mapas}
      podeGerar={podeGerar}
      provedor={config ? `${rotuloProvedor(config.provedor)}${config.modelo ? ` · ${config.modelo}` : ''}` : null}
    />
  )
}

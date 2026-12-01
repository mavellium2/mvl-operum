import type { Metadata } from 'next'
import { verifySession } from '@/lib/dal'
import ProjectAppearance from '@/components/aparencia/ProjectAppearance'
import ConfigIaClient from '@/components/admin/ia/ConfigIaClient'
import { obterConfigIa } from '@/services/iaConfigService'
import { hostsPermitidos } from '@/lib/ia/config'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Inteligência artificial' }

/** Administração → Inteligência artificial: provedor, modelo e chave de API da instituição (ADR-118). */
export default async function InteligenciaArtificialPage() {
  const sessao = await verifySession()
  const config = await obterConfigIa(sessao)
  return (
    <ProjectAppearance enabled>
      <ConfigIaClient inicial={config} hostsLiberados={hostsPermitidos()} />
    </ProjectAppearance>
  )
}

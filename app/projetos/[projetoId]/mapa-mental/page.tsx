import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { verifySession } from '@/lib/dal'
import { canProjectPermission, findById } from '@/services/projectAccess'
import { listarFontes, listarMapas } from '@/services/mapaMentalService'
import { listarModelosIa } from '@/services/iaConfigService'
import { PERMISSOES_LEVAR_EAP } from '@/services/mapaEapService'
import MapaMentalTela from '@/components/mapaMental/MapaMentalTela'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Mapa mental' }

export default async function MapaMentalPage({ params, searchParams }: {
  params: Promise<{ projetoId: string }>
  searchParams: Promise<{ mapa?: string | string[]; topico?: string | string[] }>
}) {
  const { projetoId } = await params
  const busca = await searchParams
  const texto = (v?: string | string[]) => (typeof v === 'string' && v.length <= 200 ? v : undefined)
  const mapaInicial = texto(busca.mapa)
  const topicoInicial = texto(busca.topico)
  const sessao = await verifySession()
  const projeto = await findById(projetoId)
  if (!projeto) notFound()
  const autorizacao = { tenantId: sessao.tenantId, role: sessao.role, userId: sessao.userId }
  if (!(await canProjectPermission(autorizacao, projetoId, 'documentos:ver'))) notFound()

  const podeLevarEap = (await Promise.all(PERMISSOES_LEVAR_EAP.map(p => canProjectPermission(autorizacao, projetoId, p)))).every(Boolean)
  const [fontes, mapas, podeGerar, modelos] = await Promise.all([
    listarFontes(sessao, projetoId),
    listarMapas(sessao, projetoId),
    canProjectPermission(autorizacao, projetoId, 'documentos:editar'),
    listarModelosIa(sessao.tenantId),
  ])
  const padrao = modelos.find(m => m.padrao) ?? modelos[0]

  return (
    <MapaMentalTela
      // Outro link de notificação na mesma tela reabre no mapa e tópico pedidos.
      key={`${mapaInicial ?? ''}:${topicoInicial ?? ''}`}
      mapaInicial={mapaInicial}
      topicoInicial={topicoInicial}
      projetoId={projetoId}
      fontes={fontes}
      mapasIniciais={mapas}
      podeGerar={podeGerar}
      provedor={padrao ? `${padrao.rotulo}${padrao.modelo ? ` · ${padrao.modelo}` : ''}` : null}
      modelos={modelos}
      podeLevarEap={podeLevarEap}
    />
  )
}

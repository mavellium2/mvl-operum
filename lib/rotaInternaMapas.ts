import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z, ZodError } from 'zod'
import prisma from '@/lib/prisma'
import { isAccessDenied } from '@/services/apiAuthorization'
import type { SessaoAuthz } from '@/services/authz'
import { MapaMentalError } from '@/services/mapaMentalErro'
import { WbsConflictError, WbsNotFoundError, WbsValidationError } from '@/services/wbsService'

export const idInterno = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)

/**
 * Porta das rotas internas do mapa mental (usadas pelo MCP através do api-gateway): chave
 * interna, usuário ativo no tenant verificado pelo gateway e erros no formato dos serviços.
 * As permissões no projeto são conferidas pelos próprios serviços do mapa.
 */
export async function rotaInternaDoMapa(request: Request, acao: (sessao: SessaoAuthz) => Promise<unknown>): Promise<Response> {
  const esperada = Buffer.from(process.env.INTERNAL_API_KEY ?? '')
  const recebida = Buffer.from(request.headers.get('x-internal-api-key') ?? '')
  if (!esperada.length || recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const userId = request.headers.get('x-user-id')
  const tenantId = request.headers.get('x-tenant-id')
  if (!userId || !tenantId) return Response.json({ error: 'Requisição inválida' }, { status: 400 })
  try {
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId, status: 'active', isActive: true, deletedAt: null,
      tenant: { status: 'ACTIVE', deletedAt: null } }, select: { role: true } })
    if (!user) return Response.json({ error: 'Sem permissão' }, { status: 403 })
    return Response.json(await acao({ userId, tenantId, role: user.role }))
  } catch (error) {
    if (isAccessDenied(error)) return Response.json({ error: 'Sem permissão' }, { status: 403 })
    if (error instanceof MapaMentalError) return Response.json({ error: error.message }, { status: error.status })
    if (error instanceof WbsConflictError) return Response.json({ error: error.message }, { status: 409 })
    if (error instanceof WbsNotFoundError) return Response.json({ error: error.message }, { status: 404 })
    if (error instanceof WbsValidationError) return Response.json({ error: error.message }, { status: 400 })
    if (error instanceof ZodError) return Response.json({ error: 'Requisição inválida' }, { status: 400 })
    console.error('[mapa-mental][mcp]', error instanceof Error ? error.name : 'Error')
    return Response.json({ error: 'Mapa mental indisponível' }, { status: 503 })
  }
}

export const corpoJson = async (request: Request) => request.json().catch(() => null)

/** As telas do projeto que mostram o mapa (e a EAP) são relidas depois de uma escrita externa. */
export function revalidarTelas(projectId: string, eap = false) {
  revalidatePath(`/projetos/${projectId}/mapa-mental`)
  if (eap) {
    revalidatePath(`/projetos/${projectId}/wbs`)
    revalidatePath(`/projetos/${projectId}/sprints`)
  }
}

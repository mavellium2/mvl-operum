import { z } from 'zod'
import { corpoJson, idInterno, revalidarTelas, rotaInternaDoMapa } from '@/lib/rotaInternaMapas'
import { criarMapaDeMarkdown, LIMITE_MARKDOWN, listarMapas } from '@/services/mapaMentalService'

export const dynamic = 'force-dynamic'

const novo = z.strictObject({
  projectId: idInterno,
  markdown: z.string().min(1).max(LIMITE_MARKDOWN),
  fontes: z.array(z.string().max(100)).max(100).optional(),
  titulo: z.string().max(300).optional(),
})

export const GET = (request: Request) => rotaInternaDoMapa(request, async s => ({
  mapas: await listarMapas(s, idInterno.parse(new URL(request.url).searchParams.get('projectId'))),
}))

export const POST = (request: Request) => rotaInternaDoMapa(request, async s => {
  const { projectId, ...entrada } = novo.parse(await corpoJson(request))
  const r = await criarMapaDeMarkdown(s, projectId, entrada)
  revalidarTelas(projectId)
  return r
})

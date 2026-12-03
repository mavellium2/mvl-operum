import { z } from 'zod'
import { idInterno, rotaInternaDoMapa } from '@/lib/rotaInternaMapas'
import { lerFontes, listarFontes } from '@/services/mapaMentalService'

export const dynamic = 'force-dynamic'

const ids = z.array(z.string().min(1).max(100)).max(100)

/** Sem `ids`, lista as fontes do projeto; com `ids` (separados por vírgula), devolve o texto. */
export const GET = (request: Request) => rotaInternaDoMapa(request, async s => {
  const params = new URL(request.url).searchParams
  const projectId = idInterno.parse(params.get('projectId'))
  const pedidas = ids.parse((params.get('ids') ?? '').split(',').filter(Boolean))
  if (pedidas.length) return lerFontes(s, projectId, pedidas)
  return { fontes: (await listarFontes(s, projectId)).map(({ id, grupo, titulo, caracteres, tamanho }) => ({ id, grupo, titulo, caracteres, tamanho })) }
})

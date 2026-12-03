import { z } from 'zod'
import { corpoJson, idInterno, revalidarTelas, rotaInternaDoMapa } from '@/lib/rotaInternaMapas'
import { opcoesEapSchema } from '@/lib/mapaMental/eapOpcoes'
import { OPCOES_PADRAO } from '@/lib/mapaMental/eapPlano'
import { levarParaEap, previaEap } from '@/services/mapaEapService'

export const dynamic = 'force-dynamic'

const pedido = z.strictObject({
  projectId: idInterno,
  opcoes: opcoesEapSchema.partial().optional(),
  /** Presente = aplicar o que foi visto na prévia; ausente = só a prévia. */
  aplicar: z.strictObject({ versaoEap: z.number().int(), versaoMapa: z.string().max(40) }).optional(),
})

export const POST = (request: Request, { params }: { params: Promise<{ mapaId: string }> }) => rotaInternaDoMapa(request, async s => {
  const { projectId, opcoes, aplicar } = pedido.parse(await corpoJson(request))
  const mapaId = idInterno.parse((await params).mapaId)
  const escolhidas = { ...OPCOES_PADRAO, ...opcoes }
  if (!aplicar) {
    const { plano, fasesExistentes, versaoEap, versaoMapa } = await previaEap(s, projectId, mapaId, escolhidas)
    return { itens: plano.itens, resumo: plano.resumo, avisos: plano.avisos, bloqueio: plano.bloqueio, fasesExistentes, versaoEap, versaoMapa }
  }
  const resultado = await levarParaEap(s, projectId, mapaId, escolhidas, aplicar.versaoEap, aplicar.versaoMapa)
  revalidarTelas(projectId, true)
  return resultado
})

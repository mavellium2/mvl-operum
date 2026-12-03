import { z } from 'zod'
import { corpoJson, idInterno, revalidarTelas, rotaInternaDoMapa } from '@/lib/rotaInternaMapas'
import { anotacoesDoMapa } from '@/lib/mapaMental/anotacoes'
import { atualizarMapaDeMarkdown, LIMITE_MARKDOWN, obterMapa } from '@/services/mapaMentalService'

export const dynamic = 'force-dynamic'

type Contexto = { params: Promise<{ mapaId: string }> }

const edicao = z.strictObject({
  projectId: idInterno,
  markdown: z.string().min(1).max(LIMITE_MARKDOWN),
  versao: z.string().max(40),
  confirmarPerdas: z.boolean().optional(),
})

export const GET = (request: Request, { params }: Contexto) => rotaInternaDoMapa(request, async s => {
  const projectId = idInterno.parse(new URL(request.url).searchParams.get('projectId'))
  const m = await obterMapa(s, projectId, idInterno.parse((await params).mapaId))
  return {
    id: m.id, titulo: m.titulo, situacao: m.situacao, criadoPor: m.criadoPor, createdAt: m.createdAt, provedor: m.provedor,
    versao: m.versao, markdown: m.markdown, anotacoes: anotacoesDoMapa(m.arvore),
    fontes: m.fontes.map(({ ref, id, titulo }) => ({ ref, id, titulo })),
  }
})

export const PATCH = (request: Request, { params }: Contexto) => rotaInternaDoMapa(request, async s => {
  const { projectId, ...entrada } = edicao.parse(await corpoJson(request))
  const { versao, titulo } = await atualizarMapaDeMarkdown(s, projectId, idInterno.parse((await params).mapaId), entrada)
  revalidarTelas(projectId)
  return { versao, titulo }
})

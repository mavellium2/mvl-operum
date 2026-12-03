import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { responderComIa } from '@/lib/mapaMental/respostaIa'
import { LIMITE_MARKDOWN, prepararAcaoRamo } from '@/services/mapaMentalService'

export const dynamic = 'force-dynamic'

const corpo = z.object({
  markdown: z.string().min(1).max(LIMITE_MARKDOWN),
  alvo: z.string().regex(/^0(\.\d{1,4}){0,30}$/),
  acao: z.enum(['expandir', 'resumir', 'regenerar', 'detalhar', 'traduzir', 'pedido']),
  idioma: z.enum(['pt-BR', 'en', 'es', 'fr', 'de', 'it']).optional(),
  pedido: z.string().max(2000).optional(),
})

export type { EventoRamo } from '@/lib/mapaMental/respostaIa'

/**
 * Expande, resume ou regenera um ramo do mapa com a IA e devolve a lista Markdown em
 * streaming. Não grava: o editor aplica o resultado (com desfazer) e salva sozinho.
 */
export async function POST(request: Request, { params }: { params: Promise<{ projetoId: string; mapaId: string }> }) {
  const { projetoId, mapaId } = await params
  const sessao = await verifySession()
  const dados = corpo.safeParse(await request.json().catch(() => null))
  if (!dados.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  return responderComIa(request, sessao.tenantId, async () => {
    const { mapaInteiro: _mapaInteiro, conexaoId, ...pedidoIa } = await prepararAcaoRamo(sessao, projetoId, mapaId, dados.data)
    return { conexaoId, pedidoIa }
  })
}

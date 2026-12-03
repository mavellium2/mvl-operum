import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { LIMITE_PERGUNTA } from '@/lib/mapaMental/chat'
import { responderComIa } from '@/lib/mapaMental/respostaIa'
import { prepararPergunta, registrarTroca } from '@/services/mapaChatService'
import { LIMITE_MARKDOWN } from '@/services/mapaMentalService'

export const dynamic = 'force-dynamic'

const corpo = z.object({ markdown: z.string().min(1).max(LIMITE_MARKDOWN), pergunta: z.string().min(1).max(LIMITE_PERGUNTA) })

/** Responde uma pergunta sobre o mapa em streaming. Não altera o mapa. */
export async function POST(request: Request, { params }: { params: Promise<{ projetoId: string; mapaId: string }> }) {
  const { projetoId, mapaId } = await params
  const sessao = await verifySession()
  const dados = corpo.safeParse(await request.json().catch(() => null))
  if (!dados.success) return NextResponse.json({ error: 'Pergunta inválida.' }, { status: 400 })
  return responderComIa(request, sessao.tenantId, async () => {
    const { pergunta, conexaoId, pedidoIa } = await prepararPergunta(sessao, projetoId, mapaId, dados.data)
    return { conexaoId, pedidoIa, concluir: texto => registrarTroca(sessao, mapaId, pergunta, texto) }
  })
}

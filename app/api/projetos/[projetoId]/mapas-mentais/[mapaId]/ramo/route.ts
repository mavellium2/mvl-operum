import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { resolverCandidatosIa, type CandidatoIa } from '@/lib/ia/config'
import { gerarComReserva, rotuloCandidato } from '@/lib/ia/reserva'
import { ErroIa } from '@/lib/ia/tipos'
import { SemPermissaoError } from '@/services/authz'
import { LIMITE_MARKDOWN, MapaMentalError, prepararAcaoRamo } from '@/services/mapaMentalService'
import { registrarFalhaConexao } from '@/services/iaConfigService'

export const dynamic = 'force-dynamic'

const corpo = z.object({
  markdown: z.string().min(1).max(LIMITE_MARKDOWN),
  alvo: z.string().regex(/^0(\.\d{1,4}){0,30}$/),
  acao: z.enum(['expandir', 'resumir', 'regenerar', 'detalhar', 'traduzir', 'pedido']),
  idioma: z.enum(['pt-BR', 'en', 'es', 'fr', 'de', 'it']).optional(),
  pedido: z.string().max(2000).optional(),
})

/** Evento da ação de IA no ramo, em NDJSON: pedaços da lista Markdown e o fim. */
export type EventoRamo = { t: 'texto'; v: string } | { t: 'aviso'; v: string } | { t: 'fim' } | { t: 'erro'; v: string }

/**
 * Expande, resume ou regenera um ramo do mapa com a IA e devolve a lista Markdown em
 * streaming. Não grava: o editor aplica o resultado (com desfazer) e salva sozinho.
 */
export async function POST(request: Request, { params }: { params: Promise<{ projetoId: string; mapaId: string }> }) {
  const { projetoId, mapaId } = await params
  const sessao = await verifySession()
  const dados = corpo.safeParse(await request.json().catch(() => null))
  if (!dados.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  let candidatos: CandidatoIa[]
  let pedido: Awaited<ReturnType<typeof prepararAcaoRamo>>
  try {
    // O cliente sabe pela raiz: ali a resposta é o mapa inteiro.
    pedido = await prepararAcaoRamo(sessao, projetoId, mapaId, dados.data)
    // As ações usam primeiro a conexão da geração do mapa; depois, a ordem de uso.
    candidatos = await resolverCandidatosIa(sessao.tenantId, { conexaoId: pedido.conexaoId })
    if (!candidatos.length) return NextResponse.json({ error: 'A IA não está configurada. Peça ao administrador para conectar um provedor em Administração → Inteligência artificial.' }, { status: 503 })
  } catch (e) {
    if (e instanceof SemPermissaoError) return NextResponse.json({ error: e.message }, { status: 403 })
    if (e instanceof MapaMentalError) return NextResponse.json({ error: e.message }, { status: e.status })
    if (e instanceof ErroIa) return NextResponse.json({ error: e.message }, { status: 503 })
    throw e
  }

  const encoder = new TextEncoder()
  const abortar = new AbortController()
  request.signal.addEventListener('abort', () => abortar.abort(), { once: true })
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enviar = (e: EventoRamo) => { try { controller.enqueue(encoder.encode(JSON.stringify(e) + '\n')) } catch { /* cliente saiu */ } }
      let recebeu = false
      try {
        const { mapaInteiro: _mapaInteiro, conexaoId: _conexaoId, ...pedidoIa } = pedido
        const fluxo = gerarComReserva(candidatos, { ...pedidoIa, signal: abortar.signal }, (falhou, erro, proximo) => {
          if (falhou.conexaoId) void registrarFalhaConexao(falhou.conexaoId, erro)
          if (proximo) enviar({ t: 'aviso', v: `${rotuloCandidato(falhou)} falhou (${erro.replace(/\.$/, '')}). Usando ${rotuloCandidato(proximo)}…` })
        })
        for await (const pedaco of fluxo) {
          recebeu = true
          enviar({ t: 'texto', v: pedaco })
        }
        if (!abortar.signal.aborted) enviar(recebeu ? { t: 'fim' } : { t: 'erro', v: 'A IA não devolveu conteúdo. Tente de novo.' })
      } catch (e) {
        if (!abortar.signal.aborted) {
          if (!(e instanceof ErroIa)) console.error('[mapa-mental] ação no ramo falhou', e)
          enviar({ t: 'erro', v: e instanceof ErroIa ? e.message : 'Falha inesperada na IA.' })
        }
      } finally {
        try { controller.close() } catch { /* já fechado */ }
      }
    },
    cancel() { abortar.abort() },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } })
}

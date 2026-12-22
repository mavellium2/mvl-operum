import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { resolverCandidatosIa } from '@/lib/ia/config'
import { gerarComReserva, rotuloCandidato } from '@/lib/ia/reserva'
import { criarProvedor, rotuloProvedor } from '@/lib/ia/registro'
import { ErroIa } from '@/lib/ia/tipos'
import { SemPermissaoError } from '@/services/authz'
import { concluirGeracao, iniciarGeracao, MapaMentalError } from '@/services/mapaMentalService'
import { registrarFalhaConexao } from '@/services/iaConfigService'

export const dynamic = 'force-dynamic'

const corpo = z.object({
  fontes: z.array(z.string().min(1).max(100)).max(300).default([]),
  detalhe: z.enum(['conciso', 'medio', 'detalhado']).default('medio'),
  estrutura: z.enum(['livre', 'eap', 'visao']).default('livre'),
  /** Pedido escrito pelo usuário (entrada principal, como no Mapify). */
  instrucoes: z.string().max(4000).optional(),
  /** Conexão de IA escolhida no seletor de modelo; vazio = padrão. */
  conexaoId: z.string().max(64).optional(),
  textos: z.array(z.object({ titulo: z.string().max(120).default(''), texto: z.string().min(1).max(100_000) })).max(5).optional(),
  links: z.array(z.string().min(1).max(2000)).max(5).optional(),
  idioma: z.enum(['pt-BR', 'en', 'es', 'fr', 'de', 'it']).optional(),
})

/** Evento da geração em NDJSON (uma linha JSON por evento). */
export type EventoGeracao =
  | { t: 'inicio'; mapaId: string; provedor: string; modelo: string; truncado: boolean; fontes: { ref: string; id: string; titulo: string }[] }
  | { t: 'texto'; v: string }
  /** O provedor da vez falhou antes de responder e a geração passou para o próximo da ordem. */
  | { t: 'aviso'; v: string }
  | { t: 'fim' }
  | { t: 'erro'; v: string }

/**
 * Gera um mapa mental com a IA configurada e devolve o texto em streaming (NDJSON).
 * SDD docs/specs/mapa-mental-ia.md, seção 5.
 */
export async function POST(request: Request, { params }: { params: Promise<{ projetoId: string }> }) {
  const { projetoId } = await params
  const sessao = await verifySession()
  const dados = corpo.safeParse(await request.json().catch(() => null))
  if (!dados.success) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })

  const candidatos = await resolverCandidatosIa(projetoId, { conexaoId: dados.data.conexaoId || null })
  if (!candidatos.length) return NextResponse.json({ error: 'A IA não está configurada. Peça ao administrador ou ao gerente do projeto para conectar um provedor no menu Inteligência artificial do projeto.' }, { status: 503 })
  const config = candidatos[0].config

  let preparo: Awaited<ReturnType<typeof iniciarGeracao>>
  let provedor: ReturnType<typeof criarProvedor>
  try {
    provedor = criarProvedor(config)
    preparo = await iniciarGeracao(sessao, projetoId, { ...dados.data, conexaoId: candidatos[0].conexaoId }, provedor)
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
      const enviar = (e: EventoGeracao) => {
        try { controller.enqueue(encoder.encode(JSON.stringify(e) + '\n')) } catch { /* cliente saiu */ }
      }
      enviar({ t: 'inicio', mapaId: preparo.mapaId, provedor: rotuloProvedor(provedor.id), modelo: provedor.modelo, truncado: preparo.truncado, fontes: preparo.fontes })
      let markdown = ''
      let usado = candidatos[0]
      try {
        // Ordem de uso: se o provedor da vez falha antes de responder, tenta o próximo.
        const fluxo = gerarComReserva(candidatos, { ...preparo.pedidoIa, signal: abortar.signal }, (falhou, erro, proximo) => {
          // A conexão que falhou sai da frente da fila até ser corrigida e testada.
          if (falhou.conexaoId) void registrarFalhaConexao(falhou.conexaoId, erro)
          if (!proximo) return
          usado = proximo
          enviar({ t: 'aviso', v: `${rotuloCandidato(falhou)} falhou (${erro.replace(/\.$/, '')}). Usando ${rotuloCandidato(proximo)}…` })
        })
        for await (const pedaco of fluxo) {
          markdown += pedaco
          enviar({ t: 'texto', v: pedaco })
        }
        if (abortar.signal.aborted) {
          await concluirGeracao(preparo.mapaId, { markdown, situacao: 'CANCELADO' })
        } else if (!markdown.trim()) {
          await concluirGeracao(preparo.mapaId, { markdown, situacao: 'ERRO', erro: 'A IA não devolveu conteúdo.' })
          enviar({ t: 'erro', v: 'A IA não devolveu conteúdo. Tente de novo.' })
        } else {
          await concluirGeracao(preparo.mapaId, { markdown, situacao: 'PRONTO', usado: { provedor: usado.config.provedor, modelo: usado.config.modelo } })
          enviar({ t: 'fim' })
        }
      } catch (e) {
        const cancelado = abortar.signal.aborted
        const mensagem = e instanceof ErroIa ? e.message : 'Falha inesperada ao gerar o mapa mental.'
        if (!(e instanceof ErroIa) && !cancelado) console.error('[mapa-mental] geração falhou', e)
        await concluirGeracao(preparo.mapaId, { markdown, situacao: cancelado ? 'CANCELADO' : 'ERRO', erro: cancelado ? undefined : mensagem }).catch(() => {})
        if (!cancelado) enviar({ t: 'erro', v: mensagem })
      } finally {
        try { controller.close() } catch { /* já fechado */ }
      }
    },
    cancel() { abortar.abort() },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  })
}

import 'server-only'
import { NextResponse } from 'next/server'
import { resolverCandidatosIa, type CandidatoIa } from '@/lib/ia/config'
import { gerarComReserva, rotuloCandidato } from '@/lib/ia/reserva'
import { ErroIa, type PedidoIa } from '@/lib/ia/tipos'
import { SemPermissaoError } from '@/services/authz'
import { registrarFalhaConexao } from '@/services/iaConfigService'
import { MapaMentalError } from '@/services/mapaMentalErro'

/** Evento de uma resposta da IA sobre um mapa pronto, em NDJSON: pedaços de texto e o fim. */
export type EventoRamo = { t: 'texto'; v: string } | { t: 'aviso'; v: string } | { t: 'fim' } | { t: 'erro'; v: string }

/**
 * Prepara o pedido (permissões e fontes), escolhe a conexão de IA (primeiro a do mapa) e
 * devolve a resposta em streaming, passando para a reserva se a primeira falhar.
 */
export async function responderComIa(
  request: Request,
  projectId: string,
  preparar: () => Promise<{ conexaoId: string | null; pedidoIa: PedidoIa; concluir?: (texto: string) => Promise<void> }>,
): Promise<Response> {
  let candidatos: CandidatoIa[]
  let pedido: Awaited<ReturnType<typeof preparar>>
  try {
    pedido = await preparar()
    candidatos = await resolverCandidatosIa(projectId, { conexaoId: pedido.conexaoId })
    if (!candidatos.length) return NextResponse.json({ error: 'A IA não está configurada. Peça ao administrador ou ao gerente do projeto para conectar um provedor no menu Inteligência artificial do projeto.' }, { status: 503 })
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
      let texto = ''
      try {
        const fluxo = gerarComReserva(candidatos, { ...pedido.pedidoIa, signal: abortar.signal }, (falhou, erro, proximo) => {
          if (falhou.conexaoId) void registrarFalhaConexao(falhou.conexaoId, erro)
          if (proximo) enviar({ t: 'aviso', v: `${rotuloCandidato(falhou)} falhou (${erro.replace(/\.$/, '')}). Usando ${rotuloCandidato(proximo)}…` })
        })
        for await (const pedaco of fluxo) {
          texto += pedaco
          enviar({ t: 'texto', v: pedaco })
        }
        if (!abortar.signal.aborted) {
          if (texto) await pedido.concluir?.(texto).catch(e => console.error('[mapa-mental] falha ao guardar a resposta', e))
          enviar(texto ? { t: 'fim' } : { t: 'erro', v: 'A IA não devolveu conteúdo. Tente de novo.' })
        }
      } catch (e) {
        if (!abortar.signal.aborted) {
          if (!(e instanceof ErroIa)) console.error('[mapa-mental] resposta da IA falhou', e)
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

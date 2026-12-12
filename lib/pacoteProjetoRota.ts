import 'server-only'
import { verifyRouteSession } from '@/lib/routeAuth'
import { ehOperadorDaPlataforma } from '@/lib/platformOperator'
import { ErroPacote } from '@/lib/pacoteProjeto'

/** Só o operador da plataforma (ADR-060), conferido no banco a cada chamada. */
export async function exigirOperadorNaRota(request: Request): Promise<{ userId: string; email: string }> {
  let sessao: Awaited<ReturnType<typeof verifyRouteSession>>
  try { sessao = await verifyRouteSession(request) } catch { throw new ErroPacote('Autenticação indisponível', 503) }
  if (!sessao?.userId) throw new ErroPacote('Não autorizado', 401)
  if (!(await ehOperadorDaPlataforma(String(sessao.userId)))) throw new ErroPacote('Acesso restrito ao operador da plataforma', 403)
  return { userId: String(sessao.userId), email: String((sessao as { email?: string }).email ?? '') }
}

export function respostaDeErro(erro: unknown, contexto: string): Response {
  if (erro instanceof ErroPacote) return Response.json({ error: erro.message }, { status: erro.status })
  console.error('[pacote-projeto] %s: %s', contexto, erro instanceof Error ? erro.message : 'erro')
  return Response.json({ error: 'Não foi possível concluir a operação. Tente novamente.' }, { status: 500 })
}

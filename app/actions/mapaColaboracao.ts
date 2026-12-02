'use server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { LIMITE_COMENTARIO } from '@/lib/mapaMental/colaboracao'
import { colaboracaoDoMapa, comentarTopico, excluirComentarioDoMapa } from '@/services/mapaColaboracaoService'

const id = z.string().min(1).max(64)
const topico = z.string().min(1).max(200)
const erro = (e: unknown, padrao: string) => ({ error: e instanceof Error && !('issues' in e) ? e.message : padrao })

export async function colaboracaoDoMapaAction(projetoId: string, mapaId: string) {
  try { return { success: true as const, colaboracao: await colaboracaoDoMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId)) } }
  catch (e) { return erro(e, 'Erro ao abrir os comentários') }
}

export async function comentarTopicoAction(projetoId: string, mapaId: string, topicoId: string, texto: string, mencionados: string[]) {
  try {
    await comentarTopico(await verifySession(), id.parse(projetoId), id.parse(mapaId), topico.parse(topicoId), z.string().max(LIMITE_COMENTARIO).parse(texto), z.array(id).max(50).parse(mencionados))
    return { success: true as const }
  } catch (e) { return erro(e, 'Erro ao comentar') }
}

export async function excluirComentarioMapaAction(projetoId: string, mapaId: string, comentarioId: string) {
  try { await excluirComentarioDoMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId), id.parse(comentarioId)); return { success: true as const } }
  catch (e) { return erro(e, 'Erro ao excluir o comentário') }
}

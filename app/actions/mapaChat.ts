'use server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { conversaDoMapa, limparConversa } from '@/services/mapaChatService'

const id = z.string().min(1).max(64)
const erro = (e: unknown, padrao: string) => ({ error: e instanceof Error && !('issues' in e) ? e.message : padrao })

export async function conversaDoMapaAction(projetoId: string, mapaId: string) {
  try { return { success: true as const, mensagens: await conversaDoMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId)) } }
  catch (e) { return erro(e, 'Erro ao abrir a conversa') }
}

export async function limparConversaMapaAction(projetoId: string, mapaId: string) {
  try { await limparConversa(await verifySession(), id.parse(projetoId), id.parse(mapaId)); return { success: true as const } }
  catch (e) { return erro(e, 'Erro ao limpar a conversa') }
}

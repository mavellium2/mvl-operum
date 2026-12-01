'use server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { excluirMapa, listarFontes, listarMapas, obterMapa } from '@/services/mapaMentalService'

const id = z.string().min(1).max(64)
const erro = (e: unknown, padrao: string) => ({ error: e instanceof Error ? e.message : padrao })

export async function listarMapasMentaisAction(projetoId: string) {
  try { return { success: true as const, mapas: await listarMapas(await verifySession(), id.parse(projetoId)) } }
  catch (e) { return erro(e, 'Erro ao listar os mapas mentais') }
}

export async function obterMapaMentalAction(projetoId: string, mapaId: string) {
  try { return { success: true as const, mapa: await obterMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId)) } }
  catch (e) { return erro(e, 'Erro ao abrir o mapa mental') }
}

export async function listarFontesMapaMentalAction(projetoId: string) {
  try { return { success: true as const, fontes: await listarFontes(await verifySession(), id.parse(projetoId)) } }
  catch (e) { return erro(e, 'Erro ao listar as fontes do projeto') }
}

export async function excluirMapaMentalAction(projetoId: string, mapaId: string) {
  try { await excluirMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId)); return { success: true as const } }
  catch (e) { return erro(e, 'Erro ao excluir o mapa mental') }
}

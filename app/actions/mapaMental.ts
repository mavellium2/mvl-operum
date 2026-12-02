'use server'
import { listarVersoes, restaurarVersao, revisarVersao, salvarVersaoNomeada } from '@/services/mapaVersaoService'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { levarParaEap, previaEap } from '@/services/mapaEapService'
import { verifySession } from '@/lib/dal'
import { excluirMapa, listarFontes, listarMapas, obterMapa, salvarMapa, fontesDoMapa, importarMapa, duplicarMapa } from '@/services/mapaMentalService'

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

export async function salvarMapaMentalAction(projetoId: string, mapaId: string, arvore: unknown, versao: string) {
  try {
    const r = await salvarMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId), arvore, z.string().max(40).parse(versao))
    return { success: true as const, ...r }
  } catch (e) {
    const conflito = e instanceof Error && 'status' in e && e.status === 409
    return { ...erro(e, 'Erro ao salvar o mapa mental'), conflito }
  }
}

const opcoesEap = z.object({
  incluir: z.enum(['aprovados', 'todos']),
  nivelMaximo: z.number().int().min(0).max(30),
  excluidos: z.array(z.string().max(200)).max(5000),
  inserirDepois: z.record(z.string().max(200), z.string().max(64)),
  ordemFases: z.array(z.string().max(200)).max(1000),
})

export async function previaEapMapaAction(projetoId: string, mapaId: string, opcoes: unknown) {
  try { return { success: true as const, previa: await previaEap(await verifySession(), id.parse(projetoId), id.parse(mapaId), opcoesEap.parse(opcoes)) } }
  catch (e) { return erro(e, 'Erro ao montar a prévia da EAP') }
}

export async function levarMapaParaEapAction(projetoId: string, mapaId: string, opcoes: unknown, versaoEap: number, versaoMapa: string) {
  try {
    const r = await levarParaEap(await verifySession(), id.parse(projetoId), id.parse(mapaId), opcoesEap.parse(opcoes), z.number().int().parse(versaoEap), z.string().max(40).parse(versaoMapa))
    revalidatePath(`/projetos/${projetoId}/wbs`)
    revalidatePath(`/projetos/${projetoId}/sprints`)
    return { success: true as const, resultado: r }
  } catch (e) {
    const conflito = e instanceof Error && 'status' in e && e.status === 409
    return { ...erro(e, 'Erro ao levar o mapa para a EAP'), conflito }
  }
}

export async function importarMapaAction(projetoId: string, markdown: string) {
  try { return { success: true as const, ...(await importarMapa(await verifySession(), id.parse(projetoId), z.string().min(1).max(400_000).parse(markdown))) } }
  catch (e) { return erro(e, 'Erro ao importar o mapa') }
}

export async function duplicarMapaAction(projetoId: string, mapaId: string) {
  try { return { success: true as const, ...(await duplicarMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId))) } }
  catch (e) { return erro(e, 'Erro ao duplicar o mapa') }
}

export async function obterFontesDoMapaAction(projetoId: string, mapaId: string) {
  try { return { success: true as const, fontes: await fontesDoMapa(await verifySession(), id.parse(projetoId), id.parse(mapaId)) } }
  catch (e) { return erro(e, 'Erro ao abrir as fontes') }
}

export async function listarVersoesMapaAction(projetoId: string, mapaId: string) {
  try { return { success: true as const, ...(await listarVersoes(await verifySession(), id.parse(projetoId), id.parse(mapaId))) } }
  catch (e) { return erro(e, 'Erro ao abrir o histórico') }
}

export async function salvarVersaoMapaAction(projetoId: string, mapaId: string, titulo: string) {
  try { await salvarVersaoNomeada(await verifySession(), id.parse(projetoId), id.parse(mapaId), z.string().max(200).parse(titulo)); return { success: true as const } }
  catch (e) { return erro(e, 'Erro ao salvar a versão') }
}

export async function revisarVersaoMapaAction(projetoId: string, mapaId: string, versaoId: string, decisao: string) {
  try { await revisarVersao(await verifySession(), id.parse(projetoId), id.parse(mapaId), id.parse(versaoId), z.enum(['APPROVED', 'REJECTED']).parse(decisao)); return { success: true as const } }
  catch (e) { return erro(e, 'Erro ao revisar a versão') }
}

export async function restaurarVersaoMapaAction(projetoId: string, mapaId: string, versaoId: string, versaoMapa: string) {
  try { await restaurarVersao(await verifySession(), id.parse(projetoId), id.parse(mapaId), id.parse(versaoId), z.string().max(40).parse(versaoMapa)); return { success: true as const } }
  catch (e) { return erro(e, 'Erro ao restaurar a versão') }
}

'use server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { conectarIa, excluirConexaoIa, obterConfigIa, reordenarIa, salvarConexaoIa, testarConexaoSalvaIa, testarEntradaIa } from '@/services/iaConfigService'

const id = z.string().min(1).max(64)
const entrada = z.object({
  id: id.optional(),
  nome: z.string().max(80).optional(),
  provedor: z.string().min(1).max(60),
  modelo: z.string().max(200),
  apiKey: z.string().max(500).optional(),
  removerChave: z.boolean().optional(),
  copiarChaveDe: id.optional(),
  baseUrl: z.string().max(500).optional(),
  maxTokens: z.number().int().nullable().optional(),
  ativo: z.boolean().optional(),
})
const erro = (e: unknown, padrao: string) => ({ error: e instanceof z.ZodError ? 'Dados inválidos.' : e instanceof Error ? e.message : padrao })

export async function obterConfigIaAction() {
  try { return { success: true as const, config: await obterConfigIa(await verifySession()) } }
  catch (e) { return erro(e, 'Erro ao carregar a configuração de IA') }
}

export async function salvarConexaoIaAction(dados: unknown) {
  try { return { success: true as const, config: await salvarConexaoIa(await verifySession(), entrada.parse(dados)) } }
  catch (e) { return erro(e, 'Erro ao salvar a conexão de IA') }
}

/** Salva e testa numa ação só (colar a chave e Enter). */
export async function conectarIaAction(dados: unknown) {
  try { const r = await conectarIa(await verifySession(), entrada.parse(dados)); return { success: true as const, config: r.visao, resultado: r.resultado } }
  catch (e) { return erro(e, 'Erro ao conectar') }
}

/** Nova ordem de uso (lista completa de ids, da primeira à última). */
export async function reordenarIaAction(ids: string[]) {
  try { return { success: true as const, config: await reordenarIa(await verifySession(), z.array(id).max(100).parse(ids)) } }
  catch (e) { return erro(e, 'Erro ao reordenar as conexões') }
}

export async function excluirConexaoIaAction(conexaoId: string) {
  try { return { success: true as const, config: await excluirConexaoIa(await verifySession(), id.parse(conexaoId)) } }
  catch (e) { return erro(e, 'Erro ao excluir a conexão de IA') }
}

export async function testarEntradaIaAction(dados: unknown) {
  try { return await testarEntradaIa(await verifySession(), entrada.parse(dados)) }
  catch (e) { return { ok: false as const, mensagem: erro(e, 'Erro ao testar a conexão').error } }
}

export async function testarConexaoSalvaIaAction(conexaoId: string) {
  try { const r = await testarConexaoSalvaIa(await verifySession(), id.parse(conexaoId)); return { success: true as const, ...r } }
  catch (e) { return erro(e, 'Erro ao testar a conexão') }
}

'use server'
import { z } from 'zod'
import { verifySession } from '@/lib/dal'
import { obterConfigIa, removerConfigIa, salvarConfigIa, testarConfigIa } from '@/services/iaConfigService'

const entrada = z.object({
  provedor: z.string().min(1).max(60),
  modelo: z.string().max(200),
  apiKey: z.string().max(500).optional(),
  removerChave: z.boolean().optional(),
  baseUrl: z.string().max(500).optional(),
  maxTokens: z.number().int().nullable().optional(),
  ativo: z.boolean(),
})
const erro = (e: unknown, padrao: string) => ({ error: e instanceof z.ZodError ? 'Dados inválidos.' : e instanceof Error ? e.message : padrao })

export async function obterConfigIaAction() {
  try { return { success: true as const, config: await obterConfigIa(await verifySession()) } }
  catch (e) { return erro(e, 'Erro ao carregar a configuração de IA') }
}

export async function salvarConfigIaAction(dados: unknown) {
  try { return { success: true as const, config: await salvarConfigIa(await verifySession(), entrada.parse(dados)) } }
  catch (e) { return erro(e, 'Erro ao salvar a configuração de IA') }
}

export async function removerConfigIaAction() {
  try { return { success: true as const, config: await removerConfigIa(await verifySession()) } }
  catch (e) { return erro(e, 'Erro ao remover a configuração de IA') }
}

export async function testarConfigIaAction(dados: unknown) {
  try { return await testarConfigIa(await verifySession(), entrada.parse(dados)) }
  catch (e) { return { ok: false as const, mensagem: erro(e, 'Erro ao testar a conexão').error } }
}

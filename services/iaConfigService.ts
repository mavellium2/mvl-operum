import 'server-only'
import prisma from '@/lib/prisma'
import { cifrar, decifrar, finalDaChave } from '@/lib/ia/cifra'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import { configDoAmbiente, resolverConfigIaComOrigem, validarUrlPropria, type OrigemConfigIa } from '@/lib/ia/config'
import { criarProvedor, rotuloProvedor } from '@/lib/ia/registro'
import { ErroIa, type ConfigIa } from '@/lib/ia/tipos'
import { registrarAcao } from '@/services/auditoriaService'

/**
 * Provedor de IA da instituição (SDD mapa-mental-ia, fase 2; ADR-118). Só o administrador da
 * instituição lê e altera. A chave nunca volta para a tela: só os 4 últimos caracteres.
 */

export interface SessaoAdmin { userId: string; tenantId: string; role: string }

export class IaConfigError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
    this.name = 'IaConfigError'
  }
}

function exigirAdmin(s: SessaoAdmin) {
  if (s.role !== 'admin') throw new IaConfigError('Só o administrador da instituição configura a inteligência artificial.', 403)
}

export interface VisaoConfigIa {
  /** Configuração salva da instituição (sem a chave). */
  instituicao: { provedor: string; modelo: string; baseUrl: string | null; maxTokens: number | null; ativo: boolean; temChave: boolean; finalChave: string | null; atualizadoEm: string; atualizadoPor: string | null } | null
  /** Padrão do servidor (variáveis IA_*), sem a chave. */
  servidor: { provedor: string; rotulo: string; modelo: string } | null
  /** O que está valendo agora para a instituição. */
  emUso: { origem: OrigemConfigIa; rotulo: string; modelo: string } | null
}

export async function obterConfigIa(s: SessaoAdmin): Promise<VisaoConfigIa> {
  exigirAdmin(s)
  const r = await prisma.tenantIaConfig.findUnique({ where: { tenantId: s.tenantId } })
  const autor = r?.atualizadoPorId ? await prisma.user.findFirst({ where: { id: r.atualizadoPorId, tenantId: s.tenantId }, select: { name: true } }) : null
  const servidor = configDoAmbiente()
  const emUso = await resolverConfigIaComOrigem(s.tenantId)
  return {
    instituicao: r && {
      provedor: r.provedor, modelo: r.modelo, baseUrl: r.baseUrl, maxTokens: r.maxTokens, ativo: r.ativo,
      temChave: !!r.apiKeyCifrada, finalChave: r.apiKeyFinal, atualizadoEm: r.updatedAt.toISOString(), atualizadoPor: autor?.name ?? null,
    },
    servidor: servidor && { provedor: servidor.provedor, rotulo: rotuloProvedor(servidor.provedor), modelo: servidor.modelo },
    emUso: emUso && { origem: emUso.origem, rotulo: rotuloProvedor(emUso.config.provedor), modelo: emUso.config.modelo },
  }
}

export interface EntradaConfigIa {
  provedor: string
  modelo: string
  /** undefined ou vazio = manter a chave salva. */
  apiKey?: string
  /** true = apagar a chave salva. */
  removerChave?: boolean
  baseUrl?: string
  maxTokens?: number | null
  ativo: boolean
}

/** Valida a entrada e monta a configuração efetiva (com a chave salva, se a nova vier vazia). */
async function montar(s: SessaoAdmin, e: EntradaConfigIa): Promise<{ config: ConfigIa; chaveNova: string | null; manterChave: boolean }> {
  const catalogo = provedorDoCatalogo(e.provedor)
  if (!catalogo) throw new IaConfigError('Escolha um provedor da lista.')
  const modelo = e.modelo.trim()
  if (!modelo) throw new IaConfigError('Informe o modelo.')
  if (modelo.length > 200) throw new IaConfigError('Nome de modelo longo demais.')
  const baseUrl = e.baseUrl?.trim() || undefined
  if (catalogo.urlPersonalizada) {
    if (!baseUrl) throw new IaConfigError('Informe a URL do serviço.')
    const erro = validarUrlPropria(baseUrl)
    if (erro) throw new IaConfigError(erro)
  }
  const chaveNova = e.apiKey?.trim() || null
  if (chaveNova && chaveNova.length > 500) throw new IaConfigError('Chave de API longa demais.')
  let chave = chaveNova ?? undefined
  const manterChave = !chaveNova && !e.removerChave
  if (manterChave) {
    const salvo = await prisma.tenantIaConfig.findUnique({ where: { tenantId: s.tenantId }, select: { apiKeyCifrada: true } })
    if (salvo?.apiKeyCifrada) {
      try { chave = decifrar(salvo.apiKeyCifrada) } catch { throw new IaConfigError('A chave salva não pôde ser lida (a chave de cifra do servidor mudou). Informe a chave de novo.') }
    }
  }
  if (catalogo.exigeChave && !chave) throw new IaConfigError(`Informe a chave de API do ${catalogo.rotulo}.`)
  const max = e.maxTokens ?? undefined
  if (max !== undefined && (!Number.isInteger(max) || max < 256 || max > 64000)) throw new IaConfigError('O limite de tokens deve ficar entre 256 e 64.000.')
  return { config: { provedor: catalogo.nome, modelo, apiKey: chave, baseUrl: catalogo.urlPersonalizada ? baseUrl : undefined, maxTokens: max }, chaveNova, manterChave }
}

export async function salvarConfigIa(s: SessaoAdmin, e: EntradaConfigIa) {
  exigirAdmin(s)
  const { config, chaveNova, manterChave } = await montar(s, e)
  const chaveCampos = chaveNova
    ? { apiKeyCifrada: cifrar(chaveNova), apiKeyFinal: finalDaChave(chaveNova) }
    : manterChave ? {} : { apiKeyCifrada: null, apiKeyFinal: null }
  const dados = { provedor: config.provedor, modelo: config.modelo, baseUrl: config.baseUrl ?? null, maxTokens: config.maxTokens ?? null, ativo: e.ativo, atualizadoPorId: s.userId }
  await prisma.tenantIaConfig.upsert({
    where: { tenantId: s.tenantId },
    create: { tenantId: s.tenantId, ...dados, ...chaveCampos },
    update: { ...dados, ...chaveCampos },
  })
  // Auditoria sem a chave: só se ela mudou.
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'IA_CONFIG_SALVAR', entity: 'Tenant', entityId: s.tenantId,
    details: { provedor: config.provedor, modelo: config.modelo, baseUrl: config.baseUrl ?? null, ativo: e.ativo, chave: chaveNova ? 'alterada' : manterChave ? 'mantida' : 'removida' } })
  return obterConfigIa(s)
}

export async function removerConfigIa(s: SessaoAdmin) {
  exigirAdmin(s)
  await prisma.tenantIaConfig.deleteMany({ where: { tenantId: s.tenantId } })
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'IA_CONFIG_REMOVER', entity: 'Tenant', entityId: s.tenantId })
  return obterConfigIa(s)
}

const LIMITE_TESTE_MS = 25_000

/** Faz uma chamada mínima ao provedor com o que está no formulário (sem salvar). */
export async function testarConfigIa(s: SessaoAdmin, e: EntradaConfigIa): Promise<{ ok: true; mensagem: string; ms: number } | { ok: false; mensagem: string }> {
  exigirAdmin(s)
  let config: ConfigIa
  try { ({ config } = await montar(s, e)) } catch (err) { return { ok: false, mensagem: err instanceof Error ? err.message : 'Configuração inválida.' } }
  const controle = new AbortController()
  const limite = setTimeout(() => controle.abort(), LIMITE_TESTE_MS)
  const inicio = Date.now()
  try {
    const provedor = criarProvedor(config)
    let resposta = ''
    for await (const pedaco of provedor.gerarTexto({ sistema: 'Responda apenas com a palavra OK.', mensagens: [{ role: 'user', content: 'Teste de conexão do Operum.' }], maxTokens: 20, signal: controle.signal })) {
      resposta += pedaco
      if (resposta.length > 200) break
    }
    if (!resposta.trim()) return { ok: false, mensagem: 'O provedor respondeu, mas sem texto. Confira o modelo.' }
    return { ok: true, mensagem: `Conectado: ${rotuloProvedor(config.provedor)} · ${config.modelo} respondeu.`, ms: Date.now() - inicio }
  } catch (err) {
    if (controle.signal.aborted) return { ok: false, mensagem: `O provedor não respondeu em ${LIMITE_TESTE_MS / 1000} segundos.` }
    return { ok: false, mensagem: err instanceof ErroIa ? err.message : 'Não foi possível falar com o provedor. Confira a URL e a rede.' }
  } finally {
    clearTimeout(limite)
  }
}

import 'server-only'
import prisma from '@/lib/prisma'
import { cifrar, decifrar } from '@/lib/ia/cifra'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import { configDoAmbiente, configDoRegistro, ordemEfetiva, resolverConfigIaComOrigem, validarUrlPropria, type OrigemConfigIa } from '@/lib/ia/config'
import { criarProvedor, rotuloProvedor } from '@/lib/ia/registro'
import { ErroIa, type ConfigIa } from '@/lib/ia/tipos'
import { registrarAcao } from '@/services/auditoriaService'
import { requireProjectPermission } from '@/services/projectAccess'
import { SemPermissaoError } from '@/services/authz'

/**
 * Conexões de IA do projeto (SDD mapa-mental-ia, fase 2; ADR-118, ADR-133): várias por projeto,
 * em ordem de uso (a 1ª é a padrão; se falhar, a próxima). Administrador e gerente leem e alteram.
 * A chave nunca volta para a tela.
 */

export interface SessaoAdmin { userId: string; tenantId: string; role: string; projectId: string }

export class IaConfigError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
    this.name = 'IaConfigError'
  }
}

/** Administrador e gerente (quem edita o projeto) configuram a IA do projeto. */
async function exigirGestor(s: SessaoAdmin) {
  try { await requireProjectPermission(s, s.projectId, 'projeto:editar') }
  catch (e) {
    if (e instanceof SemPermissaoError) throw new IaConfigError('Só o administrador e o gerente do projeto configuram a inteligência artificial.', 403)
    throw e
  }
}

export interface ConexaoIaVisao {
  id: string
  nome: string
  provedor: string
  modelo: string
  baseUrl: string | null
  maxTokens: number | null
  ativo: boolean
  /** Posição na ordem de uso (0 = primeira). */
  ordem: number
  /** Só se há chave salva: nem o final dela é enviado à tela (a chave é restrita). */
  temChave: boolean
  ultimoTeste: { em: string; ok: boolean; erro: string | null } | null
  atualizadoEm: string
  atualizadoPor: string | null
}

export interface VisaoConfigIa {
  conexoes: ConexaoIaVisao[]
  /** Padrão do servidor (variáveis IA_*), sem a chave. */
  servidor: { provedor: string; rotulo: string; modelo: string } | null
  /** O que o Mapa mental usa primeiro quando ninguém escolhe outra conexão. */
  emUso: { origem: OrigemConfigIa; rotulo: string; modelo: string; nome?: string } | null
}

export async function obterConfigIa(s: SessaoAdmin): Promise<VisaoConfigIa> {
  await exigirGestor(s)
  const conexoes = await prisma.iaConexao.findMany({ where: { tenantId: s.tenantId, projectId: s.projectId }, orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }] })
  const autores = new Map((await prisma.user.findMany({
    where: { tenantId: s.tenantId, id: { in: [...new Set(conexoes.map(c => c.atualizadoPorId).filter((id): id is string => !!id))] } },
    select: { id: true, name: true },
  })).map(u => [u.id, u.name]))
  const servidor = configDoAmbiente()
  const emUso = await resolverConfigIaComOrigem(s.projectId)
  return {
    conexoes: conexoes.map(c => ({
      id: c.id, nome: c.nome, provedor: c.provedor, modelo: c.modelo, baseUrl: c.baseUrl, maxTokens: c.maxTokens, ativo: c.ativo, ordem: c.ordem,
      temChave: !!c.apiKeyCifrada,
      ultimoTeste: c.ultimoTesteEm ? { em: c.ultimoTesteEm.toISOString(), ok: !!c.ultimoTesteOk, erro: c.ultimoTesteErro } : null,
      atualizadoEm: c.updatedAt.toISOString(), atualizadoPor: c.atualizadoPorId ? autores.get(c.atualizadoPorId) ?? null : null,
    })),
    servidor: servidor && { provedor: servidor.provedor, rotulo: rotuloProvedor(servidor.provedor), modelo: servidor.modelo },
    emUso: emUso && { origem: emUso.origem, rotulo: rotuloProvedor(emUso.config.provedor), modelo: emUso.config.modelo, nome: emUso.nome },
  }
}

/** Opções de modelo para quem gera mapas (sem chaves): conexões ativas e o padrão do servidor. */
export interface OpcaoModeloIa { id: string; nome: string; rotulo: string; modelo: string; padrao: boolean }
export async function listarModelosIa(projectId: string): Promise<OpcaoModeloIa[]> {
  const conexoes = await prisma.iaConexao.findMany({ where: { projectId, ativo: true }, orderBy: [{ ordem: 'asc' }, { createdAt: 'asc' }] }).catch(() => [])
  // Na ordem efetiva: as que falharam no último teste vão para o fim e nunca são a padrão.
  const usaveis = ordemEfetiva(conexoes.filter(c => configDoRegistro(c)))
  const opcoes: OpcaoModeloIa[] = usaveis.map((c, i) => ({ id: c.id, nome: c.nome, rotulo: rotuloProvedor(c.provedor), modelo: c.modelo, padrao: i === 0 && c.ultimoTesteOk !== false }))
  const servidor = configDoAmbiente()
  if (servidor && !opcoes.length) opcoes.push({ id: '', nome: 'Padrão do servidor', rotulo: rotuloProvedor(servidor.provedor), modelo: servidor.modelo, padrao: true })
  return opcoes
}

export interface EntradaConexaoIa {
  /** Ausente = nova conexão. */
  id?: string
  nome?: string
  provedor: string
  modelo: string
  /** undefined ou vazio = manter a chave salva (se o provedor não mudou). */
  apiKey?: string
  /** true = apagar a chave salva. */
  removerChave?: boolean
  /** Nova conexão (outro modelo) usando a chave já salva de outra conexão do mesmo provedor. */
  copiarChaveDe?: string
  baseUrl?: string
  maxTokens?: number | null
  ativo?: boolean
}

async function buscar(s: SessaoAdmin, id: string) {
  const c = await prisma.iaConexao.findFirst({ where: { id, tenantId: s.tenantId, projectId: s.projectId } })
  if (!c) throw new IaConfigError('Conexão de IA não encontrada.', 404)
  return c
}

/** Valida a entrada e monta a configuração efetiva (com a chave salva, se a nova vier vazia). */
async function montar(s: SessaoAdmin, e: EntradaConexaoIa) {
  const catalogo = provedorDoCatalogo(e.provedor)
  if (!catalogo) throw new IaConfigError('Escolha um provedor da lista.')
  const modelo = e.modelo.trim()
  if (!modelo) throw new IaConfigError('Informe o modelo.')
  if (modelo.length > 200) throw new IaConfigError('Nome de modelo longo demais.')
  const nome = (e.nome?.trim() || `${catalogo.rotulo} · ${modelo}`).slice(0, 80)
  const baseUrl = e.baseUrl?.trim() || undefined
  if (catalogo.urlPersonalizada) {
    if (!baseUrl) throw new IaConfigError('Informe a URL do serviço.')
    const erro = validarUrlPropria(baseUrl)
    if (erro) throw new IaConfigError(erro)
  }
  const chaveNova = e.apiKey?.trim() || null
  if (chaveNova && chaveNova.length > 500) throw new IaConfigError('Chave de API longa demais.')
  const existente = e.id ? await buscar(s, e.id) : null
  // De onde vem a chave salva: a própria conexão ou, num modelo novo, outra do mesmo provedor.
  const fonteChave = existente ?? (e.copiarChaveDe ? await buscar(s, e.copiarChaveDe) : null)
  // A chave salva só vale para o mesmo provedor.
  const manterChave = !chaveNova && !e.removerChave && !!fonteChave?.apiKeyCifrada && fonteChave.provedor === catalogo.nome
  let chave = chaveNova ?? undefined
  if (manterChave) {
    try { chave = decifrar(fonteChave!.apiKeyCifrada!) } catch { throw new IaConfigError('A chave salva não pôde ser lida (a chave de cifra do servidor mudou). Informe a chave de novo.') }
  }
  if (catalogo.exigeChave && !chave) throw new IaConfigError(`Informe a chave de API do ${catalogo.rotulo}.`)
  const max = e.maxTokens ?? undefined
  if (max !== undefined && (!Number.isInteger(max) || max < 256 || max > 64000)) throw new IaConfigError('O limite de tokens deve ficar entre 256 e 64.000.')
  const config: ConfigIa = { provedor: catalogo.nome, modelo, apiKey: chave, baseUrl: catalogo.urlPersonalizada ? baseUrl : undefined, maxTokens: max }
  return { config, nome, chaveNova, manterChave, existente, fonteChave }
}

export async function salvarConexaoIa(s: SessaoAdmin, e: EntradaConexaoIa) {
  await exigirGestor(s)
  const { config, nome, chaveNova, manterChave, existente, fonteChave } = await montar(s, e)
  const chaveCampos = chaveNova
    ? { apiKeyCifrada: cifrar(chaveNova) }
    : manterChave
      ? (existente ? {} : { apiKeyCifrada: fonteChave!.apiKeyCifrada })
      : { apiKeyCifrada: null }
  const ativo = e.ativo ?? true
  const dados = { nome, provedor: config.provedor, modelo: config.modelo, baseUrl: config.baseUrl ?? null, maxTokens: config.maxTokens ?? null, ativo, atualizadoPorId: s.userId }
  // Mudou o que a conexão faz: o último teste não vale mais.
  const mudou = !existente || chaveNova || !manterChave || existente.provedor !== config.provedor || existente.modelo !== config.modelo || existente.baseUrl !== (config.baseUrl ?? null)
  const semTeste = mudou ? { ultimoTesteEm: null, ultimoTesteOk: null, ultimoTesteErro: null } : {}
  let id = existente?.id
  if (existente) {
    await prisma.iaConexao.update({ where: { id: existente.id }, data: { ...dados, ...chaveCampos, ...semTeste } })
  } else {
    // Conexão nova entra no fim da ordem de uso.
    const ultima = await prisma.iaConexao.aggregate({ where: { projectId: s.projectId }, _max: { ordem: true } })
    id = (await prisma.iaConexao.create({ data: { tenantId: s.tenantId, projectId: s.projectId, ...dados, ...chaveCampos, ordem: (ultima._max.ordem ?? -1) + 1 }, select: { id: true } })).id
  }
  // Auditoria sem a chave: só se ela mudou.
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: existente ? 'IA_CONEXAO_EDITAR' : 'IA_CONEXAO_CRIAR', entity: 'IaConexao', entityId: id,
    details: { projectId: s.projectId, nome, provedor: config.provedor, modelo: config.modelo, baseUrl: config.baseUrl ?? null, ativo, chave: chaveNova ? 'alterada' : manterChave ? 'mantida' : 'sem chave' } })
  return obterConfigIa(s)
}

/**
 * Conectar numa ação só (colar a chave e Enter): salva e já testa, guardando o resultado no
 * cartão. A conexão fica salva mesmo se o teste falhar, para corrigir sem redigitar.
 */
export async function conectarIa(s: SessaoAdmin, e: EntradaConexaoIa) {
  await exigirGestor(s)
  const antes = new Set((await prisma.iaConexao.findMany({ where: { tenantId: s.tenantId, projectId: s.projectId }, select: { id: true } })).map(c => c.id))
  const visao = await salvarConexaoIa(s, e)
  const id = e.id ?? visao.conexoes.find(c => !antes.has(c.id))?.id
  if (!id) return { visao, resultado: null }
  return testarConexaoSalvaIa(s, id)
}

/** Nova ordem de uso: a lista completa de ids, da primeira à última. */
export async function reordenarIa(s: SessaoAdmin, ids: string[]) {
  await exigirGestor(s)
  const atuais = await prisma.iaConexao.findMany({ where: { tenantId: s.tenantId, projectId: s.projectId }, select: { id: true } })
  const conhecidos = new Set(atuais.map(c => c.id))
  if (ids.length !== conhecidos.size || new Set(ids).size !== ids.length || ids.some(id => !conhecidos.has(id))) {
    throw new IaConfigError('A lista mudou enquanto você ordenava. Recarregue a página.', 409)
  }
  await prisma.$transaction(ids.map((id, ordem) => prisma.iaConexao.update({ where: { id }, data: { ordem } })))
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'IA_CONEXAO_ORDEM', entity: 'IaConexao', details: { projectId: s.projectId, ordem: ids } })
  return obterConfigIa(s)
}

export async function excluirConexaoIa(s: SessaoAdmin, id: string) {
  await exigirGestor(s)
  const c = await buscar(s, id)
  await prisma.iaConexao.delete({ where: { id } })
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'IA_CONEXAO_EXCLUIR', entity: 'IaConexao', entityId: id, details: { projectId: s.projectId, nome: c.nome, provedor: c.provedor } })
  return obterConfigIa(s)
}

const LIMITE_TESTE_MS = 25_000

type ResultadoTeste = { ok: true; mensagem: string; ms: number } | { ok: false; mensagem: string }

async function chamar(config: ConfigIa): Promise<ResultadoTeste> {
  const controle = new AbortController()
  const limite = setTimeout(() => controle.abort(), LIMITE_TESTE_MS)
  const inicio = Date.now()
  try {
    const provedor = criarProvedor(config)
    let resposta = ''
    // Limite folgado: modelos com raciocínio (Gemini 2.5, o-series) gastam tokens "pensando" antes de
    // escrever, e um limite pequeno deixava a resposta vazia mesmo com a chave e o modelo certos.
    for await (const pedaco of provedor.gerarTexto({ sistema: 'Responda apenas com a palavra OK.', mensagens: [{ role: 'user', content: 'Teste de conexão do Operum.' }], maxTokens: 1024, signal: controle.signal })) {
      resposta += pedaco
      if (resposta.length > 200) break
    }
    // Sem erro do provedor, a chave e o modelo foram aceitos. Texto vazio no teste não é falha: pode ser
    // o raciocínio do modelo consumindo o limite ou um filtro de conteúdo na frase de teste.
    const vazia = !resposta.trim()
    return { ok: true, mensagem: `Conectado: ${rotuloProvedor(config.provedor)} · ${config.modelo} ${vazia ? 'aceitou a chave e o modelo (o teste voltou sem texto, o que é comum em modelos com raciocínio).' : 'respondeu.'}`, ms: Date.now() - inicio }
  } catch (err) {
    if (controle.signal.aborted) return { ok: false, mensagem: `O provedor não respondeu em ${LIMITE_TESTE_MS / 1000} segundos.` }
    return { ok: false, mensagem: err instanceof ErroIa ? err.message : 'Não foi possível falar com o provedor. Confira a URL e a rede.' }
  } finally {
    clearTimeout(limite)
  }
}

/** Testa o formulário (antes de salvar), sem gravar nada. */
export async function testarEntradaIa(s: SessaoAdmin, e: EntradaConexaoIa): Promise<ResultadoTeste> {
  await exigirGestor(s)
  try { return await chamar((await montar(s, e)).config) } catch (err) { return { ok: false, mensagem: err instanceof Error ? err.message : 'Configuração inválida.' } }
}

/** Testa uma conexão salva e guarda o resultado no cartão. */
export async function testarConexaoSalvaIa(s: SessaoAdmin, id: string) {
  await exigirGestor(s)
  const c = await buscar(s, id)
  const config = configDoRegistro({ ...c, ativo: true })
  const r: ResultadoTeste = config ? await chamar(config) : { ok: false, mensagem: 'A conexão está incompleta ou a URL não está liberada neste servidor. Edite e salve de novo.' }
  await prisma.iaConexao.update({ where: { id }, data: { ultimoTesteEm: new Date(), ultimoTesteOk: r.ok, ultimoTesteErro: r.ok ? null : r.mensagem.slice(0, 500) } })
  return { resultado: r, visao: await obterConfigIa(s) }
}

/**
 * Uma geração real falhou nesta conexão (ex.: chave recusada, limite de uso): marca como falha,
 * para sair da frente da fila sem esperar alguém testar. Corrigir e testar (ou editar) a libera.
 * Uso interno das rotas; não exige administrador.
 */
export async function registrarFalhaConexao(conexaoId: string, mensagem: string) {
  try {
    await prisma.iaConexao.updateMany({ where: { id: conexaoId }, data: { ultimoTesteEm: new Date(), ultimoTesteOk: false, ultimoTesteErro: mensagem.slice(0, 500) } })
  } catch { /* não impede a geração de seguir para o próximo provedor */ }
}

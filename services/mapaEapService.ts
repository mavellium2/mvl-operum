import 'server-only'
import prisma from '@/lib/prisma'
import { exigirPermissao, type SessaoAuthz } from '@/services/authz'
import { registrarAcao } from '@/services/auditoriaService'
import { acrescentarNosNaEap, getTree, resetTree, WbsConflictError } from '@/services/wbsService'
import { sincronizarEapSprintSePermitido } from '@/services/eapSprintSyncService'
import { MapaMentalError, obterMapa } from '@/services/mapaMentalService'
import { montarPlanoEap, OPCOES_PADRAO, type ItemPlano, type NoEap, type OpcoesEap, type PlanoEap } from '@/lib/mapaMental/eapPlano'
import { arvoreDoRegistro } from '@/lib/mapaMental/arvore'
import { registrarVersao } from '@/services/mapaVersaoService'
import { arvoreParaMarkdown } from '@/lib/mapaMental/edicao'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import type { Permissao } from '@/lib/permissoes'

/**
 * Levar o mapa mental para a EAP (SDD mapa-mental-eap, E1). A IA não participa: o usuário vê a
 * prévia e confirma. Cria itens na EAP (e, pela sincronização, sprints e cards).
 */

/** As mesmas permissões de editar a EAP, mais criar cards (a importação cria cards). */
export const PERMISSOES_LEVAR_EAP: Permissao[] = ['projeto:ver', 'documentos:ver', 'documentos:editar', 'projeto:editar', 'planilha:orcado', 'planilha:realizado-todos', 'quadro:cards']

async function exigir(s: SessaoAuthz, projectId: string) {
  for (const p of PERMISSOES_LEVAR_EAP) await exigirPermissao(s, projectId, p)
}

const nosDaArvore = (arvore: Awaited<ReturnType<typeof getTree>>): NoEap[] =>
  Object.values(arvore.nodes).map(n => ({ id: n.id, parentId: n.parentId, order: n.order, title: n.title, code: n.code }))

async function eapDoProjeto(s: SessaoAuthz, projectId: string) {
  let arvore = await getTree(projectId, s.tenantId)
  if (!arvore.rootId) {
    const projeto = await prisma.project.findFirst({ where: { id: projectId, tenantId: s.tenantId, deletedAt: null }, select: { name: true } })
    if (!projeto) throw new MapaMentalError('Projeto não encontrado.', 404)
    await resetTree({ projectId, tenantId: s.tenantId, rootTitle: projeto.name }, s.userId)
    arvore = await getTree(projectId, s.tenantId)
  }
  return arvore
}

export interface PreviaEap {
  plano: Pick<PlanoEap, 'itens' | 'resumo' | 'avisos' | 'bloqueio'>
  /** Fases que já existem, para o seletor "Inserir depois de". */
  fasesExistentes: { id: string; codigo: string; titulo: string }[]
  versaoEap: number
  versaoMapa: string
}

export async function previaEap(s: SessaoAuthz, projectId: string, mapaId: string, opcoes: OpcoesEap = OPCOES_PADRAO): Promise<PreviaEap> {
  await exigir(s, projectId)
  const mapa = await obterMapa(s, projectId, mapaId)
  if (mapa.situacao === 'GERANDO') throw new MapaMentalError('O mapa ainda está sendo gerado.', 409)
  const eap = await eapDoProjeto(s, projectId)
  const nos = nosDaArvore(eap)
  const { itens, resumo, avisos, bloqueio } = montarPlanoEap(mapa.arvore, nos, opcoes)
  const fasesExistentes = nos.filter(n => n.parentId === eap.rootId).sort((a, b) => a.order - b.order).map(n => ({ id: n.id, codigo: n.code, titulo: n.title }))
  return { plano: { itens, resumo, avisos, bloqueio }, fasesExistentes, versaoEap: eap.serverVersion, versaoMapa: mapa.versao }
}

/** Grava no mapa o vínculo dos tópicos levados (e dos mesclados com itens existentes). */
function marcar(arvore: NoMapa, vinculos: Map<string, string>, em: string): NoMapa {
  const noId = vinculos.get(arvore.id)
  return { ...arvore, ...(noId ? { eap: { noId, em } } : {}), filhos: arvore.filhos.map(f => marcar(f, vinculos, em)) }
}

function existentes(itens: ItemPlano[], saida = new Map<string, string>()): Map<string, string> {
  for (const i of itens) {
    if (i.eapId) saida.set(i.mapaId, i.eapId)
    existentes(i.filhos, saida)
  }
  return saida
}

export interface ResultadoEap { fases: number; cards: number; itens: number; criacoes: number; sincronizado: boolean }

export async function levarParaEap(s: SessaoAuthz, projectId: string, mapaId: string, opcoes: OpcoesEap, versaoEap: number, versaoMapa: string): Promise<ResultadoEap> {
  await exigir(s, projectId)
  const mapa = await obterMapa(s, projectId, mapaId)
  if (mapa.versao !== versaoMapa) throw new MapaMentalError('O mapa mudou depois da prévia. Confira a prévia atualizada.', 409)

  let plano: PlanoEap | null = null
  let criados: Record<string, string>
  try {
    criados = await acrescentarNosNaEap({ projectId, tenantId: s.tenantId, versaoEsperada: versaoEap }, nos => {
      // O plano é recalculado aqui, sobre a EAP travada: nada vindo do cliente é aplicado direto.
      plano = montarPlanoEap(mapa.arvore, nos, opcoes)
      if (plano.bloqueio) throw new MapaMentalError(plano.bloqueio)
      if (!plano.resumo.criacoes) throw new MapaMentalError('Não há nada novo para levar para a EAP.')
      return { insercoes: plano.insercoes, novos: plano.novos }
    })
  } catch (e) {
    if (e instanceof WbsConflictError) throw new MapaMentalError('A EAP mudou depois da prévia. Confira a prévia atualizada.', 409)
    throw e
  }
  const feito = plano as unknown as PlanoEap

  const vinculos = existentes(feito.itens)
  for (const [mapaNoId, eapNoId] of Object.entries(criados)) {
    vinculos.set(mapaNoId, eapNoId)
    // Os tópicos que viraram checklist também ficam ligados ao item, para não voltarem como novos.
    for (const dobrado of feito.novos[mapaNoId]?.dobrados ?? []) vinculos.set(dobrado, eapNoId)
  }
  // Relê o mapa: se alguém editou nesse meio tempo, o vínculo entra sobre a versão atual.
  const atual = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { markdown: true, arvore: true, titulo: true } })
  if (atual) {
    const arvore = marcar(arvoreDoRegistro(atual.markdown, atual.arvore, atual.titulo), vinculos, new Date().toISOString())
    await prisma.mapaMental.update({ where: { id: mapaId }, data: { arvore: arvore as unknown as object, markdown: arvoreParaMarkdown(arvore) } })
    await registrarVersao({ tenantId: s.tenantId, mapaId, arvore, autorId: s.userId, origem: 'eap' }).catch(e => console.error('[mapa-mental] falha ao registrar versão', e))
  }

  const { fases, cards, itens, criacoes } = feito.resumo
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'MAPA_MENTAL_PARA_EAP', entity: 'MapaMental', entityId: mapaId, details: { projectId, fases, cards, itens, criacoes } })
  // Cria sprints e cards a partir dos novos nós (mesma sincronização de quem abre a EAP).
  const sincronizado = !!(await sincronizarEapSprintSePermitido(s, projectId))
  return { fases, cards, itens, criacoes, sincronizado }
}

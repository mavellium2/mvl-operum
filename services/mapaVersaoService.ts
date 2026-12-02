import 'server-only'
import prisma from '@/lib/prisma'
import { can, exigirPermissao, type SessaoAuthz } from '@/services/authz'
import { registrarAcao } from '@/services/auditoriaService'
import { arvoreDoRegistro } from '@/lib/mapaMental/arvore'
import { arvoreParaMarkdown } from '@/lib/mapaMental/edicao'
import { compararArvores, resumirDiferencas, semDiferencas, type Diferencas } from '@/lib/mapaMental/diferencas'
import type { NoMapa } from '@/lib/mapaMental/markdown'

/**
 * Histórico do mapa mental (SDD mapa-mental-eap, E6), no padrão dos documentos do Operum: as
 * modificações viram versões (agrupadas por autor numa janela curta), a equipe salva versões com
 * nome (com aprovação) e restaura qualquer uma sem apagar as outras.
 */

export class MapaVersaoError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
    this.name = 'MapaVersaoError'
  }
}

export type OrigemVersao = 'original' | 'geracao' | 'edicao' | 'manual' | 'eap' | 'restauracao'
export const TITULOS: Record<OrigemVersao, string> = {
  original: 'Versão original', geracao: 'Gerado pela IA', edicao: 'Modificações no mapa', manual: 'Versão salva',
  eap: 'Levado para a EAP', restauracao: 'Versão restaurada',
}
/** Edições seguidas do mesmo autor dentro desta janela entram na mesma versão. */
export const JANELA_EDICAO_MS = 10 * 60 * 1000
export const MAXIMO_VERSOES = 100

interface Registro { tenantId: string; mapaId: string; arvore: NoMapa; autorId: string | null; origem: OrigemVersao; titulo?: string; status?: 'PENDING' | 'APPROVED' }

export async function registrarVersao(r: Registro, agora = new Date()): Promise<void> {
  const ultima = await prisma.mapaMentalVersao.findFirst({ where: { mapaId: r.mapaId }, orderBy: { numero: 'desc' } })
  if (ultima && r.origem === 'edicao' && ultima.origem === 'edicao' && !ultima.status && ultima.autorId === r.autorId && agora.getTime() - ultima.updatedAt.getTime() < JANELA_EDICAO_MS) {
    await prisma.mapaMentalVersao.update({ where: { id: ultima.id }, data: { arvore: r.arvore as unknown as object } })
    return
  }
  await prisma.mapaMentalVersao.create({
    data: {
      tenantId: r.tenantId, mapaId: r.mapaId, numero: (ultima?.numero ?? 0) + 1, titulo: (r.titulo?.trim() || TITULOS[r.origem]).slice(0, 200),
      origem: r.origem, arvore: r.arvore as unknown as object, autorId: r.autorId, status: r.status ?? null,
      ...(r.status === 'APPROVED' ? { aprovadoPorId: r.autorId, aprovadoEm: agora } : {}),
    },
  })
  // Poda só as modificações automáticas mais antigas; versões salvas e aprovadas ficam.
  const excesso = (await prisma.mapaMentalVersao.count({ where: { mapaId: r.mapaId } })) - MAXIMO_VERSOES
  if (excesso > 0) {
    const velhas = await prisma.mapaMentalVersao.findMany({ where: { mapaId: r.mapaId, origem: 'edicao', status: null }, orderBy: { numero: 'asc' }, take: excesso, select: { id: true } })
    if (velhas.length) await prisma.mapaMentalVersao.deleteMany({ where: { id: { in: velhas.map(v => v.id) } } })
  }
}

/** Antes da primeira modificação de um mapa sem histórico, guarda como ele estava. */
export async function garantirOriginal(tenantId: string, projectId: string, mapaId: string): Promise<void> {
  if (await prisma.mapaMentalVersao.count({ where: { mapaId } })) return
  const m = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId, deletedAt: null }, select: { markdown: true, arvore: true, titulo: true, criadoPorId: true } })
  if (m) await registrarVersao({ tenantId, mapaId, arvore: arvoreDoRegistro(m.markdown, m.arvore, m.titulo), autorId: m.criadoPorId, origem: 'original' })
}

async function exigir(s: SessaoAuthz, projectId: string, mapaId: string, permissao: 'documentos:ver' | 'documentos:editar' | 'documentos:aprovar') {
  await exigirPermissao(s, projectId, 'projeto:ver')
  await exigirPermissao(s, projectId, 'documentos:ver')
  await exigirPermissao(s, projectId, permissao)
  const mapa = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { id: true, markdown: true, arvore: true, titulo: true, updatedAt: true, situacao: true } })
  if (!mapa) throw new MapaVersaoError('Mapa mental não encontrado.', 404)
  return mapa
}

export interface VersaoMapa {
  id: string
  numero: number
  titulo: string
  origem: OrigemVersao
  autor: string | null
  criadaEm: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | null
  aprovadoPor: string | null
  resumo: string
  diferencas: Diferencas | null
  arvore: NoMapa
}

export async function listarVersoes(s: SessaoAuthz, projectId: string, mapaId: string): Promise<{ versoes: VersaoMapa[]; podeEditar: boolean; podeAprovar: boolean }> {
  await exigir(s, projectId, mapaId, 'documentos:ver')
  const linhas = await prisma.mapaMentalVersao.findMany({ where: { mapaId, tenantId: s.tenantId }, orderBy: { numero: 'desc' }, take: MAXIMO_VERSOES + 1 })
  const ids = [...new Set(linhas.flatMap(l => [l.autorId, l.aprovadoPorId]).filter((i): i is string => !!i))]
  const nomes = new Map((await prisma.user.findMany({ where: { id: { in: ids }, tenantId: s.tenantId }, select: { id: true, name: true } })).map(u => [u.id, u.name]))
  const arvores = linhas.map(l => arvoreDoRegistro('', l.arvore, l.titulo))
  const versoes = linhas.map((l, i): VersaoMapa => {
    const diferencas = arvores[i + 1] ? compararArvores(arvores[i + 1], arvores[i]) : null
    return {
      id: l.id, numero: l.numero, titulo: l.titulo, origem: l.origem as OrigemVersao, autor: l.autorId ? nomes.get(l.autorId) ?? null : null,
      criadaEm: l.updatedAt.toISOString(), status: l.status, aprovadoPor: l.aprovadoPorId ? nomes.get(l.aprovadoPorId) ?? null : null,
      resumo: diferencas ? resumirDiferencas(diferencas) : 'primeira versão', diferencas, arvore: arvores[i],
    }
  })
  const [podeEditar, podeAprovar] = await Promise.all([can(s, projectId, 'documentos:editar'), can(s, projectId, 'documentos:aprovar')])
  return { versoes, podeEditar, podeAprovar }
}

/** "Salvar versão": quem aprova documentos já salva aprovada; os demais salvam pendente. */
export async function salvarVersaoNomeada(s: SessaoAuthz, projectId: string, mapaId: string, titulo: string) {
  const mapa = await exigir(s, projectId, mapaId, 'documentos:editar')
  const nome = titulo.trim()
  if (!nome) throw new MapaVersaoError('Dê um nome à versão.')
  const aprova = await can(s, projectId, 'documentos:aprovar')
  await registrarVersao({ tenantId: s.tenantId, mapaId, arvore: arvoreDoRegistro(mapa.markdown, mapa.arvore, mapa.titulo), autorId: s.userId, origem: 'manual', titulo: nome, status: aprova ? 'APPROVED' : 'PENDING' })
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'MAPA_MENTAL_VERSAO', entity: 'MapaMental', entityId: mapaId, details: { titulo: nome, aprovada: aprova } })
}

export async function revisarVersao(s: SessaoAuthz, projectId: string, mapaId: string, versaoId: string, decisao: 'APPROVED' | 'REJECTED') {
  await exigir(s, projectId, mapaId, 'documentos:aprovar')
  const { count } = await prisma.mapaMentalVersao.updateMany({ where: { id: versaoId, mapaId, tenantId: s.tenantId, status: 'PENDING' }, data: { status: decisao, aprovadoPorId: s.userId, aprovadoEm: new Date() } })
  if (!count) throw new MapaVersaoError('Esta versão não está mais pendente.', 409)
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: decisao === 'APPROVED' ? 'MAPA_MENTAL_VERSAO_APROVAR' : 'MAPA_MENTAL_VERSAO_REJEITAR', entity: 'MapaMental', entityId: mapaId, details: { versaoId } })
}

/** Os vínculos com a EAP são fatos: restaurar um desenho antigo não os apaga. */
function manterVinculos(restaurada: NoMapa, atual: NoMapa): NoMapa {
  const vinculos = new Map<string, NoMapa['eap']>()
  const pilha = [atual]
  while (pilha.length) { const n = pilha.pop()!; if (n.eap) vinculos.set(n.id, n.eap); pilha.push(...n.filhos) }
  const aplicar = (n: NoMapa): NoMapa => ({ ...n, ...(vinculos.has(n.id) ? { eap: vinculos.get(n.id) } : {}), filhos: n.filhos.map(aplicar) })
  return aplicar(restaurada)
}

export async function restaurarVersao(s: SessaoAuthz, projectId: string, mapaId: string, versaoId: string, versaoMapa: string) {
  const mapa = await exigir(s, projectId, mapaId, 'documentos:editar')
  if (mapa.situacao === 'GERANDO') throw new MapaVersaoError('O mapa ainda está sendo gerado.', 409)
  if (mapa.updatedAt.toISOString() !== versaoMapa) throw new MapaVersaoError('O mapa mudou depois que você abriu o histórico. Reabra para ver a versão atual.', 409)
  const versao = await prisma.mapaMentalVersao.findFirst({ where: { id: versaoId, mapaId, tenantId: s.tenantId } })
  if (!versao) throw new MapaVersaoError('Versão não encontrada.', 404)
  const atual = arvoreDoRegistro(mapa.markdown, mapa.arvore, mapa.titulo)
  const ultima = await prisma.mapaMentalVersao.findFirst({ where: { mapaId }, orderBy: { numero: 'desc' } })
  // O estado atual fica no histórico antes de voltar atrás.
  if (!ultima || !semDiferencas(compararArvores(arvoreDoRegistro('', ultima.arvore, ultima.titulo), atual))) {
    await registrarVersao({ tenantId: s.tenantId, mapaId, arvore: atual, autorId: s.userId, origem: 'edicao', titulo: 'Antes de restaurar' })
  }
  const restaurada = manterVinculos(arvoreDoRegistro('', versao.arvore, versao.titulo), atual)
  const { count } = await prisma.mapaMental.updateMany({
    where: { id: mapaId, projectId, tenantId: s.tenantId, updatedAt: mapa.updatedAt },
    data: { arvore: restaurada as unknown as object, markdown: arvoreParaMarkdown(restaurada), titulo: restaurada.texto.slice(0, 300) },
  })
  if (!count) throw new MapaVersaoError('O mapa mudou enquanto a versão era restaurada. Tente de novo.', 409)
  await registrarVersao({ tenantId: s.tenantId, mapaId, arvore: restaurada, autorId: s.userId, origem: 'restauracao', titulo: `Restaurada a versão ${versao.numero}` })
  await registrarAcao({ tenantId: s.tenantId, userId: s.userId, action: 'MAPA_MENTAL_VERSAO_RESTAURAR', entity: 'MapaMental', entityId: mapaId, details: { versao: versao.numero } })
}

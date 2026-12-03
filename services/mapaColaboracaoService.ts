import 'server-only'
import prisma from '@/lib/prisma'
import { can, exigirPermissao, permissoesNoProjeto, type SessaoAuthz } from '@/services/authz'
import { arvoreDoRegistro } from '@/lib/mapaMental/arvore'
import { buscar } from '@/lib/mapaMental/edicao'
import { enderecoDoTopico, LIMITE_COMENTARIO, novasAtribuicoes, type Colaboracao, type PessoaDoMapa } from '@/lib/mapaMental/colaboracao'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import { MapaMentalError } from '@/services/mapaMentalErro'

/**
 * Notas, responsáveis e comentários por tópico (SDD mapa-mental-eap, E7).
 * Comentar exige só ler o mapa; atribuir responsável é edição do mapa.
 */

async function exigirLeitura(s: SessaoAuthz, projectId: string) {
  await exigirPermissao(s, projectId, 'projeto:ver')
  await exigirPermissao(s, projectId, 'documentos:ver')
}

async function mapaDoProjeto(s: SessaoAuthz, projectId: string, mapaId: string) {
  const mapa = await prisma.mapaMental.findFirst({
    where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null },
    select: { id: true, titulo: true, markdown: true, arvore: true },
  })
  if (!mapa) throw new MapaMentalError('Mapa mental não encontrado.', 404)
  return mapa
}

/** Membros ativos do projeto que conseguem abrir o mapa. */
export async function pessoasDoMapa(s: SessaoAuthz, projectId: string): Promise<PessoaDoMapa[]> {
  const membros = await prisma.userProject.findMany({
    where: { projectId, active: true, project: { tenantId: s.tenantId, deletedAt: null }, user: { tenantId: s.tenantId, isActive: true, deletedAt: null } },
    select: { user: { select: { id: true, name: true, role: true } } },
  })
  const com = await Promise.all(membros.map(async ({ user }) => {
    const p = await permissoesNoProjeto(user.id, s.tenantId, user.role, projectId)
    return p.has('projeto:ver') && p.has('documentos:ver') ? { id: user.id, nome: user.name } : null
  }))
  return com.filter((p): p is PessoaDoMapa => !!p).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export async function colaboracaoDoMapa(s: SessaoAuthz, projectId: string, mapaId: string): Promise<Colaboracao> {
  await exigirLeitura(s, projectId)
  await mapaDoProjeto(s, projectId, mapaId)
  const [pessoas, comentarios, modera] = await Promise.all([
    pessoasDoMapa(s, projectId),
    prisma.mapaMentalComentario.findMany({
      where: { mapaId, tenantId: s.tenantId, deletedAt: null }, orderBy: { createdAt: 'asc' }, take: 2000,
      select: { id: true, topicoId: true, autorId: true, texto: true, createdAt: true, autor: { select: { name: true } } },
    }),
    can(s, projectId, 'documentos:editar'),
  ])
  return {
    usuarioId: s.userId,
    pessoas,
    comentarios: comentarios.map(c => ({
      id: c.id, topicoId: c.topicoId, autor: c.autor?.name ?? 'Usuário removido', texto: c.texto,
      criadoEm: c.createdAt.toISOString(), podeExcluir: modera || c.autorId === s.userId,
    })),
  }
}

const trecho = (texto: string) => (texto.length > 220 ? `${texto.slice(0, 217)}…` : texto)

export async function comentarTopico(s: SessaoAuthz, projectId: string, mapaId: string, topicoId: string, texto: string, mencionados: string[]) {
  await exigirLeitura(s, projectId)
  const limpo = texto.trim()
  if (!limpo) throw new MapaMentalError('Escreva o comentário.')
  if (limpo.length > LIMITE_COMENTARIO) throw new MapaMentalError(`O comentário passou de ${LIMITE_COMENTARIO} caracteres.`)
  const mapa = await mapaDoProjeto(s, projectId, mapaId)
  const topico = buscar(arvoreDoRegistro(mapa.markdown, mapa.arvore, mapa.titulo), topicoId)
  if (!topico) throw new MapaMentalError('O tópico não está mais no mapa salvo.', 404)
  await prisma.mapaMentalComentario.create({ data: { tenantId: s.tenantId, mapaId, topicoId, autorId: s.userId, texto: limpo } })
  try { await avisarComentario(s, projectId, mapaId, topico, limpo, mencionados) }
  catch (e) { console.error('[mapa-mental] falha ao notificar o comentário', e) }
}

/** Avisa quem foi mencionado e, se não for o autor nem já mencionado, o responsável pelo tópico. */
async function avisarComentario(s: SessaoAuthz, projectId: string, mapaId: string, topico: NoMapa, texto: string, mencionados: string[]) {
  const pessoas = await pessoasDoMapa(s, projectId)
  const autor = (await prisma.user.findFirst({ where: { id: s.userId, tenantId: s.tenantId }, select: { name: true } }))?.name ?? 'Alguém'
  const citados = pessoas.filter(p => p.id !== s.userId && mencionados.includes(p.id) && texto.includes(`@${p.nome}`))
  const responsavel = pessoas.find(p => p.id === topico.responsavel?.id && p.id !== s.userId && !citados.some(c => c.id === p.id))
  const base = { message: `${topico.texto} · ${trecho(texto)}`, reference: enderecoDoTopico(projectId, mapaId, topico.id), referenceType: 'MAPA_MENTION' }
  const data = [
    ...citados.map(p => ({ ...base, userId: p.id, type: 'MENTIONED' as const, title: `${autor} mencionou você no mapa mental` })),
    ...(responsavel ? [{ ...base, userId: responsavel.id, type: 'COMMENT' as const, referenceType: 'MAPA_COMMENT', title: `${autor} comentou um tópico seu no mapa mental` }] : []),
  ]
  if (data.length) await prisma.notification.createMany({ data })
}

export async function excluirComentarioDoMapa(s: SessaoAuthz, projectId: string, mapaId: string, comentarioId: string) {
  await exigirLeitura(s, projectId)
  await mapaDoProjeto(s, projectId, mapaId)
  const comentario = await prisma.mapaMentalComentario.findFirst({ where: { id: comentarioId, mapaId, tenantId: s.tenantId, deletedAt: null }, select: { autorId: true } })
  if (!comentario) throw new MapaMentalError('Comentário não encontrado.', 404)
  if (comentario.autorId !== s.userId) await exigirPermissao(s, projectId, 'documentos:editar')
  await prisma.mapaMentalComentario.update({ where: { id: comentarioId }, data: { deletedAt: new Date() } })
}

/**
 * Confere as atribuições novas antes de salvar: só membros que abrem o mapa, com o nome do
 * cadastro (o que vem do navegador não vale). Devolve a árvore e quem deve ser avisado.
 */
export async function conferirResponsaveis(s: SessaoAuthz, projectId: string, anterior: NoMapa | null, arvore: NoMapa) {
  const novas = novasAtribuicoes(anterior, arvore)
  const pessoas = novas.length ? await pessoasDoMapa(s, projectId) : []
  const nomes = new Map<string, string>()
  const gravados = (n: NoMapa) => { if (n.responsavel) nomes.set(n.responsavel.id, n.responsavel.nome); n.filhos.forEach(gravados) }
  if (anterior) gravados(anterior)
  for (const p of pessoas) nomes.set(p.id, p.nome)
  const fora = novas.find(a => !pessoas.some(p => p.id === a.responsavel.id))
  if (fora) throw new MapaMentalError(`O responsável de "${fora.texto}" não é um membro do projeto com acesso ao mapa. Escolha outra pessoa.`)
  const corrigir = (n: NoMapa): NoMapa => ({
    ...n,
    ...(n.responsavel ? { responsavel: { id: n.responsavel.id, nome: nomes.get(n.responsavel.id) ?? 'Usuário' } } : {}),
    filhos: n.filhos.map(corrigir),
  })
  return { arvore: corrigir(arvore), avisar: novas.filter(a => a.responsavel.id !== s.userId) }
}

/** Uma notificação por pessoa a cada salvamento, mesmo que receba vários tópicos. */
export async function avisarResponsaveis(s: SessaoAuthz, projectId: string, mapaId: string, avisar: ReturnType<typeof novasAtribuicoes>) {
  if (!avisar.length) return
  const autor = (await prisma.user.findFirst({ where: { id: s.userId, tenantId: s.tenantId }, select: { name: true } }))?.name ?? 'Alguém'
  const porPessoa = new Map<string, typeof avisar>()
  for (const a of avisar) porPessoa.set(a.responsavel.id, [...(porPessoa.get(a.responsavel.id) ?? []), a])
  await prisma.notification.createMany({
    data: [...porPessoa].map(([userId, topicos]) => ({
      userId, type: 'ASSIGNMENT' as const,
      title: `${autor} atribuiu ${topicos.length === 1 ? 'um tópico' : `${topicos.length} tópicos`} do mapa mental a você`,
      message: trecho(topicos.map(t => t.texto).join(' · ')),
      reference: enderecoDoTopico(projectId, mapaId, topicos[0].topicoId),
      referenceType: 'MAPA_ASSIGNMENT',
    })),
  })
}

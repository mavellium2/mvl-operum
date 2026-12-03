import type { NoMapa, Responsavel } from './markdown'

/** Notas, responsáveis e comentários por tópico (SDD mapa-mental-eap, E7). */

export const LIMITE_NOTA = 1000
export const LIMITE_COMENTARIO = 2000

export interface PessoaDoMapa { id: string; nome: string }
export interface ComentarioDoMapa {
  id: string
  topicoId: string
  autor: string
  texto: string
  criadoEm: string
  /** Quem vê pode excluir (é o autor, ou edita o mapa). */
  podeExcluir: boolean
}
export interface Colaboracao { usuarioId: string; pessoas: PessoaDoMapa[]; comentarios: ComentarioDoMapa[] }

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || '?'
}

export function contarComentarios(comentarios: ComentarioDoMapa[]): Record<string, number> {
  const total: Record<string, number> = {}
  for (const c of comentarios) total[c.topicoId] = (total[c.topicoId] ?? 0) + 1
  return total
}

export const temResponsavel = (raiz: NoMapa, usuarioId?: string): boolean =>
  (!!raiz.responsavel && (!usuarioId || raiz.responsavel.id === usuarioId)) || raiz.filhos.some(f => temResponsavel(f, usuarioId))

/** Só os tópicos sob responsabilidade da pessoa (com o que está abaixo) e o caminho até eles. */
export function filtrarMeus(raiz: NoMapa, usuarioId: string): NoMapa {
  const visitar = (n: NoMapa): NoMapa | null => {
    if (n.responsavel?.id === usuarioId) return n
    const filhos = n.filhos.map(visitar).filter((f): f is NoMapa => !!f)
    return filhos.length ? { ...n, filhos } : null
  }
  return { ...raiz, filhos: raiz.filhos.map(visitar).filter((f): f is NoMapa => !!f) }
}

export function semResponsaveis(no: NoMapa): NoMapa {
  const { responsavel: _fora, ...resto } = no
  return { ...resto, filhos: no.filhos.map(semResponsaveis) }
}

/** Atribuições da árvore nova que não existiam (ou eram de outra pessoa) na gravada. */
export function novasAtribuicoes(anterior: NoMapa | null, nova: NoMapa): { topicoId: string; texto: string; responsavel: Responsavel }[] {
  const antes = new Map<string, string>()
  const indexar = (n: NoMapa) => { if (n.responsavel) antes.set(n.id, n.responsavel.id); n.filhos.forEach(indexar) }
  if (anterior) indexar(anterior)
  const novas: { topicoId: string; texto: string; responsavel: Responsavel }[] = []
  const visitar = (n: NoMapa) => {
    if (n.responsavel && antes.get(n.id) !== n.responsavel.id) novas.push({ topicoId: n.id, texto: n.texto, responsavel: n.responsavel })
    n.filhos.forEach(visitar)
  }
  visitar(nova)
  return novas
}

export const enderecoDoTopico = (projetoId: string, mapaId: string, topicoId: string) =>
  `/projetos/${projetoId}/mapa-mental?mapa=${encodeURIComponent(mapaId)}&topico=${encodeURIComponent(topicoId)}`

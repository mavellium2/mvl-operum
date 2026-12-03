import type { Decisao, NoMapa } from './markdown'

/**
 * Rastro da triagem (SDD mapa-mental-eap, E3): quem decidiu e quando. O carimbo é do servidor; o
 * que o navegador manda em `decisao` é ignorado.
 */

export const LIMITE_MOTIVO = 500

function indexar(raiz: NoMapa): Map<string, NoMapa> {
  const mapa = new Map<string, NoMapa>()
  const pilha = [raiz]
  while (pilha.length) { const n = pilha.pop()!; mapa.set(n.id, n); pilha.push(...n.filhos) }
  return mapa
}

export const temTriagem = (raiz: NoMapa): boolean => !!raiz.situacao || raiz.filhos.some(temTriagem)

/**
 * Mantém o carimbo gravado das decisões que não mudaram e carimba as novas (marca ou motivo
 * diferentes) com o autor. `novas` traz só os carimbos feitos agora.
 */
export function carimbarDecisoes(anterior: NoMapa | null, nova: NoMapa, autor: Decisao): { arvore: NoMapa; novas: Record<string, Decisao> } {
  const antes = anterior ? indexar(anterior) : new Map<string, NoMapa>()
  const novas: Record<string, Decisao> = {}
  const visitar = (n: NoMapa): NoMapa => {
    const { decisao: _doCliente, motivo, ...resto } = n
    const filhos = n.filhos.map(visitar)
    if (!n.situacao) return { ...resto, filhos }
    const a = antes.get(n.id)
    const mesma = a && a.situacao === n.situacao && (a.motivo ?? '') === (motivo ?? '')
    const decisao = mesma ? a.decisao : autor
    if (!mesma) novas[n.id] = autor
    return { ...resto, filhos, ...(motivo ? { motivo } : {}), ...(decisao ? { decisao } : {}) }
  }
  return { arvore: visitar(nova), novas }
}

import type { NoMapa } from './markdown'

/** Citações das fontes do mapa (SDD mapa-mental-eap, E4). */

export type SituacaoFonte = 'igual' | 'alterada' | 'removida' | 'desconhecida'

/** Quantos tópicos citam cada fonte ("F1" → 3). */
export function contarCitacoes(raiz: NoMapa): Record<string, number> {
  const total: Record<string, number> = {}
  const visitar = (n: NoMapa) => {
    for (const r of new Set(n.refs)) total[r] = (total[r] ?? 0) + 1
    n.filhos.forEach(visitar)
  }
  visitar(raiz)
  return total
}

/** Onde a fonte é aberta no Operum; o id é o gravado na geração ("doc:CHARTER", "ata:…"). */
export function enderecoDaFonte(projetoId: string, id: string): string | null {
  const [tipo, chave] = id.split(':')
  const projeto = `/projetos/${encodeURIComponent(projetoId)}`
  if (tipo === 'projeto') return `${projeto}/configuracoes`
  if (tipo === 'doc' && ['CHARTER', 'ESCOPO', 'CANVAS', 'LICOES'].includes(chave)) return `${projeto}/documentacao?doc=${chave.toLowerCase()}`
  if (tipo === 'risco' && chave) return `${projeto}/documentacao?doc=riscos&risco=${encodeURIComponent(chave)}`
  if (tipo === 'ata' && chave) return `${projeto}/atas/${encodeURIComponent(chave)}`
  if (tipo === 'arquivo' && chave) return `${projeto}/pesquisas`
  return null
}

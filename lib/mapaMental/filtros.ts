import type { NoMapa } from './markdown'

export type FiltroTriagem = 'tudo' | 'entram' | 'pendentes'
export const FILTROS: Record<FiltroTriagem, string> = { tudo: 'Tudo', entram: 'Só o que entra', pendentes: 'Falta analisar' }

/**
 * Recorte da triagem. A decisão de um ramo vale para o que está abaixo; os tópicos acima de um
 * resultado ficam, para ele continuar no lugar.
 */
export function filtrarTriagem(raiz: NoMapa, filtro: FiltroTriagem): NoMapa {
  if (filtro === 'tudo') return raiz
  const visitar = (n: NoMapa, aceitoAcima: boolean): NoMapa | null => {
    if (n.situacao === 'descartado') return null
    const aceito = aceitoAcima || n.situacao === 'aceito'
    const filhos = n.filhos.map(f => visitar(f, aceito)).filter((f): f is NoMapa => !!f)
    const proprio = filtro === 'entram' ? aceito : !aceito
    return proprio || filhos.length ? { ...n, filhos } : null
  }
  return { ...raiz, filhos: raiz.filhos.map(f => visitar(f, false)).filter((f): f is NoMapa => !!f) }
}

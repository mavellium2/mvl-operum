import { semDescartados } from './edicao'
import type { NoMapa } from './markdown'

/**
 * Telas da apresentação: primeiro o tema com os ramos principais, depois um ramo por vez.
 * O que a equipe descartou não é apresentado.
 */
export function telasDaApresentacao(raiz: NoMapa): NoMapa[] {
  const limpa = semDescartados(raiz)
  const visaoGeral: NoMapa = { ...limpa, filhos: limpa.filhos.map(r => ({ ...r, filhos: [] })) }
  return [visaoGeral, ...limpa.filhos.filter(r => r.filhos.length).map(r => ({ ...r, situacao: undefined, ...(limpa.visual ? { visual: limpa.visual } : {}) }))]
}

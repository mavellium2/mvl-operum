import { normalizarTexto } from './arvore'
import type { NoMapa } from './markdown'

/** Tópicos que contêm o termo, no texto ou na nota (sem diferenciar acento e maiúsculas), na ordem de leitura do mapa. */
export function buscarTexto(raiz: NoMapa, termo: string): string[] {
  const procurado = normalizarTexto(termo)
  if (!procurado) return []
  const achados: string[] = []
  const visitar = (n: NoMapa) => {
    if (normalizarTexto(n.texto).includes(procurado) || (n.nota && normalizarTexto(n.nota).includes(procurado))) achados.push(n.id)
    n.filhos.forEach(visitar)
  }
  visitar(raiz)
  return achados
}

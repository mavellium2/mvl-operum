import 'server-only'
import { baixarPagina, PaginaError } from '@/lib/web/baixarPagina'
import { decodificarBytes, textoDaPagina } from '@/lib/web/textoDaPagina'

export { PaginaError }

export const LIMITE_TEXTO_PAGINA = 60_000

/** Lê uma página pública como fonte de um mapa. A mensagem de erro diz qual link falhou. */
export async function lerPagina(link: string): Promise<{ url: string; titulo: string; texto: string }> {
  try {
    const pagina = await baixarPagina(link)
    const conteudo = decodificarBytes(pagina.bytes, pagina.tipo)
    const { titulo, texto } = pagina.tipo.toLowerCase().startsWith('text/plain') ? { titulo: '', texto: conteudo.trim() } : textoDaPagina(conteudo)
    if (texto.length < 40) throw new PaginaError('A página não tem texto legível (pode depender de JavaScript ou exigir login). Copie o texto e use "Colar texto".')
    return { url: pagina.url, titulo: titulo || new URL(pagina.url).hostname, texto: texto.slice(0, LIMITE_TEXTO_PAGINA) }
  } catch (e) {
    if (e instanceof PaginaError) throw new PaginaError(`${link.slice(0, 120)}: ${e.message}`)
    throw e
  }
}

import 'server-only'

/** Texto de um PDF, no servidor (SDD mapa-mental-eap, E5). PDFs digitalizados (só imagem) não têm texto. */

export const LIMITE_PAGINAS = 200
export const LIMITE_CARACTERES = 150_000
const TEMPO_MAXIMO_MS = 30_000

async function carregarPdfjs() {
  // A leitura de texto não desenha nada; sem canvas nativo, o pdfjs só precisa que o nome exista.
  const global = globalThis as unknown as { DOMMatrix?: unknown; pdfjsWorker?: unknown }
  global.DOMMatrix ??= class {}
  // O worker entra por importação direta: roda no próprio processo e vai junto no build "standalone".
  // @ts-expect-error o pacote não publica tipos para o worker
  global.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
  return import('pdfjs-dist/legacy/build/pdf.mjs')
}

export async function extrairTextoPdf(bytes: Uint8Array): Promise<{ texto: string; cortado: boolean }> {
  const pdfjs = await carregarPdfjs()
  // Arquivo de terceiros: sem executar código nem buscar nada fora.
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useWorkerFetch: false, useWasm: false, enableXfa: false, verbosity: 0 })
  let relogio: ReturnType<typeof setTimeout> | undefined
  const prazo = new Promise<never>((_, falhar) => { relogio = setTimeout(() => falhar(new Error('A leitura do PDF demorou demais.')), TEMPO_MAXIMO_MS) })
  const ler = async () => {
    const documento = await tarefa.promise
    const paginas: string[] = []
    let total = 0
    let cortado = documento.numPages > LIMITE_PAGINAS
    for (let i = 1; i <= Math.min(documento.numPages, LIMITE_PAGINAS); i++) {
      const conteudo = await (await documento.getPage(i)).getTextContent()
      const texto = conteudo.items.map(item => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join('').replace(/[ \t]+/g, ' ').trim()
      paginas.push(texto)
      total += texto.length
      if (total >= LIMITE_CARACTERES) { cortado = true; break }
    }
    return { texto: paginas.filter(Boolean).join('\n\n').slice(0, LIMITE_CARACTERES), cortado }
  }
  try {
    return await Promise.race([ler(), prazo])
  } finally {
    clearTimeout(relogio)
    await tarefa.destroy().catch(() => {})
  }
}

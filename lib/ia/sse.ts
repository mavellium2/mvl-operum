import { ErroIa } from './tipos'

export interface EventoSse { event: string; data: string }

/** Lê um corpo `text/event-stream` e devolve cada evento (campos `event` e `data`). */
export async function* lerSse(corpo: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncGenerator<EventoSse> {
  const leitor = corpo.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      if (signal?.aborted) throw new ErroIa('Geração cancelada.')
      const { value, done } = await leitor.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, '\n')
      let fim: number
      while ((fim = buffer.indexOf('\n\n')) >= 0) {
        const bloco = buffer.slice(0, fim)
        buffer = buffer.slice(fim + 2)
        const evento = interpretar(bloco)
        if (evento) yield evento
      }
    }
    const resto = interpretar(buffer + decoder.decode())
    if (resto) yield resto
  } finally {
    leitor.releaseLock()
  }
}

function interpretar(bloco: string): EventoSse | null {
  let event = 'message'
  const dados: string[] = []
  for (const linha of bloco.split('\n')) {
    if (!linha || linha.startsWith(':')) continue
    const i = linha.indexOf(':')
    const campo = i < 0 ? linha : linha.slice(0, i)
    const valor = i < 0 ? '' : linha.slice(i + 1).replace(/^ /, '')
    if (campo === 'event') event = valor
    else if (campo === 'data') dados.push(valor)
  }
  return dados.length ? { event, data: dados.join('\n') } : null
}

/** Mensagem de erro legível a partir da resposta HTTP de um provedor. */
export async function erroHttp(provedor: string, res: Response): Promise<ErroIa> {
  let detalhe = ''
  try {
    const texto = await res.text()
    try {
      const json = JSON.parse(texto) as { error?: { message?: string } | string; message?: string }
      detalhe = (typeof json.error === 'string' ? json.error : json.error?.message) ?? json.message ?? ''
    } catch { detalhe = texto.slice(0, 300) }
  } catch { /* corpo ilegível */ }
  const motivo = res.status === 401 || res.status === 403 ? 'chave de API recusada' : res.status === 429 ? 'limite de uso atingido' : `erro ${res.status}`
  return new ErroIa(`O provedor de IA (${provedor}) respondeu: ${motivo}${detalhe ? ` — ${detalhe}` : ''}.`, res.status)
}

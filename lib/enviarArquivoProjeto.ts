import { fetchWithSession } from '@/lib/clientFetch'
import type { CategoriaArquivoProjeto } from '@/lib/arquivosProjeto'

/** PUT direto no storage pela URL assinada, com progresso (o fetch não informa o envio). */
export function enviarParaStorage(url: string, arquivo: File, tipo: string, onProgresso: (p: number) => void, sinal: AbortSignal): Promise<void> {
  return new Promise((ok, falha) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', tipo)
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgresso(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? ok() : falha(new Error(`Falha no envio (${xhr.status})`)))
    xhr.onerror = () => falha(new Error('Falha de rede no envio'))
    xhr.onabort = () => falha(new DOMException('Cancelado', 'AbortError'))
    sinal.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(arquivo)
  })
}

/**
 * Envio completo de um arquivo do projeto: pede a URL assinada, envia ao storage e registra.
 * Devolve o id do arquivo; falha com a mensagem do servidor.
 */
export async function enviarArquivoDoProjeto(projetoId: string, categoria: CategoriaArquivoProjeto, arquivo: File, tipo: string, opcoes: { sinal?: AbortSignal; aoProgredir?: (p: number) => void } = {}): Promise<string> {
  const sinal = opcoes.sinal ?? new AbortController().signal
  const r = await fetchWithSession(`/api/projects/${projetoId}/arquivos/envio`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: sinal,
    body: JSON.stringify({ categoria, nome: arquivo.name, tipo, tamanho: arquivo.size }),
  })
  if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? 'Não foi possível iniciar o envio')
  const { url, chave } = await r.json() as { url: string; chave: string }
  await enviarParaStorage(url, arquivo, tipo, opcoes.aoProgredir ?? (() => {}), sinal)
  const registro = await fetchWithSession(`/api/projects/${projetoId}/arquivos`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: sinal,
    body: JSON.stringify({ categoria, chave, nome: arquivo.name }),
  })
  if (!registro.ok) throw new Error((await registro.json().catch(() => ({})))?.error ?? 'Não foi possível registrar o arquivo')
  return ((await registro.json()) as { id: string }).id
}

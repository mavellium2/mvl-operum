import { erroHttp, lerSse } from '../sse'
import { ErroIa, type FabricaProvedorIa } from '../tipos'

/** Claude pela Messages API (streaming SSE). */
export const criarAnthropic: FabricaProvedorIa = (config, fetchImpl = fetch) => {
  const base = (config.baseUrl ?? 'https://api.anthropic.com').replace(/\/+$/, '')
  return {
    id: config.provedor,
    modelo: config.modelo,
    async *gerarTexto(pedido) {
      const res = await fetchImpl(`${base}/v1/messages`, {
        method: 'POST',
        signal: pedido.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.apiKey ?? '',
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.modelo,
          max_tokens: pedido.maxTokens ?? config.maxTokens ?? 8000,
          system: pedido.sistema,
          messages: pedido.mensagens,
          stream: true,
          ...(pedido.temperatura !== undefined ? { temperature: pedido.temperatura } : {}),
        }),
      })
      if (!res.ok || !res.body) throw await erroHttp(config.provedor, res)
      for await (const evento of lerSse(res.body, pedido.signal)) {
        if (evento.event === 'error') {
          const msg = (JSON.parse(evento.data) as { error?: { message?: string } }).error?.message
          throw new ErroIa(`O provedor de IA (${config.provedor}) interrompeu a resposta${msg ? `: ${msg}` : ''}.`)
        }
        if (evento.event !== 'content_block_delta') continue
        const delta = (JSON.parse(evento.data) as { delta?: { type?: string; text?: string } }).delta
        if (delta?.type === 'text_delta' && delta.text) yield delta.text
      }
    },
  }
}

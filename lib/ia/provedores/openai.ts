import { erroHttp, lerSse } from '../sse'
import { ErroIa, type FabricaProvedorIa } from '../tipos'

/**
 * Chat Completions compatível com OpenAI (streaming SSE). Atende OpenAI e os serviços
 * compatíveis (Gemini, Groq, OpenRouter, DeepSeek, Mistral, Ollama, LM Studio…).
 * `campoMaxTokens`: a OpenAI usa `max_completion_tokens`; os compatíveis, `max_tokens`.
 */
export function fabricaOpenAiCompativel(padrao: { baseUrl?: string; campoMaxTokens?: 'max_tokens' | 'max_completion_tokens' } = {}): FabricaProvedorIa {
  return (config, fetchImpl = fetch) => {
    const base = (config.baseUrl ?? padrao.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/, '')
    const campoMax = padrao.campoMaxTokens ?? 'max_tokens'
    return {
      id: config.provedor,
      modelo: config.modelo,
      async *gerarTexto(pedido) {
        const res = await fetchImpl(`${base}/chat/completions`, {
          method: 'POST',
          signal: pedido.signal,
          headers: {
            'content-type': 'application/json',
            ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: config.modelo,
            stream: true,
            [campoMax]: pedido.maxTokens ?? config.maxTokens ?? 8000,
            messages: [{ role: 'system', content: pedido.sistema }, ...pedido.mensagens],
            ...(pedido.temperatura !== undefined ? { temperature: pedido.temperatura } : {}),
          }),
        })
        if (!res.ok || !res.body) throw await erroHttp(config.provedor, res)
        for await (const evento of lerSse(res.body, pedido.signal)) {
          if (evento.data === '[DONE]') return
          const json = JSON.parse(evento.data) as { error?: { message?: string }; choices?: { delta?: { content?: string | null } }[] }
          if (json.error) throw new ErroIa(`O provedor de IA (${config.provedor}) interrompeu a resposta: ${json.error.message ?? 'erro'}.`)
          const texto = json.choices?.[0]?.delta?.content
          if (texto) yield texto
        }
      },
    }
  }
}

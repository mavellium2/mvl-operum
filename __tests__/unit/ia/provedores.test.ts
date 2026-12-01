// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { criarProvedor, provedoresRegistrados, registrarProvedor } from '@/lib/ia/registro'
import { ErroIa } from '@/lib/ia/tipos'

function respostaSse(blocos: string[], status = 200) {
  const encoder = new TextEncoder()
  const corpo = new ReadableStream<Uint8Array>({
    start(c) { for (const b of blocos) c.enqueue(encoder.encode(b)); c.close() },
  })
  return new Response(corpo, { status, headers: { 'content-type': 'text/event-stream' } })
}

async function coletar(it: AsyncIterable<string>) {
  let texto = ''
  for await (const p of it) texto += p
  return texto
}

const pedido = { sistema: 'S', mensagens: [{ role: 'user' as const, content: 'oi' }] }

describe('adaptador anthropic', () => {
  it('lê os deltas de texto do SSE, mesmo com eventos partidos entre pedaços', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respostaSse([
      'event: message_start\ndata: {"type":"message_start"}\n\n',
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"# Ma"}}\n\nevent: content_bl',
      'ock_delta\r\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"pa"}}\r\n\r\n',
      'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    ]))
    const p = criarProvedor({ provedor: 'anthropic', modelo: 'claude-x', apiKey: 'k' }, fetchMock)
    expect(await coletar(p.gerarTexto(pedido))).toBe('# Mapa')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers['x-api-key']).toBe('k')
    expect(JSON.parse(init.body)).toMatchObject({ model: 'claude-x', system: 'S', stream: true, messages: [{ role: 'user', content: 'oi' }] })
  })

  it('erro HTTP vira ErroIa com a mensagem do provedor', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'invalid x-api-key' } }), { status: 401 }))
    const p = criarProvedor({ provedor: 'anthropic', modelo: 'm', apiKey: 'k' }, fetchMock)
    await expect(coletar(p.gerarTexto(pedido))).rejects.toThrow(/chave de API recusada — invalid x-api-key/)
  })

  it('evento de erro no meio do streaming interrompe a geração', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respostaSse(['event: error\ndata: {"type":"error","error":{"message":"Overloaded"}}\n\n']))
    const p = criarProvedor({ provedor: 'anthropic', modelo: 'm', apiKey: 'k' }, fetchMock)
    await expect(coletar(p.gerarTexto(pedido))).rejects.toThrow(/Overloaded/)
  })
})

describe('adaptador compatível com OpenAI', () => {
  it('lê os deltas e para em [DONE]; presets definem a URL base', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respostaSse([
      'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"# A"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"\\n## B"}}]}\n\n',
      'data: [DONE]\n\n',
    ]))
    const p = criarProvedor({ provedor: 'Gemini', modelo: 'gemini-2.5-pro', apiKey: 'g' }, fetchMock)
    expect(p.id).toBe('gemini')
    expect(await coletar(p.gerarTexto(pedido))).toBe('# A\n## B')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions')
    expect(init.headers.authorization).toBe('Bearer g')
    const body = JSON.parse(init.body)
    expect(body.messages[0]).toEqual({ role: 'system', content: 'S' })
    expect(body.max_tokens).toBe(8000)
  })

  it('OpenAI usa max_completion_tokens; IA_BASE_URL substitui o padrão; Ollama dispensa chave', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => respostaSse(['data: [DONE]\n\n']))
    await coletar(criarProvedor({ provedor: 'openai', modelo: 'gpt', apiKey: 'o', maxTokens: 1234 }, fetchMock).gerarTexto(pedido))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).max_completion_tokens).toBe(1234)
    await coletar(criarProvedor({ provedor: 'ollama', modelo: 'llama3.1', baseUrl: 'http://ia.local:11434/v1/' }, fetchMock).gerarTexto(pedido))
    expect(fetchMock.mock.calls[1][0]).toBe('http://ia.local:11434/v1/chat/completions')
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBeUndefined()
  })
})

describe('registro de provedores', () => {
  it('recusa provedor desconhecido, modelo ausente e chave ausente', () => {
    expect(() => criarProvedor({ provedor: 'xpto', modelo: 'm' })).toThrow(ErroIa)
    expect(() => criarProvedor({ provedor: 'anthropic', modelo: '', apiKey: 'k' })).toThrow(/IA_MODELO/)
    expect(() => criarProvedor({ provedor: 'groq', modelo: 'm' })).toThrow(/IA_API_KEY/)
  })

  it('aceita provedor novo registrado em tempo de execução (plug and play)', async () => {
    registrarProvedor('meu-provedor', config => ({ id: config.provedor, modelo: config.modelo, async *gerarTexto() { yield 'ok' } }), { exigeChave: false })
    expect(provedoresRegistrados()).toContain('meu-provedor')
    expect(await coletar(criarProvedor({ provedor: 'meu-provedor', modelo: 'x' }).gerarTexto(pedido))).toBe('ok')
  })

  it('provedor de exemplo gera Markdown sem rede', async () => {
    const texto = await coletar(criarProvedor({ provedor: 'fake', modelo: '' }).gerarTexto(pedido))
    expect(texto.startsWith('# ')).toBe(true)
  })
})

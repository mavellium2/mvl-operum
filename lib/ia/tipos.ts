/**
 * Contrato único da IA no Operum (SDD docs/specs/mapa-mental-ia.md, seção 3).
 * Funcionalidades só conhecem `ProvedorIa`; a API de cada provedor fica nos adaptadores.
 */

export interface MensagemIa {
  role: 'user' | 'assistant'
  content: string
}

export interface PedidoIa {
  /** Prompt de sistema. */
  sistema: string
  mensagens: MensagemIa[]
  maxTokens?: number
  temperatura?: number
  signal?: AbortSignal
}

export interface ProvedorIa {
  /** Nome do provedor configurado ("anthropic", "gemini"…), exibido ao usuário. */
  readonly id: string
  readonly modelo: string
  /** Gera a resposta em pedaços de texto (streaming). Lança `ErroIa` em falha. */
  gerarTexto(pedido: PedidoIa): AsyncIterable<string>
}

export interface ConfigIa {
  /** Nome registrado do provedor ou de um preset (ver `lib/ia/registro.ts`). */
  provedor: string
  modelo: string
  apiKey?: string
  baseUrl?: string
  maxTokens?: number
}

export type FabricaProvedorIa = (config: ConfigIa, fetchImpl?: typeof fetch) => ProvedorIa

export class ErroIa extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'ErroIa'
  }
}

import { criarAnthropic } from './provedores/anthropic'
import { criarFake } from './provedores/fake'
import { fabricaOpenAiCompativel } from './provedores/openai'
import { ErroIa, type ConfigIa, type FabricaProvedorIa, type ProvedorIa } from './tipos'
import { provedorDoCatalogo } from './catalogo'

/**
 * Registro de provedores (plug and play). Para conectar um provedor novo:
 * - se a API for compatível com OpenAI: `IA_PROVEDOR=openai` + `IA_BASE_URL`, ou um preset abaixo;
 * - senão: criar um adaptador em `lib/ia/provedores/` e chamar `registrarProvedor`.
 */
interface Registro { fabrica: FabricaProvedorIa; exigeChave: boolean; rotulo: string }

const registros = new Map<string, Registro>()

export function registrarProvedor(nome: string, fabrica: FabricaProvedorIa, opcoes: { exigeChave?: boolean; rotulo?: string } = {}) {
  registros.set(nome.toLowerCase(), { fabrica, exigeChave: opcoes.exigeChave ?? true, rotulo: opcoes.rotulo ?? nome })
}

registrarProvedor('anthropic', criarAnthropic, { rotulo: 'Anthropic (Claude)' })
registrarProvedor('openai', fabricaOpenAiCompativel({ campoMaxTokens: 'max_completion_tokens' }), { rotulo: 'OpenAI' })
registrarProvedor('openai-compativel', fabricaOpenAiCompativel(), { rotulo: 'Compatível com OpenAI' })
registrarProvedor('gemini', fabricaOpenAiCompativel({ baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' }), { rotulo: 'Google Gemini' })
registrarProvedor('groq', fabricaOpenAiCompativel({ baseUrl: 'https://api.groq.com/openai/v1' }), { rotulo: 'Groq' })
registrarProvedor('openrouter', fabricaOpenAiCompativel({ baseUrl: 'https://openrouter.ai/api/v1' }), { rotulo: 'OpenRouter' })
registrarProvedor('deepseek', fabricaOpenAiCompativel({ baseUrl: 'https://api.deepseek.com/v1' }), { rotulo: 'DeepSeek' })
registrarProvedor('mistral', fabricaOpenAiCompativel({ baseUrl: 'https://api.mistral.ai/v1' }), { rotulo: 'Mistral' })
registrarProvedor('ollama', fabricaOpenAiCompativel({ baseUrl: 'http://localhost:11434/v1' }), { exigeChave: false, rotulo: 'Ollama (local)' })
registrarProvedor('lmstudio', fabricaOpenAiCompativel({ baseUrl: 'http://localhost:1234/v1' }), { exigeChave: false, rotulo: 'LM Studio (local)' })
registrarProvedor('fake', criarFake, { exigeChave: false, rotulo: 'Exemplo (sem IA)' })

export function provedoresRegistrados(): string[] {
  return [...registros.keys()]
}

export function rotuloProvedor(nome: string): string {
  return provedorDoCatalogo(nome)?.rotulo ?? registros.get(nome.toLowerCase())?.rotulo ?? nome
}

/** Cria o provedor a partir da configuração; lança `ErroIa` se estiver incompleta. */
export function criarProvedor(config: ConfigIa, fetchImpl?: typeof fetch): ProvedorIa {
  const nome = config.provedor.toLowerCase()
  const registro = registros.get(nome)
  if (!registro) throw new ErroIa(`Provedor de IA desconhecido: "${config.provedor}". Disponíveis: ${provedoresRegistrados().join(', ')}.`)
  if (nome !== 'fake' && !config.modelo) throw new ErroIa('Defina o modelo de IA (IA_MODELO).')
  if (registro.exigeChave && !config.apiKey) throw new ErroIa(`Defina a chave do provedor ${registro.rotulo} (IA_API_KEY).`)
  return registro.fabrica({ ...config, provedor: nome }, fetchImpl)
}

/**
 * Catálogo dos provedores de IA (dados puros: usados no servidor e na tela de configuração).
 * `urlPersonalizada`: o endereço é informado por quem configura (serviço compatível ou modelo
 * local). Por segurança (SSRF), só vale para hosts liberados em IA_HOSTS_PERMITIDOS.
 */
export interface ProvedorCatalogo {
  nome: string
  rotulo: string
  exigeChave: boolean
  urlPersonalizada: boolean
  /** Onde obter a chave, mostrado na tela. */
  ondeObterChave?: string
  modelosSugeridos: string[]
}

export const CATALOGO_PROVEDORES: ProvedorCatalogo[] = [
  { nome: 'anthropic', rotulo: 'Anthropic (Claude)', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.anthropic.com', modelosSugeridos: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'] },
  { nome: 'openai', rotulo: 'OpenAI', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.openai.com', modelosSugeridos: ['gpt-5', 'gpt-5-mini'] },
  { nome: 'gemini', rotulo: 'Google Gemini', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'aistudio.google.com', modelosSugeridos: ['gemini-2.5-pro', 'gemini-2.5-flash'] },
  { nome: 'groq', rotulo: 'Groq', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.groq.com', modelosSugeridos: ['llama-3.3-70b-versatile'] },
  { nome: 'openrouter', rotulo: 'OpenRouter', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'openrouter.ai', modelosSugeridos: ['anthropic/claude-sonnet-5.5', 'openai/gpt-5'] },
  { nome: 'deepseek', rotulo: 'DeepSeek', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.deepseek.com', modelosSugeridos: ['deepseek-chat'] },
  { nome: 'mistral', rotulo: 'Mistral', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.mistral.ai', modelosSugeridos: ['mistral-large-latest'] },
  { nome: 'openai-compativel', rotulo: 'Compatível com OpenAI (URL própria)', exigeChave: false, urlPersonalizada: true, modelosSugeridos: [] },
  { nome: 'ollama', rotulo: 'Ollama (local)', exigeChave: false, urlPersonalizada: true, modelosSugeridos: ['qwen2.5:7b', 'llama3.1:8b'] },
  { nome: 'lmstudio', rotulo: 'LM Studio (local)', exigeChave: false, urlPersonalizada: true, modelosSugeridos: [] },
]

export const provedorDoCatalogo = (nome: string) => CATALOGO_PROVEDORES.find(p => p.nome === nome.toLowerCase())

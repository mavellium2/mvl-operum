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
  /** Cor da "marca" na tela (selo com a inicial) e uma linha sobre o provedor. */
  cor: string
  descricao: string
  /** Roda no computador ou na rede da instituição. */
  local?: boolean
}

export const CATALOGO_PROVEDORES: ProvedorCatalogo[] = [
  { nome: 'anthropic', rotulo: 'Anthropic (Claude)', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.anthropic.com', cor: '#c96442', descricao: 'Claude Sonnet, Opus e Haiku. Ótimo em textos longos e estrutura.', modelosSugeridos: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'] },
  { nome: 'openai', rotulo: 'OpenAI', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.openai.com', cor: '#10a37f', descricao: 'GPT-5 e família. O mais conhecido.', modelosSugeridos: ['gpt-5', 'gpt-5-mini'] },
  { nome: 'gemini', rotulo: 'Google Gemini', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'aistudio.google.com', cor: '#4285f4', descricao: 'Gemini Pro e Flash. Tem plano gratuito.', modelosSugeridos: ['gemini-2.5-pro', 'gemini-2.5-flash'] },
  { nome: 'groq', rotulo: 'Groq', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.groq.com', cor: '#f55036', descricao: 'Modelos abertos (Llama) com respostas muito rápidas.', modelosSugeridos: ['llama-3.3-70b-versatile'] },
  { nome: 'openrouter', rotulo: 'OpenRouter', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'openrouter.ai', cor: '#6467f2', descricao: 'Uma chave para dezenas de modelos de vários provedores.', modelosSugeridos: ['anthropic/claude-sonnet-5.5', 'openai/gpt-5'] },
  { nome: 'deepseek', rotulo: 'DeepSeek', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.deepseek.com', cor: '#4d6bfe', descricao: 'Modelos de baixo custo.', modelosSugeridos: ['deepseek-chat'] },
  { nome: 'mistral', rotulo: 'Mistral', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.mistral.ai', cor: '#fa520f', descricao: 'Modelos europeus, abertos e comerciais.', modelosSugeridos: ['mistral-large-latest'] },
  { nome: 'openai-compativel', rotulo: 'Compatível com OpenAI (URL própria)', exigeChave: false, urlPersonalizada: true, cor: '#64748b', descricao: 'Qualquer serviço com API no formato da OpenAI.', modelosSugeridos: [] },
  { nome: 'ollama', rotulo: 'Ollama (local)', exigeChave: false, urlPersonalizada: true, cor: '#1f2937', descricao: 'Modelos abertos no seu servidor, sem custo por uso.', local: true, modelosSugeridos: ['qwen2.5:7b', 'llama3.1:8b'] },
  { nome: 'lmstudio', rotulo: 'LM Studio (local)', exigeChave: false, urlPersonalizada: true, cor: '#6d28d9', descricao: 'Modelos abertos rodando no LM Studio.', local: true, modelosSugeridos: [] },
]

export const provedorDoCatalogo = (nome: string) => CATALOGO_PROVEDORES.find(p => p.nome === nome.toLowerCase())

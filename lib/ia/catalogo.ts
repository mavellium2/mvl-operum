/**
 * Catálogo dos provedores de IA (dados puros: usados no servidor e na tela de configuração).
 * `urlPersonalizada`: o endereço é informado por quem configura (serviço compatível ou modelo
 * local). Por segurança (SSRF), só vale para hosts liberados em IA_HOSTS_PERMITIDOS.
 */
/** Um modelo do provedor: o nome que a API espera e para que ele serve. */
export interface ModeloCatalogo { id: string; descricao: string }

export interface ProvedorCatalogo {
  nome: string
  rotulo: string
  exigeChave: boolean
  urlPersonalizada: boolean
  /** Onde obter a chave, mostrado na tela. */
  ondeObterChave?: string
  /** Modelos mais usados, com uma linha sobre cada um (o 1º é o recomendado). */
  modelos: ModeloCatalogo[]
  /** Cor da "marca" na tela (selo com a inicial) e uma linha sobre o provedor. */
  cor: string
  descricao: string
  /** Roda no computador ou na rede da instituição. */
  local?: boolean
}

export const CATALOGO_PROVEDORES: ProvedorCatalogo[] = [
  { nome: 'anthropic', rotulo: 'Anthropic (Claude)', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.anthropic.com', cor: '#d97757', descricao: 'Claude Sonnet, Opus e Haiku. Ótimo em textos longos e estrutura.', modelos: [{ id: 'claude-sonnet-5-5', descricao: 'Equilibrado entre qualidade e custo. Recomendado.' }, { id: 'claude-opus-5-5', descricao: 'O mais capaz, para mapas detalhados. Mais caro e mais lento.' }, { id: 'claude-haiku-5-5', descricao: 'Rápido e barato, para mapas simples.' }] },
  { nome: 'openai', rotulo: 'OpenAI', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.openai.com', cor: '#0d0d0d', descricao: 'GPT-5 e família. O mais conhecido.', modelos: [{ id: 'gpt-5', descricao: 'O mais capaz. Recomendado.' }, { id: 'gpt-5-mini', descricao: 'Rápido e barato, para mapas simples.' }] },
  { nome: 'gemini', rotulo: 'Google Gemini', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'aistudio.google.com', cor: '#3d6ff0', descricao: 'Gemini Pro e Flash. Tem plano gratuito.', modelos: [{ id: 'gemini-2.5-flash', descricao: 'Rápido; funciona no plano gratuito. Recomendado.' }, { id: 'gemini-2.5-pro', descricao: 'O mais capaz; pode não estar disponível no plano gratuito.' }] },
  { nome: 'groq', rotulo: 'Groq', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.groq.com', cor: '#f55036', descricao: 'Modelos abertos (Llama) com respostas muito rápidas.', modelos: [{ id: 'llama-3.3-70b-versatile', descricao: 'Modelo aberto com respostas muito rápidas.' }] },
  { nome: 'openrouter', rotulo: 'OpenRouter', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'openrouter.ai', cor: '#6467f2', descricao: 'Uma chave para dezenas de modelos de vários provedores.', modelos: [{ id: 'anthropic/claude-sonnet-5.5', descricao: 'Claude Sonnet pelo OpenRouter.' }, { id: 'openai/gpt-5', descricao: 'GPT-5 pelo OpenRouter.' }] },
  { nome: 'deepseek', rotulo: 'DeepSeek', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.deepseek.com', cor: '#4d6bfe', descricao: 'Modelos de baixo custo.', modelos: [{ id: 'deepseek-chat', descricao: 'Uso geral, com baixo custo.' }] },
  { nome: 'mistral', rotulo: 'Mistral', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.mistral.ai', cor: '#fa520f', descricao: 'Modelos europeus, abertos e comerciais.', modelos: [{ id: 'mistral-large-latest', descricao: 'O mais capaz da Mistral.' }] },
  { nome: 'openai-compativel', rotulo: 'Compatível com OpenAI (URL própria)', exigeChave: false, urlPersonalizada: true, cor: '#64748b', descricao: 'Qualquer serviço com API no formato da OpenAI.', modelos: [] },
  { nome: 'ollama', rotulo: 'Ollama (local)', exigeChave: false, urlPersonalizada: true, cor: '#111111', descricao: 'Modelos abertos no seu servidor, sem custo por uso.', local: true, modelos: [{ id: 'qwen2.5:7b', descricao: 'Bom em português; ocupa cerca de 5 GB.' }, { id: 'llama3.1:8b', descricao: 'Uso geral; ocupa cerca de 5 GB.' }] },
  { nome: 'lmstudio', rotulo: 'LM Studio (local)', exigeChave: false, urlPersonalizada: true, cor: '#6d28d9', descricao: 'Modelos abertos rodando no LM Studio.', local: true, modelos: [] },
]

export const provedorDoCatalogo = (nome: string) => CATALOGO_PROVEDORES.find(p => p.nome === nome.toLowerCase())

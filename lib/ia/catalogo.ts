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
  /** Passo a passo para conseguir a chave (ou o endereço) que a tela pede. */
  guia: GuiaProvedor
}

export interface GuiaProvedor {
  /** Página do provedor onde a chave é criada (ou o site do programa, nos locais). */
  link: string
  passos: string[]
  /** Custo, plano gratuito ou cuidado de segurança que vale saber antes. */
  aviso?: string
}

const CUIDADO_CHAVE = 'A chave aparece uma única vez: copie e cole aqui na hora. Ela dá acesso à sua conta e gera custo; não envie por e-mail nem publique.'

export const CATALOGO_PROVEDORES: ProvedorCatalogo[] = [
  { nome: 'anthropic', rotulo: 'Anthropic (Claude)', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.anthropic.com', cor: '#d97757', descricao: 'Claude Sonnet, Opus e Haiku. Ótimo em textos longos e estrutura.', modelos: [{ id: 'claude-sonnet-5-5', descricao: 'Equilibrado entre qualidade e custo. Recomendado.' }, { id: 'claude-opus-5-5', descricao: 'O mais capaz, para mapas detalhados. Mais caro e mais lento.' }, { id: 'claude-haiku-5-5', descricao: 'Rápido e barato, para mapas simples.' }], guia: { link: 'https://console.anthropic.com/settings/keys', aviso: 'A API é cobrada por uso, à parte da assinatura do Claude (claude.ai). ' + CUIDADO_CHAVE, passos: [
    'Acesse console.anthropic.com e entre (ou crie uma conta com seu e-mail).',
    'Em Settings → Billing, adicione um cartão e compre créditos. Sem crédito a chave não funciona.',
    'Abra Settings → API keys e clique em Create Key.',
    'Dê um nome que lembre o uso (por exemplo, "Operum") e confirme.',
    'Copie a chave (começa com sk-ant-) e cole no campo Chave de API.',
  ] } },
  { nome: 'openai', rotulo: 'OpenAI', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.openai.com', cor: '#0d0d0d', descricao: 'GPT-5 e família. O mais conhecido.', modelos: [{ id: 'gpt-5', descricao: 'O mais capaz. Recomendado.' }, { id: 'gpt-5-mini', descricao: 'Rápido e barato, para mapas simples.' }], guia: { link: 'https://platform.openai.com/api-keys', aviso: 'A API é cobrada por uso, à parte da assinatura do ChatGPT. ' + CUIDADO_CHAVE, passos: [
    'Acesse platform.openai.com e entre com a sua conta (ou crie uma).',
    'Em Settings → Billing, adicione um cartão e crédito. Sem crédito a chave não funciona.',
    'Abra API keys e clique em Create new secret key.',
    'Dê um nome (por exemplo, "Operum"), escolha o projeto e confirme.',
    'Copie a chave (começa com sk-) e cole no campo Chave de API.',
  ] } },
  { nome: 'gemini', rotulo: 'Google Gemini', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'aistudio.google.com', cor: '#3d6ff0', descricao: 'Gemini Pro e Flash. Tem plano gratuito.', modelos: [{ id: 'gemini-2.5-flash', descricao: 'Rápido; funciona no plano gratuito. Recomendado.' }, { id: 'gemini-2.5-pro', descricao: 'O mais capaz; pode não estar disponível no plano gratuito.' }], guia: { link: 'https://aistudio.google.com/apikey', aviso: 'O plano gratuito tem limite de uso por minuto e por dia, e pode não incluir o modelo Pro. ' + CUIDADO_CHAVE, passos: [
    'Acesse aistudio.google.com e entre com uma conta Google.',
    'Clique em Get API key (Obter chave de API).',
    'Clique em Create API key e escolha um projeto do Google Cloud (ou deixe criar um novo).',
    'Copie a chave gerada (começa com AIza) e cole no campo Chave de API.',
  ] } },
  { nome: 'groq', rotulo: 'Groq', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.groq.com', cor: '#f55036', descricao: 'Modelos abertos (Llama) com respostas muito rápidas.', modelos: [{ id: 'llama-3.3-70b-versatile', descricao: 'Modelo aberto com respostas muito rápidas.' }], guia: { link: 'https://console.groq.com/keys', aviso: 'Tem plano gratuito com limites de uso. ' + CUIDADO_CHAVE, passos: [
    'Acesse console.groq.com e entre (ou crie uma conta).',
    'No menu, abra API Keys.',
    'Clique em Create API Key e dê um nome (por exemplo, "Operum").',
    'Copie a chave (começa com gsk_) e cole no campo Chave de API.',
  ] } },
  { nome: 'openrouter', rotulo: 'OpenRouter', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'openrouter.ai', cor: '#6467f2', descricao: 'Uma chave para dezenas de modelos de vários provedores.', modelos: [{ id: 'anthropic/claude-sonnet-5.5', descricao: 'Claude Sonnet pelo OpenRouter.' }, { id: 'openai/gpt-5', descricao: 'GPT-5 pelo OpenRouter.' }], guia: { link: 'https://openrouter.ai/keys', aviso: 'Você paga ao OpenRouter e ele repassa ao provedor do modelo. Os modelos gratuitos têm limites. ' + CUIDADO_CHAVE, passos: [
    'Acesse openrouter.ai e entre (ou crie uma conta).',
    'Em Credits, adicione crédito (necessário para os modelos pagos).',
    'Abra Keys e clique em Create Key.',
    'Dê um nome (por exemplo, "Operum"); se quiser, defina um limite de gasto.',
    'Copie a chave (começa com sk-or-) e cole no campo Chave de API.',
    'Em Modelo, use o nome completo do OpenRouter, como anthropic/claude-sonnet-5.5.',
  ] } },
  { nome: 'deepseek', rotulo: 'DeepSeek', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'platform.deepseek.com', cor: '#4d6bfe', descricao: 'Modelos de baixo custo.', modelos: [{ id: 'deepseek-chat', descricao: 'Uso geral, com baixo custo.' }], guia: { link: 'https://platform.deepseek.com/api_keys', aviso: 'A API é cobrada por uso, com recarga de saldo. ' + CUIDADO_CHAVE, passos: [
    'Acesse platform.deepseek.com e entre (ou crie uma conta).',
    'Em Top up, adicione saldo. Sem saldo a chave não funciona.',
    'Abra API keys e clique em Create new API key.',
    'Dê um nome (por exemplo, "Operum") e confirme.',
    'Copie a chave (começa com sk-) e cole no campo Chave de API.',
  ] } },
  { nome: 'mistral', rotulo: 'Mistral', exigeChave: true, urlPersonalizada: false, ondeObterChave: 'console.mistral.ai', cor: '#fa520f', descricao: 'Modelos europeus, abertos e comerciais.', modelos: [{ id: 'mistral-large-latest', descricao: 'O mais capaz da Mistral.' }], guia: { link: 'https://console.mistral.ai/api-keys', aviso: 'Há um plano gratuito de testes com limites; para uso contínuo ative o plano pago. ' + CUIDADO_CHAVE, passos: [
    'Acesse console.mistral.ai e entre (ou crie uma conta).',
    'Em Billing, escolha o plano (o gratuito de testes ou o pago, com cartão).',
    'Abra API keys e clique em Create new key.',
    'Dê um nome (por exemplo, "Operum") e confirme.',
    'Copie a chave e cole no campo Chave de API.',
  ] } },
  { nome: 'openai-compativel', rotulo: 'Compatível com OpenAI (URL própria)', exigeChave: false, urlPersonalizada: true, cor: '#64748b', descricao: 'Qualquer serviço com API no formato da OpenAI.', modelos: [], guia: { link: 'https://platform.openai.com/docs/api-reference', aviso: 'O endereço precisa estar liberado no servidor: o operador da plataforma inclui o host em IA_HOSTS_PERMITIDOS. Endereço fora da lista é recusado.', passos: [
    'No serviço que você usa (vLLM, LiteLLM, um provedor regional etc.), confirme que ele tem API no formato da OpenAI.',
    'Anote o endereço base da API. Costuma terminar em /v1, por exemplo https://meu-servico.com/v1.',
    'Se o serviço exige chave, gere-a no painel dele e cole em Chave de API. Sem chave, deixe em branco.',
    'Digite em Modelo o nome exato que o serviço espera.',
    'Peça ao operador da plataforma para liberar o host do endereço. Depois clique em Testar.',
  ] } },
  { nome: 'ollama', rotulo: 'Ollama (local)', exigeChave: false, urlPersonalizada: true, cor: '#111111', descricao: 'Modelos abertos no seu servidor, sem custo por uso.', local: true, modelos: [{ id: 'qwen2.5:7b', descricao: 'Bom em português; ocupa cerca de 5 GB.' }, { id: 'llama3.1:8b', descricao: 'Uso geral; ocupa cerca de 5 GB.' }], guia: { link: 'https://ollama.com/download', aviso: 'Roda no seu servidor, sem custo por uso, mas precisa de memória (cerca de 5 GB para os modelos sugeridos). O servidor do Operum precisa alcançar o endereço, e o operador da plataforma deve liberar o host em IA_HOSTS_PERMITIDOS.', passos: [
    'Instale o Ollama no computador ou servidor que vai rodar o modelo (ollama.com/download).',
    'No terminal, baixe o modelo: ollama pull qwen2.5:7b (ou o que escolher na lista de modelos).',
    'Confirme que o Ollama está ativo. Por padrão ele atende em http://localhost:11434.',
    'Se o Operum está em outro servidor, deixe o Ollama acessível pela rede (variável OLLAMA_HOST=0.0.0.0) e use o endereço dessa máquina.',
    'No campo URL do serviço, informe o endereço terminando em /v1, por exemplo http://servidor:11434/v1.',
    'Peça ao operador da plataforma para liberar o host. Depois clique em Testar.',
  ] } },
  { nome: 'lmstudio', rotulo: 'LM Studio (local)', exigeChave: false, urlPersonalizada: true, cor: '#6d28d9', descricao: 'Modelos abertos rodando no LM Studio.', local: true, modelos: [], guia: { link: 'https://lmstudio.ai', aviso: 'Roda no seu computador, sem custo por uso. O servidor do Operum precisa alcançar o endereço, e o operador da plataforma deve liberar o host em IA_HOSTS_PERMITIDOS.', passos: [
    'Instale o LM Studio (lmstudio.ai) e baixe um modelo pela aba de busca.',
    'Abra a aba Developer e carregue o modelo.',
    'Ative o servidor local (Start Server). Por padrão ele atende em http://localhost:1234.',
    'Em Modelo, digite o identificador exato que o LM Studio mostra para o modelo carregado.',
    'No campo URL do serviço, informe o endereço terminando em /v1, por exemplo http://localhost:1234/v1.',
    'Peça ao operador da plataforma para liberar o host. Depois clique em Testar.',
  ] } },
]

export const provedorDoCatalogo = (nome: string) => CATALOGO_PROVEDORES.find(p => p.nome === nome.toLowerCase())

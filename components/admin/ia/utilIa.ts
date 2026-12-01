/** "há 3 min", "há 2 h", "em 01/12". */
export function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.round((agora - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`
  return `em ${new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
}

/**
 * Nome mostrado na coluna "Conexão": o nome dado pela instituição ou, se for o automático
 * ("Provedor · modelo"), só o provedor, porque o modelo tem coluna própria.
 */
export function nomeExibicao(nome: string, rotulo: string, modelo: string): string {
  return nome === `${rotulo} · ${modelo}` ? rotulo : nome
}

export interface DadosConexaoIa {
  id?: string
  nome?: string
  provedor: string
  modelo: string
  apiKey?: string
  copiarChaveDe?: string
  baseUrl?: string
  maxTokens?: number | null
  ativo?: boolean
}

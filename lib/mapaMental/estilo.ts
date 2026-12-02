/**
 * Estilo do mapa mental (pedido do cliente, no formato do Mapify): formato dos tópicos, direção e
 * paleta valem para o mapa inteiro (gravados na raiz); cor e negrito, por tópico.
 */

export type Formato = 'blocos' | 'linhas'
export type Direcao = 'dois-lados' | 'direita'

export const PALETAS = {
  vivo: { rotulo: 'Vivas', cores: ['#6d4ee0', '#3b5bdb', '#0b9f6e', '#ea580c', '#7c3aed', '#0e7fa8', '#d9367a', '#b45309', '#4d7c0f', '#2563eb'] },
  mapify: { rotulo: 'Clássicas', cores: ['#4755d6', '#f26a2e', '#16a766', '#a24fd6', '#e0a100', '#e0457b', '#1398b5', '#7a8b1f'] },
  oceano: { rotulo: 'Oceano', cores: ['#0369a1', '#0f766e', '#1d4ed8', '#0891b2', '#4338ca', '#047857'] },
  terra: { rotulo: 'Terra', cores: ['#9a3412', '#854d0e', '#3f6212', '#7c2d12', '#a16207', '#166534'] },
  grafite: { rotulo: 'Grafite', cores: ['#334155', '#475569', '#1f2937', '#52525b'] },
} as const
export type Paleta = keyof typeof PALETAS

export interface EstiloMapa { formato: Formato; direcao: Direcao; paleta: Paleta }
export const ESTILO_PADRAO: EstiloMapa = { formato: 'blocos', direcao: 'dois-lados', paleta: 'vivo' }

/** Cores oferecidas para um tópico (valem para ele e para o que está abaixo). */
export const CORES_TOPICO = ['#4755d6', '#0b9f6e', '#ea580c', '#d9367a', '#7c3aed', '#0e7fa8', '#b45309', '#dc2626', '#334155'] as const

export function estiloDoMapa(raiz: { visual?: Partial<EstiloMapa> }): EstiloMapa {
  const v = raiz.visual ?? {}
  return {
    formato: v.formato === 'linhas' ? 'linhas' : ESTILO_PADRAO.formato,
    direcao: v.direcao === 'direita' ? 'direita' : ESTILO_PADRAO.direcao,
    paleta: v.paleta && v.paleta in PALETAS ? v.paleta : ESTILO_PADRAO.paleta,
  }
}

/** Cor escura o bastante para texto sobre branco, a partir da cor do ramo. */
export function escurecer(cor: string, quanto = 0.45): string {
  const n = parseInt(cor.slice(1), 16)
  const canal = (v: number) => Math.round(v * (1 - quanto))
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => canal(v).toString(16).padStart(2, '0')).join('')}`
}

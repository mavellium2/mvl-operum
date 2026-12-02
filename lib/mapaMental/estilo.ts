/**
 * Estilo do mapa mental (pedido do cliente, no formato do Mapify): estrutura, estilo dos tópicos,
 * cores, fonte, numeração e alinhamento valem para o mapa inteiro (gravados na raiz); cor e
 * formatação do texto, por tópico.
 */

export const ESTRUTURAS = {
  mapa: 'Mapa mental',
  logico: 'Gráfico lógico',
  arvore: 'Gráfico de árvore',
  tempo: 'Linha do tempo',
  peixe: 'Espinha de peixe',
  grade: 'Grade',
} as const
export type Estrutura = keyof typeof ESTRUTURAS

/** Como um tópico é desenhado: caixa (várias) ou texto apoiado na linha. */
export type Aparencia = 'escura' | 'escura-pilula' | 'contorno' | 'texto' | 'solido' | 'pilula' | 'suave' | 'linha' | 'sublinhado'
export type Traco = 'curva' | 'reta' | 'cotovelo'

interface DefinicaoFormato {
  rotulo: string
  /** Tema, ramos principais e demais níveis. */
  niveis: [Aparencia, Aparencia, Aparencia]
  tracos: [Traco, Traco]
  /** Espessura da ligação até os ramos principais e das demais. */
  espessuras: [number, number]
}

export const FORMATOS = {
  blocos: { rotulo: 'Blocos', niveis: ['escura', 'solido', 'suave'], tracos: ['curva', 'cotovelo'], espessuras: [2.5, 1.4] },
  linhas: { rotulo: 'Linhas', niveis: ['texto', 'linha', 'linha'], tracos: ['curva', 'curva'], espessuras: [1.6, 1.6] },
  contorno: { rotulo: 'Contorno', niveis: ['contorno', 'linha', 'linha'], tracos: ['curva', 'curva'], espessuras: [4, 1.6] },
  pilulas: { rotulo: 'Pílulas', niveis: ['escura-pilula', 'pilula', 'linha'], tracos: ['curva', 'curva'], espessuras: [2, 1.6] },
  angulos: { rotulo: 'Ângulos', niveis: ['texto', 'linha', 'linha'], tracos: ['reta', 'reta'], espessuras: [2.8, 2.4] },
  colchetes: { rotulo: 'Colchetes', niveis: ['escura', 'sublinhado', 'linha'], tracos: ['cotovelo', 'cotovelo'], espessuras: [1.2, 1.2] },
} satisfies Record<string, DefinicaoFormato>
export type Formato = keyof typeof FORMATOS

export type Direcao = 'direita' | 'esquerda'

export const PALETAS = {
  vivo: { rotulo: 'Vivas', cores: ['#6d4ee0', '#3b5bdb', '#0b9f6e', '#ea580c', '#7c3aed', '#0e7fa8', '#d9367a', '#b45309', '#4d7c0f', '#2563eb'] },
  mapify: { rotulo: 'Clássicas', cores: ['#4755d6', '#f26a2e', '#16a766', '#a24fd6', '#e0a100', '#e0457b', '#1398b5', '#7a8b1f'] },
  oceano: { rotulo: 'Oceano', cores: ['#0369a1', '#0f766e', '#1d4ed8', '#0891b2', '#4338ca', '#047857'] },
  terra: { rotulo: 'Terra', cores: ['#9a3412', '#854d0e', '#3f6212', '#7c2d12', '#a16207', '#166534'] },
  grafite: { rotulo: 'Grafite', cores: ['#334155', '#475569', '#1f2937', '#52525b'] },
  preto: { rotulo: 'Só preto', cores: ['#1f2433'] },
  azul: { rotulo: 'Só azul', cores: ['#4755d6'] },
  laranja: { rotulo: 'Só laranja', cores: ['#ea580c'] },
  verde: { rotulo: 'Só verde', cores: ['#0b9f6e'] },
  roxo: { rotulo: 'Só roxo', cores: ['#7c3aed'] },
} as const
export type Paleta = keyof typeof PALETAS

/** Cor de fundo da área do mapa; "cinza" é a do Mapify. */
export const FUNDOS = {
  cinza: { rotulo: 'Cinza', cor: '#f2f2f2' },
  branco: { rotulo: 'Branco', cor: '#ffffff' },
  creme: { rotulo: 'Creme', cor: '#faf6ec' },
  azul: { rotulo: 'Azul claro', cor: '#eef4fb' },
  lilas: { rotulo: 'Lilás', cor: '#f4f1fb' },
} as const
export type Fundo = keyof typeof FUNDOS

/** Fontes do mapa; as variáveis CSS são definidas em app/layout.tsx (next/font, sem pré-carga). */
export const FONTES = {
  padrao: { rotulo: 'Padrão do sistema', variavel: null, generica: 'sans-serif' },
  montserrat: { rotulo: 'Montserrat', variavel: '--font-mapa-montserrat', generica: 'sans-serif' },
  roboto: { rotulo: 'Roboto', variavel: '--font-mapa-roboto', generica: 'sans-serif' },
  arvo: { rotulo: 'Arvo', variavel: '--font-mapa-arvo', generica: 'serif' },
  serifada: { rotulo: 'Noto Serif', variavel: '--font-mapa-serifada', generica: 'serif' },
} as const
export type Fonte = keyof typeof FONTES

export type Tamanho = 'p' | 'g' | 'gg'
export const ESCALAS: Record<Tamanho, number> = { p: 0.85, g: 1.2, gg: 1.45 }

export interface EstiloMapa { estrutura: Estrutura; formato: Formato; direcao: Direcao; paleta: Paleta; fundo: Fundo; fonte: Fonte; numeracao: boolean; alinhar: boolean }
export const ESTILO_PADRAO: EstiloMapa = { estrutura: 'mapa', formato: 'blocos', direcao: 'direita', paleta: 'vivo', fundo: 'cinza', fonte: 'padrao', numeracao: false, alinhar: false }

/** O que pode estar gravado; "dois-lados" é o formato anterior à escolha de estrutura. */
export type VisualGravado = Partial<Omit<EstiloMapa, 'direcao'>> & { direcao?: Direcao | 'dois-lados' }

/** Cores oferecidas para um tópico (valem para ele e para o que está abaixo). */
export const CORES_TOPICO = ['#4755d6', '#0b9f6e', '#ea580c', '#d9367a', '#7c3aed', '#0e7fa8', '#b45309', '#dc2626', '#334155'] as const

const um = <T extends object>(tabela: T, valor: unknown, padrao: keyof T): keyof T =>
  typeof valor === 'string' && Object.hasOwn(tabela, valor) ? valor as keyof T : padrao

export function estiloDoMapa(raiz: { visual?: VisualGravado }): EstiloMapa {
  const v = raiz.visual ?? {}
  return {
    estrutura: um(ESTRUTURAS, v.estrutura ?? (v.direcao === 'direita' ? 'logico' : undefined), 'mapa'),
    formato: um(FORMATOS, v.formato, 'blocos'),
    direcao: v.direcao === 'esquerda' ? 'esquerda' : 'direita',
    paleta: um(PALETAS, v.paleta, 'vivo'),
    fundo: um(FUNDOS, v.fundo, 'cinza'),
    fonte: um(FONTES, v.fonte, 'padrao'),
    numeracao: !!v.numeracao,
    alinhar: !!v.alinhar,
  }
}

export const aparenciaDoNivel = (formato: Formato, nivel: number): Aparencia => FORMATOS[formato].niveis[Math.min(nivel, 2)]
/** Tópico sem caixa, apoiado na linha: a ligação chega pela base. */
export const naBase = (a: Aparencia) => a === 'linha' || a === 'sublinhado'
/** Espessura da linha sob o texto. */
export const espessuraDaBase = (formato: Formato, a: Aparencia) => (a === 'sublinhado' ? 3 : FORMATOS[formato].espessuras[1])

/** Cor escura o bastante para texto sobre branco, a partir da cor do ramo. */
export function escurecer(cor: string, quanto = 0.45): string {
  const n = parseInt(cor.slice(1), 16)
  const canal = (v: number) => Math.round(v * (1 - quanto))
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => canal(v).toString(16).padStart(2, '0')).join('')}`
}

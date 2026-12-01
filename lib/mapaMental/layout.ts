import type { NoMapa, SituacaoTopico } from './markdown'

/**
 * Layout do mapa mental: raiz no centro, ramos de 1º nível divididos entre direita e
 * esquerda pelo peso (altura da subárvore), filhos empilhados na vertical.
 * Coordenadas em px, origem no centro da raiz; (x, y) é o canto superior esquerdo do nó.
 */

export const CORES_RAMOS = ['#7c5cc4', '#2f7fd8', '#14967f', '#d9822b', '#d14d72', '#5b8c32', '#b8860b', '#3d6fa8', '#a0522d', '#8e44ad']

export interface Medida { w: number; h: number }
export type MedirTexto = (texto: string, nivel: number) => Medida

export interface NoPosicionado {
  id: string
  texto: string
  refs: string[]
  nivel: number
  lado: 'direita' | 'esquerda' | 'centro'
  cor: string
  x: number
  y: number
  w: number
  h: number
  temFilhos: boolean
  recolhido: boolean
  situacao?: SituacaoTopico
  /** Algum ramo acima foi descartado. */
  descartadoAcima: boolean
}

export interface Ligacao { id: string; de: string; para: string; cor: string; nivel: number; d: string }

export interface LayoutMapa {
  nos: NoPosicionado[]
  ligacoes: Ligacao[]
  limites: { minX: number; minY: number; maxX: number; maxY: number }
}

const ESTILO = [
  { fonte: 18, linha: 24, maxW: 260, padX: 36, padY: 24 },
  { fonte: 15, linha: 21, maxW: 230, padX: 28, padY: 18 },
  { fonte: 13, linha: 19, maxW: 250, padX: 16, padY: 12 },
]
export const estiloDoNivel = (nivel: number) => ESTILO[Math.min(nivel, ESTILO.length - 1)]

/** Estimativa sem DOM (servidor e testes): largura média de caractere ≈ 0,56 × fonte. */
export const medirPorEstimativa: MedirTexto = (texto, nivel) => {
  const e = estiloDoNivel(nivel)
  const larguraTexto = Math.max(texto.length, 1) * e.fonte * 0.56
  const util = e.maxW - e.padX
  const linhas = Math.max(1, Math.ceil(larguraTexto / util))
  return { w: Math.round(Math.min(e.maxW, larguraTexto + e.padX)), h: linhas * e.linha + e.padY }
}

const GAP_X = [0, 72, 44]
const GAP_Y = [0, 22, 10]
const gapX = (nivel: number) => GAP_X[Math.min(nivel, GAP_X.length - 1)]
const gapY = (nivel: number) => GAP_Y[Math.min(nivel, GAP_Y.length - 1)]

interface Caixa { no: NoMapa; nivel: number; medida: Medida; filhos: Caixa[]; altura: number; recolhido: boolean }

function montarCaixas(raiz: NoMapa, medir: MedirTexto, recolhidos: ReadonlySet<string>): Caixa {
  const criar = (no: NoMapa, nivel: number): Caixa => {
    const recolhido = recolhidos.has(no.id) && no.filhos.length > 0
    const filhos = recolhido ? [] : no.filhos.map(f => criar(f, nivel + 1))
    // A marca de triagem (✓) ocupa espaço ao lado do texto.
    const medida = medir(no.situacao === 'aceito' ? `✓ ${no.texto}` : no.texto, nivel)
    const somaFilhos = filhos.reduce((s, f) => s + f.altura, 0) + Math.max(0, filhos.length - 1) * gapY(nivel + 1)
    return { no, nivel, medida, filhos, altura: Math.max(medida.h, somaFilhos), recolhido }
  }
  return criar(raiz, 0)
}

/** Divide os ramos de 1º nível: direita recebe os primeiros até metade do peso. */
export function dividirLados(alturas: number[]): ('direita' | 'esquerda')[] {
  const total = alturas.reduce((s, a) => s + a, 0)
  let acumulado = 0
  const lados = alturas.map(a => {
    if (acumulado < total / 2) { acumulado += a; return 'direita' as const }
    return 'esquerda' as const
  })
  if (lados.length >= 2 && !lados.includes('esquerda')) lados[lados.length - 1] = 'esquerda'
  return lados
}

function curva(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`
}

export function calcularLayout(raiz: NoMapa, opcoes: { medir?: MedirTexto; recolhidos?: ReadonlySet<string> } = {}): LayoutMapa {
  const medir = opcoes.medir ?? medirPorEstimativa
  const arvore = montarCaixas(raiz, medir, opcoes.recolhidos ?? new Set())
  const nos: NoPosicionado[] = []
  const ligacoes: Ligacao[] = []

  const r = arvore.medida
  nos.push({ id: raiz.id, texto: raiz.texto, refs: raiz.refs, nivel: 0, lado: 'centro', cor: '#3b2f55', x: -r.w / 2, y: -r.h / 2, w: r.w, h: r.h, temFilhos: raiz.filhos.length > 0, recolhido: arvore.recolhido, descartadoAcima: false })

  const posicionar = (caixa: Caixa, pai: NoPosicionado, lado: 'direita' | 'esquerda', topo: number, cor: string) => {
    const descartadoAcima = pai.descartadoAcima || pai.situacao === 'descartado'
    const { w, h } = caixa.medida
    const x = lado === 'direita' ? pai.x + pai.w + gapX(caixa.nivel) : pai.x - gapX(caixa.nivel) - w
    const y = topo + (caixa.altura - h) / 2
    const no: NoPosicionado = { id: caixa.no.id, texto: caixa.no.texto, refs: caixa.no.refs, nivel: caixa.nivel, lado, cor, x, y, w, h, temFilhos: caixa.no.filhos.length > 0, recolhido: caixa.recolhido, situacao: caixa.no.situacao, descartadoAcima }
    nos.push(no)
    const [x1, x2] = lado === 'direita' ? [pai.x + pai.w, x] : [pai.x, x + w]
    ligacoes.push({ id: `${pai.id}>${no.id}`, de: pai.id, para: no.id, cor, nivel: caixa.nivel, d: curva(x1, pai.y + pai.h / 2, x2, y + h / 2) })
    empilhar(caixa, no, lado, cor)
  }
  const empilhar = (caixa: Caixa, no: NoPosicionado, lado: 'direita' | 'esquerda', cor: string) => {
    const g = gapY(caixa.nivel + 1)
    const total = caixa.filhos.reduce((s, f) => s + f.altura, 0) + Math.max(0, caixa.filhos.length - 1) * g
    let topo = no.y + no.h / 2 - total / 2
    for (const filho of caixa.filhos) { posicionar(filho, no, lado, topo, cor); topo += filho.altura + g }
  }

  const raizPos = nos[0]
  const lados = dividirLados(arvore.filhos.map(f => f.altura))
  for (const lado of ['direita', 'esquerda'] as const) {
    const ramos = arvore.filhos.map((f, i) => ({ f, i })).filter(({ i }) => lados[i] === lado)
    const g = gapY(1)
    const total = ramos.reduce((s, { f }) => s + f.altura, 0) + Math.max(0, ramos.length - 1) * g
    // Esquerda de baixo para cima, como no sentido horário do Mapify/Xmind.
    const ordem = lado === 'esquerda' ? [...ramos].reverse() : ramos
    let topo = -total / 2
    for (const { f, i } of ordem) { posicionar(f, raizPos, lado, topo, CORES_RAMOS[i % CORES_RAMOS.length]); topo += f.altura + g }
  }

  const limites = nos.reduce((l, n) => ({ minX: Math.min(l.minX, n.x), minY: Math.min(l.minY, n.y), maxX: Math.max(l.maxX, n.x + n.w), maxY: Math.max(l.maxY, n.y + n.h) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
  return { nos, ligacoes, limites }
}

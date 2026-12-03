import type { Decisao, NoMapa, Responsavel, SituacaoTopico } from './markdown'
import { aparenciaDoNivel, ESCALAS, estiloDoMapa, FORMATOS, naBase, PALETAS, type Aparencia, type EstiloMapa, type Formato, type Traco } from './estilo'
import { semNumeracao } from './numeracao'

/**
 * Layout do mapa mental nas estruturas do Mapify: mapa (dois lados), gráfico lógico, árvore,
 * linha do tempo, espinha de peixe e grade.
 * Coordenadas em px, origem no centro da raiz; (x, y) é o canto superior esquerdo do nó.
 */

export interface Medida { w: number; h: number }
export type MedirTexto = (texto: string, nivel: number, escala?: number) => Medida

export interface NoPosicionado {
  id: string
  texto: string
  /** O que aparece: sem a numeração digitada quando a numeração automática está ligada. */
  exibido: string
  /** Numeração automática ("1.", "1.2"). */
  numero?: string
  refs: string[]
  nivel: number
  lado: 'direita' | 'esquerda' | 'centro'
  aparencia: Aparencia
  cor: string
  x: number
  y: number
  w: number
  h: number
  temFilhos: boolean
  recolhido: boolean
  negrito?: boolean
  italico?: boolean
  sublinhado?: boolean
  riscado?: boolean
  maiusculas?: boolean
  /** Multiplicador do tamanho do texto. */
  escala: number
  situacao?: SituacaoTopico
  motivo?: string
  decisao?: Decisao
  nota?: string
  responsavel?: Responsavel
  /** Comentários do tópico. */
  comentarios: number
  /** Já foi levado para a EAP. */
  naEap?: boolean
  /** Algum ramo acima foi descartado. */
  descartadoAcima: boolean
}

export interface Ligacao { id: string; de: string; para: string; cor: string; nivel: number; espessura: number; d: string }
export interface Moldura { id: string; x: number; y: number; w: number; h: number; cor: string }

export interface LayoutMapa {
  nos: NoPosicionado[]
  ligacoes: Ligacao[]
  /** Fundos das colunas (estrutura em grade). */
  molduras: Moldura[]
  limites: { minX: number; minY: number; maxX: number; maxY: number }
}

/** Medidas do Mapify: tema grande, ramos em pílula, tópicos pequenos e compactos. */
const CAIXAS = [
  { fonte: 20, linha: 26, maxW: 320, padX: 44, padY: 30 },
  { fonte: 13, linha: 18, maxW: 230, padX: 26, padY: 14 },
  { fonte: 11.5, linha: 15, maxW: 240, padX: 14, padY: 7 },
]
/** Texto sem caixa, apoiado sobre a linha do ramo; cabem frases mais longas. */
const LINHAS = [
  { fonte: 20, linha: 26, maxW: 250, padX: 24, padY: 20 },
  { fonte: 14, linha: 19, maxW: 250, padX: 12, padY: 10 },
  { fonte: 11.5, linha: 15.5, maxW: 250, padX: 10, padY: 9 },
]
export function estiloDoNivel(nivel: number, formato: Formato = 'blocos') {
  const a = aparenciaDoNivel(formato, nivel)
  const base = (naBase(a) || a === 'texto' ? LINHAS : CAIXAS)[Math.min(nivel, 2)]
  return a === 'pilula' ? { ...base, padX: base.padX + 12, maxW: base.maxW + 12 } : base
}

/**
 * O que ocupa a linha do tópico: a numeração, o texto, a marca ✓, o ícone de fontes e a etiqueta EAP.
 * Sem as etiquetas na conta, o tópico crescia no navegador e a ligação e a bolinha desencontravam.
 */
export function textoParaMedir(no: Pick<NoMapa, 'texto' | 'refs' | 'situacao' | 'eap' | 'negrito' | 'maiusculas' | 'nota' | 'responsavel'>, numero?: string, comentarios = 0): string {
  const marca = `${no.situacao === 'aceito' ? '✓✓ ' : ''}${no.negrito ? ' ' : ''}`
  // As citações são um ícone só (com o número, quando há mais de uma).
  const citacao = no.refs.length ? [no.refs.length > 1 ? String(no.refs.length) : ''] : []
  const etiquetas = [...citacao, ...(no.eap ? ['EAP'] : [])].map(r => ` ${r}  `).join('')
  // Nota, comentários e responsável formam uma etiqueta só.
  const equipe = `${no.nota ? ' ' : ''}${comentarios ? ` ${comentarios}` : ''}${no.responsavel ? '  ' : ''}`
  const marcasDaEquipe = equipe ? ` ${equipe} ` : ''
  const texto = numero ? `${numero} ${semNumeracao(no.texto)}` : no.texto
  return `${marca}${no.maiusculas ? texto.toUpperCase() : texto}${etiquetas}${marcasDaEquipe}`
}

/** Estimativa sem DOM (servidor e testes): largura média de caractere ≈ 0,56 × fonte. */
export const estimativaPara = (formato: Formato): MedirTexto => (texto, nivel, escala = 1) => {
  const e = estiloDoNivel(nivel, formato)
  const larguraTexto = Math.max(texto.length, 1) * e.fonte * escala * 0.56
  const util = e.maxW - e.padX
  const linhas = Math.max(1, Math.ceil(larguraTexto / util))
  return { w: Math.round(Math.min(e.maxW, larguraTexto + e.padX)), h: Math.round(linhas * e.linha * escala + e.padY) }
}

export const medirPorEstimativa: MedirTexto = estimativaPara('blocos')

/** Folga no lado da bolinha de recolher, para o texto não ficar sob ela. */
export const FOLGA_BOLA = 10

/** Numeração por posição na árvore: "1.", "1.1", "1.1.1". */
export function numerar(raiz: NoMapa): Map<string, string> {
  const numeros = new Map<string, string>()
  const visitar = (no: NoMapa, prefixo: string) => no.filhos.forEach((f, i) => {
    const n = prefixo ? `${prefixo}.${i + 1}` : `${i + 1}`
    numeros.set(f.id, prefixo ? n : `${n}.`)
    visitar(f, n)
  })
  visitar(raiz, '')
  return numeros
}

interface Caixa { no: NoMapa; nivel: number; numero?: string; medida: Medida; filhos: Caixa[]; altura: number; recolhido: boolean }

function montarCaixas(raiz: NoMapa, estilo: EstiloMapa, medir: MedirTexto, recolhidos: ReadonlySet<string>, gapY: (nivel: number) => number, comentarios: Record<string, number>): Caixa {
  const numeros = estilo.numeracao ? numerar(raiz) : null
  const larguras: number[] = []
  const criar = (no: NoMapa, nivel: number): Caixa => {
    const recolhido = recolhidos.has(no.id) && no.filhos.length > 0
    const numero = numeros?.get(no.id)
    const medida = { ...medir(textoParaMedir(no, numero, comentarios[no.id]), nivel, no.tamanho ? ESCALAS[no.tamanho] : 1) }
    if (nivel > 0 && no.filhos.length) medida.w += FOLGA_BOLA
    larguras[nivel] = Math.max(larguras[nivel] ?? 0, medida.w)
    return { no, nivel, numero, medida, filhos: recolhido ? [] : no.filhos.map(f => criar(f, nivel + 1)), altura: 0, recolhido }
  }
  const arvore = criar(raiz, 0)
  const fechar = (c: Caixa) => {
    // Alinhamento justificado: todos os tópicos de um nível com a mesma largura.
    if (estilo.alinhar && c.nivel > 0) c.medida.w = larguras[c.nivel]
    c.filhos.forEach(fechar)
    const somaFilhos = c.filhos.reduce((s, f) => s + f.altura, 0) + Math.max(0, c.filhos.length - 1) * gapY(c.nivel + 1)
    c.altura = Math.max(c.medida.h, somaFilhos)
  }
  fechar(arvore)
  return arvore
}

/**
 * Divide os ramos de 1º nível mantendo a ordem: os primeiros à direita, no corte em que o lado
 * mais alto fica o menor possível (mapa mais baixo abre com mais zoom).
 */
export function dividirLados(alturas: number[]): ('direita' | 'esquerda')[] {
  const total = alturas.reduce((s, a) => s + a, 0)
  let corte = alturas.length, melhor = Infinity, acumulado = 0
  for (let k = 1; k < alturas.length; k++) {
    acumulado += alturas[k - 1]
    const maior = Math.max(acumulado, total - acumulado)
    if (maior <= melhor) { melhor = maior; corte = k }
  }
  return alturas.map((_, i) => (i < corte ? 'direita' : 'esquerda'))
}

/** Curva suave. */
function curva(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`
}

/** Trechos retos: sai na horizontal, corta na diagonal e chega na horizontal. */
function reta(x1: number, y1: number, x2: number, y2: number): string {
  const passo = Math.min(14, Math.abs(x2 - x1) / 4) * (x2 >= x1 ? 1 : -1)
  return `M${x1},${y1} H${x1 + passo} L${x2 - passo},${y2} H${x2}`
}

/** "Colchete" do Mapify, com a linha vertical perto do pai e cantos arredondados. */
export function cotovelo(x1: number, y1: number, x2: number, y2: number): string {
  const dir = x2 >= x1 ? 1 : -1
  const mx = x1 + dir * Math.min(10, Math.abs(x2 - x1) / 2)
  const dy = y2 - y1
  if (Math.abs(dy) < 1) return `M${x1},${y1} H${x2}`
  const v = dy > 0 ? 1 : -1
  const r = Math.min(5, Math.abs(dy) / 2, Math.abs(mx - x1))
  return `M${x1},${y1} H${mx - dir * r} Q${mx},${y1} ${mx},${y1 + v * r} V${y2 - v * r} Q${mx},${y2} ${mx + dir * r},${y2} H${x2}`
}

const TRACOS: Record<Traco, typeof curva> = { curva, reta, cotovelo }

/** Recuo dos subtópicos nas estruturas em lista (árvore, linha do tempo, espinha, grade). */
const RECUO = 26
const GAP_LISTA = 8
const alturaEmLista = (c: Caixa): number => c.medida.h + c.filhos.reduce((s, f) => s + GAP_LISTA + alturaEmLista(f), 0)
const larguraEmLista = (c: Caixa): number => Math.max(c.medida.w, ...c.filhos.map(f => RECUO + larguraEmLista(f)))

export function calcularLayout(raiz: NoMapa, opcoes: { medir?: MedirTexto; recolhidos?: ReadonlySet<string>; comentarios?: Record<string, number> } = {}): LayoutMapa {
  const estilo = estiloDoMapa(raiz)
  const { formato, estrutura, paleta } = estilo
  const definicao = FORMATOS[formato]
  const cores: readonly string[] = PALETAS[paleta].cores
  const semCaixa = (nivel: number) => naBase(aparenciaDoNivel(formato, nivel))
  const gapX = (nivel: number) => (nivel === 1 ? (semCaixa(1) ? 90 : 96) : semCaixa(nivel) ? 46 : 24)
  const gapY = (nivel: number) => (nivel === 1 ? (semCaixa(1) ? 28 : 18) : semCaixa(nivel) ? 8 : 4)
  const medir = opcoes.medir ?? estimativaPara(formato)
  const arvore = montarCaixas(raiz, estilo, medir, opcoes.recolhidos ?? new Set(), gapY, opcoes.comentarios ?? {})
  const nos: NoPosicionado[] = []
  const ligacoes: Ligacao[] = []
  const molduras: Moldura[] = []

  const criarNo = (caixa: Caixa, x: number, y: number, lado: NoPosicionado['lado'], cor: string, pai: NoPosicionado | null): NoPosicionado => {
    const n = caixa.no
    const no: NoPosicionado = {
      id: n.id, texto: n.texto, exibido: caixa.numero ? semNumeracao(n.texto) : n.texto, numero: caixa.numero, refs: n.refs,
      nivel: caixa.nivel, lado, aparencia: aparenciaDoNivel(formato, caixa.nivel), cor, x, y, w: caixa.medida.w, h: caixa.medida.h,
      temFilhos: n.filhos.length > 0, recolhido: caixa.recolhido, negrito: n.negrito, italico: n.italico, sublinhado: n.sublinhado,
      riscado: n.riscado, maiusculas: n.maiusculas, escala: n.tamanho ? ESCALAS[n.tamanho] : 1, situacao: pai ? n.situacao : undefined, motivo: n.motivo, decisao: n.decisao,
      descartadoAcima: !!pai && (pai.descartadoAcima || pai.situacao === 'descartado'), naEap: !!pai && !!n.eap, nota: n.nota, responsavel: n.responsavel, comentarios: opcoes.comentarios?.[n.id] ?? 0,
    }
    nos.push(no)
    return no
  }
  const ligar = (de: NoPosicionado, para: NoPosicionado, d: string) =>
    ligacoes.push({ id: `${de.id}>${para.id}`, de: de.id, para: para.id, cor: para.cor, nivel: para.nivel, espessura: definicao.espessuras[para.nivel === 1 ? 0 : 1], d })
  /** Altura em que a ligação toca o tópico: pela base (linha sob o texto) ou pelo meio. */
  const ancora = (n: NoPosicionado) => (naBase(n.aparencia) ? n.y + n.h : n.y + n.h / 2)

  const r = arvore.medida
  const raizPos = criarNo(arvore, -r.w / 2, -r.h / 2, 'centro', raiz.cor ?? '#3b2f55', null)
  const corDe = (c: Caixa, herdada: string) => c.no.cor ?? herdada
  const corDoRamo = (i: number) => cores[i % cores.length]

  // ── Mapa e gráfico lógico: ramos lado a lado, filhos centrados no pai ──
  const posicionar = (caixa: Caixa, pai: NoPosicionado, lado: 'direita' | 'esquerda', topo: number, herdada: string) => {
    const cor = corDe(caixa, herdada)
    const x = lado === 'direita' ? pai.x + pai.w + gapX(caixa.nivel) : pai.x - gapX(caixa.nivel) - caixa.medida.w
    const no = criarNo(caixa, x, topo + (caixa.altura - caixa.medida.h) / 2, lado, cor, pai)
    const [x1, x2] = lado === 'direita' ? [pai.x + pai.w, x] : [pai.x, x + no.w]
    ligar(pai, no, TRACOS[definicao.tracos[caixa.nivel === 1 ? 0 : 1]](x1, ancora(pai), x2, ancora(no)))
    const g = gapY(caixa.nivel + 1)
    const total = caixa.filhos.reduce((s, f) => s + f.altura, 0) + Math.max(0, caixa.filhos.length - 1) * g
    let proximo = no.y + no.h / 2 - total / 2
    for (const filho of caixa.filhos) { posicionar(filho, no, lado, proximo, cor); proximo += filho.altura + g }
  }

  // ── Listas com recuo: subtópicos abaixo (sentido 1) ou acima (sentido -1) do pai ──
  const listar = (caixa: Caixa, no: NoPosicionado, sentido: 1 | -1, comLigacoes: boolean, recuo: number) => {
    // Para cima, os blocos são empilhados do último para o primeiro, e cada um continua se lendo
    // de cima para baixo.
    const filhos = sentido === 1 ? caixa.filhos : [...caixa.filhos].reverse()
    let cursor = sentido === 1 ? no.y + no.h + GAP_LISTA : no.y - GAP_LISTA
    for (const filho of filhos) {
      const y = sentido === 1 ? cursor : cursor - alturaEmLista(filho)
      const n = criarNo(filho, no.x + recuo, y, 'direita', corDe(filho, no.cor), no)
      if (comLigacoes) {
        const x = no.x + 10, partida = sentido === 1 ? no.y + no.h : no.y, chegada = ancora(n)
        const raio = Math.min(6, Math.abs(chegada - partida), recuo - 10)
        ligar(no, n, `M${x},${partida} V${chegada - sentido * raio} Q${x},${chegada} ${x + raio},${chegada} H${n.x}`)
      }
      listar(filho, n, 1, comLigacoes, recuo)
      cursor += sentido * (alturaEmLista(filho) + GAP_LISTA)
    }
  }

  const ramos = arvore.filhos
  if (estrutura === 'mapa' || estrutura === 'logico') {
    const lados = estrutura === 'logico' ? ramos.map(() => estilo.direcao) : dividirLados(ramos.map(f => f.altura + gapY(1)))
    for (const lado of ['direita', 'esquerda'] as const) {
      const doLado = ramos.map((f, i) => ({ f, i })).filter(({ i }) => lados[i] === lado)
      const g = gapY(1)
      const total = doLado.reduce((s, { f }) => s + f.altura, 0) + Math.max(0, doLado.length - 1) * g
      // No mapa, a esquerda vai de baixo para cima, como no sentido horário do Mapify/Xmind.
      if (estrutura === 'mapa' && lado === 'esquerda') doLado.reverse()
      let topo = -total / 2
      for (const { f, i } of doLado) { posicionar(f, raizPos, lado, topo, corDoRamo(i)); topo += f.altura + g }
    }
  } else if (estrutura === 'arvore') {
    const GAP = 36
    const total = ramos.reduce((s, f) => s + larguraEmLista(f), 0) + Math.max(0, ramos.length - 1) * GAP
    const y = r.h / 2 + 56, meio = r.h / 2 + 28
    let x = -total / 2
    ramos.forEach((f, i) => {
      const no = criarNo(f, x, y, 'direita', corDe(f, corDoRamo(i)), raizPos)
      ligar(raizPos, no, `M0,${r.h / 2} V${meio} H${no.x + no.w / 2} V${no.y}`)
      listar(f, no, 1, true, RECUO)
      x += larguraEmLista(f) + GAP
    })
    // Tronco neutro por cima: sem ele, o trecho comum ficava com a cor do último ramo.
    if (ramos.length) ligacoes.push({ id: 'tronco', de: raizPos.id, para: raizPos.id, cor: '#475569', nivel: 1, espessura: definicao.espessuras[0] + 0.4, d: `M0,${r.h / 2} V${meio}` })
  } else if (estrutura === 'tempo') {
    let x = r.w / 2 + 56, anterior = raizPos
    ramos.forEach((f, i) => {
      const no = criarNo(f, x, -f.medida.h / 2, 'direita', corDe(f, corDoRamo(i)), raizPos)
      ligar(raizPos, no, `M${anterior.x + anterior.w},0 H${no.x}`)
      listar(f, no, 1, true, RECUO)
      x += Math.max(larguraEmLista(f) + 36, no.w + 48)
      anterior = no
    })
  } else if (estrutura === 'peixe') {
    // Cabeça (tema) à direita; ramos alternam acima e abaixo da espinha.
    const AFASTAMENTO = 58
    let direita = -r.w / 2 - 40
    for (let i = 0; i < ramos.length; i += 2) {
      const par = ramos.slice(i, i + 2)
      const largura = Math.max(...par.map(larguraEmLista), 90)
      const x = direita - largura
      par.forEach((f, j) => {
        const sentido = j === 0 ? -1 : 1
        const y = sentido === 1 ? AFASTAMENTO : -AFASTAMENTO - f.medida.h
        const no = criarNo(f, x, y, 'direita', corDe(f, corDoRamo(i + j)), raizPos)
        ligar(raizPos, no, `M${x + 56},0 L${x + 16},${sentido * AFASTAMENTO}`)
        listar(f, no, sentido, true, RECUO)
      })
      direita = x - 40
    }
    if (ramos.length) {
      const fim = direita + 40 + 56
      ligacoes.push({ id: 'espinha', de: raizPos.id, para: raizPos.id, cor: '#475569', nivel: 1, espessura: 2.5, d: `M${-r.w / 2},0 H${fim}` })
    }
  } else {
    // Grade: uma coluna por ramo, até quatro por fileira.
    const POR_FILEIRA = 4, GAP = 18, PAD = 12, INDENTO = 14
    let y = r.h / 2 + 32
    for (let i = 0; i < ramos.length; i += POR_FILEIRA) {
      const fileira = ramos.slice(i, i + POR_FILEIRA)
      const larguraDe = (c: Caixa, nivel = 0): number => Math.max(c.medida.w + nivel * INDENTO, ...c.filhos.map(f => larguraDe(f, nivel + 1)))
      const larguras = fileira.map(f => Math.max(larguraDe(f), 150))
      const altura = Math.max(...fileira.map(alturaEmLista))
      const total = larguras.reduce((s, w) => s + w + PAD * 2, 0) + (fileira.length - 1) * GAP
      let x = -total / 2
      fileira.forEach((f, j) => {
        const cor = corDe(f, corDoRamo(i + j))
        molduras.push({ id: f.no.id, x, y, w: larguras[j] + PAD * 2, h: altura + PAD * 2, cor })
        const no = criarNo(f, x + PAD, y + PAD, 'direita', cor, raizPos)
        no.w = larguras[j]
        listar(f, no, 1, false, INDENTO)
        x += larguras[j] + PAD * 2 + GAP
      })
      y += altura + PAD * 2 + GAP
    }
  }

  const limites = [...nos, ...molduras].reduce((l, n) => ({ minX: Math.min(l.minX, n.x), minY: Math.min(l.minY, n.y), maxX: Math.max(l.maxX, n.x + n.w), maxY: Math.max(l.maxY, n.y + n.h) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })
  return { nos, ligacoes, molduras, limites }
}

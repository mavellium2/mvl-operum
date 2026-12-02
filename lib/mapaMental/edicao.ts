import type { NoMapa, SituacaoTopico } from './markdown'
import { estiloDoMapa, type EstiloMapa } from './estilo'

/**
 * Edição do mapa mental (SDD mapa-mental-ia, fase 3). Funções puras e imutáveis sobre a
 * árvore com ids estáveis (não dependem da posição), e serialização de volta para Markdown.
 */

let sequencia = 0
export const novoId = (prefixo = 'n') => `${prefixo}${Date.now().toString(36)}${(sequencia++).toString(36)}`

/** Troca os ids por posição ("0.1.2") por ids estáveis, para editar sem trocar as chaves. */
export function comIdsEstaveis(no: NoMapa, prefixo = 'n'): NoMapa {
  return { ...no, id: novoId(prefixo), filhos: no.filhos.map(f => comIdsEstaveis(f, prefixo)) }
}

export function buscar(raiz: NoMapa, id: string): NoMapa | null {
  const pilha = [raiz]
  while (pilha.length) {
    const n = pilha.pop()!
    if (n.id === id) return n
    pilha.push(...n.filhos)
  }
  return null
}

/** Caminho de ids da raiz até o nó (inclusive); vazio se não existir. */
export function caminho(raiz: NoMapa, id: string): NoMapa[] {
  if (raiz.id === id) return [raiz]
  for (const f of raiz.filhos) {
    const c = caminho(f, id)
    if (c.length) return [raiz, ...c]
  }
  return []
}

export function pai(raiz: NoMapa, id: string): NoMapa | null {
  const c = caminho(raiz, id)
  return c.length >= 2 ? c[c.length - 2] : null
}

/** Índices na árvore ("0.2.1"), o mesmo id que `markdownParaArvore` dá ao Markdown serializado. */
export function idPosicional(raiz: NoMapa, id: string): string | null {
  const c = caminho(raiz, id)
  if (!c.length) return null
  return ['0', ...c.slice(1).map((n, i) => String(c[i].filhos.indexOf(n)))].join('.')
}

function mapear(raiz: NoMapa, id: string, fn: (no: NoMapa) => NoMapa): NoMapa {
  if (raiz.id === id) return fn(raiz)
  let mudou = false
  const filhos = raiz.filhos.map(f => {
    const novo = mapear(f, id, fn)
    if (novo !== f) mudou = true
    return novo
  })
  return mudou ? { ...raiz, filhos } : raiz
}

export function editarTexto(raiz: NoMapa, id: string, texto: string): NoMapa {
  const limpo = texto.replace(/\s+/g, ' ').trim()
  if (!limpo) return raiz
  return mapear(raiz, id, n => (n.texto === limpo ? n : { ...n, texto: limpo }))
}

export function adicionarFilho(raiz: NoMapa, paiId: string, texto = 'Novo tópico', indice?: number): { raiz: NoMapa; id: string } {
  const novo: NoMapa = { id: novoId(), texto, refs: [], filhos: [] }
  const r = mapear(raiz, paiId, n => {
    const filhos = [...n.filhos]
    filhos.splice(indice ?? filhos.length, 0, novo)
    return { ...n, filhos }
  })
  return { raiz: r, id: r === raiz ? '' : novo.id }
}

/** Irmão logo depois do nó; na raiz, vira filho. */
export function adicionarIrmao(raiz: NoMapa, id: string, texto = 'Novo tópico'): { raiz: NoMapa; id: string } {
  const p = pai(raiz, id)
  if (!p) return adicionarFilho(raiz, id, texto)
  return adicionarFilho(raiz, p.id, texto, p.filhos.findIndex(f => f.id === id) + 1)
}

export function remover(raiz: NoMapa, id: string): NoMapa {
  const p = pai(raiz, id)
  if (!p) return raiz
  return mapear(raiz, p.id, n => ({ ...n, filhos: n.filhos.filter(f => f.id !== id) }))
}

/** Move o nó para ser filho de `destinoId` na posição `indice` (fim, se omitido). */
export function mover(raiz: NoMapa, id: string, destinoId: string, indice?: number): NoMapa {
  const no = buscar(raiz, id)
  if (!no || id === raiz.id || id === destinoId || buscar(no, destinoId)) return raiz
  const semNo = remover(raiz, id)
  return mapear(semNo, destinoId, n => {
    const filhos = [...n.filhos]
    filhos.splice(Math.min(indice ?? filhos.length, filhos.length), 0, no)
    return { ...n, filhos }
  })
}

/** Troca a ordem com o irmão anterior (-1) ou o seguinte (+1). */
export function moverEntreIrmaos(raiz: NoMapa, id: string, delta: -1 | 1): NoMapa {
  const p = pai(raiz, id)
  if (!p) return raiz
  const i = p.filhos.findIndex(f => f.id === id)
  const j = i + delta
  if (j < 0 || j >= p.filhos.length) return raiz
  return mapear(raiz, p.id, n => {
    const filhos = [...n.filhos]
    ;[filhos[i], filhos[j]] = [filhos[j], filhos[i]]
    return { ...n, filhos }
  })
}

export function substituir(raiz: NoMapa, id: string, novo: NoMapa): NoMapa {
  return mapear(raiz, id, () => novo)
}

export function anexarFilhos(raiz: NoMapa, id: string, novos: NoMapa[]): NoMapa {
  if (!novos.length) return raiz
  return mapear(raiz, id, n => ({ ...n, filhos: [...n.filhos, ...novos] }))
}

const MARCA: Record<SituacaoTopico, string> = { aceito: '[x] ', descartado: '[-] ' }
const linha = (no: NoMapa) => `${no.situacao ? MARCA[no.situacao] : ''}${no.texto}${no.refs.length ? ` [${no.refs.join(', ')}]` : ''}`

/** Triagem: marca o tópico (ou limpa, com `undefined`). A raiz não é triada. */
export function definirSituacao(raiz: NoMapa, id: string, situacao: SituacaoTopico | undefined): NoMapa {
  if (id === raiz.id) return raiz
  return mapear(raiz, id, n => {
    if (n.situacao === situacao) return n
    const { situacao: _anterior, ...resto } = n
    return situacao ? { ...resto, situacao } : resto
  })
}

/** Sem os ramos descartados (filtro "Ocultar descartados"). */
export function semDescartados(no: NoMapa): NoMapa {
  const filhos = no.filhos.filter(f => f.situacao !== 'descartado')
  const novos = filhos.map(semDescartados)
  return filhos.length === no.filhos.length && novos.every((f, i) => f === no.filhos[i]) ? no : { ...no, filhos: novos }
}

/** Estilo do mapa inteiro (formato, direção, paleta), gravado na raiz. */
export function definirVisual(raiz: NoMapa, parte: Partial<EstiloMapa>): NoMapa {
  const atual = estiloDoMapa(raiz)
  const visual = { ...atual, ...parte }
  return visual.formato === atual.formato && visual.direcao === atual.direcao && visual.paleta === atual.paleta && raiz.visual ? raiz : { ...raiz, visual }
}

/** Cor (ou volta à da paleta, com `undefined`) e negrito de um tópico. */
export function definirDestaque(raiz: NoMapa, id: string, parte: { cor?: string | null; negrito?: boolean }): NoMapa {
  return mapear(raiz, id, n => {
    const cor = parte.cor === undefined ? n.cor : parte.cor ?? undefined
    const negrito = parte.negrito ?? n.negrito
    if (cor === n.cor && !!negrito === !!n.negrito) return n
    const { cor: _cor, negrito: _negrito, ...resto } = n
    return { ...resto, ...(cor ? { cor } : {}), ...(negrito ? { negrito: true } : {}) }
  })
}

export interface ResumoTriagem { total: number; aceitos: number; descartados: number; pendentes: number }

/**
 * Progresso da triagem, sem contar a raiz. Tópicos abaixo de um ramo descartado contam
 * como descartados; abaixo de um aceito sem marca própria, como pendentes.
 */
export function resumoTriagem(raiz: NoMapa): ResumoTriagem {
  const r: ResumoTriagem = { total: 0, aceitos: 0, descartados: 0, pendentes: 0 }
  const visitar = (no: NoMapa, descartadoAcima: boolean) => {
    const descartado = descartadoAcima || no.situacao === 'descartado'
    r.total++
    if (descartado) r.descartados++
    else if (no.situacao === 'aceito') r.aceitos++
    else r.pendentes++
    for (const f of no.filhos) visitar(f, descartado)
  }
  for (const f of raiz.filhos) visitar(f, false)
  return r
}

/** Árvore → Markdown no mesmo formato que a IA usa (# raiz, ## ramos, ### sub-ramos, listas abaixo). */
export function arvoreParaMarkdown(raiz: NoMapa): string {
  const saida: string[] = [`# ${linha(raiz)}`]
  const visitar = (no: NoMapa, prof: number) => {
    if (prof <= 2) saida.push(`${'#'.repeat(prof + 1)} ${linha(no)}`)
    else saida.push(`${'  '.repeat(prof - 3)}- ${linha(no)}`)
    for (const f of no.filhos) visitar(f, prof + 1)
  }
  for (const f of raiz.filhos) visitar(f, 1)
  return saida.join('\n') + '\n'
}

/** Subárvore como lista Markdown (contexto para as ações de IA por ramo). */
export function ramoParaLista(no: NoMapa, prof = 0): string {
  return [`${'  '.repeat(prof)}- ${linha(no)}`, ...no.filhos.map(f => ramoParaLista(f, prof + 1))].join('\n')
}

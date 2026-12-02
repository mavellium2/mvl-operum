/**
 * Markdown hierárquico da IA → árvore do mapa mental (SDD mapa-mental-ia, seção 5).
 * Tolera texto parcial (streaming): a última linha pode estar incompleta.
 * Ids são o caminho na árvore ("0.1.2"), estáveis enquanto o texto cresce.
 */

/** Triagem da equipe: o tópico entra no projeto ou foi descartado. Ausente = a analisar. */
import type { Tamanho, VisualGravado } from './estilo'

export type SituacaoTopico = 'aceito' | 'descartado'

/** Quem decidiu a triagem e quando (carimbado pelo servidor). */
export interface Decisao { porId: string; por: string; em: string }

export interface Responsavel { id: string; nome: string }

export interface NoMapa {
  id: string
  texto: string
  /** Citações das fontes ("F1", "F3"). */
  refs: string[]
  filhos: NoMapa[]
  situacao?: SituacaoTopico
  /** Por que entra ou não (obrigatório na tela ao descartar). */
  motivo?: string
  decisao?: Decisao
  /** Anotação curta da equipe sobre o tópico. */
  nota?: string
  /** Pessoa do projeto encarregada de analisar o tópico. */
  responsavel?: Responsavel
  /** Tópico já levado para a EAP: nó criado e quando. */
  eap?: { noId: string; em: string }
  /** Cor do tópico (e do que está abaixo), no lugar da cor da paleta. */
  cor?: string
  negrito?: boolean
  italico?: boolean
  sublinhado?: boolean
  riscado?: boolean
  maiusculas?: boolean
  /** Tamanho do texto; ausente = o do nível. */
  tamanho?: Tamanho
  /** Estilo do mapa inteiro; só na raiz. */
  visual?: VisualGravado
}

/** Marca de triagem no início do texto: "[x]" entra no projeto, "[-]" descartado. */
const RE_SITUACAO = /^\[(x|X|-|~| )\]\s+/
export function lerSituacao(bruto: string): { resto: string; situacao?: SituacaoTopico } {
  const m = RE_SITUACAO.exec(bruto)
  if (!m) return { resto: bruto }
  const marca = m[1].toLowerCase()
  return { resto: bruto.slice(m[0].length), situacao: marca === 'x' ? 'aceito' : marca === ' ' ? undefined : 'descartado' }
}

const RE_TITULO = /^(#{1,6})\s+(.*)$/
const RE_ITEM = /^([ \t]*)(?:[-*+•]|\d+[.)])\s+(.*)$/
const RE_CITACOES = /\s*\[(F\d+(?:\s*[,;]\s*F\d+)*)\]/gi

/** Remove ênfase, código e links do Markdown e separa as citações [F1]. */
export function limparTexto(bruto: string): { texto: string; refs: string[] } {
  const refs: string[] = []
  let texto = bruto.replace(RE_CITACOES, (_m, grupo: string) => {
    for (const r of grupo.split(/[,;]/)) {
      const ref = r.trim().toUpperCase()
      if (ref && !refs.includes(ref)) refs.push(ref)
    }
    return ''
  })
  texto = texto
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^*\w])[*_]([^*_\n]+)[*_](?=$|[^*\w])/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\s*#+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return { texto, refs }
}

function larguraRecuo(recuo: string): number {
  let n = 0
  for (const c of recuo) n += c === '\t' ? 4 : 1
  return n
}

export function markdownParaArvore(markdown: string, tituloPadrao = 'Mapa mental'): NoMapa {
  const raiz: NoMapa = { id: '0', texto: '', refs: [], filhos: [] }
  // pilha[i] = nó aberto na profundidade i (0 = raiz)
  const pilha: NoMapa[] = [raiz]
  let profTitulo = 0
  const recuos: number[] = []
  let raizDefinida = false

  const anexar = (prof: number, texto: string, refs: string[], situacao?: SituacaoTopico) => {
    const p = Math.max(1, Math.min(prof, pilha.length))
    const pai = pilha[p - 1]
    const no: NoMapa = { id: `${pai.id}.${pai.filhos.length}`, texto, refs, filhos: [], ...(situacao ? { situacao } : {}) }
    pai.filhos.push(no)
    pilha.length = p
    pilha.push(no)
    return p
  }

  for (const linhaBruta of markdown.split('\n')) {
    const linha = linhaBruta.replace(/\s+$/, '')
    if (!linha.trim() || /^\s*(```|---+|\*\*\*+|>)/.test(linha)) continue
    const titulo = RE_TITULO.exec(linha.trim())
    if (titulo) {
      const { resto, situacao } = lerSituacao(titulo[2])
      const { texto, refs } = limparTexto(resto)
      if (!texto) continue
      const nivel = titulo[1].length
      if (nivel === 1 && !raizDefinida && raiz.filhos.length === 0) {
        raiz.texto = texto
        raiz.refs = refs
        raizDefinida = true
        pilha.length = 1
        profTitulo = 0
      } else {
        profTitulo = anexar(Math.max(1, nivel - 1), texto, refs, situacao)
      }
      recuos.length = 0
      continue
    }
    const item = RE_ITEM.exec(linha)
    const { resto, situacao } = lerSituacao(item ? item[2] : linha.trim())
    const { texto, refs } = limparTexto(resto)
    if (!texto) continue
    if (!item) {
      // Parágrafo solto: filho do título atual.
      anexar(profTitulo + 1, texto, refs, situacao)
      continue
    }
    const recuo = larguraRecuo(item[1])
    while (recuos.length && recuos[recuos.length - 1] > recuo) recuos.pop()
    if (!recuos.length || recuos[recuos.length - 1] < recuo) recuos.push(recuo)
    anexar(profTitulo + recuos.length, texto, refs, situacao)
  }

  if (!raiz.texto) raiz.texto = tituloPadrao
  return raiz
}

export function contarNos(no: NoMapa): number {
  let total = 0
  const pilha = [no]
  while (pilha.length) { const n = pilha.pop()!; total++; pilha.push(...n.filhos) }
  return total
}

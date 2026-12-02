import type { NoMapa, Responsavel, SituacaoTopico } from './markdown'
import { LIMITE_NOTA } from './colaboracao'
import { estiloDoMapa, type EstiloMapa, type Tamanho } from './estilo'
import { LIMITE_MOTIVO } from './decisoes'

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
export function definirSituacao(raiz: NoMapa, id: string, situacao: SituacaoTopico | undefined, motivo?: string): NoMapa {
  if (id === raiz.id) return raiz
  return mapear(raiz, id, n => {
    const texto = motivo?.trim().slice(0, LIMITE_MOTIVO) || undefined
    if (n.situacao === situacao && (texto === undefined || texto === n.motivo)) return n
    const { situacao: _situacao, motivo: _motivo, decisao: _decisao, ...resto } = n
    return situacao ? { ...resto, situacao, ...(texto ? { motivo: texto } : {}) } : resto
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
  const visual: EstiloMapa = { ...atual, ...parte }
  const igual = (Object.keys(visual) as (keyof EstiloMapa)[]).every(k => visual[k] === atual[k])
  return igual && raiz.visual ? raiz : { ...raiz, visual }
}

const MARCAS = ['negrito', 'italico', 'sublinhado', 'riscado', 'maiusculas'] as const
export type Destaque = { cor?: string | null; tamanho?: Tamanho | null } & Partial<Record<(typeof MARCAS)[number], boolean>>

/** Só a formatação do tópico (cor, marcas de texto e tamanho), sem as ausentes. */
export function formatacaoDoTopico(n: NoMapa): Pick<NoMapa, 'cor' | 'tamanho' | (typeof MARCAS)[number]> {
  return {
    ...(n.cor ? { cor: n.cor } : {}),
    ...(n.tamanho ? { tamanho: n.tamanho } : {}),
    ...Object.fromEntries(MARCAS.filter(m => n[m]).map(m => [m, true])),
  }
}

/** Cor, negrito, itálico, sublinhado, riscado, maiúsculas e tamanho de um tópico. `null` volta ao padrão. */
export function definirDestaque(raiz: NoMapa, id: string, parte: Destaque): NoMapa {
  return mapear(raiz, id, n => {
    const proximo = { ...n }
    for (const m of MARCAS) if (parte[m] !== undefined) { if (parte[m]) proximo[m] = true; else delete proximo[m] }
    for (const k of ['cor', 'tamanho'] as const) {
      if (parte[k] === undefined) continue
      if (parte[k] === null) delete proximo[k]
      else Object.assign(proximo, { [k]: parte[k] })
    }
    return JSON.stringify(formatacaoDoTopico(proximo)) === JSON.stringify(formatacaoDoTopico(n)) ? n : proximo
  })
}

/** Nota do tópico; texto vazio apaga. O texto fica como foi digitado. */
export function definirNota(raiz: NoMapa, id: string, nota: string): NoMapa {
  const proxima = nota.trim() ? nota.slice(0, LIMITE_NOTA) : undefined
  return mapear(raiz, id, n => {
    if (n.nota === proxima) return n
    const { nota: _fora, ...resto } = n
    return proxima ? { ...resto, nota: proxima } : resto
  })
}

export function definirResponsavel(raiz: NoMapa, id: string, responsavel: Responsavel | undefined): NoMapa {
  return mapear(raiz, id, n => {
    if (n.responsavel?.id === responsavel?.id) return n
    const { responsavel: _fora, ...resto } = n
    return responsavel ? { ...resto, responsavel } : resto
  })
}

export interface ResumoTriagem { total: number; aceitos: number; descartados: number; pendentes: number }

/**
 * Progresso da triagem, sem contar a raiz. A decisão de um ramo vale para o que está abaixo:
 * sob um descartado, tudo conta como descartado; sob um "entra", o que não foi descartado entra.
 */
export function resumoTriagem(raiz: NoMapa): ResumoTriagem {
  const r: ResumoTriagem = { total: 0, aceitos: 0, descartados: 0, pendentes: 0 }
  const visitar = (no: NoMapa, descartadoAcima: boolean, aceitoAcima: boolean) => {
    const descartado = descartadoAcima || no.situacao === 'descartado'
    const aceito = aceitoAcima || no.situacao === 'aceito'
    r.total++
    if (descartado) r.descartados++
    else if (aceito) r.aceitos++
    else r.pendentes++
    for (const f of no.filhos) visitar(f, descartado, aceito)
  }
  for (const f of raiz.filhos) visitar(f, false, false)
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

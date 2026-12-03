import { z } from 'zod'
import { markdownParaArvore, type NoMapa } from './markdown'
import { comIdsEstaveis, formatacaoDoTopico } from './edicao'
import { LIMITE_MOTIVO } from './decisoes'
import { LIMITE_NOTA } from './colaboracao'
import { ESTRUTURAS, FONTES, FORMATOS, FUNDOS, PALETAS } from './estilo'

/**
 * Árvore canônica do mapa, com ids estáveis (SDD mapa-mental-eap, E0). É o que o servidor grava;
 * o Markdown é derivado dela (exportação e prompts da IA).
 */

export const LIMITE_NOS = 5000
export const LIMITE_PROFUNDIDADE = 30

const chaves = <T extends object>(t: T) => Object.keys(t) as [keyof T & string, ...(keyof T & string)[]]

const noSchema: z.ZodType<NoMapa> = z.lazy(() => z.object({
  id: z.string().min(1).max(200),
  texto: z.string().max(2000),
  refs: z.array(z.string().max(10)).max(50),
  filhos: z.array(noSchema).max(LIMITE_NOS),
  situacao: z.enum(['aceito', 'descartado']).optional(),
  motivo: z.string().max(LIMITE_MOTIVO).optional(),
  decisao: z.object({ porId: z.string().max(64), por: z.string().max(200), em: z.string().max(40) }).optional(),
  nota: z.string().max(LIMITE_NOTA).optional(),
  responsavel: z.object({ id: z.string().min(1).max(64), nome: z.string().max(200) }).optional(),
  eap: z.object({ noId: z.string().max(64), em: z.string().max(40) }).optional(),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  negrito: z.boolean().optional(),
  italico: z.boolean().optional(),
  sublinhado: z.boolean().optional(),
  riscado: z.boolean().optional(),
  maiusculas: z.boolean().optional(),
  tamanho: z.enum(['p', 'g', 'gg']).optional(),
  visual: z.object({
    estrutura: z.enum(chaves(ESTRUTURAS)).optional(),
    formato: z.enum(chaves(FORMATOS)),
    direcao: z.enum(['direita', 'esquerda', 'dois-lados']),
    paleta: z.enum(chaves(PALETAS)),
    fundo: z.enum(chaves(FUNDOS)).optional(),
    fonte: z.enum(chaves(FONTES)).optional(),
    numeracao: z.boolean().optional(),
    alinhar: z.boolean().optional(),
  }).optional(),
}))

/** Valida uma árvore recebida de fora (tamanho, profundidade, ids únicos, tema central). */
export function validarArvore(valor: unknown): NoMapa {
  // Conta antes do zod: uma árvore absurda não deve ser percorrida recursivamente por ele.
  const pilha: { no: unknown; prof: number }[] = [{ no: valor, prof: 0 }]
  let total = 0
  while (pilha.length) {
    const { no, prof } = pilha.pop()!
    if (++total > LIMITE_NOS) throw new Error(`O mapa passou de ${LIMITE_NOS} tópicos.`)
    if (prof > LIMITE_PROFUNDIDADE) throw new Error(`O mapa passou de ${LIMITE_PROFUNDIDADE} níveis.`)
    const filhos = (no as { filhos?: unknown })?.filhos
    if (Array.isArray(filhos)) for (const f of filhos) pilha.push({ no: f, prof: prof + 1 })
  }
  const arvore = noSchema.parse(valor)
  if (!arvore.texto.trim()) throw new Error('O mapa precisa de um tema central.')
  const ids = new Set<string>()
  const visitar = [arvore]
  while (visitar.length) {
    const n = visitar.pop()!
    if (ids.has(n.id)) throw new Error('O mapa tem tópicos com o mesmo identificador.')
    ids.add(n.id)
    visitar.push(...n.filhos)
  }
  return arvore
}

/** Mapas gravados antes do E0: ids derivados da posição, iguais a cada leitura até o primeiro salvamento. */
function comIdsDeLegado(no: NoMapa): NoMapa {
  return { ...no, id: `m${no.id}`, filhos: no.filhos.map(comIdsDeLegado) }
}

export function arvoreDoRegistro(markdown: string, gravada: unknown, tituloPadrao = 'Mapa mental'): NoMapa {
  if (gravada) {
    try { return validarArvore(gravada) } catch { /* registro inconsistente: reconstrói do markdown */ }
  }
  return comIdsDeLegado(markdownParaArvore(markdown, tituloPadrao))
}

export const arvoreNova = (markdown: string, tituloPadrao = 'Mapa mental'): NoMapa => comIdsEstaveis(markdownParaArvore(markdown, tituloPadrao))

/** Comparação de títulos: sem diferenciar maiúsculas, acentos, pontuação final e espaços. */
export function normalizarTexto(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.:;]+$/, '').trim()
}

/**
 * Depois de uma ação da IA, que devolve só texto, recupera ids (e o vínculo com a EAP) dos
 * tópicos que continuaram: casa os filhos pelo texto normalizado; sem par pelo texto, o tópico é
 * novo. A marca de triagem do texto novo prevalece; sem marca, mantém a anterior.
 */
export function preservarIds(antiga: NoMapa, nova: NoMapa): NoMapa {
  const disponiveis = new Map<string, NoMapa[]>()
  for (const f of antiga.filhos) {
    const chave = normalizarTexto(f.texto)
    disponiveis.set(chave, [...(disponiveis.get(chave) ?? []), f])
  }
  const filhos = nova.filhos.map(f => {
    const par = disponiveis.get(normalizarTexto(f.texto))?.shift()
    return par ? preservarIds(par, f) : f
  })
  const situacao = nova.situacao ?? antiga.situacao
  return {
    ...nova,
    id: antiga.id,
    filhos,
    ...(situacao ? { situacao } : {}),
    // Motivo e autoria valem enquanto a decisão for a mesma.
    ...(situacao && situacao === antiga.situacao ? { ...(antiga.motivo ? { motivo: antiga.motivo } : {}), ...(antiga.decisao ? { decisao: antiga.decisao } : {}) } : {}),
    ...(antiga.eap ? { eap: antiga.eap } : {}),
    ...(antiga.nota ? { nota: antiga.nota } : {}),
    ...(antiga.responsavel ? { responsavel: antiga.responsavel } : {}),
    // A IA só devolve texto: o estilo escolhido pela equipe continua.
    ...formatacaoDoTopico(antiga),
    ...(antiga.visual ? { visual: antiga.visual } : {}),
  }
}

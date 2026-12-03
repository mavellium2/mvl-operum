import { formatacaoDoTopico } from './edicao'
import { estiloDoMapa } from './estilo'
import type { NoMapa } from './markdown'

/** O que mudou entre duas versões do mapa, comparando os tópicos pelo id estável. */
export interface Diferencas {
  adicionados: string[]
  removidos: string[]
  renomeados: { de: string; para: string }[]
  /** Tópicos cuja triagem mudou. */
  triagem: string[]
  movidos: string[]
  /** Tópicos cuja nota ou responsável mudou. */
  anotacoes: string[]
  estilo: boolean
}

function indexar(raiz: NoMapa) {
  const mapa = new Map<string, { no: NoMapa; pai: string | null }>()
  const pilha: { no: NoMapa; pai: string | null }[] = [{ no: raiz, pai: null }]
  while (pilha.length) {
    const item = pilha.pop()!
    mapa.set(item.no.id, item)
    for (let i = item.no.filhos.length - 1; i >= 0; i--) pilha.push({ no: item.no.filhos[i], pai: item.no.id })
  }
  return mapa
}

export function compararArvores(antes: NoMapa, depois: NoMapa): Diferencas {
  const a = indexar(antes), d = indexar(depois)
  const r: Diferencas = { adicionados: [], removidos: [], renomeados: [], triagem: [], movidos: [], anotacoes: [], estilo: false }
  for (const [id, { no, pai }] of d) {
    const anterior = a.get(id)
    if (!anterior) { r.adicionados.push(no.texto); continue }
    if (anterior.no.texto !== no.texto) r.renomeados.push({ de: anterior.no.texto, para: no.texto })
    if (anterior.no.situacao !== no.situacao || anterior.no.motivo !== no.motivo) r.triagem.push(`${no.texto}: ${no.situacao === 'aceito' ? 'entra no projeto' : no.situacao === 'descartado' ? 'descartado' : 'a analisar'}${no.motivo ? ` (${no.motivo})` : ''}`)
    if (anterior.pai !== pai) r.movidos.push(no.texto)
    if (anterior.no.nota !== no.nota || anterior.no.responsavel?.id !== no.responsavel?.id) r.anotacoes.push(no.texto)
    if (JSON.stringify(formatacaoDoTopico(anterior.no)) !== JSON.stringify(formatacaoDoTopico(no))) r.estilo = true
  }
  for (const [id, { no }] of a) if (!d.has(id)) r.removidos.push(no.texto)
  if (JSON.stringify(estiloDoMapa(antes)) !== JSON.stringify(estiloDoMapa(depois))) r.estilo = true
  return r
}

export const semDiferencas = (d: Diferencas) => !d.adicionados.length && !d.removidos.length && !d.renomeados.length && !d.triagem.length && !d.movidos.length && !d.anotacoes.length && !d.estilo

export function resumirDiferencas(d: Diferencas): string {
  const parte = (n: number, um: string, varios: string) => (n ? `${n} ${n === 1 ? um : varios}` : null)
  return [
    parte(d.adicionados.length, 'tópico novo', 'tópicos novos'),
    parte(d.removidos.length, 'removido', 'removidos'),
    parte(d.renomeados.length, 'renomeado', 'renomeados'),
    parte(d.movidos.length, 'movido', 'movidos'),
    parte(d.triagem.length, 'decisão de triagem', 'decisões de triagem'),
    parte(d.anotacoes.length, 'nota ou responsável alterado', 'notas ou responsáveis alterados'),
    d.estilo ? 'estilo alterado' : null,
  ].filter(Boolean).join(' · ') || 'sem mudanças'
}

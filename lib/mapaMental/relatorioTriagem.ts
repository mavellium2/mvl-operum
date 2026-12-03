import type { Decisao, NoMapa } from './markdown'

/** Resumo da triagem por ramo, o material da reunião da equipe. */

export interface Descartado { id: string; caminho: string; motivo?: string; decisao?: Decisao }
export interface RamoTriagem {
  id: string
  titulo: string
  entram: number
  descartados: number
  pendentes: number
  /** Só o topo de cada descarte: o que está abaixo sai junto. */
  lista: Descartado[]
}

export function relatorioTriagem(raiz: NoMapa): RamoTriagem[] {
  return raiz.filhos.map(ramo => {
    const r: RamoTriagem = { id: ramo.id, titulo: ramo.texto, entram: 0, descartados: 0, pendentes: 0, lista: [] }
    const visitar = (n: NoMapa, trilha: string[], descartadoAcima: boolean, aceitoAcima: boolean) => {
      const descartado = descartadoAcima || n.situacao === 'descartado'
      const aceito = aceitoAcima || n.situacao === 'aceito'
      const caminho = [...trilha, n.texto]
      if (descartado) {
        r.descartados++
        if (!descartadoAcima) r.lista.push({ id: n.id, caminho: caminho.join(' › '), motivo: n.motivo, decisao: n.decisao })
      } else if (aceito) r.entram++
      else r.pendentes++
      for (const f of n.filhos) visitar(f, caminho, descartado, aceito)
    }
    visitar(ramo, [], false, false)
    return r
  })
}

export const quandoDecidiu = (d: Decisao) => new Date(d.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function relatorioEmMarkdown(raiz: NoMapa): string {
  const ramos = relatorioTriagem(raiz)
  const soma = (k: 'entram' | 'descartados' | 'pendentes') => ramos.reduce((s, r) => s + r[k], 0)
  const linhas = [`# Análise da equipe: ${raiz.texto}`, '', `Entram: ${soma('entram')} · Descartados: ${soma('descartados')} · A analisar: ${soma('pendentes')}`]
  for (const r of ramos) {
    linhas.push('', `## ${r.titulo}`, '', `Entram: ${r.entram} · Descartados: ${r.descartados} · A analisar: ${r.pendentes}`)
    if (r.lista.length) linhas.push('')
    for (const d of r.lista) {
      linhas.push(`- ${d.caminho}`, `  - Motivo: ${d.motivo ?? 'não informado'}`)
      if (d.decisao) linhas.push(`  - Decidido por ${d.decisao.por} em ${quandoDecidiu(d.decisao)}`)
    }
  }
  return `${linhas.join('\n')}\n`
}

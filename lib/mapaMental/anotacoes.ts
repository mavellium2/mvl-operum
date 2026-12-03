import type { NoMapa } from './markdown'

export interface AnotacaoDoTopico { topico: string; caminho: string[]; nota?: string; responsavel?: string; motivo?: string; decididoPor?: string; naEap?: boolean }

/** O que o Markdown não carrega: notas, responsáveis, motivos da triagem e vínculo com a EAP. */
export function anotacoesDoMapa(raiz: NoMapa): AnotacaoDoTopico[] {
  const lista: AnotacaoDoTopico[] = []
  const visitar = (n: NoMapa, acima: string[]) => {
    if (n.nota || n.responsavel || n.motivo || n.decisao || n.eap) {
      lista.push({
        topico: n.texto, caminho: acima,
        ...(n.nota ? { nota: n.nota } : {}), ...(n.responsavel ? { responsavel: n.responsavel.nome } : {}),
        ...(n.motivo ? { motivo: n.motivo } : {}), ...(n.decisao ? { decididoPor: n.decisao.por } : {}), ...(n.eap ? { naEap: true } : {}),
      })
    }
    n.filhos.forEach(f => visitar(f, [...acima, n.texto]))
  }
  visitar(raiz, [])
  return lista
}

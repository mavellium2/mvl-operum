import { semNumeracao } from './numeracao'
import type { NoMapa } from './markdown'
import { normalizarTexto } from './arvore'

/**
 * Plano de "Levar para a EAP" (SDD mapa-mental-eap, E1). Função pura: a prévia e a aplicação
 * usam o mesmo cálculo, então o que o usuário vê é o que será feito. Só acrescenta.
 *
 * Mapa → EAP: raiz = projeto; ramos principais = fases (cada uma vira sprint); abaixo, itens;
 * folhas do nível 3 em diante viram cards.
 */

export const LIMITE_NOS_EAP = 5000
export const LIMITE_NIVEIS_EAP = 20
const LIMITE_TITULO = 500
export const LIMITE_DESCRICAO = 2000

export interface NoEap { id: string; parentId: string | null; order: number; title: string; code: string }

export interface OpcoesEap {
  /** Só o que a equipe marcou "entra no projeto", ou também o que ainda não foi analisado. */
  incluir: 'aprovados' | 'todos'
  /** Nível máximo do mapa levado como item (1 = ramos); o que passar vira checklist. 0 = sem limite. */
  nivelMaximo: number
  /** Tópicos (ids do mapa) que o usuário tirou na prévia, com os descendentes. */
  excluidos: string[]
  /** Fase nova (id do mapa) → fase existente (id da EAP) depois da qual entra. Sem entrada: no fim. */
  inserirDepois: Record<string, string>
  /** Ordem desejada entre as fases novas (ids do mapa); as não listadas seguem a ordem do mapa. */
  ordemFases: string[]
}

export const OPCOES_PADRAO: OpcoesEap = { incluir: 'aprovados', nivelMaximo: 0, excluidos: [], inserirDepois: {}, ordemFases: [] }

export type AcaoEap = 'fase' | 'item' | 'card' | 'existente'

export interface ItemPlano {
  mapaId: string
  titulo: string
  /** Nível na EAP (a raiz é 1). */
  nivel: number
  acao: AcaoEap
  /** Entra só para manter a hierarquia: o tópico em si não foi aprovado. */
  estrutura: boolean
  /** Nó da EAP já existente (ação "existente"). */
  eapId?: string
  /** Já levado antes (vínculo gravado no mapa), e não só de mesmo título. */
  jaLevado?: boolean
  /** Código previsto depois da importação. */
  codigo: string
  checklist: string
  filhos: ItemPlano[]
}

/** Ordem final dos filhos de um pai que recebe itens novos. */
export type Posicao = { existente: string } | { novo: string }
export interface Insercao { pai: { existente: string } | { novo: string }; filhos: Posicao[] }

export interface PlanoEap {
  itens: ItemPlano[]
  insercoes: Insercao[]
  /** Itens novos por id do mapa. `dobrados`: tópicos que entram no checklist deste item. */
  novos: Record<string, { titulo: string; descricao: string; dobrados: string[] }>
  resumo: { fases: number; cards: number; itens: number; existentes: number; criacoes: number; renumerados: number }
  avisos: string[]
  /** Motivo que impede levar (limite estourado). */
  bloqueio: string | null
}

interface Escolhido { no: NoMapa; estrutura: boolean; filhos: Escolhido[]; checklist: string; dobrados: string[] }

/** Marcar um ramo como "entra" leva o que está abaixo, menos o que for descartado (como o descarte). */
function escolher(no: NoMapa, profundidade: number, opcoes: OpcoesEap, excluidos: Set<string>, aprovadoAcima = false): Escolhido | null {
  if (no.situacao === 'descartado' || excluidos.has(no.id)) return null
  const aprovado = aprovadoAcima || no.situacao === 'aceito'
  const filhos = no.filhos.map(f => escolher(f, profundidade + 1, opcoes, excluidos, aprovado)).filter((f): f is Escolhido => !!f)
  const proprio = opcoes.incluir === 'todos' || aprovado
  if (!proprio && !filhos.length) return null
  if (opcoes.nivelMaximo >= 2 && profundidade >= opcoes.nivelMaximo && filhos.length) {
    return { no, estrutura: !proprio, filhos: [], checklist: checklist(filhos), dobrados: ids(filhos) }
  }
  return { no, estrutura: !proprio, filhos, checklist: '', dobrados: [] }
}

const ids = (filhos: Escolhido[]): string[] => filhos.flatMap(f => [f.no.id, ...ids(f.filhos), ...f.dobrados])

function checklist(filhos: Escolhido[]): string {
  const linhas: string[] = []
  const visitar = (f: Escolhido, recuo: string) => {
    linhas.push(`${recuo}- [ ] ${f.no.texto}${f.no.nota ? ` (${emUmaLinha(f.no.nota)})` : ''}`)
    // Checklist já dobrado mais abaixo não existe aqui: o corte é feito num único nível.
    f.filhos.forEach(g => visitar(g, `${recuo}  `))
  }
  filhos.forEach(f => visitar(f, ''))
  const texto = `Checklist (do mapa mental):\n${linhas.join('\n')}`
  return texto.length > LIMITE_DESCRICAO ? `${texto.slice(0, LIMITE_DESCRICAO - 2)}\n…` : texto
}

const emUmaLinha = (texto: string) => texto.replace(/\s+/g, ' ').trim()

/** Descrição do item novo: a nota do tópico seguida do checklist dos níveis dobrados. */
function descricaoDoItem(e: Escolhido): string {
  const texto = [e.no.nota?.trim(), e.checklist].filter(Boolean).join('\n\n')
  return texto.length > LIMITE_DESCRICAO ? `${texto.slice(0, LIMITE_DESCRICAO - 2)}\n…` : texto
}

export { semNumeracao }
const chave = (titulo: string) => normalizarTexto(semNumeracao(titulo))
const tituloDoNo = (texto: string) => semNumeracao(texto).slice(0, LIMITE_TITULO) || 'Sem título'

export function montarPlanoEap(mapa: NoMapa, eap: NoEap[], opcoes: OpcoesEap): PlanoEap {
  const raiz = eap.find(n => n.parentId === null)
  const vazio: PlanoEap = { itens: [], insercoes: [], novos: {}, resumo: { fases: 0, cards: 0, itens: 0, existentes: 0, criacoes: 0, renumerados: 0 }, avisos: [], bloqueio: null }
  if (!raiz) return { ...vazio, bloqueio: 'O projeto ainda não tem EAP. Abra a tela da EAP uma vez para criá-la.' }

  const porId = new Map(eap.map(n => [n.id, n]))
  const filhosEap = new Map<string, NoEap[]>()
  for (const n of eap) if (n.parentId) filhosEap.set(n.parentId, [...(filhosEap.get(n.parentId) ?? []), n])
  for (const lista of filhosEap.values()) lista.sort((a, b) => a.order - b.order)

  const excluidos = new Set(opcoes.excluidos)
  const avisos: string[] = []
  const novos: PlanoEap['novos'] = {}
  const resumo = { ...vazio.resumo }
  let profundidadeEstourada = false

  const ramos: Escolhido[] = []
  const semNada: string[] = []
  for (const ramo of mapa.filhos) {
    const e = escolher(ramo, 1, opcoes, excluidos)
    if (!e) continue
    // Ramo sem nada abaixo não cria fase (e sprint) vazia.
    if (!e.filhos.length && !e.checklist) { semNada.push(tituloDoNo(ramo.texto)); continue }
    ramos.push(e)
  }
  if (semNada.length) avisos.push(`Sem tópicos para levar abaixo deles, então não viram fase: ${semNada.map(t => `"${t}"`).join(', ')}.`)

  const planejar = (e: Escolhido, paiExistente: NoEap | null, nivel: number): ItemPlano | null => {
    // Já foi levado dentro do checklist do item de cima: não volta como item próprio.
    if (paiExistente && e.no.eap?.noId === paiExistente.id) return null
    if (nivel > LIMITE_NIVEIS_EAP) { profundidadeEstourada = true; return null }
    const vinculado = e.no.eap ? porId.get(e.no.eap.noId) : undefined
    const mesmoTitulo = paiExistente ? (filhosEap.get(paiExistente.id) ?? []).find(n => chave(n.title) === chave(e.no.texto)) : undefined
    const existente = vinculado && vinculado.parentId !== null ? vinculado : mesmoTitulo
    const filhos = e.filhos.map(f => planejar(f, existente ?? null, (existente ? nivelDe(existente) : nivel) + 1)).filter((f): f is ItemPlano => !!f)
    const base = { mapaId: e.no.id, titulo: tituloDoNo(e.no.texto), nivel: existente ? nivelDe(existente) : nivel, estrutura: e.estrutura, codigo: existente?.code ?? '', filhos }
    if (existente) {
      resumo.existentes++
      if (e.no.nota) avisos.push(`"${e.no.texto}" já existe como ${existente.code}: a nota do tópico não é gravada sobre um item existente.`)
      if (e.checklist) avisos.push(`"${e.no.texto}" já existe como ${existente.code}: o checklist não é gravado sobre um item existente.`)
      return { ...base, acao: 'existente', eapId: existente.id, ...(vinculado ? { jaLevado: true } : {}), checklist: '' }
    }
    const acao: AcaoEap = nivel === 2 ? 'fase' : filhos.length ? 'item' : 'card'
    novos[e.no.id] = { titulo: base.titulo, descricao: descricaoDoItem(e), dobrados: e.dobrados }
    resumo.criacoes++
    if (acao === 'fase') resumo.fases++
    else if (acao === 'card') resumo.cards++
    else resumo.itens++
    return { ...base, acao, checklist: e.checklist }
  }
  const nivelDe = (n: NoEap) => {
    let nivel = 1
    for (let p = n.parentId; p && nivel <= LIMITE_NIVEIS_EAP + 1; p = porId.get(p)?.parentId ?? null) nivel++
    return nivel
  }

  let itens = ramos.map(r => planejar(r, raiz, 2)).filter((i): i is ItemPlano => !!i)
  // Ramo existente sem nada novo dentro não aparece como mudança, mas continua listado.
  const posicaoPedida = (id: string) => { const i = opcoes.ordemFases.indexOf(id); return i < 0 ? Number.MAX_SAFE_INTEGER : i }
  const novas = itens.filter(i => i.acao === 'fase').sort((a, b) => posicaoPedida(a.mapaId) - posicaoPedida(b.mapaId))
  let proxima = 0
  itens = itens.map(i => (i.acao === 'fase' ? novas[proxima++] : i))

  // Ordem final e códigos, pai por pai (de cima para baixo).
  const insercoes: Insercao[] = []
  const descendentes = (id: string): number => (filhosEap.get(id) ?? []).reduce((s, f) => s + 1 + descendentes(f.id), 0)
  const distribuir = (pai: Insercao['pai'], codigoDoPai: string, filhos: ItemPlano[]) => {
    const atuais = 'existente' in pai ? filhosEap.get(pai.existente) ?? [] : []
    const ordem: ({ tipo: 'existente'; no: NoEap } | { tipo: 'novo'; item: ItemPlano; depois?: string })[] = atuais.map(no => ({ tipo: 'existente', no }))
    for (const item of filhos.filter(f => f.acao !== 'existente')) {
      const depois = 'existente' in pai && pai.existente === raiz.id ? opcoes.inserirDepois[item.mapaId] : undefined
      let indice = -1
      if (depois) {
        indice = ordem.findIndex(o => o.tipo === 'existente' && o.no.id === depois)
        // Várias fases depois do mesmo item mantêm a ordem entre si.
        while (indice >= 0 && ordem[indice + 1]?.tipo === 'novo' && (ordem[indice + 1] as { depois?: string }).depois === depois) indice++
      }
      if (indice >= 0) ordem.splice(indice + 1, 0, { tipo: 'novo', item, depois })
      else ordem.push({ tipo: 'novo', item })
    }
    ordem.forEach((o, i) => {
      const codigo = `${codigoDoPai}.${i + 1}`
      if (o.tipo === 'novo') o.item.codigo = codigo
      else if (o.no.code && o.no.code !== codigo && ordem.some(x => x.tipo === 'novo')) resumo.renumerados += 1 + descendentes(o.no.id)
    })
    if (ordem.some(o => o.tipo === 'novo')) {
      insercoes.push({ pai, filhos: ordem.map(o => (o.tipo === 'existente' ? { existente: o.no.id } : { novo: o.item.mapaId })) })
    }
    for (const item of filhos) {
      if (!item.filhos.length) continue
      if (item.acao === 'existente') {
        const no = porId.get(item.eapId!)!
        // O código do pai existente pode mudar se ele foi renumerado.
        const irmao = ordem.findIndex(o => o.tipo === 'existente' && o.no.id === no.id)
        const codigo = irmao >= 0 ? `${codigoDoPai}.${irmao + 1}` : no.code
        item.codigo = codigo
        distribuir({ existente: no.id }, codigo, item.filhos)
      } else distribuir({ novo: item.mapaId }, item.codigo, item.filhos)
    }
    for (const item of filhos.filter(f => f.acao === 'existente' && !f.filhos.length)) {
      const irmao = ordem.findIndex(o => o.tipo === 'existente' && o.no.id === item.eapId)
      if (irmao >= 0) item.codigo = `${codigoDoPai}.${irmao + 1}`
    }
  }
  distribuir({ existente: raiz.id }, raiz.code || '1', itens)

  const titulosNovos = new Map<string, number>()
  for (const insercao of insercoes) {
    titulosNovos.clear()
    for (const f of insercao.filhos) if ('novo' in f) { const k = chave(novos[f.novo].titulo); titulosNovos.set(k, (titulosNovos.get(k) ?? 0) + 1) }
    for (const [k, n] of titulosNovos) if (n > 1) avisos.push(`Há ${n} tópicos "${k}" no mesmo lugar: os ${n} serão criados.`)
  }
  if (resumo.renumerados) avisos.push(`${resumo.renumerados} ${resumo.renumerados === 1 ? 'item existente muda' : 'itens existentes mudam'} de código. Custos e tempos acompanham o item; textos que citam o código antigo (atas, por exemplo) não mudam.`)

  const total = eap.length + resumo.criacoes
  const bloqueio = profundidadeEstourada ? `A EAP aceita no máximo ${LIMITE_NIVEIS_EAP} níveis. Escolha um nível máximo menor.`
    : total > LIMITE_NOS_EAP ? `A EAP aceita ${LIMITE_NOS_EAP} itens; a importação passaria disso em ${total - LIMITE_NOS_EAP}.`
      : null
  return { itens, insercoes, novos, resumo, avisos, bloqueio }
}

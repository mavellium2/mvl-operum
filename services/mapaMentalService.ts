import 'server-only'
import { textoDoArquivo, TextoArquivoError } from '@/services/textoArquivoService'
import { lerPagina, PaginaError } from '@/services/textoPaginaService'
import { createHash } from 'node:crypto'
import type { SituacaoFonte } from '@/lib/mapaMental/fontes'
import prisma from '@/lib/prisma'
import { Prisma } from '@/lib/generated/prisma'
import { exigirPermissao, type SessaoAuthz } from '@/services/authz'
import { htmlParaTexto, jsonParaTexto, montarTextoDasFontes } from '@/lib/mapaMental/fontesTexto'
import { IDIOMAS, montarPromptRamo, montarPromptSistema, montarPromptSistemaMapa, montarPromptSistemaRamo, montarPromptUsuario, type AcaoRamo, type Detalhe, type Estrutura, type Idioma } from '@/lib/mapaMental/prompt'
import { markdownParaArvore, type NoMapa } from '@/lib/mapaMental/markdown'
import { arvoreParaMarkdown, comIdsEstaveis, ramoParaLista } from '@/lib/mapaMental/edicao'
import { arvoreDoRegistro, arvoreNova, preservarIds, validarArvore } from '@/lib/mapaMental/arvore'
import { carimbarDecisoes, temTriagem } from '@/lib/mapaMental/decisoes'
import type { Decisao } from '@/lib/mapaMental/markdown'
import { garantirOriginal, registrarVersao } from '@/services/mapaVersaoService'
import type { ProvedorIa } from '@/lib/ia/tipos'
import { MapaMentalError } from '@/services/mapaMentalErro'
import { semResponsaveis, temResponsavel } from '@/lib/mapaMental/colaboracao'
import { avisarResponsaveis, conferirResponsaveis } from '@/services/mapaColaboracaoService'

/**
 * Mapa mental com IA (SDD docs/specs/mapa-mental-ia.md).
 * Fontes: cadastro do projeto, documentos aprovados (Termo, Escopo, Canvas, Lições, Riscos) e atas.
 * Nunca entram: Avaliação de R.H., Registro de Stakeholders, Capa e EAP.
 */

export type TipoFonte = 'PROJETO' | 'CHARTER' | 'ESCOPO' | 'CANVAS' | 'LICOES' | 'RISCOS' | 'ATA' | 'ARQUIVO' | 'TEXTO' | 'LINK'

export const LIMITE_TEXTOS = 5
export const LIMITE_TEXTO_COLADO = 100_000
export const LIMITE_LINKS = 5
const GRUPO_PDF = 'PDFs de Pesquisas'

/** Texto avulso colado para um mapa; não vira documento do projeto. */
export interface TextoColado { titulo: string; texto: string }

export interface FonteDisponivel {
  id: string
  tipo: TipoFonte
  grupo: string
  titulo: string
  caracteres: number
  /** Marcada por padrão no formulário. */
  padrao: boolean
  /** Bytes do arquivo (fontes em PDF, cujo texto só é lido se forem escolhidas). */
  tamanho?: number
}

export interface FonteUsada {
  ref: string
  id: string
  tipo: TipoFonte
  titulo: string
  /** Endereço da página (fontes por link). */
  url?: string
  /** Resumo do texto enviado à IA, para saber se a fonte mudou depois (mapas a partir da 1.67.0). */
  hash?: string
}
export type FonteDoMapa = FonteUsada & { situacao: SituacaoFonte; trecho?: string }

type FonteInterna = FonteDisponivel & { texto: string; url?: string; ler?: () => Promise<string> }

const resumoDoTexto = (texto: string) => createHash('sha256').update(texto).digest('hex').slice(0, 16)

const DOCUMENTOS: { tipo: Exclude<TipoFonte, 'PROJETO' | 'ATA' | 'RISCOS'>; titulo: string }[] = [
  { tipo: 'CHARTER', titulo: 'Termo de Abertura' },
  { tipo: 'ESCOPO', titulo: 'Declaração do Escopo' },
  { tipo: 'CANVAS', titulo: 'Canvas do projeto' },
  { tipo: 'LICOES', titulo: 'Lições aprendidas' },
]

export { MapaMentalError }

async function exigirLeitura(s: SessaoAuthz, projectId: string) {
  await exigirPermissao(s, projectId, 'projeto:ver')
  await exigirPermissao(s, projectId, 'documentos:ver')
}

async function exigirGeracao(s: SessaoAuthz, projectId: string) {
  await exigirLeitura(s, projectId)
  await exigirPermissao(s, projectId, 'documentos:editar')
}

const fmtData = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

/** Todas as fontes com o texto já convertido (uso interno). */
async function carregarFontes(s: SessaoAuthz, projectId: string): Promise<FonteInterna[]> {
  const projeto = await prisma.project.findFirst({
    where: { id: projectId, tenantId: s.tenantId, deletedAt: null },
    select: { name: true, description: true, justificativa: true, objetivos: true, metodologia: true, descricaoProduto: true, premissas: true, restricoes: true, limitesAutoridade: true, startDate: true, endDate: true },
  })
  if (!projeto) throw new MapaMentalError('Projeto não encontrado.', 404)

  const fontes: FonteInterna[] = []
  const add = (f: Omit<FonteDisponivel, 'caracteres'> & { texto: string }) => {
    const texto = f.texto.trim()
    if (texto) fontes.push({ ...f, texto, caracteres: texto.length })
  }

  const { name, startDate, endDate, ...campos } = projeto
  add({
    id: 'projeto', tipo: 'PROJETO', grupo: 'Projeto', titulo: 'Cadastro do projeto', padrao: true,
    texto: [`Nome: ${name}`, startDate ? `Início: ${fmtData(startDate)}` : '', endDate ? `Término: ${fmtData(endDate)}` : '', jsonParaTexto(campos)].filter(Boolean).join('\n'),
  })

  const versoes = await prisma.documentVersion.findMany({
    where: { projectId, status: 'APPROVED', documentType: { in: ['CHARTER', 'ESCOPO', 'CANVAS', 'LICOES', 'RISCOS'] }, payload: { not: Prisma.DbNull } },
    orderBy: [{ approvedAt: 'desc' }, { sequence: 'desc' }],
    distinct: ['documentType', 'resourceId'],
    select: { documentType: true, resourceId: true, payload: true, versao: true },
  })
  for (const d of DOCUMENTOS) {
    const v = versoes.find(x => x.documentType === d.tipo && x.resourceId === '')
    if (v?.payload) add({ id: `doc:${d.tipo}`, tipo: d.tipo, grupo: 'Documentos aprovados', titulo: `${d.titulo}${v.versao ? ` (v${v.versao})` : ''}`, padrao: d.tipo !== 'LICOES', texto: jsonParaTexto(v.payload) })
  }

  const riscos = await prisma.risco.findMany({ where: { projetoId: projectId, tenantId: s.tenantId, deletedAt: null }, orderBy: { numero: 'asc' }, select: { id: true, numero: true } })
  for (const r of riscos) {
    const v = versoes.find(x => x.documentType === 'RISCOS' && x.resourceId === r.id)
    if (!v?.payload) continue
    const denominacao = (v.payload as { denominacao?: string }).denominacao?.trim()
    add({ id: `risco:${r.id}`, tipo: 'RISCOS', grupo: 'Riscos', titulo: `Risco ${r.numero}${denominacao ? ` – ${htmlParaTexto(denominacao).slice(0, 80)}` : ''}`, padrao: true, texto: jsonParaTexto(v.payload) })
  }

  const atas = await prisma.ata.findMany({
    where: { projetoId: projectId, tenantId: s.tenantId, deletedAt: null },
    orderBy: { numero: 'asc' },
    select: { id: true, numero: true, data: true, assuntosTratados: true, decisoesTomadas: true, observacoes: true, acoes: { select: { acao: true, responsavel: true, prazo: true } } },
  })
  for (const a of atas) {
    const acoes = a.acoes.map(x => `- ${htmlParaTexto(x.acao)}${x.responsavel ? ` (responsável: ${x.responsavel}` : ''}${x.prazo ? `${x.responsavel ? ', ' : ' ('}prazo: ${fmtData(x.prazo)}` : ''}${x.responsavel || x.prazo ? ')' : ''}`)
    add({
      id: `ata:${a.id}`, tipo: 'ATA', grupo: 'Atas de reunião', titulo: `Ata ${a.numero} – ${fmtData(a.data)}`, padrao: false,
      texto: [
        a.assuntosTratados ? `Assuntos tratados:\n${htmlParaTexto(a.assuntosTratados)}` : '',
        a.decisoesTomadas ? `Decisões tomadas:\n${htmlParaTexto(a.decisoesTomadas)}` : '',
        a.observacoes ? `Observações:\n${htmlParaTexto(a.observacoes)}` : '',
        acoes.length ? `Ações:\n${acoes.join('\n')}` : '',
      ].filter(Boolean).join('\n\n'),
    })
  }

  // PDFs de Pesquisas: nunca marcados por padrão (podem ter dados pessoais) e lidos só se escolhidos.
  const pdfs = await prisma.arquivoProjeto.findMany({
    where: { tenantId: s.tenantId, projetoId: projectId, deletedAt: null, categoria: 'PESQUISAS', tipo: 'application/pdf' },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, nome: true, tamanho: true, chave: true },
  })
  for (const a of pdfs) {
    fontes.push({ id: `arquivo:${a.id}`, tipo: 'ARQUIVO', grupo: GRUPO_PDF, titulo: a.nome, padrao: false, caracteres: 0, tamanho: a.tamanho, texto: '', ler: () => textoDoArquivo(a) })
  }
  return fontes
}

/** Lê o texto das fontes escolhidas que ainda não o têm (PDFs). */
async function comTexto(fontes: FonteInterna[]): Promise<FonteInterna[]> {
  const prontas: FonteInterna[] = []
  // Um de cada vez: PDFs grandes em paralelo pesam na memória.
  for (const f of fontes) {
    if (!f.ler) { prontas.push(f); continue }
    try { prontas.push({ ...f, texto: await f.ler() }) } catch (e) {
      if (e instanceof TextoArquivoError) throw new MapaMentalError(e.message)
      throw e
    }
  }
  return prontas
}

function textosColados(textos: TextoColado[] | undefined): (FonteInterna & { id: string })[] {
  const validos = (textos ?? []).filter(t => t.texto.trim())
  if (validos.length > LIMITE_TEXTOS) throw new MapaMentalError(`Cole no máximo ${LIMITE_TEXTOS} textos por mapa.`)
  if (validos.reduce((n, t) => n + t.texto.length, 0) > LIMITE_TEXTO_COLADO) throw new MapaMentalError('Os textos colados passam do limite de 100 mil caracteres.')
  return validos.map((t, i) => {
    const texto = t.texto.trim()
    return { id: `texto:${i + 1}`, tipo: 'TEXTO', grupo: 'Texto colado', titulo: t.titulo.trim().slice(0, 120) || `Texto colado ${i + 1}`, padrao: true, caracteres: texto.length, texto }
  })
}

/** Páginas informadas por link: lidas uma vez, na geração; o mapa guarda o texto lido. */
async function paginas(links: string[] | undefined): Promise<FonteInterna[]> {
  const validos = [...new Set((links ?? []).map(l => l.trim()).filter(Boolean))]
  if (validos.length > LIMITE_LINKS) throw new MapaMentalError(`Use no máximo ${LIMITE_LINKS} links por mapa.`)
  const lidas: FonteInterna[] = []
  for (const [i, link] of validos.entries()) {
    try {
      const p = await lerPagina(link)
      lidas.push({ id: `link:${i + 1}`, tipo: 'LINK', grupo: 'Links', titulo: p.titulo, url: p.url, padrao: true, caracteres: p.texto.length, texto: p.texto })
    } catch (e) {
      if (e instanceof PaginaError) throw new MapaMentalError(e.message)
      throw e
    }
  }
  return lidas
}

export async function listarFontes(s: SessaoAuthz, projectId: string): Promise<FonteDisponivel[]> {
  await exigirLeitura(s, projectId)
  return (await carregarFontes(s, projectId)).map(({ texto: _texto, ler: _ler, url: _url, ...f }) => f)
}

export interface MapaMentalResumo {
  id: string
  titulo: string
  situacao: 'GERANDO' | 'PRONTO' | 'ERRO' | 'CANCELADO'
  criadoPor: string | null
  createdAt: string
  provedor: string
  modelo: string
}

export async function listarMapas(s: SessaoAuthz, projectId: string): Promise<MapaMentalResumo[]> {
  await exigirLeitura(s, projectId)
  const mapas = await prisma.mapaMental.findMany({
    where: { projectId, tenantId: s.tenantId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, titulo: true, situacao: true, createdAt: true, provedor: true, modelo: true, criadoPor: { select: { name: true } } },
  })
  return mapas.map(m => ({ id: m.id, titulo: m.titulo, situacao: m.situacao, criadoPor: m.criadoPor?.name ?? null, createdAt: m.createdAt.toISOString(), provedor: m.provedor, modelo: m.modelo }))
}

export interface MapaMentalCompleto extends MapaMentalResumo {
  markdown: string
  /** Árvore com ids estáveis. */
  arvore: NoMapa
  /** Versão para salvar sem sobrescrever a edição de outra pessoa (updatedAt). */
  versao: string
  erro: string | null
  fontes: FonteUsada[]
  opcoes: { detalhe: Detalhe; estrutura: Estrutura; instrucoes?: string }
}

/** Textos colados guardados nas opções do mapa, para as ações da IA continuarem a vê-los. */
function textosGravados(opcoes: unknown): FonteInterna[] {
  const textos = (opcoes as { textos?: { id: string; titulo: string; texto: string; url?: string }[] } | null)?.textos ?? []
  return textos.map(t => ({ id: t.id, tipo: t.url ? 'LINK' : 'TEXTO', grupo: t.url ? 'Links' : 'Texto colado', titulo: t.titulo, url: t.url, padrao: true, caracteres: t.texto.length, texto: t.texto }))
}
/** O texto colado não precisa ir junto com cada abertura do mapa. */
function semTextos(opcoes: unknown): MapaMentalCompleto['opcoes'] {
  const { textos: _textos, ...resto } = (opcoes ?? {}) as Record<string, unknown>
  return resto as MapaMentalCompleto['opcoes']
}

export async function obterMapa(s: SessaoAuthz, projectId: string, mapaId: string): Promise<MapaMentalCompleto> {
  await exigirLeitura(s, projectId)
  const m = await prisma.mapaMental.findFirst({
    where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null },
    include: { criadoPor: { select: { name: true } } },
  })
  if (!m) throw new MapaMentalError('Mapa mental não encontrado.', 404)
  return {
    id: m.id, titulo: m.titulo, situacao: m.situacao, criadoPor: m.criadoPor?.name ?? null, createdAt: m.createdAt.toISOString(),
    provedor: m.provedor, modelo: m.modelo, markdown: m.markdown, arvore: arvoreDoRegistro(m.markdown, m.arvore, m.titulo), versao: m.updatedAt.toISOString(), erro: m.erro,
    fontes: m.fontes as unknown as FonteUsada[], opcoes: semTextos(m.opcoes),
  }
}

/** As fontes do mapa, comparadas com o que existe hoje no projeto. */
export async function fontesDoMapa(s: SessaoAuthz, projectId: string, mapaId: string): Promise<FonteDoMapa[]> {
  await exigirLeitura(s, projectId)
  const m = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { fontes: true, opcoes: true } })
  if (!m) throw new MapaMentalError('Mapa mental não encontrado.', 404)
  const usadas = (m.fontes ?? []) as unknown as FonteUsada[]
  const atuais = usadas.length ? await carregarFontes(s, projectId) : []
  const colados = textosGravados(m.opcoes)
  return usadas.map(u => {
    // Texto colado e página lida ficam copiados no mapa: valem como foram lidos.
    if (u.tipo === 'TEXTO' || u.tipo === 'LINK') {
      const colado = colados.find(x => x.id === u.id)
      return { ...u, situacao: colado ? 'igual' : 'removida', ...(colado ? { trecho: colado.texto.slice(0, 2000) } : {}) }
    }
    const f = atuais.find(x => x.id === u.id)
    // O arquivo enviado não muda: se continua no projeto, é o mesmo texto.
    if (f && u.tipo === 'ARQUIVO') return { ...u, situacao: 'igual' }
    // Sem o resumo (mapas antigos), só o título denuncia uma versão nova do documento.
    const situacao: SituacaoFonte = !f ? 'removida' : u.hash ? (resumoDoTexto(f.texto) === u.hash ? 'igual' : 'alterada') : f.titulo === u.titulo ? 'desconhecida' : 'alterada'
    return { ...u, situacao }
  })
}

/** Cria um mapa pronto a partir de uma árvore (importação e cópia). */
async function criarPronto(s: SessaoAuthz, projectId: string, arvore: NoMapa, dados: { provedor: string; modelo: string; fontes: FonteUsada[]; opcoes: object }) {
  const markdown = arvoreParaMarkdown(arvore)
  if (markdown.length > LIMITE_MARKDOWN) throw new MapaMentalError('O mapa ficou grande demais.')
  const mapa = await prisma.mapaMental.create({
    data: {
      tenantId: s.tenantId, projectId, criadoPorId: s.userId, titulo: arvore.texto.slice(0, 300), markdown,
      arvore: arvore as unknown as object, situacao: 'PRONTO', provedor: dados.provedor, modelo: dados.modelo,
      fontes: dados.fontes as unknown as object, opcoes: dados.opcoes,
    },
    select: { id: true },
  })
  await comHistorico(() => registrarVersao({ tenantId: s.tenantId, mapaId: mapa.id, arvore, autorId: s.userId, origem: 'original' }))
  return { mapaId: mapa.id }
}

/** Importa um Markdown em lista ou títulos (ex.: um mapa exportado). As citações não vêm junto. */
export async function importarMapa(s: SessaoAuthz, projectId: string, markdown: string) {
  await exigirGeracao(s, projectId)
  const semCitacoes = (n: NoMapa): NoMapa => ({ ...n, refs: [], filhos: n.filhos.map(semCitacoes) })
  let arvore: NoMapa
  try { arvore = validarArvore(semCitacoes(arvoreNova(markdown.slice(0, LIMITE_MARKDOWN), 'Mapa importado'))) }
  catch { throw new MapaMentalError('Não foi possível ler o arquivo como mapa mental.') }
  if (!arvore.filhos.length) throw new MapaMentalError('O arquivo não tem tópicos. Use títulos (#, ##) ou listas (- item).')
  return criarPronto(s, projectId, arvore, { provedor: 'importado', modelo: '', fontes: [], opcoes: { detalhe: 'medio', estrutura: 'livre' } })
}

/** Nome com que os mapas gravados por um assistente via MCP aparecem na lista. */
export const PROVEDOR_MCP = 'mcp'

function escolherFontes(todas: FonteInterna[], ids: string[]): FonteInterna[] {
  return [...new Set(ids)].map(id => {
    const f = todas.find(x => x.id === id)
    // A numeração [Fn] depende da lista inteira: uma fonte ignorada trocaria as citações.
    if (!f) throw new MapaMentalError(`Fonte não encontrada neste projeto: ${id}.`, 404)
    return f
  })
}

const referenciar = (fontes: FonteInterna[]): FonteUsada[] =>
  fontes.map((f, i) => ({ ref: `F${i + 1}`, id: f.id, tipo: f.tipo, titulo: f.titulo, ...(f.ler ? {} : { hash: resumoDoTexto(f.texto) }) }))

/** Texto das fontes escolhidas, numeradas F1, F2… na ordem pedida, para um assistente externo. */
export async function lerFontes(s: SessaoAuthz, projectId: string, ids: string[]) {
  await exigirLeitura(s, projectId)
  const escolhidas = await comTexto(escolherFontes(await carregarFontes(s, projectId), ids))
  const usadas = referenciar(escolhidas)
  const { texto, truncado } = montarTextoDasFontes(escolhidas.map((f, i) => ({ ref: usadas[i].ref, titulo: f.titulo, texto: f.texto })))
  return { fontes: usadas.map(({ ref, id, titulo }) => ({ ref, id, titulo })), texto, truncado }
}

/** Cria um mapa a partir do Markdown escrito pelo assistente, guardando as fontes que ele leu. */
export async function criarMapaDeMarkdown(s: SessaoAuthz, projectId: string, entrada: { markdown: string; fontes?: string[]; titulo?: string }) {
  await exigirGeracao(s, projectId)
  if (entrada.markdown.length > LIMITE_MARKDOWN) throw new MapaMentalError('O mapa ficou grande demais.')
  const fontes = entrada.fontes?.length ? referenciar(escolherFontes(await carregarFontes(s, projectId), entrada.fontes)) : []
  let arvore: NoMapa
  try { arvore = arvoreNova(entrada.markdown, 'Mapa mental') } catch { throw new MapaMentalError('Não foi possível ler o Markdown como mapa mental.') }
  if (entrada.titulo?.trim()) arvore = { ...arvore, texto: entrada.titulo.trim().slice(0, 300) }
  if (!arvore.filhos.length) throw new MapaMentalError('O Markdown não tem tópicos. Use títulos (#, ##) ou listas (- item).')
  // Mesmo caminho da tela para a triagem: o autor das marcas é quem está gravando.
  const autor = await prisma.user.findFirst({ where: { id: s.userId, tenantId: s.tenantId }, select: { name: true } })
  try { arvore = validarArvore(carimbarDecisoes(null, arvore, { porId: s.userId, por: autor?.name ?? 'Usuário', em: new Date().toISOString() }).arvore) }
  catch { throw new MapaMentalError('O mapa é grande ou profundo demais, ou tem tópicos longos demais.') }
  return criarPronto(s, projectId, arvore, { provedor: PROVEDOR_MCP, modelo: '', fontes, opcoes: { detalhe: 'medio', estrutura: 'livre' } })
}

/** Tópicos com anotações da equipe que deixariam de existir na árvore nova. */
function anotacoesPerdidas(antiga: NoMapa, nova: NoMapa, comentados: Set<string>): string[] {
  const ficam = new Set<string>()
  const pilha = [nova]
  while (pilha.length) { const n = pilha.pop()!; ficam.add(n.id); pilha.push(...n.filhos) }
  const perdidos: string[] = []
  const visitar = [antiga]
  while (visitar.length) {
    const n = visitar.pop()!
    if (!ficam.has(n.id) && (n.nota || n.responsavel || n.eap || n.motivo || comentados.has(n.id))) perdidos.push(n.texto)
    visitar.push(...n.filhos)
  }
  return perdidos
}

/**
 * Substitui o conteúdo do mapa pelo Markdown do assistente. Tópicos de mesmo texto no mesmo
 * lugar mantêm id, anotações e estilo; perder anotações da equipe exige confirmação.
 */
export async function atualizarMapaDeMarkdown(s: SessaoAuthz, projectId: string, mapaId: string, entrada: { markdown: string; versao: string; confirmarPerdas?: boolean }) {
  await exigirGeracao(s, projectId)
  if (entrada.markdown.length > LIMITE_MARKDOWN) throw new MapaMentalError('O mapa ficou grande demais.')
  const atual = await obterMapa(s, projectId, mapaId)
  const nova = markdownParaArvore(entrada.markdown, atual.arvore.texto)
  if (!nova.filhos.length) throw new MapaMentalError('O Markdown não tem tópicos. Use títulos (#, ##) ou listas (- item).')
  const arvore = preservarIds(atual.arvore, comIdsEstaveis(nova))
  const comentarios = await prisma.mapaMentalComentario.findMany({ where: { mapaId, tenantId: s.tenantId, deletedAt: null }, select: { topicoId: true } })
  const perdidos = anotacoesPerdidas(atual.arvore, arvore, new Set(comentarios.map(c => c.topicoId)))
  if (perdidos.length && !entrada.confirmarPerdas) {
    const lista = perdidos.slice(0, 10).map(t => `"${t.slice(0, 80)}"`).join(', ')
    throw new MapaMentalError(`${perdidos.length} tópico(s) com nota, comentário, responsável, motivo ou vínculo com a EAP sairiam do mapa: ${lista}. Mantenha o texto deles ou confirme a perda.`, 422)
  }
  return salvarMapa(s, projectId, mapaId, arvore, entrada.versao)
}

/** Cópia de um mapa: mantém estilo, triagem e notas; não mantém o vínculo com a EAP, os responsáveis nem os comentários. */
export async function duplicarMapa(s: SessaoAuthz, projectId: string, mapaId: string) {
  await exigirGeracao(s, projectId)
  const m = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null } })
  if (!m) throw new MapaMentalError('Mapa mental não encontrado.', 404)
  const semEap = (n: NoMapa): NoMapa => { const { eap: _eap, ...resto } = n; return { ...resto, filhos: n.filhos.map(semEap) } }
  const original = arvoreDoRegistro(m.markdown, m.arvore, m.titulo)
  const copia = { ...semResponsaveis(semEap(original)), texto: `${original.texto.slice(0, 280)} (cópia)` }
  return criarPronto(s, projectId, copia, { provedor: m.provedor, modelo: m.modelo, fontes: m.fontes as unknown as FonteUsada[], opcoes: m.opcoes as object })
}

export async function excluirMapa(s: SessaoAuthz, projectId: string, mapaId: string) {
  await exigirGeracao(s, projectId)
  const { count } = await prisma.mapaMental.updateMany({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, data: { deletedAt: new Date() } })
  if (!count) throw new MapaMentalError('Mapa mental não encontrado.', 404)
}

export interface PedidoGeracao {
  fontes: string[]
  detalhe: Detalhe
  estrutura: Estrutura
  instrucoes?: string
  /** Conexão de IA usada (para as ações do mapa reaproveitarem). */
  conexaoId?: string
  /** Idioma do mapa gerado; ausente = português. */
  idioma?: Idioma
  textos?: TextoColado[]
  /** Páginas públicas usadas como fonte. */
  links?: string[]
}

/** Uma geração por usuário por vez; uma geração parada há mais de 10 min não bloqueia. */
const JANELA_GERANDO_MS = 10 * 60 * 1000

/**
 * Prepara a geração: confere permissões e fontes, cria o registro GERANDO e devolve o
 * pedido para a IA. A rota faz o streaming e chama `concluirGeracao`.
 */
export async function iniciarGeracao(s: SessaoAuthz, projectId: string, pedido: PedidoGeracao, provedor: ProvedorIa) {
  await exigirGeracao(s, projectId)
  const emAndamento = await prisma.mapaMental.findFirst({
    where: { criadoPorId: s.userId, situacao: 'GERANDO', deletedAt: null, createdAt: { gt: new Date(Date.now() - JANELA_GERANDO_MS) } },
    select: { id: true },
  })
  if (emAndamento) throw new MapaMentalError('Você já tem um mapa mental sendo gerado. Aguarde terminar ou cancele.', 409)

  const todas = pedido.fontes.length ? await carregarFontes(s, projectId) : []
  const colados = textosColados(pedido.textos)
  const lidas = await paginas(pedido.links)
  const guardadas = [...colados, ...lidas]
  const escolhidas = [...await comTexto(pedido.fontes.map(id => todas.find(f => f.id === id)).filter((f): f is NonNullable<typeof f> => !!f)), ...guardadas]
  // Como no Mapify, o pedido escrito basta; as fontes do projeto são contexto opcional.
  if (!escolhidas.length && !pedido.instrucoes?.trim()) throw new MapaMentalError('Escreva o que você quer mapear ou escolha ao menos uma fonte do projeto.')
  const usadas: FonteUsada[] = escolhidas.map((f, i) => ({ ref: `F${i + 1}`, id: f.id, tipo: f.tipo, titulo: f.titulo, hash: resumoDoTexto(f.texto), ...(f.url ? { url: f.url } : {}) }))
  const { texto, truncado } = montarTextoDasFontes(escolhidas.map((f, i) => ({ ref: usadas[i].ref, titulo: f.titulo, texto: f.texto })))

  const projeto = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { name: true } })
  const mapa = await prisma.mapaMental.create({
    data: {
      tenantId: s.tenantId, projectId, titulo: projeto.name.slice(0, 300), criadoPorId: s.userId,
      fontes: usadas as unknown as object, opcoes: { detalhe: pedido.detalhe, estrutura: pedido.estrutura, instrucoes: pedido.instrucoes?.trim() || undefined, conexaoId: pedido.conexaoId || undefined, idioma: pedido.idioma, ...(guardadas.length ? { textos: guardadas.map(t => ({ id: t.id, titulo: t.titulo, texto: t.texto, ...(t.url ? { url: t.url } : {}) })) } : {}) },
      provedor: provedor.id, modelo: provedor.modelo,
    },
    select: { id: true },
  })
  return {
    mapaId: mapa.id,
    truncado,
    fontes: usadas,
    pedidoIa: {
      sistema: montarPromptSistema(),
      mensagens: [{ role: 'user' as const, content: montarPromptUsuario({ nomeProjeto: projeto.name, textoFontes: texto, detalhe: pedido.detalhe, estrutura: pedido.estrutura, instrucoes: pedido.instrucoes, idioma: pedido.idioma && IDIOMAS[pedido.idioma].toLowerCase() }) }],
      temperatura: 0.3,
    },
  }
}

/** Grava o resultado (inclusive parcial) e a situação final. O título vem da raiz do mapa. */
export async function concluirGeracao(mapaId: string, resultado: { markdown: string; situacao: 'PRONTO' | 'ERRO' | 'CANCELADO'; erro?: string; usado?: { provedor: string; modelo: string } }) {
  const raiz = markdownParaArvore(resultado.markdown, '')
  const arvore = arvoreNova(resultado.markdown)
  const gravado = await prisma.mapaMental.update({
    where: { id: mapaId },
    data: {
      markdown: resultado.markdown,
      arvore: arvore as unknown as object,
      situacao: resultado.situacao,
      erro: resultado.erro?.slice(0, 1000) ?? null,
      ...(raiz.texto ? { titulo: raiz.texto.slice(0, 300) } : {}),
      // Com reserva, quem respondeu pode não ser o primeiro da ordem.
      ...(resultado.usado ? { provedor: resultado.usado.provedor.slice(0, 60), modelo: resultado.usado.modelo.slice(0, 200) } : {}),
    },
    select: { tenantId: true, criadoPorId: true },
  })
  if (resultado.markdown.trim()) await comHistorico(() => registrarVersao({ tenantId: gravado.tenantId, mapaId, arvore, autorId: gravado.criadoPorId, origem: 'geracao' }))
}

/** O histórico é complemento: falhar nele não pode perder o salvamento do mapa. */
async function comHistorico(acao: () => Promise<void>) {
  try { await acao() } catch (e) { console.error('[mapa-mental] falha ao registrar versão', e) }
}

/** Limite do Markdown salvo (edição manual): cerca de 5 mil nós. */
export const LIMITE_MARKDOWN = 300_000

/**
 * Grava a edição do mapa. `versao` é o updatedAt lido; se outra pessoa salvou depois,
 * responde 409 para o editor recarregar em vez de sobrescrever.
 */
export async function salvarMapa(s: SessaoAuthz, projectId: string, mapaId: string, arvore: unknown, versao: string): Promise<{ versao: string; titulo: string; decisoes: Record<string, Decisao> }> {
  await exigirGeracao(s, projectId)
  const lido = new Date(versao)
  if (Number.isNaN(lido.getTime())) throw new MapaMentalError('Versão do mapa inválida.')
  let raiz: NoMapa
  try { raiz = validarArvore(arvore) } catch (e) {
    throw new MapaMentalError(e instanceof Error && !('issues' in e) ? e.message : 'O conteúdo do mapa é inválido.')
  }
  // O que já está gravado diz o que mudou: decisões de triagem e responsáveis.
  const gravado = temTriagem(raiz) || temResponsavel(raiz)
    ? await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { arvore: true, markdown: true, titulo: true } })
    : null
  const anterior = gravado ? arvoreDoRegistro(gravado.markdown, gravado.arvore, gravado.titulo) : null
  let avisar: Parameters<typeof avisarResponsaveis>[3] = []
  if (temResponsavel(raiz)) ({ arvore: raiz, avisar } = await conferirResponsaveis(s, projectId, anterior, raiz))
  // Triagem com rastro: quem decidiu é quem está salvando.
  let decisoes: Record<string, Decisao> = {}
  if (temTriagem(raiz)) {
    const autor = await prisma.user.findFirst({ where: { id: s.userId, tenantId: s.tenantId }, select: { name: true } })
    const carimbo = carimbarDecisoes(anterior, raiz, { porId: s.userId, por: autor?.name ?? 'Usuário', em: new Date().toISOString() })
    raiz = carimbo.arvore
    decisoes = carimbo.novas
  } else raiz = carimbarDecisoes(null, raiz, { porId: s.userId, por: '', em: '' }).arvore
  const markdown = arvoreParaMarkdown(raiz)
  if (markdown.length > LIMITE_MARKDOWN) throw new MapaMentalError('O mapa ficou grande demais para salvar.')
  const titulo = raiz.texto.slice(0, 300)
  await comHistorico(() => garantirOriginal(s.tenantId, projectId, mapaId))
  const { count } = await prisma.mapaMental.updateMany({
    where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null, updatedAt: lido, situacao: { not: 'GERANDO' } },
    data: { markdown, arvore: raiz as unknown as object, titulo },
  })
  if (!count) {
    const atual = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { situacao: true } })
    if (!atual) throw new MapaMentalError('Mapa mental não encontrado.', 404)
    if (atual.situacao === 'GERANDO') throw new MapaMentalError('O mapa ainda está sendo gerado.', 409)
    throw new MapaMentalError('Outra pessoa salvou este mapa depois que você o abriu. Recarregue para ver a versão atual.', 409)
  }
  await comHistorico(() => registrarVersao({ tenantId: s.tenantId, mapaId, arvore: raiz, autorId: s.userId, origem: 'edicao' }))
  try { await avisarResponsaveis(s, projectId, mapaId, avisar) } catch (e) { console.error('[mapa-mental] falha ao notificar responsáveis', e) }
  const salvo = await prisma.mapaMental.findUniqueOrThrow({ where: { id: mapaId }, select: { updatedAt: true } })
  return { versao: salvo.updatedAt.toISOString(), titulo, decisoes }
}

function noPorPosicao(raiz: NoMapa, alvo: string): NoMapa[] {
  const indices = alvo.split('.')
  if (indices[0] !== '0') return []
  const trilha = [raiz]
  for (const i of indices.slice(1)) {
    const proximo = trilha[trilha.length - 1].filhos[Number(i)]
    if (!proximo) return []
    trilha.push(proximo)
  }
  return trilha
}

/** As fontes usadas na geração do mapa, com as mesmas referências [Fn], como estão hoje. */
export async function textoDasFontesDoMapa(s: SessaoAuthz, projectId: string, mapa: { fontes: unknown; opcoes: unknown }) {
  const usadas = (mapa.fontes ?? []) as FonteUsada[]
  const todas = usadas.length ? [...await carregarFontes(s, projectId), ...textosGravados(mapa.opcoes)] : []
  const disponiveis: { ref: string; titulo: string; texto: string }[] = []
  for (const u of usadas) {
    const f = todas.find(x => x.id === u.id)
    if (!f) continue
    // Um PDF que não dá mais para ler não impede a ação no mapa.
    const texto = f.ler ? await f.ler().catch(() => '') : f.texto
    if (texto) disponiveis.push({ ref: u.ref, titulo: f.titulo, texto })
  }
  const { texto } = montarTextoDasFontes(disponiveis)
  return { texto: texto || (usadas.length ? '(as fontes deste mapa não estão mais disponíveis)' : '') }
}

/**
 * Prepara uma ação de IA sobre um ramo (expandir, resumir, regenerar). O mapa vai como o
 * editor tem agora (inclusive sem salvar); `alvo` é o id posicional ("0.2.1") nesse Markdown.
 * As fontes são as mesmas usadas na geração do mapa, com as mesmas referências [Fn].
 */
export async function prepararAcaoRamo(s: SessaoAuthz, projectId: string, mapaId: string, entrada: { markdown: string; alvo: string; acao: AcaoRamo; idioma?: Idioma; pedido?: string }) {
  await exigirGeracao(s, projectId)
  if (entrada.markdown.length > LIMITE_MARKDOWN) throw new MapaMentalError('O mapa está grande demais para a IA.')
  const mapa = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { fontes: true, situacao: true, opcoes: true } })
  if (!mapa) throw new MapaMentalError('Mapa mental não encontrado.', 404)
  if (mapa.situacao === 'GERANDO') throw new MapaMentalError('O mapa ainda está sendo gerado.', 409)
  const raiz = markdownParaArvore(entrada.markdown)
  const trilha = noPorPosicao(raiz, entrada.alvo)
  if (!trilha.length) throw new MapaMentalError('O ramo escolhido não existe mais no mapa.')
  if (entrada.acao === 'pedido' && !entrada.pedido?.trim()) throw new MapaMentalError('Escreva o que mudar no mapa.')
  // Na raiz, as ações valem para o mapa inteiro e a resposta é o mapa completo (expandir na raiz cria ramos novos).
  const mapaInteiro = trilha.length === 1 && entrada.acao !== 'expandir'

  const { texto } = await textoDasFontesDoMapa(s, projectId, mapa)
  const opcoesMapa = mapa.opcoes as { instrucoes?: string; conexaoId?: string } | null
  const pedidoOriginal = opcoesMapa?.instrucoes
  return {
    mapaInteiro,
    conexaoId: opcoesMapa?.conexaoId ?? null,
    sistema: mapaInteiro ? montarPromptSistemaMapa() : montarPromptSistemaRamo(),
    mensagens: [{ role: 'user' as const, content: montarPromptRamo({
      acao: entrada.acao, mapa: entrada.markdown, caminho: trilha.map(n => n.texto), ramo: ramoParaLista(trilha[trilha.length - 1]),
      textoFontes: texto,
      pedidoOriginal, idioma: entrada.idioma, pedido: entrada.pedido, mapaInteiro,
    }) }],
    temperatura: entrada.acao === 'regenerar' ? 0.6 : 0.3,
    ...(mapaInteiro ? {} : { maxTokens: 3000 }),
  }
}

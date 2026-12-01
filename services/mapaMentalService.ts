import 'server-only'
import prisma from '@/lib/prisma'
import { Prisma } from '@/lib/generated/prisma'
import { exigirPermissao, type SessaoAuthz } from '@/services/authz'
import { htmlParaTexto, jsonParaTexto, montarTextoDasFontes } from '@/lib/mapaMental/fontesTexto'
import { montarPromptSistema, montarPromptUsuario, type Detalhe, type Estrutura } from '@/lib/mapaMental/prompt'
import { markdownParaArvore } from '@/lib/mapaMental/markdown'
import type { ProvedorIa } from '@/lib/ia/tipos'

/**
 * Mapa mental com IA (SDD docs/specs/mapa-mental-ia.md).
 * Fontes: cadastro do projeto, documentos aprovados (Termo, Escopo, Canvas, Lições, Riscos) e atas.
 * Nunca entram: Avaliação de R.H., Registro de Stakeholders, Capa e EAP.
 */

export type TipoFonte = 'PROJETO' | 'CHARTER' | 'ESCOPO' | 'CANVAS' | 'LICOES' | 'RISCOS' | 'ATA'

export interface FonteDisponivel {
  id: string
  tipo: TipoFonte
  grupo: string
  titulo: string
  caracteres: number
  /** Marcada por padrão no formulário. */
  padrao: boolean
}

export interface FonteUsada { ref: string; id: string; tipo: TipoFonte; titulo: string }

const DOCUMENTOS: { tipo: Exclude<TipoFonte, 'PROJETO' | 'ATA' | 'RISCOS'>; titulo: string }[] = [
  { tipo: 'CHARTER', titulo: 'Termo de Abertura' },
  { tipo: 'ESCOPO', titulo: 'Declaração do Escopo' },
  { tipo: 'CANVAS', titulo: 'Canvas do projeto' },
  { tipo: 'LICOES', titulo: 'Lições aprendidas' },
]

export class MapaMentalError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
    this.name = 'MapaMentalError'
  }
}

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
async function carregarFontes(s: SessaoAuthz, projectId: string): Promise<(FonteDisponivel & { texto: string })[]> {
  const projeto = await prisma.project.findFirst({
    where: { id: projectId, tenantId: s.tenantId, deletedAt: null },
    select: { name: true, description: true, justificativa: true, objetivos: true, metodologia: true, descricaoProduto: true, premissas: true, restricoes: true, limitesAutoridade: true, startDate: true, endDate: true },
  })
  if (!projeto) throw new MapaMentalError('Projeto não encontrado.', 404)

  const fontes: (FonteDisponivel & { texto: string })[] = []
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
  return fontes
}

export async function listarFontes(s: SessaoAuthz, projectId: string): Promise<FonteDisponivel[]> {
  await exigirLeitura(s, projectId)
  return (await carregarFontes(s, projectId)).map(({ texto: _texto, ...f }) => f)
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
  erro: string | null
  fontes: FonteUsada[]
  opcoes: { detalhe: Detalhe; estrutura: Estrutura; instrucoes?: string }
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
    provedor: m.provedor, modelo: m.modelo, markdown: m.markdown, erro: m.erro,
    fontes: m.fontes as unknown as FonteUsada[], opcoes: m.opcoes as unknown as MapaMentalCompleto['opcoes'],
  }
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

  const todas = await carregarFontes(s, projectId)
  const escolhidas = pedido.fontes.map(id => todas.find(f => f.id === id)).filter((f): f is NonNullable<typeof f> => !!f)
  if (!escolhidas.length) throw new MapaMentalError('Escolha ao menos uma fonte com conteúdo.')
  const usadas: FonteUsada[] = escolhidas.map((f, i) => ({ ref: `F${i + 1}`, id: f.id, tipo: f.tipo, titulo: f.titulo }))
  const { texto, truncado } = montarTextoDasFontes(escolhidas.map((f, i) => ({ ref: usadas[i].ref, titulo: f.titulo, texto: f.texto })))

  const projeto = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { name: true } })
  const mapa = await prisma.mapaMental.create({
    data: {
      tenantId: s.tenantId, projectId, titulo: projeto.name.slice(0, 300), criadoPorId: s.userId,
      fontes: usadas as unknown as object, opcoes: { detalhe: pedido.detalhe, estrutura: pedido.estrutura, instrucoes: pedido.instrucoes?.trim() || undefined },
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
      mensagens: [{ role: 'user' as const, content: montarPromptUsuario({ nomeProjeto: projeto.name, textoFontes: texto, detalhe: pedido.detalhe, estrutura: pedido.estrutura, instrucoes: pedido.instrucoes }) }],
      temperatura: 0.3,
    },
  }
}

/** Grava o resultado (inclusive parcial) e a situação final. O título vem da raiz do mapa. */
export async function concluirGeracao(mapaId: string, resultado: { markdown: string; situacao: 'PRONTO' | 'ERRO' | 'CANCELADO'; erro?: string }) {
  const raiz = markdownParaArvore(resultado.markdown, '')
  await prisma.mapaMental.update({
    where: { id: mapaId },
    data: {
      markdown: resultado.markdown,
      situacao: resultado.situacao,
      erro: resultado.erro?.slice(0, 1000) ?? null,
      ...(raiz.texto ? { titulo: raiz.texto.slice(0, 300) } : {}),
    },
  })
}

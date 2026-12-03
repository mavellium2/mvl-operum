import 'server-only'
import prisma from '@/lib/prisma'
import { exigirPermissao, type SessaoAuthz } from '@/services/authz'
import { LIMITE_MARKDOWN, textoDasFontesDoMapa } from '@/services/mapaMentalService'
import { MapaMentalError } from '@/services/mapaMentalErro'
import { LIMITE_PERGUNTA, montarPromptPergunta, montarPromptSistemaPergunta, type MensagemDoMapa } from '@/lib/mapaMental/chat'
import type { MensagemIa } from '@/lib/ia/tipos'

/** Mensagens anteriores que vão junto com a pergunta e que ficam guardadas por pessoa e mapa. */
const NO_CONTEXTO = 8
const GUARDADAS = 40
const LIMITE_RESPOSTA = 20_000

async function mapaParaPerguntar(s: SessaoAuthz, projectId: string, mapaId: string) {
  // Perguntar não altera o mapa, mas consome a IA da instituição: mesma permissão de gerar.
  await exigirPermissao(s, projectId, 'projeto:ver')
  await exigirPermissao(s, projectId, 'documentos:ver')
  await exigirPermissao(s, projectId, 'documentos:editar')
  const mapa = await prisma.mapaMental.findFirst({ where: { id: mapaId, projectId, tenantId: s.tenantId, deletedAt: null }, select: { fontes: true, opcoes: true, situacao: true } })
  if (!mapa) throw new MapaMentalError('Mapa mental não encontrado.', 404)
  return mapa
}

const daPessoa = (s: SessaoAuthz, mapaId: string) => ({ tenantId: s.tenantId, mapaId, userId: s.userId })

async function ultimas(s: SessaoAuthz, mapaId: string, quantas: number): Promise<MensagemDoMapa[]> {
  const linhas = await prisma.mapaMentalMensagem.findMany({ where: daPessoa(s, mapaId), orderBy: { createdAt: 'desc' }, take: quantas, select: { papel: true, texto: true } })
  const ordem = linhas.reverse().map(m => ({ papel: m.papel === 'assistant' ? 'assistant' as const : 'user' as const, texto: m.texto }))
  // A conversa enviada começa numa pergunta.
  return ordem.slice(Math.max(0, ordem.findIndex(m => m.papel === 'user')))
}

export async function conversaDoMapa(s: SessaoAuthz, projectId: string, mapaId: string) {
  await mapaParaPerguntar(s, projectId, mapaId)
  return ultimas(s, mapaId, GUARDADAS)
}

export async function limparConversa(s: SessaoAuthz, projectId: string, mapaId: string) {
  await mapaParaPerguntar(s, projectId, mapaId)
  await prisma.mapaMentalMensagem.deleteMany({ where: daPessoa(s, mapaId) })
}

/** Monta o pedido à IA. O mapa vai como o editor tem agora, inclusive sem salvar. */
export async function prepararPergunta(s: SessaoAuthz, projectId: string, mapaId: string, entrada: { markdown: string; pergunta: string }) {
  const pergunta = entrada.pergunta.trim()
  if (!pergunta) throw new MapaMentalError('Escreva a pergunta.')
  if (pergunta.length > LIMITE_PERGUNTA) throw new MapaMentalError('A pergunta está longa demais.')
  if (entrada.markdown.length > LIMITE_MARKDOWN) throw new MapaMentalError('O mapa está grande demais para a IA.')
  const mapa = await mapaParaPerguntar(s, projectId, mapaId)
  if (mapa.situacao === 'GERANDO') throw new MapaMentalError('O mapa ainda está sendo gerado.', 409)
  const { texto } = await textoDasFontesDoMapa(s, projectId, mapa)
  const anteriores: MensagemIa[] = (await ultimas(s, mapaId, NO_CONTEXTO)).map(m => ({ role: m.papel, content: m.texto }))
  return {
    pergunta,
    conexaoId: (mapa.opcoes as { conexaoId?: string } | null)?.conexaoId ?? null,
    pedidoIa: {
      sistema: montarPromptSistemaPergunta(),
      mensagens: [...anteriores, { role: 'user' as const, content: montarPromptPergunta({ pergunta, mapa: entrada.markdown, textoFontes: texto }) }],
      temperatura: 0.2,
      maxTokens: 2000,
    },
  }
}

/** Guarda a pergunta e a resposta, e descarta o que passa do histórico curto. */
export async function registrarTroca(s: SessaoAuthz, mapaId: string, pergunta: string, resposta: string) {
  if (!resposta.trim()) return
  const agora = Date.now()
  await prisma.mapaMentalMensagem.createMany({ data: [
    { ...daPessoa(s, mapaId), papel: 'user', texto: pergunta, createdAt: new Date(agora) },
    { ...daPessoa(s, mapaId), papel: 'assistant', texto: resposta.slice(0, LIMITE_RESPOSTA), createdAt: new Date(agora + 1) },
  ] })
  const antigas = await prisma.mapaMentalMensagem.findMany({ where: daPessoa(s, mapaId), orderBy: { createdAt: 'desc' }, skip: GUARDADAS, select: { id: true } })
  if (antigas.length) await prisma.mapaMentalMensagem.deleteMany({ where: { id: { in: antigas.map(a => a.id) } } })
}

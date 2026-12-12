import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { Readable } from 'node:stream'
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import prisma from '@/lib/prisma'
import { BUCKET, publicUrl, s3 } from '@/lib/minio'
import {
  ARQUIVO_DADOS, ErroPacote, FORMATO_PACOTE, PASTA_ARQUIVOS, urlsDoStorage,
  type ArquivoPacote, type Catalogos, type Linha, type PacoteProjetos, type ProjetoPacote, type UsuarioPacote,
} from '@/lib/pacoteProjeto'
import { TABELA_ANEXOS, TABELAS, type TipoRef } from './tabelas'

export const LIMITE_PACOTE_BYTES = Number(process.env.PACOTE_PROJETO_MAX_MB ?? 1024) * 1024 * 1024

const CAMPOS_USUARIO = {
  id: true, name: true, email: true, cargo: true, departamento: true, hourlyRate: true, isActive: true, deletedAt: true,
  avatarUrl: true, signatureUrl: true, phone: true, cep: true, logradouro: true, numero: true, complemento: true,
  bairro: true, cidade: true, estado: true, notes: true,
} as const

async function anexosDosCards(cardIds: string[]): Promise<Linha[]> {
  if (cardIds.length === 0) return []
  try {
    return await prisma.$queryRaw<Linha[]>`
      SELECT "id", "cardId", "fileName", "fileType", "filePath", "fileSize", "isCover", "createdAt", "updatedAt"
      FROM "files"."Attachment" WHERE "cardId" = ANY(${cardIds}) AND "deletedAt" IS NULL ORDER BY "createdAt" ASC`
  } catch (erro) {
    // Ambiente sem o schema `files` (ex.: desenvolvimento só com o app): o pacote sai sem anexos.
    console.error('[pacote-projeto] anexos de cards indisponíveis: %s', erro instanceof Error ? erro.message : 'erro')
    return []
  }
}

/** Lê todas as tabelas de um projeto e devolve também o que elas referenciam fora do projeto. */
async function lerProjeto(tenantId: string, projetoId: string, refs: Record<TipoRef, Set<string>>): Promise<ProjetoPacote> {
  const ids: Record<string, string[]> = {}
  const tabelas: Record<string, Linha[]> = {}
  for (const t of TABELAS) {
    const linhas = t.chave === TABELA_ANEXOS ? await anexosDosCards(ids.cards ?? []) : await t.buscar({ projetoId, tenantId, ids: k => ids[k] ?? [] })
    tabelas[t.chave] = JSON.parse(JSON.stringify(linhas)) as Linha[]
    ids[t.chave] = linhas.map(l => String(l.id ?? '')).filter(Boolean)
    for (const [campo, [tipo]] of Object.entries(t.fks)) {
      if (tipo === 'interno') continue
      for (const l of linhas) if (typeof l[campo] === 'string' && l[campo]) refs[tipo].add(l[campo] as string)
    }
  }
  const projeto = tabelas.project[0]
  if (!projeto) throw new ErroPacote('Projeto não encontrado nesta instituição.', 404)
  return { id: projetoId, nome: String(projeto.name), tabelas }
}

async function lerCatalogos(tenantId: string, refs: Record<TipoRef, Set<string>>): Promise<Catalogos> {
  const em = (s: Set<string>) => ({ in: [...s] })
  const [stakeholders, tags] = await Promise.all([
    refs.stakeholder.size ? prisma.stakeholder.findMany({ where: { id: em(refs.stakeholder), tenantId } }) : [],
    refs.tag.size ? prisma.tag.findMany({ where: { id: em(refs.tag), tenantId } }) : [],
  ])
  // Quem é dono de tag ou contato de stakeholder também vai no pacote, para casar com o destino.
  for (const s of stakeholders) if (s.userId) refs.usuario.add(s.userId)
  for (const t of tags) refs.usuario.add(t.userId)

  const [usuarios, funcoes, departamentos, modelosEap] = await Promise.all([
    refs.usuario.size ? prisma.user.findMany({ where: { id: em(refs.usuario), tenantId }, select: CAMPOS_USUARIO }) : [],
    refs.funcao.size ? prisma.role.findMany({ where: { id: em(refs.funcao), tenantId }, include: { permissions: { select: { permission: { select: { name: true } } } } } }) : [],
    refs.departamento.size ? prisma.department.findMany({ where: { id: em(refs.departamento), tenantId } }) : [],
    refs.modeloEap.size ? prisma.eapTemplate.findMany({ where: { id: em(refs.modeloEap), tenantId } }) : [],
  ])
  const json = <T,>(v: T) => JSON.parse(JSON.stringify(v)) as T
  return {
    usuarios: json(usuarios) as unknown as UsuarioPacote[],
    funcoes: json(funcoes.map(({ permissions, ...r }) => ({ ...r, permissoes: permissions.map(p => p.permission.name) }))),
    departamentos: json(departamentos),
    tags: json(tags),
    stakeholders: json(stakeholders),
    modelosEap: json(modelosEap),
  }
}

async function objeto(chave: string): Promise<{ tipo: string; tamanho: number } | null> {
  try {
    const h = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: chave }))
    return { tipo: h.ContentType ?? 'application/octet-stream', tamanho: Number(h.ContentLength ?? 0) }
  } catch {
    return null
  }
}

/** Descobre os arquivos do storage citados no pacote (URLs em qualquer texto e chaves de arquivos do projeto). */
async function listarArquivos(pacote: Omit<PacoteProjetos, 'arquivos'>): Promise<ArquivoPacote[]> {
  const prefixo = pacote.origem.prefixoStorage
  const donos = new Map<string, Set<string>>()
  const citar = (chave: string, dono: string) => {
    if (!chave) return
    if (!donos.has(chave)) donos.set(chave, new Set())
    donos.get(chave)!.add(dono)
  }
  const doTexto = (valor: unknown, dono: string) => {
    for (const url of urlsDoStorage(JSON.stringify(valor), prefixo)) citar(url.slice(prefixo.length), dono)
  }
  for (const u of pacote.catalogos.usuarios) doTexto(u, `usuario:${u.id}`)
  doTexto({ ...pacote.catalogos, usuarios: [] }, 'projeto')
  for (const p of pacote.projetos) {
    doTexto(p.tabelas, 'projeto')
    for (const a of p.tabelas.arquivosProjeto ?? []) citar(String(a.chave), 'projeto')
  }

  const saida: ArquivoPacote[] = []
  let total = 0
  for (const [chave, d] of donos) {
    const meta = await objeto(chave)
    total += meta?.tamanho ?? 0
    if (total > LIMITE_PACOTE_BYTES) {
      throw new ErroPacote(`Os arquivos dos projetos passam do limite de ${Math.round(LIMITE_PACOTE_BYTES / 1024 / 1024)} MB por pacote. Exporte menos projetos por vez.`, 413)
    }
    saida.push({
      ref: `${PASTA_ARQUIVOS}${String(saida.length + 1).padStart(5, '0')}`,
      chave, tipo: meta?.tipo ?? 'application/octet-stream', tamanho: meta?.tamanho ?? 0, donos: [...d], ...(meta ? {} : { ausente: true }),
    })
  }
  return saida
}

export async function montarPacote(p: { tenantId: string; projetoIds: string[]; exportadoPor: string }): Promise<PacoteProjetos> {
  const projetoIds = [...new Set(p.projetoIds)]
  if (projetoIds.length === 0) throw new ErroPacote('Selecione ao menos um projeto.')
  const tenant = await prisma.tenant.findFirst({ where: { id: p.tenantId, deletedAt: null }, select: { id: true, name: true } })
  if (!tenant) throw new ErroPacote('Instituição não encontrada.', 404)

  const refs: Record<TipoRef, Set<string>> = {
    interno: new Set(), usuario: new Set(), funcao: new Set(), departamento: new Set(), tag: new Set(), stakeholder: new Set(), modeloEap: new Set(),
  }
  const projetos: ProjetoPacote[] = []
  for (const id of projetoIds) projetos.push(await lerProjeto(tenant.id, id, refs))
  const catalogos = await lerCatalogos(tenant.id, refs)

  const base = { formato: FORMATO_PACOTE, exportadoEm: new Date().toISOString(), exportadoPor: p.exportadoPor,
    origem: { tenantId: tenant.id, tenantNome: tenant.name, prefixoStorage: publicUrl('') }, catalogos, projetos } as const
  return { ...base, arquivos: await listarArquivos(base) }
}

/** Gera o .zip aos poucos: o JSON primeiro e depois cada arquivo, sem manter o pacote inteiro na memória. */
export function streamDoPacote(pacote: PacoteProjetos): ReadableStream<Uint8Array> {
  async function* gerar(): AsyncGenerator<Uint8Array> {
    const fila: Uint8Array[] = []
    const falha: { erro: Error | null } = { erro: null }
    const zip = new Zip((e, chunk) => { if (e) falha.erro = e; else fila.push(chunk) })
    const drenar = function* () {
      if (falha.erro) throw falha.erro
      while (fila.length) yield fila.shift()!
    }

    const dados = new ZipDeflate(ARQUIVO_DADOS, { level: 6 })
    zip.add(dados)
    dados.push(new TextEncoder().encode(JSON.stringify(pacote)), true)
    yield* drenar()

    for (const a of pacote.arquivos) {
      if (a.ausente) continue
      // Mídia já vem comprimida: guarda sem recomprimir.
      const entrada = new ZipPassThrough(a.ref)
      zip.add(entrada)
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: a.chave }))
        for await (const chunk of r.Body as Readable) {
          entrada.push(chunk as Uint8Array, false)
          yield* drenar()
        }
      } finally {
        entrada.push(new Uint8Array(0), true)
      }
      yield* drenar()
    }
    zip.end()
    yield* drenar()
  }
  return Readable.toWeb(Readable.from(gerar())) as unknown as ReadableStream<Uint8Array>
}

export const nomeDoArquivoExportado = (pacote: PacoteProjetos) => {
  const base = pacote.projetos.length === 1 ? pacote.projetos[0].nome : `${pacote.projetos.length}-projetos`
  const limpo = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'projetos'
  return `operum-${limpo}-${pacote.exportadoEm.slice(0, 10)}.zip`
}

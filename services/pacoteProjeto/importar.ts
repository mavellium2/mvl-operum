import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import prisma from '@/lib/prisma'
import { Prisma } from '@/lib/generated/prisma/client'
import { BCRYPT_ROUNDS } from '@/lib/crypto'
import { BUCKET, publicUrl, s3 } from '@/lib/minio'
import { registrarAcao } from '@/services/auditoriaService'
import {
  ErroPacote, chaveNova, nomeLivre, novoId, trocarIdsNoJson, trocarUrls,
  type ArquivoPacote, type Linha, type PacoteProjetos,
} from '@/lib/pacoteProjeto'
import { ROTULOS_TABELAS, TABELAS, TABELA_ANEXOS, type TabelaSpec } from './tabelas'

/** Colunas Json do schema: `null` precisa virar `Prisma.DbNull` na gravação. */
const COLUNAS_JSON = new Set(['avaliacaoRhTitulos', 'conteudo', 'alteracoes', 'payload', 'changes', 'style', 'properties', 'nodes', 'arvore', 'fontes', 'opcoes', 'reactions'])

export interface RelatorioImportacao {
  origem: string
  destino: string
  projetos: { nome: string; nomeFinal: string; contagens: { rotulo: string; quantidade: number }[] }[]
  pessoas: { existentes: { nome: string; email: string; inativa: boolean }[]; novas: { nome: string; email: string }[] }
  funcoesNovas: string[]
  departamentosNovos: string[]
  arquivos: { total: number; bytes: number; ausentes: number }
  avisos: string[]
}

interface Item<T> { origem: T; destinoId: string; nova: boolean }

interface Resolucao {
  tenant: { id: string; name: string }
  ids: Map<string, string>
  usuarios: Item<PacoteProjetos['catalogos']['usuarios'][number]>[]
  funcoes: Item<PacoteProjetos['catalogos']['funcoes'][number]>[]
  departamentos: Item<Linha>[]
  tags: Item<Linha>[]
  stakeholders: Item<Linha>[]
  modelosEap: Item<Linha>[]
  nomesDosProjetos: Map<string, string>
  /** Arquivos que serão gravados no destino, por `ref`, com a chave e a URL nova. */
  arquivos: Map<string, { arquivo: ArquivoPacote; chave: string }>
  urls: Map<string, string>
  avisos: string[]
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase()
const str = (v: unknown) => (v == null ? '' : String(v))

/** Casa o catálogo do pacote com a instituição de destino (só leitura) e define os ids novos. */
async function resolver(pacote: PacoteProjetos, tenantId: string): Promise<Resolucao> {
  const tenant = await prisma.tenant.findFirst({ where: { id: tenantId, deletedAt: null, status: 'ACTIVE' }, select: { id: true, name: true } })
  if (!tenant) throw new ErroPacote('Instituição de destino não encontrada ou inativa.', 404)

  const c = pacote.catalogos
  const ids = new Map<string, string>()
  const avisos: string[] = []

  // Pessoas: o e-mail casa com quem já existe; quem não existe vira conta nova.
  const emails = [...new Set(c.usuarios.map(u => norm(u.email)).filter(Boolean))]
  const existentes = emails.length
    ? await prisma.user.findMany({ where: { tenantId, OR: emails.map(e => ({ email: { equals: e, mode: 'insensitive' as const } })) }, select: { id: true, email: true, isActive: true, deletedAt: true } })
    : []
  const porEmail = new Map(existentes.map(u => [norm(u.email), u]))
  const usuarios = c.usuarios.map(u => {
    const achado = porEmail.get(norm(u.email))
    const destinoId = achado?.id ?? novoId()
    ids.set(u.id, destinoId)
    return { origem: u, destinoId, nova: !achado }
  })

  const rolesDestino = c.funcoes.length
    ? await prisma.role.findMany({ where: { tenantId, nameKey: { in: c.funcoes.map(f => str(f.nameKey)) } }, select: { id: true, nameKey: true, scope: true } })
    : []
  const funcoes = c.funcoes.map(f => {
    const achado = rolesDestino.find(r => r.nameKey === f.nameKey && r.scope === f.scope)
    const destinoId = achado?.id ?? novoId()
    ids.set(str(f.id), destinoId)
    return { origem: f, destinoId, nova: !achado }
  })

  const deptosDestino = c.departamentos.length
    ? await prisma.department.findMany({ where: { tenantId, name: { in: c.departamentos.map(d => str(d.name)) } }, select: { id: true, name: true } })
    : []
  const departamentos = c.departamentos.map(d => {
    const achado = deptosDestino.find(x => x.name === d.name)
    const destinoId = achado?.id ?? novoId()
    ids.set(str(d.id), destinoId)
    return { origem: d, destinoId, nova: !achado }
  })

  // Tags são por pessoa: só existe tag no destino se a pessoa já existia.
  const donosExistentes = usuarios.filter(u => !u.nova).map(u => u.destinoId)
  const tagsDestino = donosExistentes.length && c.tags.length
    ? await prisma.tag.findMany({ where: { tenantId, userId: { in: donosExistentes } }, select: { id: true, name: true, userId: true } })
    : []
  const tags = c.tags.map(t => {
    const dono = ids.get(str(t.userId))
    const achado = tagsDestino.find(x => x.userId === dono && x.name === t.name)
    const destinoId = achado?.id ?? novoId()
    ids.set(str(t.id), destinoId)
    return { origem: t, destinoId, nova: !achado }
  })

  // Contatos: o cadastro da pessoa do sistema é um só; externos casam pelo e-mail.
  const donosDeContato = c.stakeholders.map(s => ids.get(str(s.userId))).filter((x): x is string => !!x)
  const emailsContato = c.stakeholders.filter(s => !s.userId && s.email).map(s => norm(s.email))
  const contatosDestino = c.stakeholders.length
    ? await prisma.stakeholder.findMany({
      where: { tenantId, OR: [...(donosDeContato.length ? [{ userId: { in: donosDeContato } }] : []), ...emailsContato.map(e => ({ userId: null, email: { equals: e, mode: 'insensitive' as const } }))] },
      select: { id: true, userId: true, email: true },
    })
    : []
  const stakeholders = c.stakeholders.map(s => {
    const dono = ids.get(str(s.userId))
    const achado = dono ? contatosDestino.find(x => x.userId === dono) : s.email ? contatosDestino.find(x => !x.userId && norm(x.email) === norm(s.email)) : undefined
    const destinoId = achado?.id ?? novoId()
    ids.set(str(s.id), destinoId)
    return { origem: s, destinoId, nova: !achado }
  })

  const modelosDestino = c.modelosEap.length ? await prisma.eapTemplate.findMany({ where: { tenantId }, select: { id: true, name: true, version: true } }) : []
  const modelosEap = c.modelosEap.map(m => {
    const achado = modelosDestino.find(x => x.name === m.name && x.version === m.version)
    const destinoId = achado?.id ?? novoId()
    ids.set(str(m.id), destinoId)
    return { origem: m, destinoId, nova: !achado }
  })

  // Nomes de projeto são únicos por instituição (inclusive os excluídos).
  const emUso = new Set((await prisma.project.findMany({ where: { tenantId }, select: { name: true } })).map(p => p.name))
  const nomesDosProjetos = new Map<string, string>()
  for (const p of pacote.projetos) {
    const nome = nomeLivre(p.nome, emUso)
    emUso.add(nome)
    nomesDosProjetos.set(p.id, nome)
    ids.set(p.id, novoId())
    for (const [chave, linhas] of Object.entries(p.tabelas)) {
      if (chave === 'project') continue
      for (const l of linhas) if (typeof l.id === 'string') ids.set(l.id, novoId())
    }
  }

  // Arquivos: quem já tem conta no destino mantém o próprio avatar e assinatura.
  const existentesIds = new Set(usuarios.filter(u => !u.nova).map(u => u.origem.id))
  const primeiroProjeto = ids.get(pacote.projetos[0]?.id ?? '') ?? novoId()
  const arquivos = new Map<string, { arquivo: ArquivoPacote; chave: string }>()
  const urls = new Map<string, string>()
  const destinoPrefixo = publicUrl('')
  let ausentes = 0
  for (const a of pacote.arquivos) {
    if (a.ausente) { ausentes++; continue }
    if (a.donos.every(d => d.startsWith('usuario:') && existentesIds.has(d.slice('usuario:'.length)))) continue
    // Segmentos vazios (barra dupla) são descartados; "." e ".." nunca são aceitos.
    const segmentos = chaveNova(a.chave, ids).split('/').filter(Boolean)
    if (segmentos.length === 0 || segmentos.some(seg => seg === '.' || seg === '..')) {
      throw new ErroPacote(`Pacote com caminho de arquivo inválido: ${a.chave}`)
    }
    let chave = segmentos.join('/')
    // Sem nenhum id do pacote no caminho, a chave poderia pisar num objeto do destino: isola numa pasta nova.
    if (chave === a.chave.split('/').filter(Boolean).join('/')) chave = `importados/${primeiroProjeto}/${chave}`
    arquivos.set(a.ref, { arquivo: a, chave })
    urls.set(`${pacote.origem.prefixoStorage}${a.chave}`, `${destinoPrefixo}${chave}`)
  }
  if (ausentes) avisos.push(`${ausentes} arquivo(s) não estavam no storage da origem e ficam sem o conteúdo.`)
  const inativas = usuarios.filter(u => !u.nova && (!existentes.find(e => e.id === u.destinoId)?.isActive || existentes.find(e => e.id === u.destinoId)?.deletedAt))
  if (inativas.length) avisos.push(`${inativas.length} pessoa(s) já existem no destino com a conta inativa; continuam inativas.`)

  return { tenant, ids, usuarios, funcoes, departamentos, tags, stakeholders, modelosEap, nomesDosProjetos, arquivos, urls, avisos }
}

export async function analisarPacote(pacote: PacoteProjetos, tenantId: string): Promise<RelatorioImportacao> {
  const r = await resolver(pacote, tenantId)
  return {
    origem: pacote.origem.tenantNome,
    destino: r.tenant.name,
    projetos: pacote.projetos.map(p => ({
      nome: p.nome,
      nomeFinal: r.nomesDosProjetos.get(p.id) ?? p.nome,
      contagens: Object.entries(ROTULOS_TABELAS)
        .map(([chave, [um, varios]]) => {
          const quantidade = p.tabelas[chave]?.length ?? 0
          return { rotulo: quantidade === 1 ? um : varios, quantidade }
        })
        .filter(c => c.quantidade > 0),
    })),
    pessoas: {
      existentes: r.usuarios.filter(u => !u.nova).map(u => ({ nome: u.origem.name, email: u.origem.email, inativa: !u.origem.isActive })),
      novas: r.usuarios.filter(u => u.nova).map(u => ({ nome: u.origem.name, email: u.origem.email })),
    },
    funcoesNovas: r.funcoes.filter(f => f.nova).map(f => str(f.origem.name)),
    departamentosNovos: r.departamentos.filter(d => d.nova).map(d => str(d.origem.name)),
    arquivos: { total: r.arquivos.size, bytes: [...r.arquivos.values()].reduce((s, a) => s + a.arquivo.tamanho, 0), ausentes: pacote.arquivos.filter(a => a.ausente).length },
    avisos: r.avisos,
  }
}

// ── Linhas ──────────────────────────────────────────────────

/** Aplica ids novos, instituição de destino e URLs do storage a uma linha; `null` descarta a linha. */
function transformar(spec: TabelaSpec, linha: Linha, r: Resolucao, tenantId: string, prefixoOrigem: string): Linha | null {
  const novo: Linha = { ...linha }
  for (const c of spec.remover ?? []) delete novo[c]
  if (typeof linha.id === 'string') novo.id = r.ids.get(linha.id) ?? linha.id
  for (const [campo, [, modo]] of Object.entries(spec.fks)) {
    const v = linha[campo]
    if (v == null || v === '') continue
    const destino = r.ids.get(String(v))
    if (destino) novo[campo] = destino
    else if (modo === 'req') return null
    else if (modo === 'opt') novo[campo] = null
  }
  if (spec.tenant) novo[spec.tenant] = tenantId
  for (const [campo, v] of Object.entries(novo)) {
    if (v == null || typeof v !== 'object') continue
    if (spec.fks[campo]) continue
    novo[campo] = trocarIdsNoJson(v, r.ids)
  }
  const reescrito = JSON.stringify(novo).includes(prefixoOrigem) ? trocarUrls(novo, r.urls) : novo
  for (const campo of COLUNAS_JSON) if (campo in reescrito && reescrito[campo] === null) reescrito[campo] = Prisma.DbNull
  return reescrito
}

/** Pais antes dos filhos (a EAP aponta para si mesma). */
function paisPrimeiro(linhas: Linha[]): Linha[] {
  const porId = new Map(linhas.map(l => [str(l.id), l]))
  const profundidade = (l: Linha, n = 0): number => (l.parentId && porId.has(str(l.parentId)) && n < 200 ? 1 + profundidade(porId.get(str(l.parentId))!, n + 1) : 0)
  return linhas.map(l => [profundidade(l), l] as const).sort((a, b) => a[0] - b[0]).map(([, l]) => l)
}

interface Inserivel { createMany(args: { data: Linha[] }): Promise<unknown> }
async function inserir(tx: Prisma.TransactionClient, modelo: string, linhas: Linha[]) {
  const delegado = (tx as unknown as Record<string, Inserivel>)[modelo]
  if (!delegado) throw new Error(`Modelo desconhecido: ${modelo}`)
  for (let i = 0; i < linhas.length; i += 1000) await delegado.createMany({ data: linhas.slice(i, i + 1000) })
}

export interface ResultadoImportacao {
  projetos: { id: string; nome: string }[]
  pessoasNovas: number
  pessoasExistentes: number
  arquivos: number
  avisos: string[]
}

/** Lê os arquivos do pacote, um a um, chamando `aoLer(ref, conteúdo)`. */
export type LeitorDeArquivos = (aoLer: (ref: string, dados: Uint8Array) => Promise<void>) => Promise<void>

export async function importarPacote(
  pacote: PacoteProjetos,
  p: { tenantId: string; operadorId: string; lerArquivos: LeitorDeArquivos },
): Promise<ResultadoImportacao> {
  const r = await resolver(pacote, p.tenantId)
  const tenantId = r.tenant.id
  const avisos = [...r.avisos]

  // 1) Arquivos primeiro: se o banco falhar depois, apagamos o que foi enviado.
  const enviados: string[] = []
  try {
    await p.lerArquivos(async (ref, dados) => {
      const alvo = r.arquivos.get(ref)
      if (!alvo) return
      await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: alvo.chave, Body: dados, ContentType: alvo.arquivo.tipo }))
      enviados.push(alvo.chave)
    })
    const faltando = [...r.arquivos.values()].filter(a => !enviados.includes(a.chave))
    if (faltando.length) throw new ErroPacote(`O pacote está incompleto: faltam ${faltando.length} arquivo(s) dentro do .zip.`)
    const resultado = await gravar(pacote, r, p, tenantId, avisos, enviados.length)
    return resultado
  } catch (erro) {
    await Promise.allSettled(enviados.map(Key => s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key }))))
    throw erro
  }
}

async function gravar(pacote: PacoteProjetos, r: Resolucao, p: { tenantId: string; operadorId: string }, tenantId: string, avisos: string[], arquivos: number): Promise<ResultadoImportacao> {
  const hashProvisorio = await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_ROUNDS)
  const prefixoOrigem = pacote.origem.prefixoStorage
  const reescrever = <T,>(v: T): T => (JSON.stringify(v).includes(prefixoOrigem) ? trocarUrls(v, r.urls) : v)
  const descartes = new Map<string, number>()

  const projetosCriados = await prisma.$transaction(async tx => {
    // Catálogos novos
    const novas = r.usuarios.filter(u => u.nova)
    if (novas.length) {
      await tx.user.createMany({
        data: novas.map(({ origem: u, destinoId }) => reescrever({
          id: destinoId, tenantId, name: u.name, email: u.email.trim().toLowerCase(), passwordHash: hashProvisorio,
          role: 'member', forcePasswordChange: true, isActive: u.isActive, deletedAt: u.deletedAt,
          cargo: u.cargo, departamento: u.departamento, hourlyRate: u.hourlyRate, avatarUrl: u.avatarUrl, signatureUrl: u.signatureUrl,
          phone: u.phone, cep: u.cep, logradouro: u.logradouro, numero: u.numero, complemento: u.complemento,
          bairro: u.bairro, cidade: u.cidade, estado: u.estado, notes: u.notes,
        })),
      })
    }
    const funcoesNovas = r.funcoes.filter(f => f.nova)
    if (funcoesNovas.length) {
      await tx.role.createMany({
        data: funcoesNovas.map(({ origem: f, destinoId }) => ({
          id: destinoId, tenantId, name: str(f.name), nameKey: str(f.nameKey), scope: f.scope as 'TENANT' | 'PROJETO',
          description: (f.description as string | null) ?? null, permissoesDefinidasEm: (f.permissoesDefinidasEm as string | null) ?? null,
        })),
      })
      const nomes = [...new Set(funcoesNovas.flatMap(f => f.origem.permissoes))]
      const permissoes = nomes.length ? await tx.permission.findMany({ where: { name: { in: nomes } }, select: { id: true, name: true } }) : []
      const idDe = new Map(permissoes.map(x => [x.name, x.id]))
      const vinculos = funcoesNovas.flatMap(f => f.origem.permissoes.flatMap(n => (idDe.has(n) ? [{ roleId: f.destinoId, permissionId: idDe.get(n)! }] : [])))
      if (vinculos.length) await tx.rolePermission.createMany({ data: vinculos })
    }
    const deptosNovos = r.departamentos.filter(d => d.nova)
    if (deptosNovos.length) {
      await tx.department.createMany({
        data: deptosNovos.map(({ origem: d, destinoId }) => ({
          id: destinoId, tenantId, name: str(d.name), description: (d.description as string | null) ?? null,
          active: d.active !== false, hourlyRate: (d.hourlyRate as number | null) ?? null,
        })),
      })
    }
    const tagsNovas = r.tags.filter(t => t.nova)
    if (tagsNovas.length) {
      await tx.tag.createMany({
        data: tagsNovas.flatMap(({ origem: t, destinoId }) => {
          const userId = r.ids.get(str(t.userId))
          return userId ? [{ id: destinoId, tenantId, name: str(t.name), color: str(t.color) || '#6b7280', userId }] : []
        }),
      })
    }
    const contatosNovos = r.stakeholders.filter(s => s.nova)
    if (contatosNovos.length) {
      await tx.stakeholder.createMany({
        data: contatosNovos.map(({ origem: s, destinoId }) => {
          const { id: _id, tenantId: _t, userId, createdAt: _c, updatedAt: _u, ...resto } = s
          void _id; void _t; void _c; void _u
          return reescrever({ ...resto, id: destinoId, tenantId, userId: (userId && r.ids.get(str(userId))) || null }) as Prisma.StakeholderCreateManyInput
        }),
      })
    }
    const modelosNovos = r.modelosEap.filter(m => m.nova)
    if (modelosNovos.length) {
      await tx.eapTemplate.createMany({
        data: modelosNovos.map(({ origem: m, destinoId }) => ({
          id: destinoId, tenantId, name: str(m.name), version: str(m.version) || '1.0',
          description: (m.description as string | null) ?? null, isActive: m.isActive !== false,
          structure: reescrever(m.structure) as Prisma.InputJsonValue,
        })),
      })
    }

    // Permissões por usuário: o id da permissão é global, o pacote leva só o nome.
    const nomesPerm = [...new Set(pacote.projetos.flatMap(pr => (pr.tabelas.userPermissions ?? []).map(l => str(l.permissaoNome))))].filter(Boolean)
    const permissoesPorNome = new Map((nomesPerm.length ? await tx.permission.findMany({ where: { name: { in: nomesPerm } }, select: { id: true, name: true } }) : []).map(x => [x.name, x.id]))

    const criados: { id: string; nome: string }[] = []
    for (const projeto of pacote.projetos) {
      const nomeFinal = r.nomesDosProjetos.get(projeto.id)!
      for (const spec of TABELAS) {
        let linhas = projeto.tabelas[spec.chave] ?? []
        if (linhas.length === 0) continue
        if (spec.chave === 'wbsNodes') linhas = paisPrimeiro(linhas)
        const prontas: Linha[] = []
        for (const bruta of linhas) {
          let linha: Linha = bruta
          if (spec.chave === 'project') linha = { ...linha, name: nomeFinal }
          if (spec.chave === 'userPermissions') {
            const permissionId = permissoesPorNome.get(str(linha.permissaoNome))
            if (!permissionId) { descartes.set(spec.chave, (descartes.get(spec.chave) ?? 0) + 1); continue }
            linha = { ...linha, permissionId }
          }
          const nova = transformar(spec, linha, r, tenantId, prefixoOrigem)
          if (nova && spec.chave === 'timeEntries') { nova.isRunning = false; nova.endedAt ??= nova.startedAt }
          if (nova && spec.chave === 'arquivosProjeto') {
            const arq = pacote.arquivos.find(a => a.chave === bruta.chave)
            const destino = arq && r.arquivos.get(arq.ref)
            if (!destino) { r.ids.delete(str(bruta.id)); descartes.set(spec.chave, (descartes.get(spec.chave) ?? 0) + 1); continue }
            nova.chave = destino.chave
          }
          if (!nova) {
            if (typeof bruta.id === 'string') r.ids.delete(bruta.id)
            descartes.set(spec.chave, (descartes.get(spec.chave) ?? 0) + 1)
            continue
          }
          prontas.push(nova)
        }
        if (prontas.length === 0) continue
        if (spec.chave === TABELA_ANEXOS) {
          for (const a of prontas) {
            await tx.$executeRaw`
              INSERT INTO "files"."Attachment" ("id","cardId","fileName","fileType","filePath","fileSize","isCover","createdAt","updatedAt")
              VALUES (${a.id as string}, ${a.cardId as string}, ${a.fileName as string}, ${a.fileType as string}, ${a.filePath as string},
                      ${Number(a.fileSize)}, ${a.isCover === true}, ${new Date(a.createdAt as string)}, ${new Date((a.updatedAt ?? a.createdAt) as string)})`
          }
        } else {
          await inserir(tx, spec.modelo, prontas)
        }
      }
      criados.push({ id: r.ids.get(projeto.id)!, nome: nomeFinal })
    }

    await registrarAcao({
      tenantId, userId: p.operadorId, action: 'PROJETO_IMPORTAR', entity: 'Project', entityId: criados[0]?.id,
      details: { origem: pacote.origem.tenantNome, projetos: criados, pessoasNovas: r.usuarios.filter(u => u.nova).length },
    }, tx)
    return criados
  }, { timeout: 600_000, maxWait: 30_000 })

  for (const [chave, n] of descartes) {
    const [um, varios] = ROTULOS_TABELAS[chave] ?? [chave, chave]
    avisos.push(`${n} ${n === 1 ? um : varios} ficou de fora por depender de algo que não existe no pacote.`)
  }
  return {
    projetos: projetosCriados,
    pessoasNovas: r.usuarios.filter(u => u.nova).length,
    pessoasExistentes: r.usuarios.filter(u => !u.nova).length,
    arquivos,
    avisos,
  }
}

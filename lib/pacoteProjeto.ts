import { randomInt } from 'node:crypto'

/**
 * Pacote de projetos: um .zip com `dados.json` (todas as linhas do projeto e suas
 * dependências, com os ids de origem) e os arquivos do storage em `arquivos/`.
 * Serve para levar projetos de uma instituição a outra (operador da plataforma).
 * Nunca leva senha, MFA, tokens nem chaves de IA.
 */
export const FORMATO_PACOTE = 'operum-pacote/v1'
export const ARQUIVO_DADOS = 'dados.json'
export const PASTA_ARQUIVOS = 'arquivos/'

export type Linha = Record<string, unknown>

/** Pessoa do pacote. O e-mail é a chave para casar com a instituição de destino. */
export interface UsuarioPacote {
  id: string
  name: string
  email: string
  cargo: string | null
  departamento: string | null
  hourlyRate: number
  isActive: boolean
  deletedAt: string | null
  avatarUrl: string | null
  signatureUrl: string | null
  phone: string | null
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  estado: string | null
  notes: string | null
}

export interface ArquivoPacote {
  /** Caminho dentro do zip (`arquivos/0001`). */
  ref: string
  /** Chave original no storage da origem. */
  chave: string
  tipo: string
  tamanho: number
  /** `projeto` ou `usuario:<id>`: usuário já existente no destino não recebe o arquivo. */
  donos: string[]
  /** O objeto não foi achado no storage da origem: o pacote leva só a referência. */
  ausente?: boolean
}

export interface ProjetoPacote {
  id: string
  nome: string
  /** Linhas por tabela (chaves de `TABELAS`), já sem itens excluídos. */
  tabelas: Record<string, Linha[]>
}

export interface Catalogos {
  usuarios: UsuarioPacote[]
  funcoes: (Linha & { permissoes: string[] })[]
  departamentos: Linha[]
  tags: Linha[]
  stakeholders: Linha[]
  modelosEap: Linha[]
}

export interface PacoteProjetos {
  formato: typeof FORMATO_PACOTE
  exportadoEm: string
  exportadoPor: string
  origem: { tenantId: string; tenantNome: string; prefixoStorage: string }
  catalogos: Catalogos
  projetos: ProjetoPacote[]
  arquivos: ArquivoPacote[]
}

const ID = /(?<![a-z0-9])c[a-z0-9]{24}(?![a-z0-9])/g
const ALFABETO = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** Id no mesmo formato do `cuid()` do Prisma (c + 24 caracteres). */
export function novoId(): string {
  let id = 'c'
  // randomInt sorteia sem viés (um byte % 36 favoreceria os primeiros caracteres).
  for (let i = 0; i < 24; i++) id += ALFABETO[randomInt(ALFABETO.length)]
  return id
}

/** Troca, num texto, cada id de origem pelo id novo (ids desconhecidos ficam como estão). */
export function trocarIds(texto: string, ids: ReadonlyMap<string, string>): string {
  return texto.replace(ID, id => ids.get(id) ?? id)
}

/** Troca ids dentro de um valor JSON (chaves e textos). */
export function trocarIdsNoJson<T>(valor: T, ids: ReadonlyMap<string, string>): T {
  if (valor == null) return valor
  return JSON.parse(trocarIds(JSON.stringify(valor), ids)) as T
}

/** Chave do arquivo no destino: os ids do caminho (projeto, card, usuário) viram os novos. */
export const chaveNova = (chave: string, ids: ReadonlyMap<string, string>) => trocarIds(chave, ids)

/** Todas as URLs do storage de origem que aparecem em um texto qualquer. */
export function urlsDoStorage(texto: string, prefixo: string): string[] {
  if (!prefixo || !texto.includes(prefixo)) return []
  const escapado = prefixo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return [...new Set(texto.match(new RegExp(`${escapado}[^\\s"'<>)\\\\]+`, 'g')) ?? [])]
}

/** Reescreve, em todos os textos de um valor, as URLs do storage de origem para as do destino. */
export function trocarUrls<T>(valor: T, trocar: ReadonlyMap<string, string>): T {
  if (valor == null || trocar.size === 0) return valor
  let texto = JSON.stringify(valor)
  // Mais longas primeiro: uma URL não pode ser prefixo de outra já trocada.
  for (const [de, para] of [...trocar].sort((a, b) => b[0].length - a[0].length)) {
    texto = texto.split(JSON.stringify(de).slice(1, -1)).join(JSON.stringify(para).slice(1, -1))
  }
  return JSON.parse(texto) as T
}

/** Nome livre no destino: "Projeto", "Projeto (importado)", "Projeto (importado 2)"… */
export function nomeLivre(nome: string, emUso: ReadonlySet<string>): string {
  const usados = new Set([...emUso].map(n => n.trim().toLowerCase()))
  if (!usados.has(nome.trim().toLowerCase())) return nome
  for (let i = 1; ; i++) {
    const candidato = i === 1 ? `${nome} (importado)` : `${nome} (importado ${i})`
    if (!usados.has(candidato.toLowerCase())) return candidato
  }
}

export function validarPacote(valor: unknown): PacoteProjetos {
  const p = valor as Partial<PacoteProjetos> | null
  if (!p || typeof p !== 'object' || p.formato !== FORMATO_PACOTE) {
    throw new ErroPacote('Arquivo não é um pacote de projetos do Operum (formato desconhecido).')
  }
  if (!Array.isArray(p.projetos) || !p.catalogos || !Array.isArray(p.arquivos) || !p.origem) {
    throw new ErroPacote('Pacote incompleto ou corrompido.')
  }
  for (const proj of p.projetos) {
    if (!proj?.id || !proj.nome || typeof proj.tabelas !== 'object' || !Array.isArray(proj.tabelas?.project) || proj.tabelas.project.length !== 1) {
      throw new ErroPacote('Pacote com projeto inválido.')
    }
  }
  return p as PacoteProjetos
}

export class ErroPacote extends Error {
  constructor(mensagem: string, readonly status = 400) {
    super(mensagem)
    this.name = 'ErroPacote'
  }
}

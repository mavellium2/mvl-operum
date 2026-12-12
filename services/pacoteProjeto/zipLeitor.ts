import { createReadStream } from 'node:fs'
import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate'
import { ARQUIVO_DADOS, ErroPacote, PASTA_ARQUIVOS, validarPacote, type PacoteProjetos } from '@/lib/pacoteProjeto'
import type { LeitorDeArquivos } from './importar'

/** Teto do JSON descomprimido (protege contra .zip montado para estourar a memória). */
const MAX_DADOS_BYTES = 256 * 1024 * 1024
const MAX_ARQUIVO_BYTES = 2 * 1024 * 1024 * 1024

type AoEntrada = (nome: string) => ((dados: Uint8Array) => Promise<void> | void) | null

/** Percorre o .zip em disco, entregando só as entradas que `aoEntrada` pedir. Para quando `parar()` for verdadeiro. */
async function percorrer(caminho: string, aoEntrada: AoEntrada, limite: number, parar: () => boolean = () => false) {
  const unzip = new Unzip()
  unzip.register(UnzipInflate)
  unzip.register(UnzipPassThrough)
  const pendentes: Promise<void>[] = []
  let falha: Error | null = null
  const falhar = (e: Error) => { falha ??= e }

  unzip.onfile = arquivo => {
    const tratar = aoEntrada(arquivo.name)
    if (!tratar) return
    const partes: Uint8Array[] = []
    let total = 0
    arquivo.ondata = (erro, chunk, final) => {
      if (erro) return falhar(erro)
      total += chunk.length
      if (total > limite) return falhar(new ErroPacote('Pacote grande demais para importar.', 413))
      partes.push(chunk)
      if (final) {
        const dados = partes.length === 1 ? partes[0] : Buffer.concat(partes)
        pendentes.push(Promise.resolve(tratar(dados)))
      }
    }
    arquivo.start()
  }

  try {
    for await (const chunk of createReadStream(caminho)) {
      unzip.push(chunk as Uint8Array)
      await Promise.all(pendentes.splice(0))
      if (falha) throw falha
      if (parar()) return
    }
    unzip.push(new Uint8Array(0), true)
    await Promise.all(pendentes.splice(0))
    if (falha) throw falha
  } catch (erro) {
    if (erro instanceof ErroPacote) throw erro
    throw new ErroPacote('Não foi possível ler o .zip: arquivo inválido ou corrompido.')
  }
}

export async function lerDadosDoZip(caminho: string): Promise<PacoteProjetos> {
  let json: Uint8Array | null = null
  await percorrer(caminho, nome => (nome === ARQUIVO_DADOS ? d => { json = d } : null), MAX_DADOS_BYTES, () => json !== null)
  if (!json) throw new ErroPacote(`O .zip não tem o ${ARQUIVO_DADOS}: não é um pacote do Operum.`)
  let valor: unknown
  try { valor = JSON.parse(new TextDecoder().decode(json)) } catch { throw new ErroPacote('O conteúdo do pacote está corrompido.') }
  return validarPacote(valor)
}

export function leitorDeArquivosDoZip(caminho: string): LeitorDeArquivos {
  return aoLer => percorrer(caminho, nome => (nome.startsWith(PASTA_ARQUIVOS) ? dados => aoLer(nome, dados) : null), MAX_ARQUIVO_BYTES)
}

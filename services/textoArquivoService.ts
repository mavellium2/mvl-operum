import 'server-only'
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { BUCKET, s3 } from '@/lib/minio'
import { extrairTextoPdf } from '@/lib/pdf/extrairTexto'
import { chaveDoTexto } from '@/lib/arquivosProjeto'

/**
 * Texto de um arquivo do projeto para a IA, extraído uma vez e guardado no storage ao lado do
 * original (o arquivo não muda: a chave é única). Quem chama já conferiu a permissão.
 */

export const TAMANHO_MAXIMO_PDF_FONTE = 20 * 1024 * 1024
/** Menos que isto é capa ou digitalização sem texto. */
const MINIMO_DE_TEXTO = 20

export class TextoArquivoError extends Error {}

async function ler(chave: string): Promise<Uint8Array | null> {
  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: chave }))
    return obj.Body ? await obj.Body.transformToByteArray() : null
  } catch (e) {
    if ((e as { name?: string }).name === 'NoSuchKey') return null
    throw new TextoArquivoError('O armazenamento de arquivos não respondeu. Tente de novo.')
  }
}

export async function textoDoArquivo(arquivo: { chave: string; nome: string; tamanho: number }): Promise<string> {
  const guardado = await ler(chaveDoTexto(arquivo.chave))
  if (guardado) return new TextDecoder().decode(guardado)
  if (arquivo.tamanho > TAMANHO_MAXIMO_PDF_FONTE) throw new TextoArquivoError(`"${arquivo.nome}" passa de 20 MB, o limite para a IA ler.`)
  const original = await ler(arquivo.chave)
  if (!original) throw new TextoArquivoError(`"${arquivo.nome}" não está mais no armazenamento.`)
  let texto: string
  try { texto = (await extrairTextoPdf(original)).texto } catch (e) {
    console.warn('[mapa mental] PDF não lido:', e instanceof Error ? e.message : e)
    throw new TextoArquivoError(`Não foi possível ler "${arquivo.nome}". Confira se o PDF abre e não tem senha.`)
  }
  if (texto.trim().length < MINIMO_DE_TEXTO) throw new TextoArquivoError(`"${arquivo.nome}" não tem texto para ler (parece digitalizado como imagem).`)
  // Guardar é otimização: se falhar, a próxima geração extrai de novo.
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: chaveDoTexto(arquivo.chave), Body: texto, ContentType: 'text/plain; charset=utf-8' })).catch(() => {})
  return texto
}

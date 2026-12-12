import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { ErroPacote } from '@/lib/pacoteProjeto'
import { exigirOperadorNaRota, respostaDeErro } from '@/lib/pacoteProjetoRota'
import { LIMITE_PACOTE_BYTES } from '@/services/pacoteProjeto/exportar'
import { analisarPacote, importarPacote } from '@/services/pacoteProjeto/importar'
import { lerDadosDoZip, leitorDeArquivosDoZip } from '@/services/pacoteProjeto/zipLeitor'

export const dynamic = 'force-dynamic'
export const maxDuration = 900

/**
 * POST ?tenantId=<destino>&modo=analisar|importar, corpo = o .zip (application/zip).
 * `analisar` só mostra o que seria feito; `importar` grava. O corpo vai para um arquivo
 * temporário em disco, para não segurar o pacote inteiro na memória.
 */
export async function POST(request: Request) {
  let pasta: string | null = null
  try {
    const operador = await exigirOperadorNaRota(request)
    const url = new URL(request.url)
    const tenantId = url.searchParams.get('tenantId') ?? ''
    const modo = url.searchParams.get('modo')
    if (!tenantId || (modo !== 'analisar' && modo !== 'importar')) throw new ErroPacote('Informe a instituição de destino e o modo.')
    // Formulário entre sites não consegue enviar este tipo: barreira extra contra requisição forjada.
    if (request.headers.get('content-type') !== 'application/zip' || !request.body) throw new ErroPacote('Envie o pacote .zip.')
    if (Number(request.headers.get('content-length') ?? 0) > LIMITE_PACOTE_BYTES) throw new ErroPacote('Pacote maior que o limite permitido.', 413)

    pasta = await mkdtemp(join(tmpdir(), 'operum-pacote-'))
    const caminho = join(pasta, 'pacote.zip')
    let recebido = 0
    const limitar = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        recebido += chunk.length
        cb(recebido > LIMITE_PACOTE_BYTES ? new ErroPacote('Pacote maior que o limite permitido.', 413) : null, chunk)
      },
    })
    try {
      await pipeline(Readable.fromWeb(request.body as import('node:stream/web').ReadableStream), limitar, createWriteStream(caminho))
    } catch (erro) {
      if (erro instanceof ErroPacote) throw erro
      throw new ErroPacote('O envio foi interrompido. Tente de novo.')
    }

    const pacote = await lerDadosDoZip(caminho)
    if (modo === 'analisar') return Response.json({ relatorio: await analisarPacote(pacote, tenantId) })
    const resultado = await importarPacote(pacote, { tenantId, operadorId: operador.userId, lerArquivos: leitorDeArquivosDoZip(caminho) })
    return Response.json({ resultado })
  } catch (erro) {
    return respostaDeErro(erro, 'importar')
  } finally {
    if (pasta) await rm(pasta, { recursive: true, force: true }).catch(() => {})
  }
}

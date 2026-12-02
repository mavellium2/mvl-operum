// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
const s3 = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/minio', () => ({ s3, BUCKET: 'b' }))
import { extrairTextoPdf } from '@/lib/pdf/extrairTexto'
import { TAMANHO_MAXIMO_PDF_FONTE, textoDoArquivo } from '@/services/textoArquivoService'

/** PDF mínimo de uma página, com o texto dado (vazio = página sem texto, como uma digitalização). */
function pdf(texto: string): Uint8Array {
  const fluxo = texto ? `BT /F1 12 Tf 20 250 Td (${texto}) Tj ET` : ''
  const objetos = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${fluxo.length}>>stream\n${fluxo}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  let saida = '%PDF-1.4\n'
  const posicoes = objetos.map((o, i) => { const p = saida.length; saida += `${i + 1} 0 obj\n${o}\nendobj\n`; return p })
  const xref = saida.length
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  saida += `trailer\n<</Size ${objetos.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(saida)
}
const corpo = (bytes: Uint8Array) => ({ Body: { transformToByteArray: async () => bytes } })
const semObjeto = Object.assign(new Error('x'), { name: 'NoSuchKey' })
const arquivo = { chave: 'projetos/p/pesquisas/a/pesquisa.pdf', nome: 'pesquisa.pdf', tamanho: 1000 }

beforeEach(() => vi.clearAllMocks())

describe('texto de PDF como fonte', () => {
  it('extrai o texto de um PDF', async () => {
    expect((await extrairTextoPdf(pdf('Pesquisa com agricultores da horta'))).texto).toContain('Pesquisa com agricultores da horta')
  }, 30_000)

  it('extrai uma vez e guarda ao lado do arquivo; depois só lê o guardado', async () => {
    s3.send.mockRejectedValueOnce(semObjeto).mockResolvedValueOnce(corpo(pdf('Entrevista com a comunidade do bairro'))).mockResolvedValueOnce({})
    expect(await textoDoArquivo(arquivo)).toContain('Entrevista com a comunidade')
    expect(s3.send.mock.calls[2][0].input).toMatchObject({ Key: `${arquivo.chave}.texto-v1.txt` })
    s3.send.mockResolvedValueOnce(corpo(new TextEncoder().encode('guardado')))
    expect(await textoDoArquivo(arquivo)).toBe('guardado')
  }, 30_000)

  it('recusa digitalização sem texto, arquivo grande demais e PDF quebrado', async () => {
    s3.send.mockRejectedValueOnce(semObjeto).mockResolvedValueOnce(corpo(pdf('')))
    await expect(textoDoArquivo(arquivo)).rejects.toThrow(/não tem texto/)
    s3.send.mockRejectedValueOnce(semObjeto)
    await expect(textoDoArquivo({ ...arquivo, tamanho: TAMANHO_MAXIMO_PDF_FONTE + 1 })).rejects.toThrow(/20 MB/)
    s3.send.mockRejectedValueOnce(semObjeto).mockResolvedValueOnce(corpo(new TextEncoder().encode('isto não é pdf')))
    await expect(textoDoArquivo(arquivo)).rejects.toThrow(/Não foi possível ler/)
  }, 30_000)
})

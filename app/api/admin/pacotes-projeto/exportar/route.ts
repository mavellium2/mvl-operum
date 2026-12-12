import { exigirOperadorNaRota, respostaDeErro } from '@/lib/pacoteProjetoRota'
import { montarPacote, nomeDoArquivoExportado, streamDoPacote } from '@/services/pacoteProjeto/exportar'
import { registrarAcao } from '@/services/auditoriaService'

export const dynamic = 'force-dynamic'
export const maxDuration = 600

/** GET ?tenantId=<instituição>&projetos=<id>,<id>: baixa o pacote (.zip); com `verificar=1`, só resume o que iria. */
export async function GET(request: Request) {
  try {
    const operador = await exigirOperadorNaRota(request)
    const url = new URL(request.url)
    const tenantId = url.searchParams.get('tenantId') ?? ''
    const projetoIds = (url.searchParams.get('projetos') ?? '').split(',').map(s => s.trim()).filter(Boolean)
    const pacote = await montarPacote({ tenantId, projetoIds, exportadoPor: operador.email })
    // Verificação prévia: valida a seleção e o tamanho antes de a tela iniciar o download.
    if (url.searchParams.get('verificar') === '1') {
      return Response.json({
        projetos: pacote.projetos.map(p => p.nome),
        arquivos: pacote.arquivos.filter(a => !a.ausente).length,
        ausentes: pacote.arquivos.filter(a => a.ausente).length,
        bytes: pacote.arquivos.reduce((t, a) => t + a.tamanho, 0),
      })
    }
    await registrarAcao({
      tenantId, userId: operador.userId, action: 'PROJETO_EXPORTAR', entity: 'Project', entityId: pacote.projetos[0]?.id,
      details: { projetos: pacote.projetos.map(p => ({ id: p.id, nome: p.nome })), arquivos: pacote.arquivos.length },
    })
    return new Response(streamDoPacote(pacote), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${nomeDoArquivoExportado(pacote)}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (erro) {
    return respostaDeErro(erro, 'exportar')
  }
}

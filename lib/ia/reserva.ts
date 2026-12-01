import { criarProvedor, rotuloProvedor } from './registro'
import { ErroIa, type PedidoIa } from './tipos'
import type { CandidatoIa } from './config'

/**
 * Gera com reserva (ordem de uso, ADR-118): tenta o primeiro candidato; se ele falhar antes de
 * mandar qualquer texto (chave recusada, limite de uso, fora do ar, modelo inexistente), tenta o
 * próximo. Depois que o texto começou, uma falha é repassada (não dá para emendar outro provedor).
 * `aoFalhar` avisa quem chama de cada falha (com o próximo candidato, se houver), para registrar
 * a falha na conexão e informar o usuário.
 */
export async function* gerarComReserva(
  candidatos: CandidatoIa[],
  pedido: PedidoIa,
  aoFalhar?: (falhou: CandidatoIa, erro: string, proximo: CandidatoIa | null) => void,
  fabrica: typeof criarProvedor = criarProvedor,
): AsyncGenerator<string, CandidatoIa> {
  if (!candidatos.length) throw new ErroIa('Nenhuma IA configurada.')
  let ultimoErro: unknown = null
  for (let i = 0; i < candidatos.length; i++) {
    const atual = candidatos[i]
    let comecou = false
    try {
      for await (const pedaco of fabrica(atual.config).gerarTexto(pedido)) {
        comecou = true
        yield pedaco
      }
      return atual
    } catch (erro) {
      if (comecou || pedido.signal?.aborted) throw erro
      ultimoErro = erro
      aoFalhar?.(atual, erro instanceof Error ? erro.message : String(erro), candidatos[i + 1] ?? null)
    }
  }
  throw ultimoErro instanceof Error ? ultimoErro : new ErroIa('Nenhuma IA respondeu.')
}

export const rotuloCandidato = (c: CandidatoIa) => c.nome ?? `${rotuloProvedor(c.config.provedor)}${c.config.modelo ? ` · ${c.config.modelo}` : ''}`

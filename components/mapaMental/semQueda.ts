/** Mensagem quando a chamada ao servidor falha sem devolver resultado (sessão expirada, rede, reinício). */
export const SEM_RESPOSTA = 'O servidor não respondeu como esperado. Se a sessão expirou, entre de novo em outra aba e tente outra vez.'

/**
 * Chamada de server action que nunca rejeita: sem isto, uma sessão expirada (o proxy redireciona
 * para o login) vira erro não tratado e a tela fica presa em "Salvando…".
 */
export async function semQueda<T>(chamada: Promise<T>): Promise<T | { error: string; conflito?: boolean; semResposta: true }> {
  try {
    return await chamada
  } catch {
    return { error: SEM_RESPOSTA, semResposta: true }
  }
}

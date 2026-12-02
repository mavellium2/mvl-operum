/** Tira a numeração que a IA ou a pessoa escreveu ("1. ", "2) ", "1.2 "), onde o número é automático. */
export function semNumeracao(titulo: string): string {
  // Número com ponto ("1.2") só é numeração se vier pontuação ou maiúscula depois: "2.5 kg" fica.
  return titulo.replace(/^\s*(?:\d+(?:\.\d+)+(?:\s*[-–.)]\s+|\s+(?=\p{Lu}))|\d+\s*[.)\-–]\s+)/u, '').trim() || titulo.trim()
}

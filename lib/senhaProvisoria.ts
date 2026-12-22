const MINUSCULAS = 'abcdefghijkmnpqrstuvwxyz'
const MAIUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const NUMEROS = '23456789'
const ESPECIAIS = '!@#$%&*?'

function sorteio(n: number): number {
  // Rejeita os valores que enviesariam o resto da divisão.
  const limite = Math.floor(0x100000000 / n) * n
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf); while (buf[0] >= limite)
  return buf[0] % n
}
const de = (alfabeto: string) => alfabeto[sorteio(alfabeto.length)]

/** Senha provisória de 14 caracteres que cumpre a regra do sistema (número e caractere especial), sem letras ambíguas (0/O, 1/l/I). */
export function gerarSenhaProvisoria(): string {
  const todos = MINUSCULAS + MAIUSCULAS + NUMEROS + ESPECIAIS
  const chars = [de(MINUSCULAS), de(MAIUSCULAS), de(NUMEROS), de(ESPECIAIS)]
  while (chars.length < 14) chars.push(de(todos))
  for (let i = chars.length - 1; i > 0; i--) { const j = sorteio(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]] }
  return chars.join('')
}

/**
 * JSON para colar dentro de um `<script>` inline: escapa `<`, `>` e `&` (e os separadores de linha
 * Unicode) para que nenhum valor consiga fechar a tag nem abrir comentário HTML.
 */
const SEPARADOR_DE_LINHA = new RegExp(String.fromCharCode(0x2028), 'g')
const SEPARADOR_DE_PARAGRAFO = new RegExp(String.fromCharCode(0x2029), 'g')

export function jsonParaScript(valor: unknown): string {
  return JSON.stringify(valor)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(SEPARADOR_DE_LINHA, '\\u2028')
    .replace(SEPARADOR_DE_PARAGRAFO, '\\u2029')
}

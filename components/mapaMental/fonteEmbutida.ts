/**
 * Imagem exportada com a fonte escolhida: o SVG desenhado como imagem não enxerga as fontes da
 * página, então os arquivos dela (os mesmos servidos pelo Operum) vão embutidos nele.
 */
export async function incorporarFonte(familia: string): Promise<string> {
  const nome = (f: string) => f.split(',')[0].trim().replace(/^['"]|['"]$/g, '')
  const alvo = nome(familia)
  const regras: { regra: CSSFontFaceRule; base: string }[] = []
  for (const folha of Array.from(document.styleSheets)) {
    let lista: CSSRuleList
    try { lista = folha.cssRules } catch { continue }
    for (const regra of Array.from(lista)) {
      if (typeof CSSFontFaceRule === 'undefined' || !(regra instanceof CSSFontFaceRule)) continue
      const faixa = regra.style.getPropertyValue('unicode-range')
      // Só o subconjunto latino, que cobre o português.
      if (nome(regra.style.getPropertyValue('font-family')) === alvo && (!faixa || /U\+0{1,4}(-|\b)/i.test(faixa))) regras.push({ regra, base: folha.href ?? document.baseURI })
    }
  }
  const css = await Promise.all(regras.map(async ({ regra, base }) => {
    const url = /url\(["']?([^"')]+)["']?\)/.exec(regra.style.getPropertyValue('src'))?.[1]
    if (!url) return ''
    const endereco = new URL(url, base)
    if (endereco.origin !== location.origin) return ''
    try {
      const resposta = await fetch(endereco)
      if (!resposta.ok) return ''
      const bytes = new Uint8Array(await resposta.arrayBuffer())
      let binario = ''
      for (const b of bytes) binario += String.fromCharCode(b)
      return `@font-face{font-family:'${alvo}';font-weight:${regra.style.getPropertyValue('font-weight') || 400};src:url(data:font/woff2;base64,${btoa(binario)}) format('woff2')}`
    } catch { return '' }
  }))
  return css.join('')
}

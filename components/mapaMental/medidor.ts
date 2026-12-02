import { estiloDoNivel, estimativaPara, type MedirTexto } from '@/lib/mapaMental/layout'
import { FONTES, type Fonte, type Formato } from '@/lib/mapaMental/estilo'

/** Nome real da família escolhida (a variável é gerada pelo next/font); null = fonte do sistema. */
export function familiaDaFonte(fonte: Fonte): string | null {
  const { variavel, generica } = FONTES[fonte]
  if (!variavel || typeof document === 'undefined') return null
  const nome = getComputedStyle(document.documentElement).getPropertyValue(variavel).trim()
  return nome ? `${nome}, ${generica}` : null
}

/** Medição com canvas 2D (quebra por palavras, como o navegador). Cai na estimativa sem canvas. */
export function criarMedidor(formato: Formato = 'blocos', fonte: Fonte = 'padrao'): MedirTexto {
  if (typeof document === 'undefined') return estimativaPara(formato)
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return estimativaPara(formato)
  const familia = familiaDaFonte(fonte) ?? (getComputedStyle(document.body).fontFamily || 'sans-serif')
  const cache = new Map<string, { w: number; h: number }>()
  return (texto, nivel, escala = 1) => {
    const chave = `${nivel}|${escala}|${texto}`
    const salvo = cache.get(chave)
    if (salvo) return salvo
    const e = estiloDoNivel(nivel, formato)
    ctx.font = `${nivel <= 1 ? 600 : 500} ${e.fonte * escala}px ${familia}`
    const util = e.maxW - e.padX
    let linhas = 1, atual = 0, maior = 0
    for (const palavra of texto.split(/\s+/)) {
      const w = ctx.measureText(palavra).width
      const espaco = atual ? ctx.measureText(' ').width : 0
      if (atual && atual + espaco + w > util) { maior = Math.max(maior, atual); linhas++; atual = Math.min(w, util); if (w > util) linhas += Math.floor(w / util) }
      else atual += espaco + w
    }
    maior = Math.max(maior, atual)
    // Espaço da etiqueta de fonte e do botão de recolher.
    const medida = { w: Math.ceil(Math.min(e.maxW, maior + e.padX + 4)), h: Math.round(linhas * e.linha * escala + e.padY) }
    cache.set(chave, medida)
    return medida
  }
}

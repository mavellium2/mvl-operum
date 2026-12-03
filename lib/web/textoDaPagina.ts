/**
 * HTML de uma página → título e texto para a IA ler. Percorre o texto uma vez só (sem
 * expressões regulares sobre o documento), para uma página mal formada não travar o servidor.
 * O resultado é texto puro: nunca é interpretado como HTML.
 */

/** Elementos cujo conteúdo não é texto da página. */
const FORA = new Set(['script', 'style', 'noscript', 'template', 'svg', 'nav', 'header', 'footer', 'aside', 'form', 'iframe', 'select', 'button'])
/** O conteúdo destes não tem marcação: só o próprio fechamento encerra. */
const CRU = new Set(['script', 'style', 'template', 'iframe'])
const BLOCOS = new Set(['p', 'div', 'section', 'article', 'main', 'br', 'tr', 'table', 'ul', 'ol', 'blockquote', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'dt', 'dd'])
const ENTIDADES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", mdash: '—', ndash: '–', hellip: '…', ccedil: 'ç', atilde: 'ã', otilde: 'õ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', acirc: 'â', ecirc: 'ê', ocirc: 'ô', agrave: 'à' }

const decodificar = (texto: string) => texto.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-zA-Z]{2,8});/g, (inteiro, e: string) => {
  if (e[0] !== '#') return ENTIDADES[e] ?? inteiro
  const codigo = e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : ''
})

const arrumar = (texto: string) => decodificar(texto).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l && l !== '-').join('\n')

/** Posição do ">" que fecha a tag, sem se enganar com ">" dentro do valor de um atributo. */
function fimDaTag(html: string, de: number): number {
  let aspas = '', depoisDoIgual = false
  for (let i = de; i < html.length; i++) {
    const c = html[i]
    if (aspas) { if (c === aspas) aspas = '' }
    else if (c === '>') return i
    else if (depoisDoIgual && (c === '"' || c === "'")) { aspas = c; depoisDoIgual = false }
    else if (c === '=') depoisDoIgual = true
    else if (c.trim()) depoisDoIgual = false
  }
  return -1
}

/** Onde começa o fechamento de um elemento de conteúdo cru, sem diferenciar maiúsculas. */
function inicioDoFechamento(html: string, nome: string, de: number): number {
  const padrao = new RegExp(`</${nome}`, 'gi')
  padrao.lastIndex = de
  return padrao.exec(html)?.index ?? html.length
}

export function textoDaPagina(html: string): { titulo: string; texto: string } {
  const tudo: string[] = []
  const principal: string[] = []
  let titulo = '', noTitulo = false, dentroDoPrincipal = 0
  /** Quantos elementos fora do texto estão abertos, por nome (contagem: não cresce com a página). */
  const ignorados = new Map<string, number>()
  let fora = 0
  const abrir = (nome: string) => { ignorados.set(nome, (ignorados.get(nome) ?? 0) + 1); fora++ }
  const fecharElemento = (nome: string) => { const n = ignorados.get(nome); if (n) { ignorados.set(nome, n - 1); fora-- } }
  const escrever = (t: string) => {
    if (noTitulo) { titulo += t; return }
    if (fora) return
    tudo.push(t)
    if (dentroDoPrincipal) principal.push(t)
  }
  let i = 0
  while (i < html.length) {
    const abre = html.indexOf('<', i)
    if (abre < 0) { escrever(html.slice(i)); break }
    escrever(html.slice(i, abre))
    if (html.startsWith('<!--', abre)) {
      const fim = html.indexOf('-->', abre + 4)
      i = fim < 0 ? html.length : fim + 3
      continue
    }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]{0,30}|!)/.exec(html.slice(abre, abre + 34))
    if (!m) { escrever('<'); i = abre + 1; continue }
    const fecha = fimDaTag(html, abre + 1)
    if (fecha < 0) break
    i = fecha + 1
    const fechando = m[1] === '/'
    const nome = m[2].toLowerCase()
    if (nome === 'title') { noTitulo = !fechando && !titulo; continue }
    if (FORA.has(nome)) {
      if (fechando) fecharElemento(nome)
      else if (html[fecha - 1] !== '/') {
        if (CRU.has(nome)) i = inicioDoFechamento(html, nome, i)
        abrir(nome)
      }
      continue
    }
    if (nome === 'main' || nome === 'article') dentroDoPrincipal = Math.max(0, dentroDoPrincipal + (fechando ? -1 : 1))
    if (BLOCOS.has(nome)) escrever(nome === 'li' && !fechando ? '\n- ' : '\n')
    else escrever(' ')
  }
  const corpo = arrumar(tudo.join(''))
  const miolo = arrumar(principal.join(''))
  // O miolo marcado pela página vale quando tem conteúdo de verdade.
  return { titulo: arrumar(titulo).replace(/\n/g, ' ').slice(0, 120), texto: miolo.length >= 500 ? miolo : corpo }
}

export function decodificarBytes(bytes: Buffer, tipo: string): string {
  const declarado = /charset\s*=\s*["']?([\w-]+)/i.exec(tipo)?.[1] ?? /charset\s*=\s*["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString('latin1'))?.[1]
  try { return new TextDecoder(declarado ?? 'utf-8').decode(bytes) } catch { return new TextDecoder().decode(bytes) }
}

import { calcularLayout, estiloDoNivel, estimativaPara, type MedirTexto, type NoPosicionado } from './layout'
import { escurecer, espessuraDaBase, estiloDoMapa, FUNDOS, naBase, type Formato } from './estilo'
import type { NoMapa } from './markdown'
import { arvoreParaMarkdown, semDescartados } from './edicao'

/**
 * Exportação do mapa (SDD mapa-mental-eap, E2): Markdown, SVG (e, a partir dele, PNG e PDF no
 * navegador) e arquivo do Xmind. Funções puras; nada é enviado a serviço nenhum.
 */

export interface OpcoesExportacao {
  /** Inclui os tópicos descartados na triagem. */
  descartados: boolean
  /** Inclui as citações das fontes ([F1]). */
  citacoes: boolean
}

export function prepararArvore(raiz: NoMapa, opcoes: OpcoesExportacao): NoMapa {
  const base = opcoes.descartados ? raiz : semDescartados(raiz)
  if (opcoes.citacoes) return base
  const limpar = (n: NoMapa): NoMapa => ({ ...n, refs: [], filhos: n.filhos.map(limpar) })
  return limpar(base)
}

export function nomeDoArquivo(titulo: string, extensao: string, hoje = new Date()): string {
  const base = titulo.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'mapa'
  const dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  return `${base}_${dia}.${extensao}`
}

export const paraMarkdown = (raiz: NoMapa) => arvoreParaMarkdown(raiz)

const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Quebra o texto em linhas que cabem na largura útil do nó. */
function quebrar(texto: string, n: NoPosicionado, medir: MedirTexto, formato: Formato): string[] {
  const e = estiloDoNivel(n.nivel, formato)
  // Pela altura, não pela largura: a largura medida já vem limitada ao máximo do nó.
  const cabeNumaLinha = (t: string) => medir(t, n.nivel, n.escala).h <= Math.round(e.linha * n.escala + e.padY)
  const linhas: string[] = []
  let atual = ''
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra
    if (!atual || cabeNumaLinha(tentativa)) { atual = tentativa; continue }
    linhas.push(atual)
    atual = palavra
  }
  if (atual) linhas.push(atual)
  return linhas.length ? linhas : ['']
}

function misturar(cor: string, comBranco: number): string {
  const n = parseInt(cor.slice(1), 16)
  const canal = (v: number) => Math.round(v * (1 - comBranco) + 255 * comBranco)
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => canal(v).toString(16).padStart(2, '0')).join('')}`
}

function noSvg(n: NoPosicionado, linhas: string[], ox: number, oy: number, formato: Formato): string {
  const e = estiloDoNivel(n.nivel, formato)
  const linha = e.linha * n.escala
  const a = n.aparencia
  const base = naBase(a)
  const x = n.x + ox
  const altura = Math.max(n.h, linhas.length * linha + e.padY)
  const y = n.y + oy - (altura - n.h) / 2
  const fundo = a === 'escura' || a === 'escura-pilula' ? '#161827' : a === 'solido' || a === 'pilula' ? n.cor : a === 'suave' ? misturar(n.cor, 0.78) : a === 'contorno' ? '#ffffff' : null
  const tinta = a === 'escura' || a === 'escura-pilula' || a === 'solido' || a === 'pilula' ? '#ffffff'
    : a === 'suave' ? escurecer(n.cor, 0.55) : n.nivel <= 1 ? '#141726' : escurecer(n.cor)
  const raio = a === 'pilula' || a === 'escura-pilula' ? altura / 2 : a === 'suave' ? 4 : a === 'solido' ? 8 : 10
  const alinhamento = !base ? (n.nivel <= 1 ? 'middle' : 'start') : n.lado === 'esquerda' ? 'end' : 'start'
  const tx = alinhamento === 'middle' ? x + n.w / 2 : alinhamento === 'end' ? x + n.w - 6 : x + (base ? 6 : e.padX / 2)
  const inicio = base
    ? n.y + oy + n.h - 5 - (linhas.length - 1) * linha - linha / 2
    : y + (altura - linhas.length * linha) / 2 + linha / 2
  const descartado = n.situacao === 'descartado' || n.descartadoAcima
  const decoracao = [n.sublinhado && 'underline', (n.riscado || descartado) && 'line-through'].filter(Boolean).join(' ')
  const textos = linhas.map((l, i) => `<tspan x="${tx}" y="${inicio + i * linha}">${xml(l)}</tspan>`).join('')
  const caixa = fundo
    ? `<rect x="${x}" y="${y}" width="${n.w}" height="${altura}" rx="${raio}" fill="${fundo}"${a === 'contorno' ? ' stroke="#1f2433" stroke-width="2"' : ''}/>`
    : base ? `<path d="M${x},${n.y + oy + n.h} H${x + n.w}" stroke="${n.cor}" stroke-width="${espessuraDaBase(formato, a)}"/>` : ''
  const peso = n.negrito ? 800 : n.nivel === 0 || a === 'solido' || a === 'pilula' ? 600 : n.nivel === 1 ? 700 : 500
  return `<g${descartado ? ' opacity="0.5"' : ''}>${caixa}<text font-size="${e.fonte * n.escala}" font-weight="${peso}" fill="${tinta}" dominant-baseline="central"${alinhamento === 'start' ? '' : ` text-anchor="${alinhamento}"`}${n.italico ? ' font-style="italic"' : ''}${decoracao ? ` text-decoration="${decoracao}"` : ''}>${textos}</text></g>`
}

const FAMILIA_PADRAO = 'Inter, Segoe UI, Helvetica, Arial, sans-serif'

export function paraSvg(raiz: NoMapa, medidor?: MedirTexto, fonte: { familia?: string; css?: string } = {}): { svg: string; largura: number; altura: number } {
  const { formato } = estiloDoMapa(raiz)
  const medir = medidor ?? estimativaPara(formato)
  const layout = calcularLayout(raiz, { medir })
  const PAD = 40
  const { minX, minY, maxX, maxY } = layout.limites
  const largura = Math.ceil(maxX - minX + PAD * 2), altura = Math.ceil(maxY - minY + PAD * 2)
  const ox = -minX + PAD, oy = -minY + PAD
  const molduras = layout.molduras.map(m => `<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" rx="12" fill="${misturar(m.cor, 0.95)}" stroke="${misturar(m.cor, 0.7)}"/>`).join('')
  const ligacoes = layout.ligacoes.map(l => `<path d="${l.d}" stroke="${l.cor}" stroke-width="${l.espessura}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')
  const nos = layout.nos.map(n => {
    const marca = n.situacao === 'aceito' ? '✓ ' : ''
    const refs = n.refs.length ? ` [${n.refs.join(', ')}]` : ''
    const texto = `${n.numero ? `${n.numero} ` : ''}${n.exibido}`
    return noSvg(n, quebrar(`${marca}${n.maiusculas ? texto.toUpperCase() : texto}${refs}`, n, medir, formato), ox, oy, formato)
  }).join('')
  const familia = xml(fonte.familia ?? FAMILIA_PADRAO)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}" font-family="${familia}">`
    + `${fonte.css ? `<style>${fonte.css}</style>` : ''}<rect width="100%" height="100%" fill="${FUNDOS[estiloDoMapa(raiz).fundo].cor}"/><g transform="translate(${ox} ${oy})">${molduras}${ligacoes}</g>${nos}</svg>`
  return { svg, largura, altura }
}

// ── Xmind ──────────────────────────────────────────────────────────────

interface TopicoXmind { id: string; class: 'topic'; title: string; structureClass?: string; labels?: string[]; children?: { attached: TopicoXmind[] } }

function topicoXmind(n: NoMapa): TopicoXmind {
  const refs = n.refs.length ? ` [${n.refs.join(', ')}]` : ''
  const rotulo = n.situacao === 'aceito' ? ['Entra no projeto'] : n.situacao === 'descartado' ? ['Descartado'] : undefined
  return { id: n.id, class: 'topic', title: `${n.texto}${refs}`, ...(rotulo ? { labels: rotulo } : {}), ...(n.filhos.length ? { children: { attached: n.filhos.map(topicoXmind) } } : {}) }
}

function estruturaXmind(raiz: NoMapa): string {
  const { estrutura, direcao } = estiloDoMapa(raiz)
  if (estrutura === 'logico') return direcao === 'esquerda' ? 'org.xmind.ui.logic.left' : 'org.xmind.ui.logic.right'
  return estrutura === 'arvore' ? 'org.xmind.ui.org-chart.down' : 'org.xmind.ui.map.unbalanced'
}

export function conteudoXmind(raiz: NoMapa): Record<string, string> {
  return {
    'content.json': JSON.stringify([{ id: `sheet-${raiz.id}`, class: 'sheet', title: raiz.texto, rootTopic: { ...topicoXmind(raiz), structureClass: estruturaXmind(raiz) } }]),
    'metadata.json': JSON.stringify({ creator: { name: 'Operum' } }),
    'manifest.json': JSON.stringify({ 'file-entries': { 'content.json': {}, 'metadata.json': {} } }),
  }
}

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
export function crc32(dados: Uint8Array): number {
  let c = 0xffffffff
  for (const b of dados) c = TABELA_CRC[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** ZIP sem compressão (método "store"): o suficiente para o .xmind, sem dependência nova. */
export function zipSemCompressao(arquivos: Record<string, string>): Uint8Array {
  const enc = new TextEncoder()
  const locais: Uint8Array[] = [], centrais: Uint8Array[] = []
  let deslocamento = 0
  const registro = (tamanho: number, preencher: (v: DataView) => void, ...resto: Uint8Array[]) => {
    const cabecalho = new Uint8Array(tamanho)
    preencher(new DataView(cabecalho.buffer))
    return juntar([cabecalho, ...resto])
  }
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = enc.encode(nome), d = enc.encode(texto), crc = crc32(d)
    const local = registro(30, v => {
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true)
      v.setUint32(14, crc, true); v.setUint32(18, d.length, true); v.setUint32(22, d.length, true); v.setUint16(26, n.length, true)
    }, n, d)
    centrais.push(registro(46, v => {
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0800, true)
      v.setUint32(16, crc, true); v.setUint32(20, d.length, true); v.setUint32(24, d.length, true); v.setUint16(28, n.length, true); v.setUint32(42, deslocamento, true)
    }, n))
    locais.push(local)
    deslocamento += local.length
  }
  const central = juntar(centrais)
  const fim = registro(22, v => {
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, centrais.length, true); v.setUint16(10, centrais.length, true)
    v.setUint32(12, central.length, true); v.setUint32(16, deslocamento, true)
  })
  return juntar([...locais, central, fim])
}

function juntar(partes: Uint8Array[]): Uint8Array {
  const saida = new Uint8Array(partes.reduce((s, p) => s + p.length, 0))
  let i = 0
  for (const p of partes) { saida.set(p, i); i += p.length }
  return saida
}

export const paraXmind = (raiz: NoMapa) => zipSemCompressao(conteudoXmind(raiz))

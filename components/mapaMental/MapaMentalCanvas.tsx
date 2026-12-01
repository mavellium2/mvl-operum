'use client'

import './mapa-mental.css'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import { calcularLayout, estiloDoNivel, medirPorEstimativa, type MedirTexto } from '@/lib/mapaMental/layout'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const PAD = 80
const ZOOM_MIN = 0.2
const ZOOM_MAX = 2.5

/** Medição com canvas 2D (quebra por palavras, como o navegador). Cai na estimativa sem canvas. */
function criarMedidor(): MedirTexto {
  if (typeof document === 'undefined') return medirPorEstimativa
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return medirPorEstimativa
  const familia = getComputedStyle(document.body).fontFamily || 'sans-serif'
  const cache = new Map<string, { w: number; h: number }>()
  return (texto, nivel) => {
    const chave = `${nivel}|${texto}`
    const salvo = cache.get(chave)
    if (salvo) return salvo
    const e = estiloDoNivel(nivel)
    ctx.font = `${nivel === 0 ? 700 : nivel === 1 ? 600 : 400} ${e.fonte}px ${familia}`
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
    const medida = { w: Math.ceil(Math.min(e.maxW, maior + e.padX + 4)), h: linhas * e.linha + e.padY }
    cache.set(chave, medida)
    return medida
  }
}

export default function MapaMentalCanvas({ raiz, titulosFontes = {}, gerando = false, className = '' }: {
  raiz: NoMapa
  /** "F1" → título da fonte, para a etiqueta de citação. */
  titulosFontes?: Record<string, string>
  /** Durante a geração, o mapa se ajusta à tela até o usuário mexer no zoom ou arrastar. */
  gerando?: boolean
  className?: string
}) {
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set())
  const [medir] = useState<MedirTexto>(() => criarMedidor())
  const layout = useMemo(() => calcularLayout(raiz, { medir, recolhidos }), [raiz, medir, recolhidos])
  const viewport = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState({ x: 0, y: 0, z: 1 })
  const mexeu = useRef(false)
  const arraste = useRef<{ id: number; x: number; y: number; vx: number; vy: number } | null>(null)
  const [arrastando, setArrastando] = useState(false)

  const { minX, minY, maxX, maxY } = layout.limites
  const largura = maxX - minX + PAD * 2
  const altura = maxY - minY + PAD * 2
  const ox = -minX + PAD, oy = -minY + PAD

  const ajustar = useCallback(() => {
    const el = viewport.current
    if (!el) return
    const { clientWidth: W, clientHeight: H } = el
    const z = Math.max(ZOOM_MIN, Math.min(1, W / largura, H / altura))
    setVista({ z, x: (W - largura * z) / 2, y: (H - altura * z) / 2 })
  }, [largura, altura])

  // Ajusta à tela na abertura e enquanto gera (até o usuário assumir o controle).
  useEffect(() => {
    if (mexeu.current) return
    const quadro = requestAnimationFrame(ajustar)
    return () => cancelAnimationFrame(quadro)
  }, [ajustar, gerando])

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const observar = new ResizeObserver(() => { if (!mexeu.current) ajustar() })
    observar.observe(el)
    return () => observar.disconnect()
  }, [ajustar])

  const zoomEm = useCallback((fator: number, cx?: number, cy?: number) => {
    const el = viewport.current
    if (!el) return
    mexeu.current = true
    setVista(v => {
      const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v.z * fator))
      const px = cx ?? el.clientWidth / 2, py = cy ?? el.clientHeight / 2
      return { z, x: px - (px - v.x) * (z / v.z), y: py - (py - v.y) * (z / v.z) }
    })
  }, [])

  // Roda: arrasta a vista; Ctrl/⌘ + roda (ou pinça no trackpad): zoom no cursor.
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const roda = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomEm(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top)
      else { mexeu.current = true; setVista(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })) }
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [zoomEm])

  const alternar = (id: string) => setRecolhidos(atual => {
    const prox = new Set(atual)
    if (prox.has(id)) prox.delete(id)
    else prox.add(id)
    return prox
  })
  const contarDescendentes = (id: string) => {
    let no: NoMapa | undefined = raiz
    for (const i of id.split('.').slice(1).map(Number)) no = no?.filhos[i]
    let total = 0
    const pilha = [...(no?.filhos ?? [])]
    while (pilha.length) { const n = pilha.pop()!; total++; pilha.push(...n.filhos) }
    return total
  }

  return (
    <div
      ref={viewport}
      className={`mm-viewport ${className}`}
      data-arrastando={arrastando || undefined}
      tabIndex={0}
      role="region"
      aria-label={`Mapa mental: ${raiz.texto}. Use as setas para mover, + e − para zoom e 0 para ajustar à tela.`}
      onKeyDown={e => {
        const passo = 60
        if (e.key === '+' || e.key === '=') zoomEm(1.2)
        else if (e.key === '-') zoomEm(1 / 1.2)
        else if (e.key === '0') { mexeu.current = false; ajustar() }
        else if (e.key.startsWith('Arrow')) {
          mexeu.current = true
          const dx = e.key === 'ArrowLeft' ? passo : e.key === 'ArrowRight' ? -passo : 0
          const dy = e.key === 'ArrowUp' ? passo : e.key === 'ArrowDown' ? -passo : 0
          setVista(v => ({ ...v, x: v.x + dx, y: v.y + dy }))
        } else return
        e.preventDefault()
      }}
      onPointerDown={e => {
        if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
        arraste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: vista.x, vy: vista.y }
        e.currentTarget.setPointerCapture(e.pointerId)
        setArrastando(true)
      }}
      onPointerMove={e => {
        const a = arraste.current
        if (!a || a.id !== e.pointerId) return
        mexeu.current = true
        setVista(v => ({ ...v, x: a.vx + e.clientX - a.x, y: a.vy + e.clientY - a.y }))
      }}
      onPointerUp={e => { if (arraste.current?.id === e.pointerId) { arraste.current = null; setArrastando(false) } }}
      onPointerCancel={() => { arraste.current = null; setArrastando(false) }}
    >
      <div className="mm-plano" style={{ width: largura, height: altura, transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
        <svg className="mm-ligacoes" width={largura} height={altura} aria-hidden="true">
          <g transform={`translate(${ox} ${oy})`}>
            {layout.ligacoes.map(l => (
              <path key={l.id} className="mm-ligacao" d={l.d} stroke={l.cor} strokeWidth={l.nivel === 1 ? 3 : 2} />
            ))}
          </g>
        </svg>
        {layout.nos.map(n => {
          const e = estiloDoNivel(n.nivel)
          const estilo = { left: n.x + ox, top: n.y + oy, width: n.w, minHeight: n.h, '--mm-cor': n.cor, '--mm-fonte': `${e.fonte}px`, '--mm-linha': `${e.linha}px` } as CSSProperties
          const ocultos = n.recolhido ? contarDescendentes(n.id) : 0
          return (
            <div key={n.id} className={`mm-no mm-no--${Math.min(n.nivel, 2)}`} style={estilo}>
              <span className="mm-no__texto">
                {n.texto}
                {n.refs.map(r => <span key={r} className="mm-ref" title={titulosFontes[r] ? `Fonte: ${titulosFontes[r]}` : undefined}>{r}</span>)}
              </span>
              {n.temFilhos && n.nivel > 0 && (
                <GlassButton
                  variant="custom"
                  className="mm-alternar"
                  data-lado={n.lado}
                  aria-expanded={!n.recolhido}
                  aria-label={`${n.recolhido ? 'Expandir' : 'Recolher'} o ramo "${n.texto}"${n.recolhido ? ` (${ocultos} itens)` : ''}`}
                  onClick={() => alternar(n.id)}
                >
                  {n.recolhido ? ocultos : '−'}
                </GlassButton>
              )}
            </div>
          )
        })}
      </div>
      <div className="mm-controles">
        <GlassButton variant="icon" aria-label="Diminuir zoom" onClick={() => zoomEm(1 / 1.2)}><ZoomOut size={16} aria-hidden="true" /></GlassButton>
        <span className="mm-zoom" aria-live="polite">{Math.round(vista.z * 100)}%</span>
        <GlassButton variant="icon" aria-label="Aumentar zoom" onClick={() => zoomEm(1.2)}><ZoomIn size={16} aria-hidden="true" /></GlassButton>
        <GlassButton variant="icon" aria-label="Ajustar à tela" onClick={() => { mexeu.current = false; ajustar() }}><Maximize size={16} aria-hidden="true" /></GlassButton>
      </div>
    </div>
  )
}

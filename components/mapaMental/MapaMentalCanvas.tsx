'use client'

import './mapa-mental.css'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Maximize, Minus, ZoomIn, ZoomOut } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import { Input } from '@/components/ui/Field'
import { buscar, caminho } from '@/lib/mapaMental/edicao'
import { espessuraDaBase, estiloDoMapa, FUNDOS } from '@/lib/mapaMental/estilo'
import { criarMedidor, familiaDaFonte } from './medidor'
import { calcularLayout, estiloDoNivel, type NoPosicionado } from '@/lib/mapaMental/layout'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const PAD = 80
const ZOOM_MIN = 0.2
const ZOOM_MAX = 2.5

/** Edição no canvas (fase 3). Sem ela, o mapa é só leitura. */
export interface EdicaoCanvas {
  selecionado: string | null
  onSelecionar: (id: string | null) => void
  editando: string | null
  onEditar: (id: string | null) => void
  onConfirmarTexto: (id: string, texto: string) => void
  /** Arrastar um ramo e soltar sobre outro: vira o último filho dele. */
  onSoltar: (id: string, destinoId: string) => void
  /** Atalhos do editor (Tab, Enter, Delete, desfazer…). Devolve true se tratou a tecla. */
  onTecla: (e: KeyboardEvent, selecionado: NoPosicionado | null) => boolean
  /** Barra de ações do nó selecionado, desenhada acima dele (fora da escala do zoom). */
  barra?: (no: NoPosicionado) => ReactNode
  /** Nós que a IA está escrevendo agora. */
  destacados?: ReadonlySet<string>
  /** Bloqueia edição e arraste (ex.: durante uma ação da IA). */
  bloqueado?: boolean
}

const MOVER_MIN = 6

interface Margens { topo: number; base: number; direita?: number }

/** Área coberta pelas barras sobre o mapa (topo e assistente), descontada ao ajustar à tela. */
const MARGENS_PADRAO: Margens = { topo: 64, base: 24 }

export default function MapaMentalCanvas({ raiz, titulosFontes = {}, gerando = false, className = '', edicao, margens = MARGENS_PADRAO }: {
  raiz: NoMapa
  /** "F1" → título da fonte, para a etiqueta de citação. */
  titulosFontes?: Record<string, string>
  /** Durante a geração, o mapa se ajusta à tela até o usuário mexer no zoom ou arrastar. */
  gerando?: boolean
  className?: string
  edicao?: EdicaoCanvas
  margens?: Margens
}) {
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set())
  const { formato, fonte, estrutura, fundo } = estiloDoMapa(raiz)
  // A medida depende da fonte: quando o arquivo dela chega, o mapa é medido de novo.
  const [fonteCarregada, setFonteCarregada] = useState('')
  useEffect(() => {
    const familia = familiaDaFonte(fonte)
    if (!familia || !document.fonts?.load) return
    let ativo = true
    void Promise.all([500, 600, 700].map(peso => document.fonts.load(`${peso} 13px ${familia}`))).then(() => { if (ativo) setFonteCarregada(fonte) }, () => {})
    return () => { ativo = false }
  }, [fonte])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fonteCarregada invalida o cache de medidas
  const medir = useMemo(() => criarMedidor(formato, fonte), [formato, fonte, fonteCarregada])
  const layout = useMemo(() => calcularLayout(raiz, { medir, recolhidos }), [raiz, medir, recolhidos])
  const viewport = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState({ x: 0, y: 0, z: 1 })
  const mexeu = useRef(false)
  const arraste = useRef<{ id: number; x: number; y: number; vx: number; vy: number } | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const arrasteNo = useRef<{ id: number; noId: string; x: number; y: number; ativo: boolean } | null>(null)
  const [fantasma, setFantasma] = useState<{ noId: string; x: number; y: number; alvo: string | null } | null>(null)

  const { minX, minY, maxX, maxY } = layout.limites
  const largura = maxX - minX + PAD * 2
  const altura = maxY - minY + PAD * 2
  const ox = -minX + PAD, oy = -minY + PAD

  const ajustar = useCallback(() => {
    const el = viewport.current
    if (!el) return
    const { clientWidth: W, clientHeight: H } = el
    const util = Math.max(120, H - margens.topo - margens.base)
    const livre = Math.max(200, W - (margens.direita ?? 0))
    const z = Math.max(ZOOM_MIN, Math.min(1, livre / largura, util / altura))
    setVista({ z, x: (livre - largura * z) / 2, y: margens.topo + (util - altura * z) / 2 })
  }, [largura, altura, margens.topo, margens.base, margens.direita])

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
    const no = buscar(raiz, id)
    let total = 0
    const pilha = [...(no?.filhos ?? [])]
    while (pilha.length) { const n = pilha.pop()!; total++; pilha.push(...n.filhos) }
    return total
  }

  const porId = useMemo(() => new Map(layout.nos.map(n => [n.id, n])), [layout.nos])
  const selecionado = edicao?.selecionado ? porId.get(edicao.selecionado) ?? null : null
  const domId = (id: string) => `mm-no-${id.replace(/[^\w-]/g, '_')}`

  // Mantém o nó selecionado à vista quando a seleção muda pelo teclado.
  useEffect(() => {
    const el = viewport.current
    if (!el || !selecionado) return
    setVista(v => {
      const x1 = v.x + (selecionado.x + ox) * v.z, x2 = x1 + selecionado.w * v.z
      const y1 = v.y + (selecionado.y + oy) * v.z, y2 = y1 + selecionado.h * v.z
      const m = 40
      const dx = x1 < m ? m - x1 : x2 > el.clientWidth - m ? el.clientWidth - m - x2 : 0
      const dy = y1 < margens.topo + 48 ? margens.topo + 48 - y1 : y2 > el.clientHeight - margens.base - m ? el.clientHeight - margens.base - m - y2 : 0
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v
    })
    // Só quando muda o nó selecionado, não a cada redesenho.
  }, [selecionado?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Setas com um nó selecionado: ↑↓ irmãos, ← → pai e filhos conforme o lado do mapa. */
  const navegar = (tecla: string, atual: NoPosicionado): string | null => {
    const trilha = caminho(raiz, atual.id)
    const no = trilha[trilha.length - 1]
    const paiNo = trilha.length >= 2 ? trilha[trilha.length - 2] : null
    const visiveis = (ns: NoMapa[]) => ns.map(n => porId.get(n.id)).filter((n): n is NoPosicionado => !!n)
    if (estrutura !== 'mapa' && estrutura !== 'logico') {
      // Estruturas em lista: os ramos principais andam com ← →; o restante, com ↑↓ entre irmãos.
      if (atual.lado === 'centro') return visiveis(no.filhos)[0]?.id ?? null
      const ramo = atual.nivel === 1
      const irmaos = visiveis(paiNo ? paiNo.filhos : [])
      const i = irmaos.findIndex(n => n.id === atual.id)
      const [antes, depois, sobe, desce] = ramo ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] : ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
      if (tecla === antes) return irmaos[i - 1]?.id ?? null
      if (tecla === depois) return irmaos[i + 1]?.id ?? null
      if (tecla === sobe) return paiNo?.id ?? null
      return tecla === desce ? visiveis(no.filhos)[0]?.id ?? null : null
    }
    if (tecla === 'ArrowUp' || tecla === 'ArrowDown') {
      const irmaos = visiveis(paiNo ? paiNo.filhos : []).filter(n => n.lado === atual.lado).sort((a, b) => a.y - b.y)
      const i = irmaos.findIndex(n => n.id === atual.id)
      return irmaos[i + (tecla === 'ArrowUp' ? -1 : 1)]?.id ?? null
    }
    const paraFora = (atual.lado === 'direita' && tecla === 'ArrowRight') || (atual.lado === 'esquerda' && tecla === 'ArrowLeft')
    if (atual.lado === 'centro') {
      const lado = tecla === 'ArrowRight' ? 'direita' : 'esquerda'
      return visiveis(no.filhos).filter(n => n.lado === lado).sort((a, b) => a.y - b.y)[0]?.id ?? null
    }
    if (paraFora) return visiveis(no.filhos).sort((a, b) => a.y - b.y)[0]?.id ?? null
    return paiNo?.id ?? null
  }

  const alvoNoPonto = (x: number, y: number, origem: string): string | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-no-id]')
    const alvo = el?.dataset.noId ?? null
    if (!alvo || alvo === origem) return null
    const origemNo = buscar(raiz, origem)
    return origemNo && buscar(origemNo, alvo) ? null : alvo
  }

  return (
    <div
      ref={viewport}
      className={`mm-viewport ${className}`}
      data-arrastando={arrastando || undefined}
      data-formato={formato}
      style={{ fontFamily: familiaDaFonte(fonte) ?? undefined, '--mm-fundo': FUNDOS[fundo].cor } as CSSProperties}
      tabIndex={0}
      role={edicao ? 'tree' : 'region'}
      aria-label={edicao
        ? `Mapa mental: ${raiz.texto}. Setas escolhem o tópico, Tab cria um filho, Enter um irmão, F2 edita, Delete exclui; Ctrl+Z desfaz.`
        : `Mapa mental: ${raiz.texto}. Use as setas para mover, + e − para zoom e 0 para ajustar à tela.`}
      aria-activedescendant={selecionado ? domId(selecionado.id) : undefined}
      onKeyDown={e => {
        // Teclas em painéis abertos sobre o mapa ou em botões da barra não são atalhos do mapa.
        if (!e.currentTarget.contains(e.target as Node)) return
        if (e.target !== e.currentTarget && (e.target as HTMLElement).closest('button') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return
        if (edicao && (e.target as HTMLElement).tagName === 'INPUT') return
        if (edicao && edicao.onTecla(e, selecionado)) { e.preventDefault(); return }
        if (edicao && selecionado && e.key.startsWith('Arrow') && !e.altKey) {
          const prox = navegar(e.key, selecionado)
          if (prox) edicao.onSelecionar(prox)
          e.preventDefault()
          return
        }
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
        const alvo = e.target as HTMLElement
        if (!e.currentTarget.contains(alvo)) return
        if (e.button !== 0 || alvo.closest('button, input, .mm-barra')) return
        const noEl = edicao ? alvo.closest<HTMLElement>('[data-no-id]') : null
        if (noEl && edicao) {
          const noId = noEl.dataset.noId!
          edicao.onSelecionar(noId)
          if (!edicao.bloqueado && noId !== raiz.id) {
            arrasteNo.current = { id: e.pointerId, noId, x: e.clientX, y: e.clientY, ativo: false }
          }
          return
        }
        if (edicao && e.target === e.currentTarget) edicao.onSelecionar(null)
        arraste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: vista.x, vy: vista.y }
        e.currentTarget.setPointerCapture(e.pointerId)
        setArrastando(true)
      }}
      onPointerMove={e => {
        const d = arrasteNo.current
        if (d && d.id === e.pointerId) {
          if (!d.ativo && Math.hypot(e.clientX - d.x, e.clientY - d.y) < MOVER_MIN) return
          if (!d.ativo) { d.ativo = true; e.currentTarget.setPointerCapture(e.pointerId) }
          const r = e.currentTarget.getBoundingClientRect()
          setFantasma({ noId: d.noId, x: e.clientX - r.left, y: e.clientY - r.top, alvo: alvoNoPonto(e.clientX, e.clientY, d.noId) })
          return
        }
        const a = arraste.current
        if (!a || a.id !== e.pointerId) return
        mexeu.current = true
        setVista(v => ({ ...v, x: a.vx + e.clientX - a.x, y: a.vy + e.clientY - a.y }))
      }}
      onPointerUp={e => {
        const d = arrasteNo.current
        if (d && d.id === e.pointerId) {
          arrasteNo.current = null
          const alvo = d.ativo ? alvoNoPonto(e.clientX, e.clientY, d.noId) : null
          setFantasma(null)
          if (alvo) edicao?.onSoltar(d.noId, alvo)
          return
        }
        if (arraste.current?.id === e.pointerId) { arraste.current = null; setArrastando(false) }
      }}
      onPointerCancel={() => { arraste.current = null; arrasteNo.current = null; setFantasma(null); setArrastando(false) }}
      onDoubleClick={e => {
        const noId = (e.target as HTMLElement).closest<HTMLElement>('[data-no-id]')?.dataset.noId
        if (edicao && noId && !edicao.bloqueado) edicao.onEditar(noId)
      }}
    >
      <div className="mm-plano" style={{ width: largura, height: altura, transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
        <svg className="mm-ligacoes" width={largura} height={altura} aria-hidden="true">
          <g transform={`translate(${ox} ${oy})`}>
            {layout.molduras.map(m => <rect key={m.id} className="mm-moldura" x={m.x} y={m.y} width={m.w} height={m.h} rx={12} style={{ fill: m.cor, stroke: m.cor }} />)}
            {layout.ligacoes.map(l => {
              const alvo = porId.get(l.para)
              return <path key={l.id} className="mm-ligacao" d={l.d} stroke={l.cor} strokeWidth={l.espessura}
                data-descartado={alvo && (alvo.situacao === 'descartado' || alvo.descartadoAcima) || undefined} />
            })}
          </g>
        </svg>
        {layout.nos.map(n => {
          const e = estiloDoNivel(n.nivel, formato)
          const estilo = { left: n.x + ox, top: n.y + oy, width: n.w, height: n.h, '--mm-cor': n.cor, '--mm-fonte': `${e.fonte * n.escala}px`, '--mm-linha': `${e.linha * n.escala}px`, '--mm-base': `${espessuraDaBase(formato, n.aparencia)}px` } as CSSProperties
          const marcas = [n.sublinhado && 'underline', (n.riscado || n.situacao === 'descartado' || n.descartadoAcima) && 'line-through'].filter(Boolean).join(' ')
          const ocultos = n.recolhido ? contarDescendentes(n.id) : 0
          return (
            <div key={n.id} id={domId(n.id)} data-no-id={n.id} className={`mm-no mm-no--${Math.min(n.nivel, 2)}`} style={estilo}
              role={edicao ? 'treeitem' : undefined} aria-level={edicao ? n.nivel + 1 : undefined} aria-selected={edicao ? edicao.selecionado === n.id : undefined}
              aria-expanded={edicao && n.temFilhos ? !n.recolhido : undefined}
              data-selecionado={edicao?.selecionado === n.id || undefined}
              data-alvo={fantasma?.alvo === n.id || undefined}
              data-arrastado={fantasma?.noId === n.id || undefined}
              data-ia={edicao?.destacados?.has(n.id) || undefined}
              data-situacao={n.situacao}
              data-negrito={n.negrito || undefined}
              data-italico={n.italico || undefined}
              data-maiusculas={n.maiusculas || undefined}
              data-aparencia={n.aparencia}
              data-lado={n.lado}
              data-descartado={n.situacao === 'descartado' || n.descartadoAcima || undefined}
              title={n.situacao === 'descartado' ? 'Descartado: não será implementado' : n.descartadoAcima ? 'Fora do projeto: um ramo acima foi descartado' : n.situacao === 'aceito' ? 'Entra no projeto' : undefined}>
              {edicao?.editando === n.id ? (
                <Input
                  autoFocus
                  defaultValue={n.texto}
                  aria-label="Texto do tópico"
                  maxLength={500}
                  className="mm-no__campo"
                  onFocus={e => e.currentTarget.select()}
                  onKeyDown={e => {
                    e.stopPropagation()
                    if (e.key === 'Enter') { e.preventDefault(); edicao.onConfirmarTexto(n.id, e.currentTarget.value); edicao.onEditar(null); viewport.current?.focus() }
                    else if (e.key === 'Escape') { e.preventDefault(); edicao.onEditar(null); viewport.current?.focus() }
                  }}
                  onBlur={e => { edicao.onConfirmarTexto(n.id, e.currentTarget.value); edicao.onEditar(null) }}
                />
              ) : (
                <span className="mm-no__texto" style={marcas ? { textDecorationLine: marcas } : undefined}>
                  {n.situacao === 'aceito' && <Check size={13} strokeWidth={3} className="mm-no__aceito" aria-label="Entra no projeto" />}
                  {n.situacao === 'descartado' && <span className="sr-only">Descartado: </span>}
                  {n.numero && <span className="mm-numero">{n.numero} </span>}
                  {n.exibido}
                  {n.refs.map(r => <span key={r} className="mm-ref" title={titulosFontes[r] ? `Fonte: ${titulosFontes[r]}` : undefined}>{r}</span>)}
                  {n.naEap && <span className="mm-ref" title="Já está na EAP">EAP</span>}
                </span>
              )}
              {n.temFilhos && n.nivel > 0 && (
                <GlassButton
                  variant="custom"
                  className="mm-alternar"
                  data-lado={n.lado}
                  aria-expanded={!n.recolhido}
                  aria-label={`${n.recolhido ? 'Expandir' : 'Recolher'} o ramo "${n.texto}"${n.recolhido ? ` (${ocultos} itens)` : ''}`}
                  onClick={() => alternar(n.id)}
                >
                  {n.recolhido ? ocultos : <Minus size={n.nivel >= 2 ? 10 : 12} strokeWidth={3} aria-hidden="true" />}
                </GlassButton>
              )}
            </div>
          )
        })}
      </div>
      {edicao?.barra && selecionado && !edicao.editando && !fantasma && (
        <div className="mm-barra" style={{ left: vista.x + (selecionado.x + ox + selecionado.w / 2) * vista.z, top: vista.y + (selecionado.y + oy) * vista.z - 8 }}>
          {edicao.barra(selecionado)}
        </div>
      )}
      {fantasma && (
        <div className="mm-fantasma" style={{ left: fantasma.x + 12, top: fantasma.y + 12 }} aria-hidden="true">
          {porId.get(fantasma.noId)?.texto}
        </div>
      )}
      <div className="mm-controles">
        <GlassButton variant="icon" aria-label="Diminuir zoom" onClick={() => zoomEm(1 / 1.2)}><ZoomOut size={16} aria-hidden="true" /></GlassButton>
        <span className="mm-zoom" aria-live="polite">{Math.round(vista.z * 100)}%</span>
        <GlassButton variant="icon" aria-label="Aumentar zoom" onClick={() => zoomEm(1.2)}><ZoomIn size={16} aria-hidden="true" /></GlassButton>
        <GlassButton variant="icon" aria-label="Ajustar à tela" onClick={() => { mexeu.current = false; ajustar() }}><Maximize size={16} aria-hidden="true" /></GlassButton>
      </div>
    </div>
  )
}

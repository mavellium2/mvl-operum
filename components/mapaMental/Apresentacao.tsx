'use client'

import './mapa-mental.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import { useOverlay } from '@/hooks/useOverlay'
import { telasDaApresentacao } from '@/lib/mapaMental/apresentacao'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import MapaMentalCanvas from './MapaMentalCanvas'

const AVANCAR = ['ArrowRight', 'ArrowDown', 'PageDown', ' ']
const VOLTAR = ['ArrowLeft', 'ArrowUp', 'PageUp']

/** Modo apresentação: o mapa em tela cheia, um ramo de cada vez (setas, espaço ou passador de slides). */
export default function Apresentacao({ arvore, onFechar }: { arvore: NoMapa; onFechar: () => void }) {
  const telas = useMemo(() => telasDaApresentacao(arvore), [arvore])
  const [atual, setAtual] = useState(0)
  const indice = Math.min(atual, telas.length - 1)
  const caixa = useRef<HTMLDivElement>(null)
  const zIndex = useOverlay(caixa, onFechar, true)
  const ir = (passo: number) => setAtual(Math.max(0, Math.min(telas.length - 1, indice + passo)))
  useEffect(() => {
    // Tela cheia do navegador quando permitida; sem ela a apresentação cobre a janela.
    const jaEstava = !!document.fullscreenElement
    if (!jaEstava) void document.documentElement.requestFullscreen?.().catch(() => {})
    return () => { if (!jaEstava && document.fullscreenElement) void document.exitFullscreen?.().catch(() => {}) }
  }, [])
  return createPortal(
    <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Apresentação: ${arvore.texto}`} className="mm-apresentacao" style={{ zIndex }}
      onKeyDownCapture={e => {
        if ((e.target as HTMLElement).closest('button') && e.key === ' ') return
        const passo = AVANCAR.includes(e.key) ? 1 : VOLTAR.includes(e.key) ? -1 : 0
        if (!passo) return
        e.preventDefault(); e.stopPropagation(); ir(passo)
      }}>
      <MapaMentalCanvas key={indice} raiz={telas[indice]} className="h-full" margens={{ topo: 56, base: 90 }} />
      <div className="mm-apresentacao__fechar"><GlassCloseButton label="Encerrar a apresentação" onClick={onFechar} /></div>
      <div className="mm-apresentacao__barra">
        <GlassButton variant="icon" aria-label="Tela anterior" disabled={indice === 0} onClick={() => ir(-1)}><ChevronLeft size={18} aria-hidden="true" /></GlassButton>
        <span role="status">{indice === 0 ? 'Visão geral' : telas[indice].texto} · {indice + 1} de {telas.length}</span>
        <GlassButton variant="icon" aria-label="Próxima tela" disabled={indice === telas.length - 1} onClick={() => ir(1)}><ChevronRight size={18} aria-hidden="true" /></GlassButton>
      </div>
    </div>,
    document.body,
  )
}

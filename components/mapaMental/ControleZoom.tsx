'use client'

import { useRef, useState } from 'react'
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Maximize, Minus, Plus } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'

const PRONTOS = [0.5, 0.75, 1, 1.5]

/** Zoom compacto no canto do mapa, como no Mapify: ajustar e a porcentagem, com o resto no menu. */
export default function ControleZoom({ zoom, onZoom, onFator, onAjustar, onExpandir, onRecolher, direita }: {
  zoom: number
  onZoom: (valor: number) => void
  onFator: (fator: number) => void
  onAjustar: () => void
  /** Há ramos recolhidos. */
  onExpandir?: () => void
  /** Há 3º nível para recolher. */
  onRecolher?: () => void
  /** Espaço ocupado por um painel à direita. */
  direita?: number
}) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const porcento = Math.round(zoom * 100)
  return (
    <div className="mm-controles" style={direita ? { right: direita } : undefined}>
      {onExpandir && <GlassButton variant="ghost" className="glass-button--small mm-expandir" onClick={onExpandir}><ChevronsUpDown size={14} aria-hidden="true" /> Expandir tudo</GlassButton>}
      <GlassButton variant="icon" className="h-8 w-8" aria-label="Ajustar à tela" title="Ajustar à tela (0)" onClick={onAjustar}><Maximize size={15} aria-hidden="true" /></GlassButton>
      <GlassButton ref={gatilho} variant="ghost" className="glass-button--small mm-zoom" aria-label={`Zoom: ${porcento}%`} aria-haspopup="dialog" aria-expanded={aberto} onClick={() => setAberto(v => !v)}>
        {porcento}% <ChevronDown size={13} aria-hidden="true" />
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Zoom">
        <div className="grid gap-1">
          <GlassButton variant="custom" className="mm-menu__item" onClick={() => onFator(1.2)}><Plus size={15} aria-hidden="true" /> Aumentar zoom</GlassButton>
          <GlassButton variant="custom" className="mm-menu__item" onClick={() => onFator(1 / 1.2)}><Minus size={15} aria-hidden="true" /> Diminuir zoom</GlassButton>
          {onRecolher && <GlassButton variant="custom" className="mm-menu__item" onClick={() => { onRecolher(); setAberto(false) }}><ChevronsDownUp size={15} aria-hidden="true" /> Recolher o 3º nível</GlassButton>}
          {PRONTOS.map(v => <GlassButton key={v} variant="custom" className="mm-menu__item" onClick={() => { onZoom(v); setAberto(false) }}><span className="w-[15px]" aria-hidden="true" /> {v * 100}%</GlassButton>)}
        </div>
      </GlassPopover>
    </div>
  )
}

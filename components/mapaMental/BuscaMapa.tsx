'use client'

import { ChevronDown, ChevronUp, Search } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import { Input } from '@/components/ui/Field'

/** Busca dentro do mapa, no canto superior esquerdo: recolhida num botão até ser usada. */
export default function BuscaMapa({ aberta, termo, indice, total, onAbrir, onFechar, onTermo, onIr }: {
  aberta: boolean
  termo: string
  /** Posição (0…total-1) do resultado em destaque. */
  indice: number
  total: number
  onAbrir: () => void
  onFechar: () => void
  onTermo: (termo: string) => void
  /** +1 próximo, -1 anterior. */
  onIr: (passo: 1 | -1) => void
}) {
  if (!aberta) {
    return (
      <div className="mm-busca">
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Buscar no mapa" title="Buscar no mapa (Ctrl+F)" onClick={onAbrir}><Search size={15} aria-hidden="true" /></GlassButton>
      </div>
    )
  }
  return (
    // As teclas e o mouse daqui não são atalhos nem arraste do mapa.
    <div className="mm-busca mm-busca--aberta" role="search" onKeyDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
      <Search size={15} aria-hidden="true" className="shrink-0 text-[var(--ap-muted,#64748b)]" />
      <Input autoFocus aria-label="Buscar no mapa" placeholder="Buscar no mapa…" maxLength={200} value={termo} onChange={e => onTermo(e.target.value)} className="mm-busca__campo"
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); onIr(e.shiftKey ? -1 : 1) }
          else if (e.key === 'Escape') { e.preventDefault(); onFechar() }
        }} />
      <span role="status" className="mm-busca__contagem">{!termo.trim() ? '' : total ? `${indice + 1} de ${total}` : 'Nada encontrado'}</span>
      <GlassButton variant="icon" className="h-7 w-7" aria-label="Resultado anterior" disabled={total < 2} onClick={() => onIr(-1)}><ChevronUp size={14} aria-hidden="true" /></GlassButton>
      <GlassButton variant="icon" className="h-7 w-7" aria-label="Próximo resultado" disabled={total < 2} onClick={() => onIr(1)}><ChevronDown size={14} aria-hidden="true" /></GlassButton>
      <GlassCloseButton label="Fechar a busca" onClick={onFechar} />
    </div>
  )
}

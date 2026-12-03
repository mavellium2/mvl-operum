'use client'

import { useEffect, useRef } from 'react'
import { Check, X } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import { resumirDiferencas, type Diferencas } from '@/lib/mapaMental/diferencas'

const MOSTRAR = 6

/** O que o pedido mudaria no mapa, antes de valer. */
export default function PreviaMudanca({ diferencas, onAplicar, onDescartar }: { diferencas: Diferencas; onAplicar: () => void; onDescartar: () => void }) {
  const aplicar = useRef<HTMLButtonElement>(null)
  useEffect(() => { aplicar.current?.focus() }, [])
  const grupos: [string, string, string[]][] = [
    ['novo', '+', diferencas.adicionados],
    ['removido', '−', diferencas.removidos],
    ['renomeado', '→', diferencas.renomeados.map(r => `${r.de} → ${r.para}`)],
  ]
  return (
    <section className="mm-assistente mm-previa" aria-label="Prévia da mudança" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); onDescartar() } }}>
      <p role="status"><strong>Prévia:</strong> {resumirDiferencas(diferencas)}. Nada foi alterado ainda.</p>
      <ul>
        {grupos.flatMap(([tipo, sinal, itens]) => itens.slice(0, MOSTRAR).map((t, i) => <li key={`${tipo}${i}`} data-tipo={tipo}><span aria-label={tipo}>{sinal}</span> {t}</li>))}
        {grupos.some(g => g[2].length > MOSTRAR) && <li>…e outros</li>}
      </ul>
      <div className="mm-previa__acoes">
        <GlassButton variant="default" className="glass-button--small" onClick={onDescartar}><X size={14} aria-hidden="true" /> Descartar</GlassButton>
        <GlassButton ref={aplicar} variant="primary" className="glass-button--small" onClick={onAplicar}><Check size={14} aria-hidden="true" /> Aplicar</GlassButton>
      </div>
    </section>
  )
}

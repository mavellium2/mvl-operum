'use client'

import './mapa-mental.css'
import { useRef, useState } from 'react'
import { Palette, PaintBucket } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import { CORES_TOPICO, PALETAS, type EstiloMapa, type Formato, type Paleta } from '@/lib/mapaMental/estilo'

const FORMATOS: { id: Formato; rotulo: string }[] = [{ id: 'blocos', rotulo: 'Blocos' }, { id: 'linhas', rotulo: 'Linhas' }]

function Miniatura({ formato }: { formato: Formato }) {
  return (
    <svg width="74" height="40" viewBox="0 0 74 40" aria-hidden="true">
      <path d="M22 20 C36 20 32 9 46 9 M22 20 C36 20 32 31 46 31" stroke="#7c5cc4" strokeWidth="1.5" fill="none" />
      {formato === 'blocos'
        ? <><rect x="2" y="13" width="20" height="14" rx="3" fill="#1f2433" /><rect x="46" y="4" width="26" height="10" rx="3" fill="#6d4ee0" /><rect x="46" y="26" width="26" height="10" rx="3" fill="#0b9f6e" /></>
        : <><rect x="3" y="17" width="17" height="5" rx="1" fill="#1f2433" /><rect x="48" y="4" width="20" height="3" rx="1" fill="#475569" /><path d="M46 9h26" stroke="#6d4ee0" strokeWidth="1.5" /><rect x="48" y="26" width="18" height="3" rx="1" fill="#475569" /><path d="M46 31h26" stroke="#0b9f6e" strokeWidth="1.5" /></>}
    </svg>
  )
}

/** "Formato" na barra do mapa: tipo dos tópicos, direção dos ramos e paleta de cores. */
export default function PainelFormato({ estilo, onChange }: { estilo: EstiloMapa; onChange: (parte: Partial<EstiloMapa>) => void }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  return (
    <>
      <GlassButton ref={gatilho} variant="ghost" className="glass-button--small" aria-haspopup="dialog" aria-expanded={aberto} onClick={() => setAberto(v => !v)} title="Formato e cores do mapa">
        <Palette size={14} aria-hidden="true" /> Formato
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Formato do mapa">
        <div className="grid gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-800">Estilo dos tópicos</p>
            <div className="mm-formatos" role="radiogroup" aria-label="Estilo dos tópicos">
              {FORMATOS.map(f => (
                <GlassButton key={f.id} variant="custom" role="radio" aria-checked={estilo.formato === f.id} className="mm-formato"
                  // "Linhas" é o desenho do Mapify: tema à esquerda e ramos para a direita.
                  onClick={() => onChange(f.id === 'linhas' ? { formato: 'linhas', direcao: 'direita' } : { formato: 'blocos' })}>
                  <Miniatura formato={f.id} />{f.rotulo}
                </GlassButton>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-800">Ramos</p>
            <GlassSegmentedControl variant="compact" className="!mb-0" label="Direção dos ramos" value={estilo.direcao} onChange={direcao => onChange({ direcao })}
              options={[{ value: 'dois-lados', label: 'Dos dois lados' }, { value: 'direita', label: 'Para a direita' }]} />
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-800">Cores</p>
            <div className="mm-paletas" role="radiogroup" aria-label="Paleta de cores">
              {(Object.keys(PALETAS) as Paleta[]).map(id => (
                <GlassButton key={id} variant="custom" role="radio" aria-checked={estilo.paleta === id} className="mm-paleta" onClick={() => onChange({ paleta: id })}>
                  {PALETAS[id].rotulo}
                  <span className="mm-amostras" aria-hidden="true">{PALETAS[id].cores.slice(0, 5).map(c => <i key={c} style={{ background: c }} />)}</span>
                </GlassButton>
              ))}
            </div>
          </div>
        </div>
      </GlassPopover>
    </>
  )
}

/** Cor de um tópico (e do que está abaixo dele), na barra de ações do tópico. */
export function CorDoTopico({ cor, desabilitado, onChange }: { cor?: string; desabilitado?: boolean; onChange: (cor: string | null) => void }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  return (
    <>
      <GlassButton ref={gatilho} variant="icon" className="h-8 w-8" aria-label="Cor do tópico" title="Cor do tópico" aria-haspopup="dialog" aria-expanded={aberto} disabled={desabilitado} onClick={() => setAberto(v => !v)}>
        <PaintBucket size={15} aria-hidden="true" style={cor ? { color: cor } : undefined} />
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Cor do tópico">
        <div className="grid gap-3">
          <p className="text-sm font-semibold text-slate-800">Cor do tópico e do que está abaixo</p>
          <div className="mm-cores" role="radiogroup" aria-label="Cores">
            {CORES_TOPICO.map(c => <GlassButton key={c} variant="custom" role="radio" aria-checked={cor === c} aria-label={`Cor ${c}`} className="mm-cor" style={{ background: c }} onClick={() => { onChange(c); setAberto(false) }} />)}
          </div>
          <GlassButton variant="ghost" className="glass-button--small" disabled={!cor} onClick={() => { onChange(null); setAberto(false) }}>Voltar à cor da paleta</GlassButton>
        </div>
      </GlassPopover>
    </>
  )
}

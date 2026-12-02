'use client'

import { useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import Switch from '@/components/ui/Switch'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import { FILTROS, type FiltroTriagem } from '@/lib/mapaMental/filtros'
import type { ResumoTriagem } from '@/lib/mapaMental/edicao'

/** Triagem da equipe resumida num selo; o detalhe e "ocultar descartados" abrem ao clicar. */
export default function SeloTriagem({ triagem, ocultar, onOcultar, filtro = 'tudo', onFiltro, onResumo }: {
  triagem: ResumoTriagem
  ocultar: boolean
  onOcultar: (v: boolean) => void
  filtro?: FiltroTriagem
  onFiltro?: (f: FiltroTriagem) => void
  onResumo?: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const analisados = triagem.aceitos + triagem.descartados
  const parte = (n: number) => (triagem.total ? (n / triagem.total) * 100 : 0)
  const barra = (
    <span className="mm-triagem" aria-hidden="true">
      <span className="mm-triagem__aceitos" style={{ width: `${parte(triagem.aceitos)}%` }} />
      <span className="mm-triagem__descartados" style={{ width: `${parte(triagem.descartados)}%` }} />
    </span>
  )
  return (
    <>
      <GlassButton ref={gatilho} variant="ghost" className="glass-button--small mm-selo" aria-haspopup="dialog" aria-expanded={aberto}
        aria-label={`Análise da equipe: ${analisados} de ${triagem.total} tópicos`} title="Análise da equipe" onClick={() => setAberto(v => !v)}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="3" />
          <circle cx="9" cy="9" r="7" fill="none" stroke="#94a3b8" strokeWidth="3" pathLength="100" strokeDasharray={`${parte(analisados)} 100`} />
          <circle cx="9" cy="9" r="7" fill="none" stroke="#16a34a" strokeWidth="3" pathLength="100" strokeDasharray={`${parte(triagem.aceitos)} 100`} />
        </svg>
        {analisados}/{triagem.total}
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Análise da equipe">
        <div className="grid gap-3">
          <p className="text-sm font-semibold text-slate-800">{analisados} de {triagem.total} tópicos analisados</p>
          <span role="progressbar" aria-label="Tópicos analisados pela equipe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(parte(analisados))}>{barra}</span>
          <p className="text-xs text-slate-500">{triagem.aceitos} {triagem.aceitos === 1 ? 'entra' : 'entram'} no projeto · {triagem.descartados} {triagem.descartados === 1 ? 'descartado' : 'descartados'}. Clique num tópico e use M (entra) ou D (descartar); a marca de um ramo vale para o que está abaixo.</p>
          {onFiltro && <GlassSegmentedControl variant="compact" className="!mb-0" label="Mostrar no mapa" value={filtro} onChange={onFiltro} options={(Object.keys(FILTROS) as FiltroTriagem[]).map(v => ({ value: v, label: FILTROS[v] }))} />}
          <Switch label="Ocultar descartados" checked={ocultar} disabled={!triagem.descartados && !ocultar} onCheckedChange={onOcultar} />
          {onResumo && <GlassButton variant="ghost" className="glass-button--small" onClick={() => { setAberto(false); onResumo() }}><FileText size={14} aria-hidden="true" /> Resumo e motivos</GlassButton>}
        </div>
      </GlassPopover>
    </>
  )
}

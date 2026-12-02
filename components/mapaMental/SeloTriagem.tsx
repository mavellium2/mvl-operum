'use client'

import { useRef, useState } from 'react'
import { ListChecks } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import Switch from '@/components/ui/Switch'
import type { ResumoTriagem } from '@/lib/mapaMental/edicao'

/** Triagem da equipe resumida num selo; o detalhe e "ocultar descartados" abrem ao clicar. */
export default function SeloTriagem({ triagem, ocultar, onOcultar }: { triagem: ResumoTriagem; ocultar: boolean; onOcultar: (v: boolean) => void }) {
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
        <ListChecks size={14} aria-hidden="true" />
        <span className="mm-selo__numero">{analisados}/{triagem.total}{barra}</span>
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Análise da equipe">
        <div className="grid gap-3">
          <p className="text-sm font-semibold text-slate-800">{analisados} de {triagem.total} tópicos analisados</p>
          <span role="progressbar" aria-label="Tópicos analisados pela equipe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(parte(analisados))}>{barra}</span>
          <p className="text-xs text-slate-500">{triagem.aceitos} {triagem.aceitos === 1 ? 'entra' : 'entram'} no projeto · {triagem.descartados} {triagem.descartados === 1 ? 'descartado' : 'descartados'}. Clique num tópico e use M (entra) ou D (descartar).</p>
          <Switch label="Ocultar descartados" checked={ocultar} disabled={!triagem.descartados && !ocultar} onCheckedChange={onOcultar} />
        </div>
      </GlassPopover>
    </>
  )
}

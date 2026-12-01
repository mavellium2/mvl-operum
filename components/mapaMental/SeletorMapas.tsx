'use client'

import { useRef, useState } from 'react'
import { BrainCircuit, ChevronDown, Plus } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import type { MapaMentalResumo } from '@/services/mapaMentalService'

const SITUACAO: Record<MapaMentalResumo['situacao'], string> = { GERANDO: 'Gerando', PRONTO: 'Pronto', ERRO: 'Com erro', CANCELADO: 'Cancelado' }
const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/**
 * Seletor de mapas no topo do mapa (no lugar do painel lateral): mostra o mapa atual e, ao
 * clicar, a lista dos mapas do projeto com exclusão. "Novo mapa" fica ao lado.
 */
export default function SeletorMapas({ mapas, atualId, titulo, bloqueado, podeCriar, onAbrir, onNovo, onExcluir }: {
  mapas: MapaMentalResumo[]
  atualId: string | null
  /** Título mostrado no botão (mapa atual ou "Novo mapa"). */
  titulo: string
  bloqueado: boolean
  podeCriar: boolean
  onAbrir: (id: string) => void
  onNovo: () => void
  onExcluir?: (id: string) => Promise<void>
}) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <GlassButton ref={gatilho} variant="ghost" className="glass-button--small min-w-0 max-w-[340px] !justify-start" disabled={bloqueado}
        aria-haspopup="dialog" aria-expanded={aberto} onClick={() => setAberto(v => !v)} title="Trocar de mapa mental">
        <BrainCircuit size={16} aria-hidden="true" className="shrink-0 text-[var(--ap-accent,#7c5cc4)]" />
        <span className="truncate font-semibold text-[var(--ap-text,#1f2937)]">{titulo}</span>
        <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
      </GlassButton>
      {podeCriar && (
        <GlassButton variant="primary" className="glass-button--small shrink-0" disabled={bloqueado} onClick={onNovo}>
          <Plus size={14} aria-hidden="true" /> Novo mapa
        </GlassButton>
      )}
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Mapas mentais do projeto">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Mapas do projeto</p>
        {mapas.length === 0 ? <p className="text-sm text-slate-500">Nenhum mapa ainda.</p> : (
          <ul className="-mx-2 max-h-[60vh] space-y-0.5 overflow-y-auto">
            {mapas.map(m => {
              const ativo = m.id === atualId
              return (
                <li key={m.id} className="flex items-center gap-1">
                  <GlassButton variant="custom" aria-current={ativo || undefined} onClick={() => { setAberto(false); onAbrir(m.id) }}
                    className={`min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-violet-50 ${ativo ? 'bg-violet-50' : ''}`}>
                    <span className="block truncate text-sm font-medium text-slate-800">{m.titulo}</span>
                    <span className="block truncate text-xs text-slate-500">{fmt(m.createdAt)}{m.criadoPor ? ` · ${m.criadoPor}` : ''}{m.situacao !== 'PRONTO' ? ` · ${SITUACAO[m.situacao]}` : ''}</span>
                  </GlassButton>
                  {onExcluir && <AnimatedTrashButton effect="button" label={`Excluir o mapa "${m.titulo}"`} onDelete={() => onExcluir(m.id)} />}
                </li>
              )
            })}
          </ul>
        )}
      </GlassPopover>
    </div>
  )
}

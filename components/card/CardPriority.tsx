'use client'

import Select from '@/components/ui/Select'
import { Check, Flag } from 'lucide-react'
import './CardPriority.css'
import OperumButton from '@/components/ui/GlassButton'
import { PRIORITY_LABELS } from '@/lib/cardUtils'

export default function CardPriority({ priority, onChange, compact = false }: { priority: string; onChange?: (priority: string) => void; compact?: boolean }) {
  if (compact) return (
    <div className="flex items-center gap-2">
      <span className="min-w-[76px] text-[11px] font-semibold text-[var(--ap-muted,#64748b)]">Prioridade</span>
      {onChange ? (
        <Select
          compact
          searchable={false}
          ariaLabel="Prioridade"
          placeholder="Selecionar"
          value={priority}
          onChange={value => { if (value) onChange(value) }}
          options={Object.entries(PRIORITY_LABELS).map(([value, { label, cls }]) => ({
            value, label,
            icone: <Flag size={13} aria-hidden="true" className={cls.split(' ')[1]} />,
          }))}
        />
      ) : <span className="text-xs">{PRIORITY_LABELS[priority]?.label ?? '—'}</span>}
    </div>
  )

  return (
    <div>
      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Prioridade</p>
      {!onChange ? (
        <span className={`inline-block px-3 py-1.5 text-xs font-medium rounded-md ${PRIORITY_LABELS[priority]?.cls ?? 'bg-slate-100 text-slate-600'}`}>
          {PRIORITY_LABELS[priority]?.label ?? '—'}
        </span>
      ) : (
        <div className="flex gap-1.5" role="group" aria-label="Prioridade">
          {(['baixa', 'media', 'alta'] as const).map(p => {
            const selecionada = priority === p
            return (
              <OperumButton variant="default" type="button"
                key={p}
                data-priority={p}
                aria-pressed={selecionada}
                onClick={() => onChange(p)}
                className="card-priority-option"
              >
                {selecionada && <Check size={13} strokeWidth={2.5} aria-hidden="true" />}
                {PRIORITY_LABELS[p].label}
              </OperumButton>
            )
          })}
        </div>
      )}
    </div>
  )
}

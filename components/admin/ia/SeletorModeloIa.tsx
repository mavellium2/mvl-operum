'use client'

import { useState } from 'react'
import Select from '@/components/ui/Select'
import { Input } from '@/components/ui/Field'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'

const OUTRO = '__outro__'

/**
 * Modelo da conexão: os modelos do provedor explicados (qual é o recomendado, qual é o barato)
 * e "Outro modelo…" para digitar um nome fora da lista. Sem lista (serviço próprio), só o campo.
 */
export default function SeletorModeloIa({ provedor, valor, onChange, id, desabilitado }: {
  provedor: string
  valor: string
  onChange: (modelo: string) => void
  id: string
  desabilitado?: boolean
}) {
  const modelos = provedorDoCatalogo(provedor)?.modelos ?? []
  const [digitando, setDigitando] = useState(() => !!valor && !modelos.some(m => m.id === valor))
  const campo = <Input id={id} value={valor} onChange={e => onChange(e.target.value)} maxLength={200} disabled={desabilitado}
    placeholder={modelos.length ? 'Nome exato do modelo na API' : 'Nome do modelo (ex.: llama3.1:8b)'} autoFocus={digitando && modelos.length > 0} />
  if (!modelos.length) return campo
  return (
    <div className="grid gap-1.5">
      <Select ariaLabel="Modelo" searchable={false} disabled={desabilitado} value={digitando ? OUTRO : valor} placeholder="Escolha o modelo"
        onChange={v => {
          if (v === OUTRO) { setDigitando(true); onChange(''); return }
          setDigitando(false); onChange(v)
        }}
        options={[
          ...modelos.map((m, i) => ({ value: m.id, label: i === 0 ? `${m.id} · recomendado` : m.id, description: m.descricao })),
          { value: OUTRO, label: 'Outro modelo…', description: 'Digite o nome de um modelo que não está na lista.' },
        ]} />
      {digitando && campo}
    </div>
  )
}

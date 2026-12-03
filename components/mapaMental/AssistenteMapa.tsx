'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Languages, ListTree, MessageCircleQuestion, RefreshCw, Shrink, Sparkles } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import Select from '@/components/ui/Select'
import { Input } from '@/components/ui/Field'
import { IDIOMAS, type AcaoRamo, type Idioma } from '@/lib/mapaMental/prompt'

/** Assistente embaixo do mapa: uma linha; as ações no mapa inteiro aparecem ao usar o campo. */
export default function AssistenteMapa({ ocupado, onAcao, onPedido, onPerguntar, pedido, onTexto }: {
  ocupado: boolean
  onAcao: (acao: AcaoRamo, extra?: { idioma?: Idioma }) => void
  onPedido: (texto: string) => void
  /** Abre a conversa; o texto já escrito vai como pergunta. */
  onPerguntar: () => void
  pedido: string
  onTexto: (texto: string) => void
}) {
  const [acoes, setAcoes] = useState(false)
  const caixa = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!acoes) return
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Element
      if (!caixa.current?.contains(alvo) && !alvo.closest('[data-glass-select-panel]')) setAcoes(false)
    }
    document.addEventListener('pointerdown', fora)
    return () => document.removeEventListener('pointerdown', fora)
  }, [acoes])
  const acao = (a: AcaoRamo, rotulo: string, Icone: typeof Sparkles) => (
    <GlassButton variant="default" className="glass-button--small" disabled={ocupado} onClick={() => { setAcoes(false); onAcao(a) }}><Icone size={14} aria-hidden="true" /> {rotulo}</GlassButton>
  )
  return (
    <form ref={caixa} className="mm-assistente" aria-label="Assistente do mapa" aria-busy={ocupado}
      onKeyDown={e => { if (e.key === 'Escape' && acoes && !e.defaultPrevented) { e.preventDefault(); setAcoes(false) } }}
      onSubmit={e => { e.preventDefault(); if (pedido.trim()) { setAcoes(false); onPedido(pedido.trim()) } }}>
      {acoes && (
        <div className="mm-assistente__acoes">
          {acao('resumir', 'Mais conciso', Shrink)}
          {acao('detalhar', 'Adicionar detalhes', ListTree)}
          <div className="w-40">
            <Select compact searchable={false} ariaLabel="Traduzir o mapa para" placeholder="Traduzir para" value="" disabled={ocupado}
              onChange={v => { if (v) { setAcoes(false); onAcao('traduzir', { idioma: v as Idioma }) } }}
              options={(Object.keys(IDIOMAS) as Idioma[]).map(v => ({ value: v, label: IDIOMAS[v], icone: <Languages size={13} aria-hidden="true" /> }))} />
          </div>
          {acao('regenerar', 'Regenerar', RefreshCw)}
        </div>
      )}
      <div className="mm-assistente__pedido">
        <GlassButton variant="icon" className="h-9 w-9" aria-label="Ações no mapa inteiro" title="Mais conciso, detalhar, traduzir, regenerar" aria-expanded={acoes} disabled={ocupado} onClick={() => setAcoes(v => !v)}><Sparkles size={16} aria-hidden="true" /></GlassButton>
        <Input aria-label="Peça uma mudança no mapa" placeholder="Peça uma mudança no mapa…" maxLength={2000}
          value={pedido} onChange={e => onTexto(e.target.value)} onFocus={() => setAcoes(true)} disabled={ocupado} className="flex-1" />
        <GlassButton variant="ghost" className="glass-button--small" title="Perguntar sobre o mapa, sem alterá-lo" onClick={() => { setAcoes(false); onPerguntar() }}><MessageCircleQuestion size={15} aria-hidden="true" /> Perguntar</GlassButton>
        <GlassButton type="submit" variant="primary" className="h-9 w-9 !p-0" aria-label="Enviar pedido" disabled={ocupado || !pedido.trim()}><ArrowUp size={16} aria-hidden="true" /></GlassButton>
      </div>
    </form>
  )
}

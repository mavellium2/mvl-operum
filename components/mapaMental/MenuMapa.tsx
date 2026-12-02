'use client'

import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Download, Files, History, Maximize2, Minimize2, MoreHorizontal } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import { OpcoesExportar } from './MenuExportar'
import type { NoMapa } from '@/lib/mapaMental/markdown'

export interface TelaCheia { ativa: boolean; alternar: () => void }

function Item({ icone, children, ...props }: { icone: ReactNode; children: ReactNode; disabled?: boolean; title?: string; onClick: () => void }) {
  return <GlassButton variant="custom" className="mm-menu__item" {...props}>{icone}{children}</GlassButton>
}

/** "⋯" do topo do mapa: o que não precisa ficar sempre à vista. */
export default function MenuMapa({ arvore, onHistorico, historicoIndisponivel, onFontes, telaCheia }: {
  arvore: NoMapa
  onHistorico: () => void
  /** Motivo para o histórico estar indisponível agora. */
  historicoIndisponivel?: string
  /** Há fontes do projeto neste mapa. */
  onFontes?: () => void
  telaCheia?: TelaCheia
}) {
  const [aberto, setAberto] = useState(false)
  const [exportando, setExportando] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const fechar = () => { setAberto(false); setExportando(false) }
  return (
    <>
      <GlassButton ref={gatilho} variant="icon" className="h-8 w-8" aria-label="Mais opções do mapa" title="Histórico, exportar e tela cheia" aria-haspopup="dialog" aria-expanded={aberto}
        onClick={() => { if (aberto) fechar(); else setAberto(true) }}>
        <MoreHorizontal size={17} aria-hidden="true" />
      </GlassButton>
      <GlassPopover open={aberto} onClose={fechar} anchor={gatilho} label={exportando ? 'Exportar o mapa' : 'Mais opções do mapa'}>
        {exportando ? (
          <div className="grid gap-2">
            <GlassButton variant="ghost" className="glass-button--small justify-self-start" autoFocus onClick={() => setExportando(false)}><ArrowLeft size={14} aria-hidden="true" /> Voltar</GlassButton>
            <OpcoesExportar arvore={arvore} onPronto={fechar} />
          </div>
        ) : (
          <div className="grid gap-1">
            <Item icone={<History size={16} aria-hidden="true" />} disabled={!!historicoIndisponivel} title={historicoIndisponivel} onClick={() => { fechar(); onHistorico() }}>Histórico de versões</Item>
            {onFontes && <Item icone={<Files size={16} aria-hidden="true" />} onClick={() => { fechar(); onFontes() }}>Fontes do mapa</Item>}
            <Item icone={<Download size={16} aria-hidden="true" />} onClick={() => setExportando(true)}>Exportar</Item>
            {telaCheia && (
              <Item icone={telaCheia.ativa ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />} onClick={() => { fechar(); telaCheia.alternar() }}>
                {telaCheia.ativa ? 'Sair da tela cheia' : 'Tela cheia'}
              </Item>
            )}
          </div>
        )}
      </GlassPopover>
    </>
  )
}

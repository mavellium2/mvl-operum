'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import { BrainCircuit, PanelLeftClose, SquarePen } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import type { MapaMentalResumo } from '@/services/mapaMentalService'

const SITUACAO: Partial<Record<MapaMentalResumo['situacao'], string>> = { GERANDO: 'Gerando', ERRO: 'Com erro', CANCELADO: 'Cancelado' }
const CHAVE = 'operum:mapa-mental:historico-aberto'
const EVENTO = 'operum:mapa-mental:historico'

/** Histórico aberto/fechado, lembrado no navegador (como o menu do Operum). Servidor: aberto. */
export function useHistoricoAberto(): [boolean, (aberto: boolean) => void] {
  const aberto = useSyncExternalStore(
    avisar => {
      window.addEventListener(EVENTO, avisar)
      window.addEventListener('storage', avisar)
      return () => { window.removeEventListener(EVENTO, avisar); window.removeEventListener('storage', avisar) }
    },
    () => window.localStorage.getItem(CHAVE) !== '0',
    () => true,
  )
  const definir = (valor: boolean) => {
    try { window.localStorage.setItem(CHAVE, valor ? '1' : '0') } catch { /* navegação privada */ }
    window.dispatchEvent(new Event(EVENTO))
  }
  return [aberto, definir]
}

/** Agrupa por data como o histórico do ChatGPT e do Gemini. */
export function agruparPorData(mapas: MapaMentalResumo[], agora = new Date()): { rotulo: string; mapas: MapaMentalResumo[] }[] {
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()
  const dia = 86_400_000
  const faixas = [
    { rotulo: 'Hoje', desde: inicioHoje },
    { rotulo: 'Ontem', desde: inicioHoje - dia },
    { rotulo: 'Últimos 7 dias', desde: inicioHoje - 7 * dia },
    { rotulo: 'Últimos 30 dias', desde: inicioHoje - 30 * dia },
    { rotulo: 'Mais antigos', desde: -Infinity },
  ]
  const grupos = faixas.map(f => ({ rotulo: f.rotulo, mapas: [] as MapaMentalResumo[] }))
  for (const m of mapas) {
    const t = new Date(m.createdAt).getTime()
    grupos[faixas.findIndex(f => t >= f.desde)].mapas.push(m)
  }
  return grupos.filter(g => g.mapas.length)
}

/**
 * Histórico lateral dos mapas do projeto, no estilo do ChatGPT e do Gemini: Novo mapa no topo,
 * mapas por data, lixeira ao passar o mouse, e recolher (o botão de abrir fica no topo do mapa).
 */
export default function HistoricoMapas({ mapas, atualId, bloqueado, podeCriar, onAbrir, onNovo, onExcluir, onFechar, importar }: {
  mapas: MapaMentalResumo[]
  atualId: string | null
  bloqueado: boolean
  podeCriar: boolean
  onAbrir: (id: string) => void
  onNovo: () => void
  onExcluir?: (id: string) => Promise<void>
  onFechar: () => void
  /** Botão de importar, para quem pode criar mapas. */
  importar?: ReactNode
}) {
  return (
    <nav className="mm-historico" aria-label="Mapas mentais do projeto" id="mm-historico">
      <div className="mm-historico__topo">
        <span className="mm-historico__titulo"><BrainCircuit size={17} aria-hidden="true" /> Mapas mentais</span>
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Recolher a lista de mapas" title="Recolher a lista de mapas" aria-expanded aria-controls="mm-historico" onClick={onFechar}>
          <PanelLeftClose size={16} aria-hidden="true" />
        </GlassButton>
      </div>
      {podeCriar && (
        <GlassButton variant="custom" className="mm-historico__novo" disabled={bloqueado} onClick={onNovo}>
          <SquarePen size={16} aria-hidden="true" /> Novo mapa
        </GlassButton>
      )}
      {importar}
      <div className="mm-historico__lista">
        {mapas.length === 0 && <p className="mm-historico__vazio">Os mapas que você gerar aparecem aqui.</p>}
        {agruparPorData(mapas).map(g => (
          <section key={g.rotulo} aria-label={g.rotulo}>
            <h3 className="mm-historico__grupo">{g.rotulo}</h3>
            <ul>
              {g.mapas.map(m => {
                const ativo = m.id === atualId
                return (
                  <li key={m.id} className="mm-historico__item" data-ativo={ativo || undefined}>
                    <GlassButton variant="custom" className="mm-historico__abrir" aria-current={ativo ? 'page' : undefined} disabled={bloqueado && !ativo}
                      onClick={() => onAbrir(m.id)} title={`${m.titulo}${m.criadoPor ? ` · ${m.criadoPor}` : ''}`}>
                      <span className="truncate">{m.titulo}</span>
                      {SITUACAO[m.situacao] && <span className="mm-historico__situacao">{SITUACAO[m.situacao]}</span>}
                      {m.provedor === 'mcp' && <span className="mm-historico__situacao">criado por MCP</span>}
                    </GlassButton>
                    {onExcluir && (
                      <span className="mm-historico__lixeira">
                        <AnimatedTrashButton effect="button" label={`Excluir o mapa "${m.titulo}"`} disabled={bloqueado} onDelete={() => onExcluir(m.id)} />
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}

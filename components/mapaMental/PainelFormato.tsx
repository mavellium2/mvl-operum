'use client'

import './mapa-mental.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bold, CaseUpper, Italic, PaintBucket, Strikethrough, Type, Underline } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import GlassPopover from '@/components/ui/GlassPopover'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import Select from '@/components/ui/Select'
import Switch from '@/components/ui/Switch'
import { CORES_TOPICO, ESTRUTURAS, FONTES, FORMATOS, FUNDOS, PALETAS, type EstiloMapa, type Estrutura, type Fonte, type Formato, type Fundo, type Paleta, type Tamanho } from '@/lib/mapaMental/estilo'
import { calcularLayout } from '@/lib/mapaMental/layout'
import type { Destaque } from '@/lib/mapaMental/edicao'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const folha = (id: string): NoMapa => ({ id, texto: '', refs: [], filhos: [] })
const AMOSTRA: NoMapa = { ...folha('r'), filhos: [{ ...folha('a'), filhos: [folha('a1'), folha('a2')] }, { ...folha('b'), filhos: [folha('b1')] }, folha('c')] }

/** Miniatura desenhada pelo próprio layout do mapa: mostra o resultado de verdade. */
function Miniatura({ estilo }: { estilo: EstiloMapa }) {
  const layout = useMemo(() => calcularLayout({ ...AMOSTRA, visual: { ...estilo, numeracao: false, fonte: 'padrao' } }, { medir: (_t, nivel) => ({ w: nivel === 0 ? 70 : nivel === 1 ? 54 : 40, h: nivel === 0 ? 30 : nivel === 1 ? 20 : 14 }) }), [estilo])
  const { minX, minY, maxX, maxY } = layout.limites
  return (
    <svg width="76" height="46" viewBox={`${minX - 4} ${minY - 4} ${maxX - minX + 8} ${maxY - minY + 8}`} aria-hidden="true">
      {layout.molduras.map(m => <rect key={m.id} x={m.x} y={m.y} width={m.w} height={m.h} rx="6" fill={m.cor} opacity=".12" />)}
      {layout.ligacoes.map(l => <path key={l.id} d={l.d} stroke={l.cor} strokeWidth={l.espessura * 1.8} fill="none" />)}
      {layout.nos.map(n => {
        const caixa = !['linha', 'sublinhado', 'texto'].includes(n.aparencia)
        const cor = n.nivel === 0 ? '#1f2433' : n.cor
        if (caixa) return <rect key={n.id} x={n.x} y={n.y} width={n.w} height={n.h} rx={n.aparencia.includes('pilula') ? n.h / 2 : 4} fill={n.aparencia === 'contorno' ? '#fff' : cor} fillOpacity={n.aparencia === 'suave' ? 0.3 : 1} stroke={n.aparencia === 'contorno' ? cor : 'none'} strokeWidth="4" />
        return (
          <g key={n.id}>
            <rect x={n.x + 4} y={n.y + n.h / 2 - 4} width={n.w - 8} height={n.nivel === 0 ? 10 : 6} rx="3" fill={n.nivel === 0 ? '#1f2433' : '#94a3b8'} />
            {n.aparencia !== 'texto' && <path d={`M${n.x},${n.y + n.h} h${n.w}`} stroke={n.cor} strokeWidth={n.aparencia === 'sublinhado' ? 6 : 3} />}
          </g>
        )
      })}
    </svg>
  )
}

const CORES_UNICAS: Paleta[] = ['preto', 'azul', 'laranja', 'verde', 'roxo']

/** Painel "Formato" ao lado do mapa: estrutura, estilo, cores, fonte, numeração e alinhamento. */
export default function PainelFormato({ estilo, desabilitado = false, onChange, onFechar }: {
  estilo: EstiloMapa
  desabilitado?: boolean
  onChange: (parte: Partial<EstiloMapa>) => void
  onFechar: () => void
}) {
  const fechar = useRef<HTMLButtonElement>(null)
  useEffect(() => { fechar.current?.focus() }, [])
  return (
    <aside className="mm-painel" aria-label="Formato do mapa" onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); onFechar() } }}>
      <header className="mm-painel__topo"><h2>Formato</h2><GlassCloseButton ref={fechar} label="Fechar o formato" onClick={onFechar} /></header>
      <div className="mm-painel__corpo">
        <div>
          <p className="mm-painel__rotulo">Estrutura</p>
          <Select compact searchable={false} ariaLabel="Estrutura do mapa" value={estilo.estrutura} disabled={desabilitado}
            onChange={v => { if (v) onChange({ estrutura: v as Estrutura }) }}
            options={(Object.keys(ESTRUTURAS) as Estrutura[]).map(v => ({ value: v, label: ESTRUTURAS[v] }))} />
          {estilo.estrutura === 'logico' && (
            <div className="mt-2">
              <GlassSegmentedControl variant="compact" className="!mb-0" label="Direção dos ramos" value={estilo.direcao} onChange={direcao => onChange({ direcao })}
                options={[{ value: 'direita', label: 'Para a direita' }, { value: 'esquerda', label: 'Para a esquerda' }]} />
            </div>
          )}
        </div>
        <div>
          <p className="mm-painel__rotulo">Estilo dos tópicos</p>
          <div className="mm-formatos" role="radiogroup" aria-label="Estilo dos tópicos">
            {(Object.keys(FORMATOS) as Formato[]).map(id => (
              <GlassButton key={id} variant="custom" role="radio" aria-checked={estilo.formato === id} className="mm-formato" disabled={desabilitado} onClick={() => onChange({ formato: id })}>
                <Miniatura estilo={{ ...estilo, formato: id }} />{FORMATOS[id].rotulo}
              </GlassButton>
            ))}
          </div>
        </div>
        <div>
          <p className="mm-painel__rotulo">Cores</p>
          <div className="mm-cores mm-cores--unicas" role="radiogroup" aria-label="Uma cor só">
            {CORES_UNICAS.map(id => <GlassButton key={id} variant="custom" role="radio" aria-checked={estilo.paleta === id} aria-label={PALETAS[id].rotulo} title={PALETAS[id].rotulo} className="mm-cor" style={{ background: PALETAS[id].cores[0] }} disabled={desabilitado} onClick={() => onChange({ paleta: id })} />)}
          </div>
          <div className="mm-paletas" role="radiogroup" aria-label="Paleta de cores">
            {(Object.keys(PALETAS) as Paleta[]).filter(id => !CORES_UNICAS.includes(id)).map(id => (
              <GlassButton key={id} variant="custom" role="radio" aria-checked={estilo.paleta === id} className="mm-paleta" disabled={desabilitado} onClick={() => onChange({ paleta: id })}>
                {PALETAS[id].rotulo}
                <span className="mm-amostras" aria-hidden="true">{PALETAS[id].cores.slice(0, 5).map(c => <i key={c} style={{ background: c }} />)}</span>
              </GlassButton>
            ))}
          </div>
        </div>
        <div>
          <p className="mm-painel__rotulo">Cor de fundo</p>
          <div className="mm-cores" role="radiogroup" aria-label="Cor de fundo">
            {(Object.keys(FUNDOS) as Fundo[]).map(id => <GlassButton key={id} variant="custom" role="radio" aria-checked={estilo.fundo === id} aria-label={`Fundo ${FUNDOS[id].rotulo.toLowerCase()}`} title={FUNDOS[id].rotulo} className="mm-cor" style={{ background: FUNDOS[id].cor }} disabled={desabilitado} onClick={() => onChange({ fundo: id })} />)}
          </div>
        </div>
        <div>
          <p className="mm-painel__rotulo">Fonte do mapa</p>
          <Select compact searchable={false} ariaLabel="Fonte do mapa" value={estilo.fonte} disabled={desabilitado}
            onChange={v => { if (v) onChange({ fonte: v as Fonte }) }}
            options={(Object.keys(FONTES) as Fonte[]).map(v => ({ value: v, label: FONTES[v].rotulo }))} />
        </div>
        <div className="grid gap-3">
          <Switch label="Adicionar numeração" checked={estilo.numeracao} disabled={desabilitado} onCheckedChange={numeracao => onChange({ numeracao })} />
          <Switch label="Justificar alinhamento dos tópicos" checked={estilo.alinhar} disabled={desabilitado} onCheckedChange={alinhar => onChange({ alinhar })} />
        </div>
      </div>
    </aside>
  )
}

const MARCAS_TEXTO = [
  { chave: 'negrito', rotulo: 'Negrito (Ctrl+B)', Icone: Bold },
  { chave: 'italico', rotulo: 'Itálico (Ctrl+I)', Icone: Italic },
  { chave: 'sublinhado', rotulo: 'Sublinhado (Ctrl+U)', Icone: Underline },
  { chave: 'riscado', rotulo: 'Riscado', Icone: Strikethrough },
  { chave: 'maiusculas', rotulo: 'Tudo em maiúsculas', Icone: CaseUpper },
] as const

/** Formatação do texto de um tópico, na barra de ações dele. */
export function TextoDoTopico({ no, desabilitado, onChange }: { no: NoMapa | null | undefined; desabilitado?: boolean; onChange: (parte: Destaque) => void }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  return (
    <>
      <GlassButton ref={gatilho} variant="icon" className="h-8 w-8" aria-label="Formatar texto" title="Formatar texto" aria-haspopup="dialog" aria-expanded={aberto} disabled={desabilitado} onClick={() => setAberto(v => !v)}>
        <Type size={15} aria-hidden="true" />
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Formatar texto">
        <div className="grid gap-3">
          <p className="text-sm font-semibold text-slate-800">Texto do tópico</p>
          <div className="mm-marcas">
            {MARCAS_TEXTO.map(m => (
              <GlassButton key={m.chave} variant="icon" className="h-9 w-9" aria-label={m.rotulo} title={m.rotulo} aria-pressed={!!no?.[m.chave]} onClick={() => onChange({ [m.chave]: !no?.[m.chave] })}>
                <m.Icone size={16} aria-hidden="true" />
              </GlassButton>
            ))}
          </div>
          <GlassSegmentedControl variant="compact" className="!mb-0" label="Tamanho do texto" value={no?.tamanho ?? 'n'} onChange={v => onChange({ tamanho: v === 'n' ? null : v as Tamanho })}
            options={[{ value: 'p', label: 'Pequeno' }, { value: 'n', label: 'Normal' }, { value: 'g', label: 'Grande' }, { value: 'gg', label: 'Enorme' }]} />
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

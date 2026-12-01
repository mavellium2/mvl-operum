'use client'

import { useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import { Textarea } from '@/components/ui/Field'
import { DETALHES, ESTRUTURAS, type Detalhe, type Estrutura } from '@/lib/mapaMental/prompt'
import type { FonteDisponivel } from '@/services/mapaMentalService'

export interface PedidoNovoMapa { fontes: string[]; detalhe: Detalhe; estrutura: Estrutura; instrucoes?: string }

const DESCRICAO_ESTRUTURA: Record<Estrutura, string> = {
  eap: 'Entregas e fases decompostas em pacotes de trabalho, prontas para servir de base à EAP.',
  visao: 'Objetivos, escopo, requisitos, cronograma, riscos e partes interessadas.',
  livre: 'A IA escolhe a organização que melhor resume as fontes.',
}

const mil = (n: number) => n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil caracteres` : `${n} caracteres`

export default function FormNovoMapa({ fontes, provedor, gerando, onGerar }: {
  fontes: FonteDisponivel[]
  /** Rótulo do provedor e modelo configurados ("Anthropic (Claude) · claude-sonnet-5-5"). */
  provedor: string
  gerando: boolean
  onGerar: (pedido: PedidoNovoMapa) => void
}) {
  const [selecionadas, setSelecionadas] = useState<Set<string>>(() => new Set(fontes.filter(f => f.padrao).map(f => f.id)))
  const [detalhe, setDetalhe] = useState<Detalhe>('medio')
  const [estrutura, setEstrutura] = useState<Estrutura>('eap')
  const [instrucoes, setInstrucoes] = useState('')

  const grupos = useMemo(() => {
    const mapa = new Map<string, FonteDisponivel[]>()
    for (const f of fontes) mapa.set(f.grupo, [...(mapa.get(f.grupo) ?? []), f])
    return [...mapa.entries()]
  }, [fontes])
  const total = fontes.filter(f => selecionadas.has(f.id)).reduce((s, f) => s + f.caracteres, 0)

  const alternar = (ids: string[], marcar: boolean) => setSelecionadas(atual => {
    const prox = new Set(atual)
    for (const id of ids) { if (marcar) prox.add(id); else prox.delete(id) }
    return prox
  })

  return (
    <form
      className="form-layout h-full"
      aria-busy={gerando}
      onSubmit={e => {
        e.preventDefault()
        if (gerando || !selecionadas.size) return
        onGerar({ fontes: fontes.filter(f => selecionadas.has(f.id)).map(f => f.id), detalhe, estrutura, instrucoes: instrucoes.trim() || undefined })
      }}
    >
      <FormBody className="space-y-5 overflow-y-auto p-5">
        <header>
          <h2 className="text-lg font-semibold text-[var(--ap-text,#1f2937)]">Novo mapa mental</h2>
          <p className="mt-1 text-sm text-[var(--ap-muted,#64748b)]">A IA lê as fontes escolhidas e monta o mapa. Use o resultado como base para montar a EAP.</p>
        </header>

        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ap-muted,#64748b)]">Fontes do projeto</legend>
          {fontes.length === 0 && <p className="text-sm text-[var(--ap-muted,#64748b)]">O projeto ainda não tem conteúdo para a IA ler. Preencha o cadastro do projeto ou aprove o Termo de Abertura.</p>}
          <div className="space-y-3">
            {grupos.map(([grupo, itens]) => {
              const marcados = itens.filter(f => selecionadas.has(f.id)).length
              return (
                <div key={grupo}>
                  <label className="flex items-center gap-2 text-sm font-semibold text-[var(--ap-text,#1f2937)]">
                    {/* checkbox nativo: controle de outra natureza (exceção prevista em AGENTS.md) */}
                    <input type="checkbox" checked={marcados === itens.length} ref={el => { if (el) el.indeterminate = marcados > 0 && marcados < itens.length }}
                      onChange={e => alternar(itens.map(f => f.id), e.target.checked)} disabled={gerando} />
                    {grupo} <span className="font-normal text-[var(--ap-muted,#64748b)]">({marcados}/{itens.length})</span>
                  </label>
                  <ul className="mt-1 space-y-1 pl-6">
                    {itens.map(f => (
                      <li key={f.id}>
                        <label className="flex items-baseline gap-2 text-sm text-[var(--ap-text,#1f2937)]">
                          <input type="checkbox" checked={selecionadas.has(f.id)} onChange={e => alternar([f.id], e.target.checked)} disabled={gerando} />
                          <span className="flex-1">{f.titulo}</span>
                          <span className="text-xs text-[var(--ap-muted,#64748b)]">{mil(f.caracteres)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        </fieldset>

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ap-muted,#64748b)]">Estrutura</p>
          <GlassSegmentedControl variant="compact" label="Estrutura do mapa" value={estrutura} onChange={setEstrutura}
            options={(Object.keys(ESTRUTURAS) as Estrutura[]).map(v => ({ value: v, label: ESTRUTURAS[v] }))} />
          <p className="text-xs text-[var(--ap-muted,#64748b)]">{DESCRICAO_ESTRUTURA[estrutura]}</p>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ap-muted,#64748b)]">Nível de detalhe</p>
          <GlassSegmentedControl variant="compact" label="Nível de detalhe" value={detalhe} onChange={setDetalhe}
            options={(Object.keys(DETALHES) as Detalhe[]).map(v => ({ value: v, label: DETALHES[v] }))} />
        </div>

        <div>
          <label htmlFor="mm-instrucoes" className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--ap-muted,#64748b)]">Instrução para a IA (opcional)</label>
          <Textarea id="mm-instrucoes" rows={3} maxLength={2000} value={instrucoes} onChange={e => setInstrucoes(e.target.value)} disabled={gerando}
            placeholder="Ex.: foque nas entregas do 2º semestre e separe o que é software do que é hardware." className="w-full" />
        </div>

        <p className="rounded-xl border border-[var(--ap-border,#e2e8f0)] p-3 text-xs text-[var(--ap-muted,#64748b)]">
          As fontes marcadas ({mil(total)}) serão enviadas ao provedor de IA configurado: <strong className="text-[var(--ap-text,#1f2937)]">{provedor}</strong>.
          Avaliações de R.H. e contatos de stakeholders nunca são enviados.
        </p>
      </FormBody>
      <FormActions>
        <GlassButton type="submit" variant="primary" disabled={gerando || !selecionadas.size}>
          <Sparkles size={16} aria-hidden="true" />
          {gerando ? 'Gerando…' : 'Gerar mapa'}
        </GlassButton>
      </FormActions>
    </form>
  )
}

'use client'

import './mapa-mental.css'
import { useMemo, useState } from 'react'
import { BrainCircuit, Compass, Network, ShieldCheck, Sparkles, Wand2 } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import OpcoesMultiplas from '@/components/ui/OpcoesMultiplas'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import { Textarea } from '@/components/ui/Field'
import { DETALHES, ESTRUTURAS, type Detalhe, type Estrutura } from '@/lib/mapaMental/prompt'
import type { FonteDisponivel } from '@/services/mapaMentalService'

export interface PedidoNovoMapa { fontes: string[]; detalhe: Detalhe; estrutura: Estrutura; instrucoes?: string }

const CARTAO_ESTRUTURA: Record<Estrutura, { Icone: typeof Network; descricao: string }> = {
  eap: { Icone: Network, descricao: 'Entregas e fases decompostas em pacotes de trabalho.' },
  visao: { Icone: Compass, descricao: 'Objetivos, escopo, cronograma, riscos e envolvidos.' },
  livre: { Icone: Wand2, descricao: 'A IA escolhe como organizar as fontes.' },
}

const tamanho = (n: number) => n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil caracteres` : `${n} caracteres`

export default function FormNovoMapa({ fontes, provedor, gerando, onGerar }: {
  fontes: FonteDisponivel[]
  /** Rótulo do provedor e modelo configurados ("Anthropic (Claude) · claude-sonnet-5-5"). */
  provedor: string
  gerando: boolean
  onGerar: (pedido: PedidoNovoMapa) => void
}) {
  const [selecionadas, setSelecionadas] = useState<string[]>(() => fontes.filter(f => f.padrao).map(f => f.id))
  const [detalhe, setDetalhe] = useState<Detalhe>('medio')
  const [estrutura, setEstrutura] = useState<Estrutura>('eap')
  const [instrucoes, setInstrucoes] = useState('')

  const grupos = useMemo(() => {
    const mapa = new Map<string, FonteDisponivel[]>()
    for (const f of fontes) mapa.set(f.grupo, [...(mapa.get(f.grupo) ?? []), f])
    return [...mapa.entries()]
  }, [fontes])
  const total = fontes.filter(f => selecionadas.includes(f.id)).reduce((s, f) => s + f.caracteres, 0)
  const todasMarcadas = selecionadas.length === fontes.length

  return (
    <form
      className="form-layout h-full"
      aria-busy={gerando}
      onSubmit={e => {
        e.preventDefault()
        if (gerando || !selecionadas.length) return
        onGerar({ fontes: fontes.filter(f => selecionadas.includes(f.id)).map(f => f.id), detalhe, estrutura, instrucoes: instrucoes.trim() || undefined })
      }}
    >
      <FormBody>
        <div className="mx-auto max-w-3xl space-y-7 px-6 py-8 sm:px-10">
          <header className="flex flex-col items-center text-center">
            <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--ap-accent,#7c5cc4)_14%,transparent)] text-[var(--ap-accent,#7c5cc4)]">
              <BrainCircuit size={24} aria-hidden="true" />
            </span>
            <h2 className="text-xl font-semibold text-[var(--ap-text,#1f2937)]">Monte um mapa mental com IA</h2>
            <p className="mt-1 max-w-lg text-sm text-[var(--ap-muted,#64748b)]">A IA lê os documentos do projeto e organiza tudo num mapa. Use o resultado como base para montar a EAP.</p>
          </header>

          <section aria-labelledby="mm-fontes" className="rounded-2xl border border-[var(--ap-border,#e2e8f0)] p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 id="mm-fontes" className="text-sm font-semibold text-[var(--ap-text,#1f2937)]">O que a IA deve ler</h3>
              {fontes.length > 1 && (
                <GlassButton variant="ghost" className="glass-button--small" disabled={gerando}
                  onClick={() => setSelecionadas(todasMarcadas ? [] : fontes.map(f => f.id))}>
                  {todasMarcadas ? 'Limpar' : 'Marcar todas'}
                </GlassButton>
              )}
            </div>
            {fontes.length === 0 ? (
              <p className="text-sm text-[var(--ap-muted,#64748b)]">O projeto ainda não tem conteúdo para a IA ler. Preencha o cadastro do projeto ou aprove o Termo de Abertura.</p>
            ) : grupos.map(([grupo, itens]) => (
              <OpcoesMultiplas
                key={grupo}
                legenda={grupo}
                opcoes={itens.map(f => ({ value: f.id, label: f.titulo }))}
                valores={selecionadas.filter(id => itens.some(f => f.id === id))}
                onChange={marcadas => setSelecionadas(atual => [...atual.filter(id => !itens.some(f => f.id === id)), ...marcadas])}
              />
            ))}
            <p className="text-xs text-[var(--ap-muted,#64748b)]">
              {selecionadas.length ? `${selecionadas.length} ${selecionadas.length === 1 ? 'fonte' : 'fontes'} · ${tamanho(total)}` : 'Marque ao menos uma fonte.'}
            </p>
          </section>

          <section aria-labelledby="mm-estrutura">
            <h3 id="mm-estrutura" className="mb-3 text-sm font-semibold text-[var(--ap-text,#1f2937)]">Como organizar</h3>
            <div role="radiogroup" aria-labelledby="mm-estrutura" className="grid gap-3 sm:grid-cols-3">
              {(Object.keys(ESTRUTURAS) as Estrutura[]).map(v => {
                const { Icone, descricao } = CARTAO_ESTRUTURA[v]
                const marcada = estrutura === v
                return (
                  <GlassButton key={v} variant="custom" role="radio" aria-checked={marcada} disabled={gerando}
                    onClick={() => setEstrutura(v)}
                    className={`mm-opcao flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left ${marcada ? 'mm-opcao--marcada' : ''}`}>
                    <Icone size={18} aria-hidden="true" className="mm-opcao__icone" />
                    <span className="text-sm font-semibold text-[var(--ap-text,#1f2937)]">{ESTRUTURAS[v]}</span>
                    <span className="text-xs leading-snug text-[var(--ap-muted,#64748b)]">{descricao}</span>
                  </GlassButton>
                )
              })}
            </div>
          </section>

          <section aria-labelledby="mm-detalhe" className="grid items-center gap-3 sm:grid-cols-[auto_1fr]">
            <h3 id="mm-detalhe" className="text-sm font-semibold text-[var(--ap-text,#1f2937)] sm:w-36">Nível de detalhe</h3>
            <GlassSegmentedControl variant="compact" className="!mb-0" label="Nível de detalhe" value={detalhe} onChange={setDetalhe}
              options={(Object.keys(DETALHES) as Detalhe[]).map(v => ({ value: v, label: DETALHES[v] }))} />
          </section>

          <section>
            <label htmlFor="mm-instrucoes" className="mb-2 block text-sm font-semibold text-[var(--ap-text,#1f2937)]">
              Instrução para a IA <span className="font-normal text-[var(--ap-muted,#64748b)]">(opcional)</span>
            </label>
            <Textarea id="mm-instrucoes" rows={3} maxLength={2000} value={instrucoes} onChange={e => setInstrucoes(e.target.value)} disabled={gerando}
              placeholder="Ex.: foque nas entregas do 2º semestre e separe software de hardware." className="w-full" />
          </section>
        </div>
      </FormBody>
      <FormActions className="px-6">
        <p className="mr-auto flex min-w-0 items-center gap-2 text-xs text-[var(--ap-muted,#64748b)]">
          <ShieldCheck size={15} aria-hidden="true" className="shrink-0" />
          <span>Enviado a <strong className="font-semibold text-[var(--ap-text,#1f2937)]">{provedor}</strong>. Avaliações de R.H. e contatos nunca são enviados.</span>
        </p>
        <GlassButton type="submit" variant="primary" disabled={gerando || !selecionadas.length}>
          <Sparkles size={16} aria-hidden="true" />
          {gerando ? 'Gerando…' : 'Gerar mapa'}
        </GlassButton>
      </FormActions>
    </form>
  )
}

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
  livre: { Icone: Wand2, descricao: 'Segue o seu pedido, como no Mapify.' },
  eap: { Icone: Network, descricao: 'Entregas e fases até as tarefas, para a equipe montar a EAP.' },
  visao: { Icone: Compass, descricao: 'Objetivos, escopo, cronograma, riscos e envolvidos.' },
}

const EXEMPLO_PEDIDO = `Personagem: você é um gerente de projetos experiente.
Ação: liste as tarefas necessárias para entregar o aplicativo da horta comunitária.
Contexto: inclua levantamento de requisitos, protótipo, desenvolvimento, testes e implantação.
Expectativa: dicas para não atrasar a entrega e riscos a acompanhar.`

const tamanho = (n: number) => n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil caracteres` : `${n} caracteres`

export default function FormNovoMapa({ fontes, provedor, gerando, onGerar }: {
  fontes: FonteDisponivel[]
  /** Rótulo do provedor e modelo configurados ("Anthropic (Claude) · claude-sonnet-5-5"). */
  provedor: string
  gerando: boolean
  onGerar: (pedido: PedidoNovoMapa) => void
}) {
  // Como no Mapify, o pedido é a entrada principal; documentos do projeto entram se o usuário marcar.
  const [selecionadas, setSelecionadas] = useState<string[]>([])
  const [detalhe, setDetalhe] = useState<Detalhe>('medio')
  const [estrutura, setEstrutura] = useState<Estrutura>('livre')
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
        if (gerando || (!selecionadas.length && !instrucoes.trim())) return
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
            <p className="mt-1 max-w-lg text-sm text-[var(--ap-muted,#64748b)]">Escreva o que você quer mapear. A IA organiza tudo num mapa que serve de norte para a equipe e de base para a EAP.</p>
          </header>

          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="mm-pedido" className="text-sm font-semibold text-[var(--ap-text,#1f2937)]">O que você quer mapear?</label>
              <GlassButton variant="ghost" className="glass-button--small font-normal" disabled={gerando} onClick={() => setInstrucoes(EXEMPLO_PEDIDO)}>Usar exemplo</GlassButton>
            </div>
            <Textarea id="mm-pedido" rows={6} maxLength={4000} value={instrucoes} onChange={e => setInstrucoes(e.target.value)} disabled={gerando}
              aria-describedby="mm-pedido-dica" placeholder={'Ex.: Você é um gerente de projetos experiente. Liste as tarefas para entregar o aplicativo da horta, incluindo requisitos, protótipo, testes e implantação, com dicas para não atrasar.'}
              className="w-full text-[15px] leading-relaxed" />
            <p id="mm-pedido-dica" className="mt-1.5 text-xs text-[var(--ap-muted,#64748b)]">
              Dica: diga quem a IA deve ser (personagem), o que fazer (ação), o contexto e o que você espera do resultado.
            </p>
          </section>

          <section aria-labelledby="mm-fontes" className="rounded-2xl border border-[var(--ap-border,#e2e8f0)] p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 id="mm-fontes" className="text-sm font-semibold text-[var(--ap-text,#1f2937)]">Documentos do projeto <span className="font-normal text-[var(--ap-muted,#64748b)]">(opcional, como contexto)</span></h3>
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
              {selecionadas.length ? `${selecionadas.length} ${selecionadas.length === 1 ? 'documento' : 'documentos'} · ${tamanho(total)}` : 'Nenhum documento marcado: a IA usa só o seu pedido.'}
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

        </div>
      </FormBody>
      <FormActions className="px-6">
        <p className="mr-auto flex min-w-0 items-center gap-2 text-xs text-[var(--ap-muted,#64748b)]">
          <ShieldCheck size={15} aria-hidden="true" className="shrink-0" />
          <span>Enviado a <strong className="font-semibold text-[var(--ap-text,#1f2937)]">{provedor}</strong>. Avaliações de R.H. e contatos nunca são enviados.</span>
        </p>
        <GlassButton type="submit" variant="primary" disabled={gerando || (!selecionadas.length && !instrucoes.trim())}>
          <Sparkles size={16} aria-hidden="true" />
          {gerando ? 'Gerando…' : 'Gerar mapa'}
        </GlassButton>
      </FormActions>
    </form>
  )
}

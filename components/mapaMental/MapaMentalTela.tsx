'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrainCircuit, Plus, Square } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassCard from '@/components/ui/GlassCard'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import EmptyState from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import MapaMentalCanvas from './MapaMentalCanvas'
import MapaMentalEditor from './MapaMentalEditor'
import FormNovoMapa, { type PedidoNovoMapa } from './FormNovoMapa'
import { markdownParaArvore } from '@/lib/mapaMental/markdown'
import { excluirMapaMentalAction, listarMapasMentaisAction, obterMapaMentalAction } from '@/app/actions/mapaMental'
import type { FonteDisponivel, FonteUsada, MapaMentalResumo } from '@/services/mapaMentalService'
import type { EventoGeracao } from '@/app/api/projetos/[projetoId]/mapas-mentais/route'

const SITUACAO: Record<MapaMentalResumo['situacao'], string> = { GERANDO: 'Gerando', PRONTO: 'Pronto', ERRO: 'Com erro', CANCELADO: 'Cancelado' }
const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

interface Aberto { id: string | null; markdown: string; fontes: FonteUsada[]; erro: string | null; situacao: MapaMentalResumo['situacao']; versao?: string }

export default function MapaMentalTela({ projetoId, fontes, mapasIniciais, podeGerar, provedor }: {
  projetoId: string
  fontes: FonteDisponivel[]
  mapasIniciais: MapaMentalResumo[]
  podeGerar: boolean
  /** Provedor configurado ("Anthropic (Claude) · modelo"); null = IA desligada. */
  provedor: string | null
}) {
  const { toast } = useToast()
  const [mapas, setMapas] = useState(mapasIniciais)
  const [modo, setModo] = useState<'novo' | 'mapa'>(mapasIniciais.length && mapasIniciais[0].situacao !== 'GERANDO' ? 'mapa' : 'novo')
  const [aberto, setAberto] = useState<Aberto | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [aviso, setAviso] = useState('')
  const cancelar = useRef<AbortController | null>(null)

  useEffect(() => () => cancelar.current?.abort(), [])

  const atualizarLista = useCallback(async () => {
    const r = await listarMapasMentaisAction(projetoId)
    if ('mapas' in r) setMapas(r.mapas)
  }, [projetoId])

  const abrir = useCallback(async (id: string) => {
    if (gerando) return
    setModo('mapa'); setCarregando(true); setAviso('')
    const r = await obterMapaMentalAction(projetoId, id)
    setCarregando(false)
    if ('error' in r) { toast(r.error ?? 'Erro ao abrir o mapa mental', 'error'); return }
    setAberto({ id: r.mapa.id, markdown: r.mapa.markdown, fontes: r.mapa.fontes, erro: r.mapa.erro, situacao: r.mapa.situacao, versao: r.mapa.versao })
  }, [gerando, projetoId, toast])

  // Abre o mapa mais recente ao entrar na tela.
  const abriuInicial = useRef(false)
  useEffect(() => {
    if (abriuInicial.current || modo !== 'mapa' || !mapasIniciais[0]) return
    abriuInicial.current = true
    void abrir(mapasIniciais[0].id)
  }, [abrir, mapasIniciais, modo])

  const gerar = async (pedido: PedidoNovoMapa) => {
    if (gerando) return
    const controle = new AbortController()
    cancelar.current = controle
    let idGerado: string | null = null
    setGerando(true); setAviso(''); setModo('mapa')
    setAberto({ id: null, markdown: '', fontes: [], erro: null, situacao: 'GERANDO' })
    try {
      const res = await fetch(`/api/projetos/${projetoId}/mapas-mentais`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pedido), signal: controle.signal,
      })
      if (!res.ok || !res.body) {
        const msg = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Não foi possível gerar o mapa mental.'
        setAberto(null); setModo('novo'); toast(msg, 'error')
        return
      }
      const leitor = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let fim: EventoGeracao | null = null
      while (true) {
        const { value, done } = await leitor.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const linhas = buffer.split('\n')
        buffer = linhas.pop() ?? ''
        let texto = ''
        for (const linha of linhas) {
          if (!linha.trim()) continue
          const e = JSON.parse(linha) as EventoGeracao
          if (e.t === 'texto') texto += e.v
          else if (e.t === 'inicio') {
            idGerado = e.mapaId
            setAberto(a => a && { ...a, id: e.mapaId, fontes: e.fontes as FonteUsada[] })
            if (e.truncado) setAviso('As fontes passaram do limite de tamanho; o fim do texto não foi enviado à IA.')
          } else fim = e
        }
        if (texto) setAberto(a => a && { ...a, markdown: a.markdown + texto })
      }
      if (fim?.t === 'erro') { setAberto(a => a && { ...a, situacao: 'ERRO', erro: fim.v }); toast(fim.v, 'error') }
      else if (fim?.t === 'fim') { setAberto(a => a && { ...a, situacao: 'PRONTO' }); toast('Mapa mental gerado.', 'success') }
    } catch (e) {
      if (controle.signal.aborted) { setAberto(a => a && { ...a, situacao: 'CANCELADO' }); toast('Geração cancelada. O que já chegou foi guardado.', 'warning') }
      else toast(e instanceof Error ? e.message : 'Falha ao gerar o mapa mental.', 'error')
    } finally {
      cancelar.current = null
      setGerando(false)
      void atualizarLista()
      // Depois de gravado, lê a versão para o editor poder salvar as edições.
      const mapaId = idGerado
      if (mapaId) {
        const r = await obterMapaMentalAction(projetoId, mapaId)
        if ('mapa' in r) setAberto(a => a && a.id === mapaId ? { ...a, markdown: r.mapa.markdown, situacao: r.mapa.situacao, erro: r.mapa.erro, versao: r.mapa.versao } : a)
      }
    }
  }

  const excluir = async (id: string) => {
    const r = await excluirMapaMentalAction(projetoId, id)
    if ('error' in r) { toast(r.error ?? 'Erro ao excluir', 'error'); return }
    setMapas(m => m.filter(x => x.id !== id))
    if (aberto?.id === id) { setAberto(null); setModo('novo') }
  }

  const raiz = useMemo(() => aberto ? markdownParaArvore(aberto.markdown, gerando ? 'Lendo as fontes…' : 'Mapa mental') : null, [aberto, gerando])
  const titulosFontes = useMemo(() => Object.fromEntries((aberto?.fontes ?? []).map(f => [f.ref, f.titulo])), [aberto?.fontes])

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[520px] gap-4 p-4">
      <GlassCard as="div" role="complementary" className="flex w-72 shrink-0 flex-col overflow-hidden" aria-label="Mapas mentais do projeto">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--ap-border,#e2e8f0)] p-4">
          <h1 className="flex items-center gap-2 text-base font-semibold text-[var(--ap-text,#1f2937)]"><BrainCircuit size={18} aria-hidden="true" /> Mapas mentais</h1>
          {podeGerar && provedor && (
            <GlassButton variant="primary" className="glass-button--small" onClick={() => { setModo('novo'); setAberto(null) }} disabled={gerando} aria-pressed={modo === 'novo'}>
              <Plus size={15} aria-hidden="true" /> Novo
            </GlassButton>
          )}
        </div>
        <ul className="flex-1 space-y-1 overflow-y-auto p-2">
          {mapas.length === 0 && <li className="p-3 text-sm text-[var(--ap-muted,#64748b)]">Nenhum mapa ainda.</li>}
          {mapas.map(m => {
            const ativo = modo === 'mapa' && aberto?.id === m.id
            return (
              <li key={m.id} className="flex items-center gap-1">
                <GlassButton variant="custom" onClick={() => void abrir(m.id)} disabled={gerando} aria-current={ativo || undefined}
                  className={`flex-1 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--ap-glow,#ede9fe)] ${ativo ? 'bg-[var(--ap-glow,#ede9fe)]' : ''}`}>
                  <span className="block truncate text-sm font-medium text-[var(--ap-text,#1f2937)]">{m.titulo}</span>
                  <span className="block text-xs text-[var(--ap-muted,#64748b)]">{fmt(m.createdAt)}{m.criadoPor ? ` · ${m.criadoPor}` : ''}{m.situacao !== 'PRONTO' ? ` · ${SITUACAO[m.situacao]}` : ''}</span>
                </GlassButton>
                {podeGerar && <AnimatedTrashButton effect="button" label={`Excluir o mapa "${m.titulo}"`} disabled={gerando} onDelete={() => excluir(m.id)} />}
              </li>
            )
          })}
        </ul>
      </GlassCard>

      <section className="flex min-w-0 flex-1 flex-col gap-3" aria-label="Mapa mental">
        {modo === 'novo' ? (
          !provedor ? (
            <GlassCard className="p-6">
              <EmptyState heading="A IA não está configurada" subtext="Peça ao administrador para definir IA_PROVEDOR, IA_MODELO e IA_API_KEY no servidor. Qualquer provedor compatível pode ser usado (Claude, OpenAI, Gemini, Groq, OpenRouter, Ollama…)." />
            </GlassCard>
          ) : !podeGerar ? (
            <GlassCard className="p-6"><EmptyState heading="Sem permissão para gerar mapas" subtext="Gerar mapas mentais exige a permissão de editar documentos do projeto." /></GlassCard>
          ) : (
            <GlassCard className="min-h-0 flex-1 overflow-hidden">
              <FormNovoMapa fontes={fontes} provedor={provedor} gerando={gerando} onGerar={p => void gerar(p)} />
            </GlassCard>
          )
        ) : (
          <>
            {(gerando || aviso || aberto?.erro || aberto?.situacao === 'CANCELADO') && (
              <div role="status" className="flex items-center gap-3 rounded-2xl border border-[var(--ap-border,#e2e8f0)] bg-[var(--ap-surface,#fff)] px-4 py-2 text-sm text-[var(--ap-text,#1f2937)]">
                <span className="flex-1">
                  {gerando ? `Gerando o mapa com ${provedor ?? 'a IA'}… os ramos aparecem conforme chegam.`
                    : aberto?.erro ? `A geração falhou: ${aberto.erro}`
                    : aberto?.situacao === 'CANCELADO' ? 'Geração cancelada: o mapa mostra só o que chegou.'
                    : aviso}
                  {gerando && aviso ? ` ${aviso}` : ''}
                </span>
                {gerando && (
                  <GlassButton variant="danger" className="glass-button--small" onClick={() => cancelar.current?.abort()}>
                    <Square size={13} aria-hidden="true" /> Cancelar
                  </GlassButton>
                )}
              </div>
            )}
            {carregando || !raiz ? (
              <GlassCard className="grid flex-1 place-items-center text-sm text-[var(--ap-muted,#64748b)]">{carregando ? 'Abrindo o mapa…' : 'Escolha um mapa na lista.'}</GlassCard>
            ) : (
              !gerando && podeGerar && aberto?.id && aberto.versao ? (
                <MapaMentalEditor
                  key={`${aberto.id}:${aberto.versao}`}
                  projetoId={projetoId}
                  mapaId={aberto.id}
                  markdownInicial={aberto.markdown}
                  versaoInicial={aberto.versao}
                  titulosFontes={titulosFontes}
                  provedor={provedor}
                  onTituloAlterado={titulo => setMapas(ms => ms.map(m => (m.id === aberto.id ? { ...m, titulo } : m)))}
                  onRecarregar={() => void abrir(aberto.id!)}
                />
              ) : (
                <MapaMentalCanvas key={aberto?.id ?? 'gerando'} raiz={raiz} titulosFontes={titulosFontes} gerando={gerando} className="flex-1" />
              )
            )}
          </>
        )}
      </section>
    </div>
  )
}

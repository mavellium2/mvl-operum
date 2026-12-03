'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { conversaDoMapaAction, limparConversaMapaAction } from '@/app/actions/mapaChat'
import type { EventoRamo } from '@/lib/mapaMental/respostaIa'
import type { MensagemDoMapa } from '@/lib/mapaMental/chat'
import { semQueda } from './semQueda'

/** Conversa da pessoa com o mapa. O histórico só é buscado quando o painel é usado. */
export function useChatMapa(projetoId: string, mapaId: string) {
  const { toast } = useToast()
  const [mensagens, setMensagens] = useState<MensagemDoMapa[]>([])
  const [carregando, setCarregando] = useState(false)
  const [respondendo, setRespondendo] = useState(false)
  const carga = useRef<Promise<void> | null>(null)
  const controle = useRef<AbortController | null>(null)
  const ocupado = useRef(false)
  useEffect(() => () => controle.current?.abort(), [])

  const abrir = useCallback(() => {
    if (carga.current) return carga.current
    setCarregando(true)
    carga.current = semQueda(conversaDoMapaAction(projetoId, mapaId)).then(r => {
      setCarregando(false)
      if ('mensagens' in r && r.mensagens) setMensagens(r.mensagens)
      else { carga.current = null; toast(('error' in r && r.error) || 'Erro ao abrir a conversa', 'error') }
    })
    return carga.current
  }, [mapaId, projetoId, toast])

  /** Devolve falso quando a pergunta não foi respondida (para o texto voltar ao campo). */
  const perguntar = useCallback(async (pergunta: string, markdown: string) => {
    if (ocupado.current) return false
    ocupado.current = true
    setRespondendo(true)
    const abortar = new AbortController()
    controle.current = abortar
    let antes: MensagemDoMapa[] = []
    try {
      await abrir()
      setMensagens(m => { antes = m; return [...m, { papel: 'user', texto: pergunta }, { papel: 'assistant', texto: '' }] })
      const res = await fetch(`/api/projetos/${projetoId}/mapas-mentais/${mapaId}/chat`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: abortar.signal, body: JSON.stringify({ pergunta, markdown }),
      })
      if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'A IA não respondeu.')
      const leitor = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = '', texto = ''
      let fim: EventoRamo | null = null
      while (true) {
        const { value, done } = await leitor.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const linhas = buffer.split('\n')
        buffer = linhas.pop() ?? ''
        for (const l of linhas) {
          if (!l.trim()) continue
          const e = JSON.parse(l) as EventoRamo
          if (e.t === 'texto') texto += e.v; else if (e.t === 'aviso') toast(e.v, 'warning'); else fim = e
        }
        const parcial = texto
        setMensagens(m => [...m.slice(0, -1), { papel: 'assistant', texto: parcial }])
      }
      if (fim?.t !== 'fim') throw new Error(fim?.t === 'erro' ? fim.v : 'A resposta da IA foi interrompida.')
      return true
    } catch (e) {
      setMensagens(m => (m.at(-1)?.papel === 'assistant' && m.length > antes.length ? antes : m))
      if (!abortar.signal.aborted) toast(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Falha ao falar com a IA.', 'error')
      return false
    } finally {
      ocupado.current = false
      controle.current = null
      setRespondendo(false)
    }
  }, [abrir, mapaId, projetoId, toast])

  const limpar = useCallback(async () => {
    const r = await semQueda(limparConversaMapaAction(projetoId, mapaId))
    if ('success' in r) setMensagens([])
    else toast(r.error ?? 'Erro ao limpar a conversa', 'error')
  }, [mapaId, projetoId, toast])

  return { mensagens, carregando, respondendo, abrir, perguntar, limpar, parar: () => controle.current?.abort() }
}

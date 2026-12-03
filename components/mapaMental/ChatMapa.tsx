'use client'

import './mapa-mental.css'
import { useEffect, useRef, useState } from 'react'
import { Check, Plus, Send, Square, Trash2 } from 'lucide-react'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { Textarea } from '@/components/ui/Field'
import GlassButton from '@/components/ui/GlassButton'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import MarkdownText from '@/components/ui/MarkdownText'
import { LIMITE_PERGUNTA, lugarDaSugestao, separarResposta, type Sugestao } from '@/lib/mapaMental/chat'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import type { useChatMapa } from './useChatMapa'

const EXEMPLOS = ['O que falta cobrir neste mapa?', 'Quais riscos ficaram sem ação?', 'De onde vieram os ramos principais?']

/** Perguntas sobre o mapa. Nada muda no mapa sem o clique em "Adicionar ao mapa". */
export default function ChatMapa({ chat, arvore, titulosFontes, bloqueado, onPerguntar, onAdicionar, onVerFontes, onFechar, rascunho, onRascunho }: {
  chat: ReturnType<typeof useChatMapa>
  arvore: NoMapa
  titulosFontes: Record<string, string>
  /** O mapa não pode receber sugestões agora (IA ou prévia em andamento). */
  bloqueado: boolean
  onPerguntar: (texto: string) => void
  onAdicionar: (sugestao: Sugestao) => void
  onVerFontes: (refs: string[]) => void
  onFechar: () => void
  rascunho: string
  onRascunho: (texto: string) => void
}) {
  const campo = useRef<HTMLTextAreaElement>(null)
  const fim = useRef<HTMLDivElement>(null)
  const [limpando, setLimpando] = useState(false)
  useEffect(() => { campo.current?.focus() }, [])
  const ultimo = chat.mensagens.at(-1)?.texto
  useEffect(() => { fim.current?.scrollIntoView?.({ block: 'end' }) }, [chat.mensagens.length, ultimo])
  const enviar = () => { if (rascunho.trim() && !chat.respondendo) onPerguntar(rascunho.trim()) }

  return (
    <aside className="mm-painel mm-chat" aria-label="Perguntar ao mapa" onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); onFechar() } }}>
      <header className="mm-painel__topo">
        <h2>Perguntar ao mapa</h2>
        <span className="flex items-center gap-1">
          {chat.mensagens.length > 0 && <GlassButton variant="icon" className="h-8 w-8" aria-label="Limpar a conversa" title="Limpar a conversa" disabled={chat.respondendo} onClick={() => setLimpando(true)}><Trash2 size={14} aria-hidden="true" /></GlassButton>}
          <GlassCloseButton label="Fechar a conversa" onClick={onFechar} />
        </span>
      </header>
      <div className="mm-painel__corpo" aria-busy={chat.respondendo || chat.carregando}>
        {chat.carregando && <p role="status" className="mm-topico__leitura">Carregando a conversa…</p>}
        {!chat.carregando && chat.mensagens.length === 0 && (
          <div className="mm-chat__vazio">
            <p className="mm-topico__leitura">As respostas usam o mapa e as fontes dele. Perguntar não altera o mapa.</p>
            {EXEMPLOS.map(e => <GlassButton key={e} variant="default" className="glass-button--small" disabled={chat.respondendo} onClick={() => onPerguntar(e)}>{e}</GlassButton>)}
          </div>
        )}
        {chat.mensagens.map((m, i) => {
          if (m.papel === 'user') return <p key={i} className="mm-chat__pergunta">{m.texto}</p>
          const { resposta, sugestoes } = separarResposta(m.texto)
          const refs = Object.keys(titulosFontes).filter(r => new RegExp(`\\[[^\\]]*\\b${r}\\b[^\\]]*\\]`).test(m.texto))
          return (
            <div key={i} className="mm-chat__resposta">
              {resposta ? <MarkdownText>{resposta}</MarkdownText> : !sugestoes.length && <p role="status" className="mm-topico__leitura">Pensando…</p>}
              {refs.length > 0 && (
                <div className="mm-chat__fontes">
                  {refs.map(r => <GlassButton key={r} variant="ghost" className="glass-button--small" title={titulosFontes[r]} onClick={() => onVerFontes([r])}>{r} · <span className="truncate">{titulosFontes[r]}</span></GlassButton>)}
                </div>
              )}
              {sugestoes.length > 0 && (
                <ul className="mm-chat__sugestoes" aria-label="Sugestões de tópicos">
                  {sugestoes.map((s, j) => {
                    const lugar = lugarDaSugestao(arvore, s)
                    return (
                      <li key={j}>
                        <span><strong>{s.texto}</strong><small>em {lugar.trilha.join(' › ') || 'tema central'}</small></span>
                        <GlassButton variant="default" className="glass-button--small" disabled={bloqueado || chat.respondendo || lugar.existe} onClick={() => onAdicionar(s)}>
                          {lugar.existe ? <><Check size={13} aria-hidden="true" /> No mapa</> : <><Plus size={13} aria-hidden="true" /> Adicionar ao mapa</>}
                        </GlassButton>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
        <div ref={fim} />
      </div>
      <div className="mm-topico__compositor">
        <Textarea ref={campo} aria-label="Pergunta sobre o mapa" rows={2} maxLength={LIMITE_PERGUNTA} placeholder="Pergunte sobre o mapa…" value={rascunho} onChange={e => onRascunho(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }} />
        {chat.respondendo
          ? <GlassButton variant="danger" className="h-9 w-9 !p-0" aria-label="Parar a resposta" onClick={chat.parar}><Square size={13} aria-hidden="true" /></GlassButton>
          : <GlassButton variant="primary" className="h-9 w-9 !p-0" aria-label="Enviar pergunta" disabled={!rascunho.trim()} onClick={enviar}><Send size={14} aria-hidden="true" /></GlassButton>}
      </div>
      <ConfirmDialog isOpen={limpando} onClose={() => setLimpando(false)} onConfirm={() => { setLimpando(false); void chat.limpar() }} confirmLabel="Limpar" title="Limpar a conversa?" message="Suas perguntas e respostas deste mapa serão apagadas. O mapa não muda." />
    </aside>
  )
}

'use client'

import './mapa-mental.css'
import { useEffect, useRef, useState } from 'react'
import { Send, Trash2 } from 'lucide-react'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { Textarea } from '@/components/ui/Field'
import GlassButton from '@/components/ui/GlassButton'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import { ListaMencoes, useMencoes } from '@/components/ui/Mencoes'
import Select from '@/components/ui/Select'
import UserAvatar from '@/components/user/UserAvatar'
import { LIMITE_COMENTARIO, LIMITE_NOTA, type Colaboracao, type ComentarioDoMapa } from '@/lib/mapaMental/colaboracao'
import type { NoMapa, Responsavel } from '@/lib/mapaMental/markdown'

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Painel do tópico: nota, responsável e comentários. Sem `edicao`, nota e responsável só são lidos. */
export default function PainelTopico({ no, colaboracao, edicao, podeComentar = true, onComentar, onExcluirComentario, onFechar }: {
  no: NoMapa
  /** Nulo enquanto carrega. */
  colaboracao: Colaboracao | null
  edicao?: { desabilitado?: boolean; onNota: (nota: string) => void; onResponsavel: (r: Responsavel | undefined) => void }
  /** Falso enquanto o tópico ainda não foi salvo no servidor. */
  podeComentar?: boolean
  onComentar: (texto: string, mencionados: string[]) => Promise<boolean>
  onExcluirComentario: (id: string) => Promise<boolean>
  onFechar: () => void
}) {
  const fechar = useRef<HTMLButtonElement>(null)
  useEffect(() => { fechar.current?.focus() }, [])
  const [excluindo, setExcluindo] = useState<ComentarioDoMapa | null>(null)
  const pessoas = colaboracao?.pessoas ?? []
  const comentarios = colaboracao?.comentarios.filter(c => c.topicoId === no.id) ?? []
  const atual = no.responsavel
  const opcoes = [
    { value: '', label: 'Sem responsável' },
    ...pessoas.map(p => ({ value: p.id, label: p.nome })),
    ...(atual && !pessoas.some(p => p.id === atual.id) ? [{ value: atual.id, label: atual.nome }] : []),
  ]

  return (
    <aside className="mm-painel mm-topico" aria-label="Nota, responsável e comentários" onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); onFechar() } }}>
      <header className="mm-painel__topo"><h2>Tópico</h2><GlassCloseButton ref={fechar} label="Fechar o tópico" onClick={onFechar} /></header>
      <div className="mm-painel__corpo">
        <p className="mm-topico__texto">{no.texto}</p>
        <div>
          <p className="mm-painel__rotulo">Nota</p>
          {edicao
            ? <Textarea aria-label="Nota do tópico" rows={4} maxLength={LIMITE_NOTA} placeholder="Contexto, dúvidas, o que falta decidir…" value={no.nota ?? ''} disabled={edicao.desabilitado} onChange={e => edicao.onNota(e.target.value)} />
            : <p className="mm-topico__leitura">{no.nota ?? 'Sem nota.'}</p>}
        </div>
        <div>
          <p className="mm-painel__rotulo">Responsável pela análise</p>
          {edicao
            ? <Select compact ariaLabel="Responsável pela análise" value={atual?.id ?? ''} disabled={edicao.desabilitado || !colaboracao} options={opcoes}
                onChange={v => { const p = pessoas.find(x => x.id === v); if (!v) edicao.onResponsavel(undefined); else if (p) edicao.onResponsavel({ id: p.id, nome: p.nome }) }} />
            : <p className="mm-topico__leitura">{atual?.nome ?? 'Sem responsável.'}</p>}
        </div>
        <section aria-label="Comentários">
          <p className="mm-painel__rotulo">Comentários{comentarios.length ? ` (${comentarios.length})` : ''}</p>
          {!colaboracao ? <p role="status" className="mm-topico__leitura">Carregando…</p>
            : !comentarios.length ? <p className="mm-topico__leitura">Nenhum comentário.</p>
              : (
                <ul className="mm-comentarios">
                  {comentarios.map(c => (
                    <li key={c.id}>
                      <UserAvatar name={c.autor} size="xs" />
                      <div>
                        <p className="mm-comentarios__quem"><strong>{c.autor}</strong> <time dateTime={c.criadoEm}>{quando(c.criadoEm)}</time></p>
                        <p className="mm-comentarios__texto">{c.texto}</p>
                      </div>
                      {c.podeExcluir && <GlassButton variant="icon" className="h-7 w-7" aria-label={`Excluir o comentário de ${c.autor}`} title="Excluir o comentário" onClick={() => setExcluindo(c)}><Trash2 size={13} aria-hidden="true" /></GlassButton>}
                    </li>
                  ))}
                </ul>
              )}
        </section>
      </div>
      {/* O rascunho do comentário é de um tópico só; o painel continua aberto ao trocar. */}
      <Compositor key={no.id} colaboracao={colaboracao} podeComentar={podeComentar} onComentar={onComentar} />
      <ConfirmDialog isOpen={!!excluindo} onClose={() => setExcluindo(null)} confirmLabel="Excluir" title="Excluir o comentário?" message={`"${excluindo?.texto.slice(0, 160) ?? ''}"`}
        onConfirm={() => { const c = excluindo; setExcluindo(null); if (c) void onExcluirComentario(c.id) }} />
    </aside>
  )
}

function Compositor({ colaboracao, podeComentar, onComentar }: {
  colaboracao: Colaboracao | null
  podeComentar: boolean
  onComentar: (texto: string, mencionados: string[]) => Promise<boolean>
}) {
  const [texto, setTexto] = useState('')
  const [mencionados, setMencionados] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)
  const campo = useRef<HTMLTextAreaElement>(null)
  const mencoes = useMencoes({
    texto, onTexto: setTexto, campo, pessoas: (colaboracao?.pessoas ?? []).filter(p => p.id !== colaboracao?.usuarioId).map(p => ({ id: p.id, name: p.nome })),
    onMencionar: id => setMencionados(ids => (ids.includes(id) ? ids : [...ids, id])),
  })
  const podeEnviar = !!colaboracao && podeComentar && !!texto.trim() && !enviando
  const enviar = async () => {
    if (!podeEnviar) return
    setEnviando(true)
    const ok = await onComentar(texto, mencionados)
    setEnviando(false)
    if (ok) { setTexto(''); setMencionados([]) }
  }
  return (
    <footer className="mm-topico__compositor">
      <ListaMencoes {...mencoes.lista} className="mm-mencoes" />
      <Textarea ref={campo} {...mencoes.campoProps} rows={2} maxLength={LIMITE_COMENTARIO} aria-label="Escreva um comentário"
        placeholder={podeComentar ? 'Comente. Use @ para chamar alguém.' : 'Aguarde o salvamento do tópico para comentar.'} value={texto} disabled={!podeComentar || enviando}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || mencoes.tecla(e)) return
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar() }
        }} />
      <GlassButton variant="icon" className="h-9 w-9" aria-label="Enviar comentário" title="Enviar comentário" disabled={!podeEnviar} onClick={() => void enviar()}><Send size={15} aria-hidden="true" /></GlassButton>
    </footer>
  )
}

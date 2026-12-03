'use client'

import './mapa-mental.css'
import { useRef, useState, type KeyboardEvent } from 'react'
import { ArrowUp, BrainCircuit, ClipboardPaste, Compass, FileText, Link2, Network, ShieldAlert, Sparkles, Upload } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import OpcoesMultiplas from '@/components/ui/OpcoesMultiplas'
import Select from '@/components/ui/Select'
import { FieldGroup, Input, Textarea } from '@/components/ui/Field'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import { DETALHES, ESTRUTURAS, IDIOMAS, type Detalhe, type Estrutura, type Idioma } from '@/lib/mapaMental/prompt'
import type { FonteDisponivel } from '@/services/mapaMentalService'
import type { OpcaoModeloIa } from '@/services/iaConfigService'

export interface PedidoNovoMapa { fontes: string[]; detalhe: Detalhe; estrutura: Estrutura; instrucoes?: string; conexaoId?: string; idioma?: Idioma; textos?: { titulo: string; texto: string }[]; links?: string[] }

const EXEMPLO_PEDIDO = `Personagem: você é um gerente de projetos experiente.
Ação: liste as tarefas necessárias para entregar o aplicativo da horta comunitária.
Contexto: inclua levantamento de requisitos, protótipo, desenvolvimento, testes e implantação.
Expectativa: dicas para não atrasar a entrega e riscos a acompanhar.`

/** Sugestões de partida, como na tela inicial do ChatGPT, Claude e Gemini. Só preenchem o pedido. */
const SUGESTOES: { Icone: typeof Network; titulo: string; descricao: string; pedido: string; estrutura: Estrutura; documentos: boolean }[] = [
  { Icone: Network, titulo: 'Tarefas para montar a EAP', descricao: 'Entregas, fases e tarefas a partir dos documentos', estrutura: 'eap', documentos: true,
    pedido: 'Liste as entregas, fases e tarefas necessárias para realizar este projeto, para a equipe analisar e montar a EAP.' },
  { Icone: Compass, titulo: 'Visão geral do projeto', descricao: 'Objetivos, escopo, cronograma e envolvidos', estrutura: 'visao', documentos: true,
    pedido: 'Resuma o projeto: objetivos, escopo, requisitos, cronograma, partes interessadas, premissas e restrições.' },
  { Icone: ShieldAlert, titulo: 'Riscos e como evitá-los', descricao: 'O que pode dar errado e o que fazer', estrutura: 'livre', documentos: true,
    pedido: 'Mapeie os riscos do projeto, agrupados por tema, com causas, sinais de alerta e ações para evitar ou reduzir cada um.' },
  { Icone: Sparkles, titulo: 'Exemplo no estilo Mapify', descricao: 'Personagem, ação, contexto e expectativa', estrutura: 'livre', documentos: false,
    pedido: EXEMPLO_PEDIDO },
]

export default function FormNovoMapa({ fontes, modelos = [], gerando, onGerar, onEnviarPdf, inicial }: {
  /** Pedido que não chegou a gerar: volta preenchido. */
  inicial?: PedidoNovoMapa | null
  fontes: FonteDisponivel[]
  /** Conexões de IA da instituição: o seletor aparece quando há mais de uma. */
  modelos?: OpcaoModeloIa[]
  gerando: boolean
  onGerar: (pedido: PedidoNovoMapa) => void
  /** Envia um PDF para Pesquisas e devolve o id da nova fonte; ausente = não pode enviar. */
  onEnviarPdf?: (arquivo: File) => Promise<string | null>
}) {
  const [selecionadas, setSelecionadas] = useState<string[]>(inicial?.fontes ?? [])
  const [detalhe, setDetalhe] = useState<Detalhe>(inicial?.detalhe ?? 'medio')
  const [estrutura, setEstrutura] = useState<Estrutura>(inicial?.estrutura ?? 'livre')
  const [pedido, setPedido] = useState(inicial?.instrucoes ?? '')
  const [idioma, setIdioma] = useState<Idioma>(inicial?.idioma ?? 'pt-BR')
  const [conexaoId, setConexaoId] = useState(() => inicial?.conexaoId ?? (modelos.find(m => m.padrao) ?? modelos[0])?.id ?? '')
  const [docsAberto, setDocsAberto] = useState(false)
  const botaoDocs = useRef<HTMLButtonElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const [textos, setTextos] = useState<{ titulo: string; texto: string }[]>(inicial?.textos ?? [])
  const [links, setLinks] = useState<string[]>(inicial?.links ?? [])
  const [ligando, setLigando] = useState(false)
  const [link, setLink] = useState('')
  const botaoLink = useRef<HTMLButtonElement>(null)
  /** Sem esquema, vale https; outros esquemas o servidor recusa. */
  const completo = /^[a-z][a-z0-9+.-]*:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`
  const linkValido = /^https:\/\/[^\s/]+\.[^\s]+$/i.test(completo)
  const adicionarLink = () => {
    if (!linkValido || links.length >= 5) return
    setLinks(l => (l.includes(completo) ? l : [...l, completo]))
    setLink('')
    setLigando(false)
  }
  const [colando, setColando] = useState(false)
  const [rascunho, setRascunho] = useState({ titulo: '', texto: '' })
  const botaoTexto = useRef<HTMLButtonElement>(null)
  const arquivo = useRef<HTMLInputElement>(null)
  const [enviandoPdf, setEnviandoPdf] = useState(false)
  const totalColado = textos.reduce((n, t) => n + t.texto.length, 0)
  const adicionarTexto = () => {
    if (!rascunho.texto.trim()) return
    setTextos(t => [...t, { titulo: rascunho.titulo.trim() || `Texto colado ${t.length + 1}`, texto: rascunho.texto.trim() }])
    setRascunho({ titulo: '', texto: '' })
    setColando(false)
  }

  const pode = !gerando && !enviandoPdf && (!!pedido.trim() || selecionadas.length > 0 || textos.length > 0 || links.length > 0)
  const enviar = () => {
    if (!pode) return
    onGerar({ fontes: selecionadas, detalhe, estrutura, instrucoes: pedido.trim() || undefined, ...(conexaoId ? { conexaoId } : {}), ...(idioma !== 'pt-BR' ? { idioma } : {}), ...(textos.length ? { textos } : {}), ...(links.length ? { links } : {}) })
  }
  const grupos = [...fontes.reduce((m, f) => m.set(f.grupo, [...(m.get(f.grupo) ?? []), f]), new Map<string, FonteDisponivel[]>())]

  const usarSugestao = (s: typeof SUGESTOES[number]) => {
    setPedido(s.pedido)
    setEstrutura(s.estrutura)
    setSelecionadas(s.documentos ? fontes.filter(f => f.padrao).map(f => f.id) : [])
    campo.current?.focus()
  }

  return (
    <form className="mm-novo" aria-busy={gerando} onSubmit={e => { e.preventDefault(); enviar() }}>
      <div className="mm-novo__centro">
        <span className="mm-novo__marca" aria-hidden="true"><BrainCircuit size={26} /></span>
        <h2 className="mm-novo__titulo">O que vamos mapear?</h2>
        <p className="mm-novo__subtitulo">A IA organiza as ideias num mapa mental: o norte da equipe e a base para a EAP.</p>
        <ul className="mm-novo__sugestoes" aria-label="Sugestões">
          {SUGESTOES.map(s => (
            <li key={s.titulo}>
              <GlassButton variant="custom" className="mm-sugestao" disabled={gerando} onClick={() => usarSugestao(s)}>
                <s.Icone size={18} aria-hidden="true" className="mm-sugestao__icone" />
                <span className="mm-sugestao__titulo">{s.titulo}</span>
                <span className="mm-sugestao__descricao">{s.descricao}</span>
              </GlassButton>
            </li>
          ))}
        </ul>
      </div>

      {textos.length > 0 && (
        <ul className="mm-colados" aria-label="Textos colados">
          {textos.map((t, i) => (
            <li key={`${i}-${t.titulo}`}>
              <FileText size={13} aria-hidden="true" /><span>{t.titulo}</span><em>{t.texto.length.toLocaleString('pt-BR')} caracteres</em>
              <GlassCloseButton label={`Remover "${t.titulo}"`} disabled={gerando} onClick={() => setTextos(atual => atual.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
      )}

      {links.length > 0 && (
        <ul className="mm-colados" aria-label="Links">
          {links.map(l => (
            <li key={l}>
              <Link2 size={13} aria-hidden="true" /><span>{l.replace(/^https:\/\//i, '')}</span>
              <GlassCloseButton label={`Remover o link ${l}`} disabled={gerando} onClick={() => setLinks(atual => atual.filter(x => x !== l))} />
            </li>
          ))}
        </ul>
      )}

      {/* Campo composto: a moldura, o foco e o hover vêm do FieldGroup (Field.css). */}
      <FieldGroup className="mm-composer" aria-disabled={gerando || undefined}>
        <label htmlFor="mm-pedido" className="sr-only">O que você quer mapear?</label>
        <Textarea
          ref={campo}
          data-field-embedded
          id="mm-pedido"
          rows={3}
          maxLength={4000}
          value={pedido}
          disabled={gerando}
          onChange={e => setPedido(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar() }
          }}
          placeholder="Descreva o que você quer mapear: quem a IA deve ser, o que fazer, o contexto e o que espera do resultado…"
          className="mm-composer__campo"
        />
        <div className="mm-composer__barra">
          <GlassButton ref={botaoDocs} variant="custom" className="mm-pilula" disabled={gerando || (!fontes.length && !onEnviarPdf)}
            aria-haspopup="dialog" aria-expanded={docsAberto} onClick={() => setDocsAberto(v => !v)}
            title={fontes.length ? 'Usar documentos do projeto como contexto' : 'O projeto ainda não tem documentos para a IA ler'}>
            <FileText size={14} aria-hidden="true" />
            Documentos
            {selecionadas.length > 0 && <span className="mm-pilula__contador">{selecionadas.length}</span>}
          </GlassButton>
          <GlassButton ref={botaoTexto} variant="custom" className="mm-pilula" disabled={gerando || textos.length >= 5} aria-haspopup="dialog" aria-expanded={colando} onClick={() => setColando(v => !v)} title="Usar um texto colado como fonte">
            <ClipboardPaste size={14} aria-hidden="true" /> Colar texto
            {textos.length > 0 && <span className="mm-pilula__contador">{textos.length}</span>}
          </GlassButton>
          <GlassButton ref={botaoLink} variant="custom" className="mm-pilula" disabled={gerando || links.length >= 5} aria-haspopup="dialog" aria-expanded={ligando} onClick={() => setLigando(v => !v)} title="Usar uma página da web como fonte">
            <Link2 size={14} aria-hidden="true" /> Link
            {links.length > 0 && <span className="mm-pilula__contador">{links.length}</span>}
          </GlassButton>
          <div className="mm-pilula-select" title="Como organizar o mapa">
            <Select compact searchable={false} ariaLabel="Organização do mapa" value={estrutura} disabled={gerando}
              onChange={v => { if (v) setEstrutura(v as Estrutura) }}
              options={(Object.keys(ESTRUTURAS) as Estrutura[]).map(v => ({ value: v, label: ESTRUTURAS[v] }))} />
          </div>
          <div className="mm-pilula-select" title="Nível de detalhe">
            <Select compact searchable={false} ariaLabel="Nível de detalhe" value={detalhe} disabled={gerando}
              onChange={v => { if (v) setDetalhe(v as Detalhe) }}
              options={(Object.keys(DETALHES) as Detalhe[]).map(v => ({ value: v, label: DETALHES[v] }))} />
          </div>
          <div className="mm-pilula-select" title="Idioma do mapa">
            <Select compact searchable={false} ariaLabel="Idioma do mapa" value={idioma} disabled={gerando}
              onChange={v => { if (v) setIdioma(v as Idioma) }}
              options={(Object.keys(IDIOMAS) as Idioma[]).map(v => ({ value: v, label: IDIOMAS[v] }))} />
          </div>
          <span className="flex-1" />
          {modelos.length > 1 && (
            <div className="mm-pilula-select mm-pilula-select--modelo" title="Modelo de IA">
              <Select compact searchable={false} ariaLabel="Modelo de IA" value={conexaoId} disabled={gerando}
                onChange={v => setConexaoId(v)}
                options={modelos.map(m => ({ value: m.id, label: m.nome, description: `${m.rotulo} · ${m.modelo}${m.padrao ? ' · padrão' : ''}`, icone: <Sparkles size={13} aria-hidden="true" /> }))} />
            </div>
          )}
          <GlassButton type="submit" variant="custom" className="mm-enviar" disabled={!pode} aria-label="Gerar mapa" title="Gerar mapa (Enter)">
            {gerando ? <span className="mm-enviar__girando" aria-hidden="true" /> : <ArrowUp size={18} strokeWidth={2.5} aria-hidden="true" />}
          </GlassButton>
        </div>
      </FieldGroup>

      <GlassPopover open={docsAberto} onClose={() => setDocsAberto(false)} anchor={botaoDocs} label="Documentos do projeto">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold text-slate-800">Documentos do projeto</p>
          <GlassButton variant="ghost" className="glass-button--small" onClick={() => setSelecionadas(selecionadas.length === fontes.length ? [] : fontes.map(f => f.id))}>
            {selecionadas.length === fontes.length ? 'Limpar' : 'Marcar todos'}
          </GlassButton>
        </div>
        <p className="mb-3 text-xs text-slate-500">A IA usa os documentos marcados como contexto, além do seu pedido. Só versões aprovadas entram.</p>
        {grupos.map(([grupo, itens]) => (
          <OpcoesMultiplas key={grupo} legenda={grupo}
            opcoes={itens.map(f => ({ value: f.id, label: f.titulo }))}
            valores={selecionadas.filter(id => itens.some(f => f.id === id))}
            onChange={marcadas => setSelecionadas(atual => [...atual.filter(id => !itens.some(f => f.id === id)), ...marcadas])} />
        ))}
        {onEnviarPdf && (
          <div className="mt-3 grid gap-1 border-t border-slate-200 pt-3">
            <GlassButton variant="ghost" className="glass-button--small justify-self-start" disabled={enviandoPdf} onClick={() => arquivo.current?.click()}>
              <Upload size={14} aria-hidden="true" /> {enviandoPdf ? 'Enviando o PDF…' : 'Enviar PDF'}
            </GlassButton>
            <p className="text-xs text-slate-500">O arquivo fica em Pesquisas. Até 20 MB, com texto (não digitalizado). O conteúdo vai para o provedor de IA.</p>
          </div>
        )}
      </GlassPopover>

      {/* Campo de arquivo nativo (escondido), fora do popover para o envio continuar se ele fechar. */}
      {onEnviarPdf && <input ref={arquivo} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label="Arquivo PDF"
        onChange={async e => {
          const escolhido = e.target.files?.[0]
          e.target.value = ''
          if (!escolhido || enviandoPdf) return
          setEnviandoPdf(true)
          const id = await onEnviarPdf(escolhido)
          setEnviandoPdf(false)
          if (id) setSelecionadas(s => (s.includes(id) ? s : [...s, id]))
        }} />}

      <GlassPopover open={ligando} onClose={() => setLigando(false)} anchor={botaoLink} label="Adicionar link" layout="form">
        {/* Sem <form>: este popover pertence ao formulário do novo mapa. */}
        <div className="form-layout">
          <FormBody>
            <div className="grid gap-2">
              <p className="text-xs text-slate-500">O Operum lê o texto de uma página pública ao gerar. Páginas com login ou que só carregam com JavaScript não funcionam.</p>
              <Input aria-label="Endereço da página" placeholder="https://…" inputMode="url" maxLength={2000} value={link} onChange={e => setLink(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarLink() } }} />
            </div>
          </FormBody>
          <FormActions>
            <GlassButton variant="primary" disabled={!linkValido} onClick={adicionarLink}>Adicionar link</GlassButton>
          </FormActions>
        </div>
      </GlassPopover>

      <GlassPopover open={colando} onClose={() => setColando(false)} anchor={botaoTexto} label="Colar texto" layout="form">
        {/* Sem <form>: este popover pertence ao formulário do novo mapa. */}
        <div className="form-layout">
          <FormBody>
            <div className="grid gap-2">
              <p className="text-xs text-slate-500">O texto vale só para este mapa; não vira documento do projeto.</p>
              <Input aria-label="Nome do texto" placeholder="Nome (ex.: Entrevista com o cliente)" maxLength={120} value={rascunho.titulo} onChange={e => setRascunho(r => ({ ...r, titulo: e.target.value }))} />
              <Textarea aria-label="Texto" placeholder="Cole o texto aqui…" rows={8} maxLength={Math.max(0, 100_000 - totalColado)} value={rascunho.texto} onChange={e => setRascunho(r => ({ ...r, texto: e.target.value }))} />
            </div>
          </FormBody>
          <FormActions>
            <GlassButton variant="primary" disabled={!rascunho.texto.trim()} onClick={adicionarTexto}>Adicionar texto</GlassButton>
          </FormActions>
        </div>
      </GlassPopover>
    </form>
  )
}

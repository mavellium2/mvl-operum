'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowUp, Ban, Bold, History, Network, CircleCheck, CornerDownRight, EyeOff, Languages, ListPlus, ListTree, MessageSquareText, Pencil, Plus, Redo2, RefreshCw, Shrink, Sparkles, Square, Trash2, Undo2, Palette } from 'lucide-react'
import Select from '@/components/ui/Select'
import { Input } from '@/components/ui/Field'
import GlassButton from '@/components/ui/GlassButton'
import { useToast } from '@/components/ui/Toast'
import MapaMentalCanvas from './MapaMentalCanvas'
import MenuExportar from './MenuExportar'
import LevarParaEap from './LevarParaEap'
import HistoricoVersoes from './HistoricoVersoes'
import PainelFormato, { CorDoTopico, TextoDoTopico } from './PainelFormato'
import { estiloDoMapa } from '@/lib/mapaMental/estilo'
import { markdownParaArvore, type NoMapa, type SituacaoTopico } from '@/lib/mapaMental/markdown'
import {
  adicionarFilho, adicionarIrmao, anexarFilhos, arvoreParaMarkdown, buscar, definirDestaque, definirSituacao, definirVisual, editarTexto, idPosicional,
  mover, moverEntreIrmaos, novoId, pai, remover, resumoTriagem, semDescartados, substituir,
} from '@/lib/mapaMental/edicao'
import { ACOES_RAMO, IDIOMAS, type AcaoRamo, type Idioma } from '@/lib/mapaMental/prompt'
import { preservarIds } from '@/lib/mapaMental/arvore'
import { salvarMapaMentalAction } from '@/app/actions/mapaMental'
import type { NoPosicionado } from '@/lib/mapaMental/layout'
import type { EventoRamo } from '@/app/api/projetos/[projetoId]/mapas-mentais/[mapaId]/ramo/route'

const LIMITE_HISTORICO = 100
/** Barra do topo e assistente embaixo: o mapa se ajusta ao espaço entre elas. */
const MARGENS_EDITOR = { topo: 64, base: 140 }
const MARGENS_COM_PAINEL = { ...MARGENS_EDITOR, direita: 320 }
const ESPERA_SALVAR_MS = 1200

type Salvamento = 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito'
const TEXTO_SALVAMENTO: Record<Salvamento, string> = {
  salvo: 'Salvo', pendente: 'Alterações não salvas', salvando: 'Salvando…', erro: 'Erro ao salvar', conflito: 'Salvo por outra pessoa',
}
const ICONE_ACAO: Record<AcaoRamo, typeof Sparkles> = { expandir: Sparkles, resumir: Shrink, regenerar: RefreshCw, detalhar: ListTree, traduzir: Languages, pedido: MessageSquareText }
/** Ações da barra de cada tópico; as demais ficam na barra do mapa inteiro. */
const ACOES_TOPICO: AcaoRamo[] = ['expandir', 'resumir', 'regenerar']
/** Rótulos da barra inferior, como no Mapify. */
const ROTULO_MAPA: Partial<Record<AcaoRamo, string>> = { resumir: 'Mais conciso', detalhar: 'Adicionar detalhes', regenerar: 'Regenerar' }

/** Ids determinísticos para os nós que a IA escreve: estáveis entre pedaços do streaming. */
function prefixar(no: NoMapa, prefixo: string): NoMapa {
  return { ...no, id: `${prefixo}${no.id}`, filhos: no.filhos.map(f => prefixar(f, prefixo)) }
}

function ids(no: NoMapa, saida = new Set<string>()): Set<string> {
  saida.add(no.id)
  for (const f of no.filhos) ids(f, saida)
  return saida
}

export default function MapaMentalEditor({ projetoId, mapaId, arvoreInicial, versaoInicial, titulosFontes, provedor, onTituloAlterado, onRecarregar, cabecalho, extras, aviso, podeLevarEap = false }: {
  projetoId: string
  mapaId: string
  /** Árvore com ids estáveis, como veio do servidor. */
  arvoreInicial: NoMapa
  versaoInicial: string
  titulosFontes: Record<string, string>
  /** Provedor configurado; null = ações de IA indisponíveis. */
  provedor: string | null
  onTituloAlterado?: (titulo: string) => void
  /** Recarrega o mapa do servidor (depois de um conflito de edição). */
  onRecarregar?: () => void
  /** Início da barra do topo (seletor de mapas). */
  cabecalho?: ReactNode
  /** Fim da barra do topo (tela cheia). */
  extras?: ReactNode
  aviso?: string
  /** Pode editar a EAP: mostra "Levar para a EAP". */
  podeLevarEap?: boolean
}) {
  const { toast } = useToast()
  const [estado, setEstado] = useState<{ arvore: NoMapa; passado: NoMapa[]; futuro: NoMapa[] }>(() => ({ arvore: arvoreInicial, passado: [], futuro: [] }))
  const arvore = estado.arvore
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [ia, setIa] = useState<{ noId: string; acao: AcaoRamo; destacados: Set<string>; mapaInteiro: boolean } | null>(null)
  const [pedidoMudanca, setPedidoMudanca] = useState('')
  const [levando, setLevando] = useState(false)
  const [formato, setFormato] = useState(false)
  const botaoFormato = useRef<HTMLButtonElement>(null)
  /** Versão do mapa quando o histórico foi aberto (restaurar não sobrescreve o que não foi visto). */
  const [historico, setHistorico] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(() => JSON.stringify(estado.arvore))
  const [enviando, setEnviando] = useState(false)
  const [falha, setFalha] = useState<'erro' | 'conflito' | null>(null)
  const versao = useRef(versaoInicial)
  const cancelarIa = useRef<AbortController | null>(null)
  // Callback do pai em ref: não reinicia o salvamento automático a cada render da tela.
  const avisarTitulo = useRef(onTituloAlterado)
  useEffect(() => { avisarTitulo.current = onTituloAlterado }, [onTituloAlterado])

  const serializada = useMemo(() => JSON.stringify(arvore), [arvore])
  const [ocultarDescartados, setOcultarDescartados] = useState(false)
  const triagem = useMemo(() => resumoTriagem(arvore), [arvore])
  const visivel = useMemo(() => (ocultarDescartados ? semDescartados(arvore) : arvore), [arvore, ocultarDescartados])

  /** Mesma marca de novo limpa a decisão (volta a "a analisar"). */
  const triar = (id: string, situacao: SituacaoTopico) =>
    aplicar(a => definirSituacao(a, id, buscar(a, id)?.situacao === situacao ? undefined : situacao))
  const pendente = serializada !== salvo
  const salvamento: Salvamento = enviando ? 'salvando' : falha ?? (pendente ? 'pendente' : 'salvo')

  /** Aplica uma alteração sobre a árvore atual, com desfazer. */
  const aplicar = useCallback((transformar: (atual: NoMapa) => NoMapa) => {
    setEstado(e => {
      const nova = transformar(e.arvore)
      return nova === e.arvore ? e : { arvore: nova, passado: [...e.passado, e.arvore].slice(-LIMITE_HISTORICO), futuro: [] }
    })
  }, [])

  const desfazer = useCallback(() => {
    if (ia) return
    setEstado(e => e.passado.length ? { arvore: e.passado[e.passado.length - 1], passado: e.passado.slice(0, -1), futuro: [e.arvore, ...e.futuro] } : e)
  }, [ia])

  const refazer = useCallback(() => {
    if (ia) return
    setEstado(e => e.futuro.length ? { arvore: e.futuro[0], passado: [...e.passado, e.arvore].slice(-LIMITE_HISTORICO), futuro: e.futuro.slice(1) } : e)
  }, [ia])

  // Salvamento automático depois de uma pausa; edições feitas durante o envio ficam para o próximo.
  const salvar = useCallback(async (conteudo: string) => {
    setEnviando(true)
    const r = await salvarMapaMentalAction(projetoId, mapaId, JSON.parse(conteudo), versao.current)
    setEnviando(false)
    if ('error' in r) {
      setFalha(r.conflito ? 'conflito' : 'erro')
      if (r.conflito) toast(r.error ?? 'O mapa foi alterado por outra pessoa.', 'warning')
      return
    }
    versao.current = r.versao
    setFalha(null)
    setSalvo(conteudo)
    avisarTitulo.current?.(r.titulo)
  }, [mapaId, projetoId, toast])

  useEffect(() => {
    if (ia || !pendente || enviando || falha) return
    const t = setTimeout(() => void salvar(serializada), ESPERA_SALVAR_MS)
    return () => clearTimeout(t)
  }, [enviando, falha, ia, serializada, pendente, salvar])

  useEffect(() => {
    if (!pendente) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [pendente])

  useEffect(() => () => cancelarIa.current?.abort(), [])

  const criar = (tipo: 'filho' | 'irmao', id: string) => {
    const r = tipo === 'filho' ? adicionarFilho(arvore, id) : adicionarIrmao(arvore, id)
    if (!r.id) return
    aplicar(() => r.raiz)
    setSelecionado(r.id)
    setEditando(r.id)
  }

  const excluir = (id: string) => {
    if (id === arvore.id) return
    const p = pai(arvore, id)
    aplicar(a => remover(a, id))
    setSelecionado(p?.id ?? null)
  }

  const acaoRamo = async (noId: string, acao: AcaoRamo, extra: { idioma?: Idioma; pedido?: string } = {}) => {
    if (ia || !provedor) return
    const base = arvore
    const alvo = idPosicional(base, noId)
    const original = buscar(base, noId)
    if (!alvo || !original) return
    // Na raiz, as ações (menos expandir) refazem o mapa inteiro, como a barra do Mapify.
    const mapaInteiro = noId === base.id && acao !== 'expandir'
    // Prefixo único para sempre (os ids são gravados): uma sessão nova não pode repetir os da anterior.
    const prefixo = `${novoId('ia')}-`
    const controle = new AbortController()
    cancelarIa.current = controle
    setEditando(null)
    setIa({ noId, acao, destacados: new Set(), mapaInteiro })
    let texto = ''
    const montar = (final: boolean): NoMapa => {
      if (mapaInteiro) {
        const novo = markdownParaArvore(texto, '')
        if (!novo.filhos.length) return base
        const reescrito = { ...prefixar(novo, prefixo), texto: novo.texto || base.texto }
        // No fim, os tópicos que continuaram recuperam o id (e o vínculo com a EAP).
        return final ? preservarIds(base, reescrito) : { ...reescrito, id: base.id }
      }
      const lista = markdownParaArvore(texto, '')
      if (acao === 'expandir') {
        const novos = lista.filhos.map(f => prefixar(f, prefixo))
        return anexarFilhos(base, noId, novos)
      }
      const primeiro = lista.filhos[0]
      if (!primeiro) return base
      // O ramo mantém o id (seleção e recolhidos continuam valendo); extras viram filhos.
      const extras = lista.filhos.slice(1).map(f => prefixar(f, prefixo))
      const novo = prefixar(primeiro, prefixo)
      const ramo = { ...novo, id: noId, texto: novo.texto || original.texto, filhos: final ? [...novo.filhos, ...extras] : novo.filhos }
      return substituir(base, noId, final ? preservarIds(original, ramo) : ramo)
    }
    try {
      const res = await fetch(`/api/projetos/${projetoId}/mapas-mentais/${mapaId}/ramo`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: controle.signal,
        body: JSON.stringify({ markdown: arvoreParaMarkdown(base), alvo, acao, ...extra }),
      })
      if (!res.ok || !res.body) {
        toast(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'A IA não respondeu.', 'error')
        return
      }
      const leitor = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let fim: EventoRamo | null = null
      while (true) {
        const { value, done } = await leitor.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const linhas = buffer.split('\n')
        buffer = linhas.pop() ?? ''
        let mudou = false
        for (const l of linhas) {
          if (!l.trim()) continue
          const e = JSON.parse(l) as EventoRamo
          if (e.t === 'texto') { texto += e.v; mudou = true } else if (e.t === 'aviso') toast(e.v, 'warning'); else fim = e
        }
        if (mudou) {
          const previa = montar(false)
          const antes = ids(base)
          setEstado(e => ({ ...e, arvore: previa }))
          if (!mapaInteiro) setIa(atual => atual && { ...atual, destacados: new Set([...ids(previa)].filter(id => !antes.has(id) || (acao !== 'expandir' && id === noId))) })
        }
      }
      if (fim?.t === 'fim') {
        const final = montar(true)
        if (final === base) { setEstado(e => ({ ...e, arvore: base })); toast('A IA não devolveu tópicos para este ramo.', 'warning') }
        else {
          setEstado(e => ({ arvore: final, passado: [...e.passado, base].slice(-LIMITE_HISTORICO), futuro: [] }))
          if (acao === 'pedido') setPedidoMudanca('')
          toast(`${(mapaInteiro && ROTULO_MAPA[acao]) || ACOES_RAMO[acao]}: pronto. Use Desfazer (Ctrl+Z) para voltar.`, 'success')
        }
      } else {
        setEstado(e => ({ ...e, arvore: base }))
        toast(fim?.t === 'erro' ? fim.v : 'A resposta da IA foi interrompida.', 'error')
      }
    } catch {
      setEstado(e => ({ ...e, arvore: base }))
      if (controle.signal.aborted) toast('Ação da IA cancelada.', 'warning')
      else toast('Falha ao falar com a IA.', 'error')
    } finally {
      cancelarIa.current = null
      setIa(null)
    }
  }

  const onTecla = (e: KeyboardEvent, no: NoPosicionado | null): boolean => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'z') { if (e.shiftKey) refazer(); else desfazer(); return true }
    if (mod && e.key.toLowerCase() === 'y') { refazer(); return true }
    if (ia) return e.key === 'Escape' ? (cancelarIa.current?.abort(), true) : false
    if (!no) return false
    const marca = mod ? ({ b: 'negrito', i: 'italico', u: 'sublinhado' } as const)[e.key.toLowerCase() as 'b' | 'i' | 'u'] : undefined
    if (marca) { aplicar(a => definirDestaque(a, no.id, { [marca]: !buscar(a, no.id)?.[marca] })); return true }
    if (e.key === 'Tab') { criar('filho', no.id); return true }
    if (e.key === 'Enter') { criar(no.nivel === 0 ? 'filho' : 'irmao', no.id); return true }
    if (e.key === 'F2' || e.key === ' ') { setEditando(no.id); return true }
    if ((e.key === 'Delete' || e.key === 'Backspace') && no.nivel > 0) { excluir(no.id); return true }
    if (e.key === 'Escape') { setSelecionado(null); return true }
    if (!mod && !e.altKey && no.nivel > 0 && e.key.toLowerCase() === 'm') { triar(no.id, 'aceito'); return true }
    if (!mod && !e.altKey && no.nivel > 0 && e.key.toLowerCase() === 'd') { triar(no.id, 'descartado'); return true }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { aplicar(a => moverEntreIrmaos(a, no.id, e.key === 'ArrowUp' ? -1 : 1)); return true }
    return false
  }

  const botaoTriagem = (no: NoPosicionado, situacao: SituacaoTopico) => {
    const marcado = no.situacao === situacao
    const rotulo = situacao === 'aceito' ? 'Entra no projeto (M)' : 'Descartar: não será implementado (D)'
    const Icone = situacao === 'aceito' ? CircleCheck : Ban
    return (
      <GlassButton key={situacao} variant="icon" className={`h-8 w-8 mm-triar mm-triar--${situacao}`} aria-label={rotulo} title={marcado ? `${rotulo}: clique de novo para desmarcar` : rotulo}
        aria-pressed={marcado} disabled={!!ia} onClick={() => triar(no.id, situacao)}>
        <Icone size={15} aria-hidden="true" />
      </GlassButton>
    )
  }

  const barra = (no: NoPosicionado) => {
    const raiz = no.nivel === 0
    const bloqueado = !!ia
    const botao = (rotulo: string, Icone: typeof Plus, acao: () => void, desabilitado = bloqueado) => (
      <GlassButton key={rotulo} variant="icon" className="h-8 w-8" aria-label={rotulo} title={rotulo} disabled={desabilitado} onClick={acao}>
        <Icone size={15} aria-hidden="true" />
      </GlassButton>
    )
    return (
      <>
        {botao('Editar texto (F2)', Pencil, () => setEditando(no.id))}
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Negrito" title="Negrito" aria-pressed={!!no.negrito} disabled={bloqueado} onClick={() => aplicar(a => definirDestaque(a, no.id, { negrito: !buscar(a, no.id)?.negrito }))}><Bold size={15} aria-hidden="true" /></GlassButton>
        <TextoDoTopico no={buscar(arvore, no.id)} desabilitado={bloqueado} onChange={parte => aplicar(a => definirDestaque(a, no.id, parte))} />
        <CorDoTopico cor={buscar(arvore, no.id)?.cor} desabilitado={bloqueado} onChange={cor => aplicar(a => definirDestaque(a, no.id, { cor }))} />
        {botao('Adicionar subtópico (Tab)', CornerDownRight, () => criar('filho', no.id))}
        {!raiz && botao('Adicionar tópico ao lado (Enter)', ListPlus, () => criar('irmao', no.id))}
        {provedor && <span className="mm-barra__divisor" aria-hidden="true" />}
        {provedor && ACOES_TOPICO.filter(a => !raiz || a === 'expandir')
          .map(a => botao(`${ACOES_RAMO[a]} com IA`, ICONE_ACAO[a], () => void acaoRamo(no.id, a)))}
        {!raiz && <span className="mm-barra__divisor" aria-hidden="true" />}
        {!raiz && botaoTriagem(no, 'aceito')}
        {!raiz && botaoTriagem(no, 'descartado')}
        {!raiz && <span className="mm-barra__divisor" aria-hidden="true" />}
        {!raiz && botao('Excluir tópico (Delete)', Trash2, () => excluir(no.id))}
      </>
    )
  }

  const noIa = ia ? buscar(arvore, ia.noId) : null

  return (
    <div className="relative h-full">
      {/* Barra fina sobre o mapa (no lugar do cabeçalho e do painel lateral): o mapa ocupa a área toda. */}
      <div className="mm-topo">
        {cabecalho}
        <span className="mm-topo__divisor" aria-hidden="true" />
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Desfazer (Ctrl+Z)" title="Desfazer (Ctrl+Z)" disabled={!estado.passado.length || !!ia} onClick={desfazer}><Undo2 size={15} aria-hidden="true" /></GlassButton>
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Refazer (Ctrl+Shift+Z)" title="Refazer (Ctrl+Shift+Z)" disabled={!estado.futuro.length || !!ia} onClick={refazer}><Redo2 size={15} aria-hidden="true" /></GlassButton>
        <span className="mm-topo__divisor" aria-hidden="true" />
        {ia ? (
          <span role="status" className="mm-topo__aviso">
            {ia.mapaInteiro ? `${ROTULO_MAPA[ia.acao] ?? ACOES_RAMO[ia.acao]}: a IA está refazendo o mapa…` : `${ACOES_RAMO[ia.acao]} com IA: “${noIa?.texto}”…`}
            <GlassButton variant="danger" className="glass-button--small ml-2" onClick={() => cancelarIa.current?.abort()}><Square size={12} aria-hidden="true" /> Cancelar</GlassButton>
          </span>
        ) : aviso ? (
          <span role="status" className="mm-topo__aviso">{aviso}</span>
        ) : (
          <span className="mm-topo__triagem" title={`Análise da equipe: ${triagem.aceitos + triagem.descartados} de ${triagem.total} tópicos (${triagem.aceitos} entram no projeto, ${triagem.descartados} descartados). Clique num tópico e use M ou D.`}>
            <span className="text-xs text-[var(--ap-muted,#64748b)]">
              Análise: <strong className="text-[var(--ap-text,#1f2937)]">{triagem.aceitos + triagem.descartados} de {triagem.total}</strong>
              <span className="mm-topo__detalhe"> · {triagem.aceitos} {triagem.aceitos === 1 ? 'entra' : 'entram'} · {triagem.descartados} {triagem.descartados === 1 ? 'descartado' : 'descartados'}</span>
            </span>
            <span className="mm-triagem" role="progressbar" aria-label="Tópicos analisados pela equipe" aria-valuemin={0} aria-valuemax={100} aria-valuenow={triagem.total ? Math.round(((triagem.aceitos + triagem.descartados) / triagem.total) * 100) : 0}>
              <span className="mm-triagem__aceitos" style={{ width: `${triagem.total ? (triagem.aceitos / triagem.total) * 100 : 0}%` }} />
              <span className="mm-triagem__descartados" style={{ width: `${triagem.total ? (triagem.descartados / triagem.total) * 100 : 0}%` }} />
            </span>
          </span>
        )}
        <GlassButton variant="icon" className="h-8 w-8" aria-pressed={ocultarDescartados} disabled={!triagem.descartados && !ocultarDescartados}
          aria-label={ocultarDescartados ? 'Mostrar descartados' : 'Ocultar descartados'} title={ocultarDescartados ? 'Mostrar descartados' : 'Ocultar descartados'}
          onClick={() => setOcultarDescartados(v => !v)}>
          <EyeOff size={15} aria-hidden="true" />
        </GlassButton>
        <span className="flex-1" />
        <span role="status" className={`whitespace-nowrap text-xs ${salvamento === 'erro' || salvamento === 'conflito' ? 'text-red-600' : 'text-[var(--ap-muted,#64748b)]'}`}>
          {TEXTO_SALVAMENTO[salvamento]}
        </span>
        {salvamento === 'conflito' && onRecarregar && <GlassButton variant="ghost" className="glass-button--small" onClick={onRecarregar}>Recarregar</GlassButton>}
        {salvamento === 'erro' && <GlassButton variant="ghost" className="glass-button--small" onClick={() => { setFalha(null); void salvar(serializada) }}>Tentar de novo</GlassButton>}
        {podeLevarEap && (
          <GlassButton variant="primary" className="glass-button--small" disabled={!!ia || salvamento !== 'salvo' || !arvore.filhos.length}
            title={salvamento !== 'salvo' ? 'Aguarde o salvamento do mapa' : 'Criar na EAP o que a equipe aprovou (com prévia)'} onClick={() => setLevando(true)}>
            <Network size={14} aria-hidden="true" /> Levar para a EAP
          </GlassButton>
        )}
        <GlassButton ref={botaoFormato} variant="ghost" className="glass-button--small" aria-expanded={formato} onClick={() => setFormato(v => !v)} title="Estrutura, estilo, cores e fonte do mapa">
          <Palette size={14} aria-hidden="true" /> Formato
        </GlassButton>
        <GlassButton variant="ghost" className="glass-button--small" disabled={!!ia || salvamento !== 'salvo'} title={salvamento !== 'salvo' ? 'Aguarde o salvamento do mapa' : 'Versões do mapa'} onClick={() => setHistorico(versao.current)}>
          <History size={14} aria-hidden="true" /> Histórico
        </GlassButton>
        <MenuExportar arvore={arvore} />
        {extras}
      </div>
      {historico && <HistoricoVersoes projetoId={projetoId} mapaId={mapaId} versaoMapa={historico} onFechar={() => setHistorico(null)} onRestaurado={() => { setHistorico(null); onRecarregar?.() }} />}
      {formato && <PainelFormato estilo={estiloDoMapa(arvore)} desabilitado={!!ia} onChange={parte => aplicar(a => definirVisual(a, parte))} onFechar={() => { setFormato(false); botaoFormato.current?.focus() }} />}
      {levando && <LevarParaEap projetoId={projetoId} mapaId={mapaId} onFechar={() => setLevando(false)} onLevado={() => onRecarregar?.()} />}
      <MapaMentalCanvas
        raiz={visivel}
        titulosFontes={titulosFontes}
        className="h-full"
        margens={formato ? MARGENS_COM_PAINEL : MARGENS_EDITOR}
        edicao={{
          selecionado, onSelecionar: setSelecionado,
          editando, onEditar: setEditando,
          onConfirmarTexto: (id, texto) => aplicar(a => editarTexto(a, id, texto)),
          onSoltar: (id, destino) => aplicar(a => mover(a, id, destino)),
          onTecla, barra,
          destacados: ia?.destacados,
          bloqueado: !!ia,
        }}
      />
      {provedor && (
        <form className="mm-assistente" aria-label="Assistente do mapa" aria-busy={!!ia}
          onSubmit={e => { e.preventDefault(); if (pedidoMudanca.trim()) void acaoRamo(arvore.id, 'pedido', { pedido: pedidoMudanca.trim() }) }}>
          <div className="mm-assistente__acoes">
            {(['resumir', 'detalhar'] as const).map(a => {
              const Icone = ICONE_ACAO[a]
              return <GlassButton key={a} variant="default" className="glass-button--small" disabled={!!ia} onClick={() => void acaoRamo(arvore.id, a)}><Icone size={14} aria-hidden="true" /> {ROTULO_MAPA[a]}</GlassButton>
            })}
            <div className="w-40">
              <Select compact searchable={false} ariaLabel="Traduzir o mapa para" placeholder="Traduzir para" value="" disabled={!!ia}
                onChange={v => { if (v) void acaoRamo(arvore.id, 'traduzir', { idioma: v as Idioma }) }}
                options={(Object.keys(IDIOMAS) as Idioma[]).map(v => ({ value: v, label: IDIOMAS[v], icone: <Languages size={13} aria-hidden="true" /> }))} />
            </div>
            <GlassButton variant="default" className="glass-button--small" disabled={!!ia} onClick={() => void acaoRamo(arvore.id, 'regenerar')}><RefreshCw size={14} aria-hidden="true" /> Regenerar</GlassButton>
          </div>
          <div className="mm-assistente__pedido">
            <Input aria-label="Peça uma mudança no mapa" placeholder="Peça uma mudança no mapa (ex.: separe as tarefas por semestre)" maxLength={2000}
              value={pedidoMudanca} onChange={e => setPedidoMudanca(e.target.value)} disabled={!!ia} className="flex-1" />
            <GlassButton type="submit" variant="primary" className="h-9 w-9 !p-0" aria-label="Enviar pedido" disabled={!!ia || !pedidoMudanca.trim()}><ArrowUp size={16} aria-hidden="true" /></GlassButton>
          </div>
        </form>
      )}
    </div>
  )
}

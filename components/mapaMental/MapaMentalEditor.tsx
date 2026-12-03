'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Ban, Bold, Check, CloudUpload, Network, CircleCheck, CornerDownRight, Languages, ListPlus, ListTree, StickyNote, UserRound, MessageSquarePlus, MessageSquareText, Pencil, Plus, Redo2, RefreshCw, Shrink, Sparkles, Square, Trash2, TriangleAlert, Undo2, Palette } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import { useToast } from '@/components/ui/Toast'
import { semQueda } from './semQueda'
import MapaMentalCanvas from './MapaMentalCanvas'
import MenuMapa, { type TelaCheia } from './MenuMapa'
import SeloTriagem from './SeloTriagem'
import AssistenteMapa from './AssistenteMapa'
import LevarParaEap from './LevarParaEap'
import ChatMapa from './ChatMapa'
import PreviaMudanca from './PreviaMudanca'
import { useChatMapa } from './useChatMapa'
import { lugarDaSugestao, type Sugestao } from '@/lib/mapaMental/chat'
import { compararArvores, semDiferencas } from '@/lib/mapaMental/diferencas'
import HistoricoVersoes from './HistoricoVersoes'
import PainelFormato, { CorDoTopico, TextoDoTopico } from './PainelFormato'
import { estiloDoMapa } from '@/lib/mapaMental/estilo'
import { markdownParaArvore, type Decisao, type NoMapa, type SituacaoTopico } from '@/lib/mapaMental/markdown'
import { LIMITE_MOTIVO } from '@/lib/mapaMental/decisoes'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { Textarea } from '@/components/ui/Field'
import ResumoTriagemPainel from './ResumoTriagemPainel'
import { filtrarTriagem, type FiltroTriagem } from '@/lib/mapaMental/filtros'
import FontesDoMapa from './FontesDoMapa'
import PainelTopico from './PainelTopico'
import { useColaboracao } from './useColaboracao'
import { filtrarMeus, temResponsavel } from '@/lib/mapaMental/colaboracao'
import {
  adicionarFilho, adicionarIrmao, anexarFilhos, arvoreParaMarkdown, buscar, definirDestaque, definirNota, definirResponsavel, definirSituacao, definirVisual, editarTexto, idPosicional,
  mover, moverEntreIrmaos, novoId, pai, remover, resumoTriagem, semDescartados, substituir,
} from '@/lib/mapaMental/edicao'
import { ACOES_RAMO, type AcaoRamo, type Idioma } from '@/lib/mapaMental/prompt'
import { preservarIds } from '@/lib/mapaMental/arvore'
import { salvarMapaMentalAction } from '@/app/actions/mapaMental'
import type { NoPosicionado } from '@/lib/mapaMental/layout'
import type { EventoRamo } from '@/app/api/projetos/[projetoId]/mapas-mentais/[mapaId]/ramo/route'

const LIMITE_HISTORICO = 100
/** Assistente embaixo: o mapa se ajusta ao espaço acima dele. */
const MARGENS_EDITOR = { topo: 24, base: 84 }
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

function semChave<T>(registro: Record<string, T>, chave: string): Record<string, T> {
  if (!(chave in registro)) return registro
  const { [chave]: _fora, ...resto } = registro
  return resto
}

/** A árvore com os carimbos novos, para a dica e o resumo (o que se salva continua sem eles). */
function carimbar(no: NoMapa, carimbos: Record<string, Decisao>): NoMapa {
  const filhos = no.filhos.map(f => carimbar(f, carimbos))
  const decisao = no.situacao ? carimbos[no.id] : undefined
  if (!decisao && filhos.every((f, i) => f === no.filhos[i])) return no
  return { ...no, filhos, ...(decisao ? { decisao } : {}) }
}

export default function MapaMentalEditor({ projetoId, mapaId, arvoreInicial, versaoInicial, titulosFontes, provedor, onTituloAlterado, onRecarregar, cabecalho, telaCheia, aviso, onDuplicar, podeLevarEap = false, topicoInicial }: {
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
  /** Cria uma cópia deste mapa e a abre. */
  onDuplicar?: () => void
  /** Tela cheia, oferecida no menu "⋯". */
  telaCheia?: TelaCheia
  aviso?: string
  /** Pode editar a EAP: mostra "Levar para a EAP". */
  podeLevarEap?: boolean
  /** Tópico a abrir junto com o mapa (link de uma notificação). */
  topicoInicial?: string | null
}) {
  const { toast } = useToast()
  const [estado, setEstado] = useState<{ arvore: NoMapa; passado: NoMapa[]; futuro: NoMapa[] }>(() => ({ arvore: arvoreInicial, passado: [], futuro: [] }))
  const arvore = estado.arvore
  const [selecionado, setSelecionado] = useState<string | null>(() => (topicoInicial && buscar(arvoreInicial, topicoInicial) ? topicoInicial : null))
  /** Tópico com o painel de nota, responsável e comentários aberto. */
  const [topico, setTopico] = useState<string | null>(selecionado)
  const colab = useColaboracao(projetoId, mapaId)
  const [soMeus, setSoMeus] = useState(false)
  const usuarioId = colab.dados?.usuarioId
  const [editando, setEditando] = useState<string | null>(null)
  const [ia, setIa] = useState<{ noId: string; acao: AcaoRamo; destacados: Set<string>; mapaInteiro: boolean } | null>(null)
  const [pedidoMudanca, setPedidoMudanca] = useState('')
  /** Resultado de um pedido de mudança, à espera de "Aplicar" ou "Descartar". */
  const [previa, setPrevia] = useState<{ base: NoMapa; nova: NoMapa } | null>(null)
  const chat = useChatMapa(projetoId, mapaId)
  const [conversa, setConversa] = useState(false)
  const [pergunta, setPergunta] = useState('')
  const travado = !!ia || !!previa
  const diferencas = useMemo(() => (previa ? compararArvores(previa.base, previa.nova) : null), [previa])
  const novosNaPrevia = useMemo(() => {
    if (!previa) return undefined
    const antes = ids(previa.base)
    return new Set([...ids(previa.nova)].filter(id => !antes.has(id)))
  }, [previa])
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
  const [filtro, setFiltro] = useState<FiltroTriagem>('tudo')
  const visivel = useMemo(() => {
    const triada = filtrarTriagem(ocultarDescartados ? semDescartados(arvore) : arvore, filtro)
    return soMeus && usuarioId ? filtrarMeus(triada, usuarioId) : triada
  }, [arvore, ocultarDescartados, filtro, soMeus, usuarioId])
  const temMeus = useMemo(() => !!usuarioId && temResponsavel(arvore, usuarioId), [arvore, usuarioId])
  const idsSalvos = useMemo(() => ids(JSON.parse(salvo) as NoMapa), [salvo])

  /** Tópico esperando o motivo do descarte. */
  const [descartando, setDescartando] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [resumoAberto, setResumoAberto] = useState(false)
  /** Painel de fontes aberto, com as do tópico clicado em destaque. */
  const [fontesAbertas, setFontesAbertas] = useState<string[] | null>(null)
  /** Carimbos devolvidos pelo servidor desde que o mapa foi aberto (a árvore local não os tem). */
  const [carimbos, setCarimbos] = useState<Record<string, Decisao>>({})
  const comCarimbos = useMemo(() => carimbar(visivel, carimbos), [visivel, carimbos])

  /** Mesma marca de novo limpa a decisão (volta a "a analisar"); descartar pede o motivo. */
  const triar = (id: string, situacao: SituacaoTopico) => {
    const marcado = buscar(arvore, id)?.situacao === situacao
    if (situacao === 'descartado' && !marcado) { setMotivo(''); setDescartando(id); return }
    setCarimbos(c => semChave(c, id))
    aplicar(a => definirSituacao(a, id, marcado ? undefined : situacao))
  }
  const confirmarDescarte = () => {
    const id = descartando
    if (!id || !motivo.trim()) return
    setDescartando(null)
    setCarimbos(c => semChave(c, id))
    aplicar(a => definirSituacao(a, id, 'descartado', motivo))
  }
  /** Motivo (opcional) de um tópico que já tem decisão. */
  const [anotando, setAnotando] = useState<string | null>(null)
  const confirmarAnotacao = () => {
    const id = anotando
    const situacao = id ? buscar(arvore, id)?.situacao : undefined
    setAnotando(null)
    if (!id || !situacao || !motivo.trim()) return
    setCarimbos(c => semChave(c, id))
    aplicar(a => definirSituacao(a, id, situacao, motivo))
  }
  const pendente = serializada !== salvo
  const salvamento: Salvamento = enviando ? 'salvando' : falha ?? (pendente ? 'pendente' : 'salvo')

  const ultimoGrupo = useRef<string | null>(null)
  /** Aplica uma alteração sobre a árvore atual, com desfazer. */
  const aplicar = useCallback((transformar: (atual: NoMapa) => NoMapa, grupo?: string) => {
    // Com uma prévia pendente, o mapa não muda: aplicar a prévia sobrescreveria a edição.
    if (previa) return
    // Alterações seguidas do mesmo grupo (digitar uma nota) desfazem de uma vez.
    const continua = !!grupo && grupo === ultimoGrupo.current
    ultimoGrupo.current = grupo ?? null
    setEstado(e => {
      const nova = transformar(e.arvore)
      return nova === e.arvore ? e : { arvore: nova, passado: continua ? e.passado : [...e.passado, e.arvore].slice(-LIMITE_HISTORICO), futuro: [] }
    })
  }, [previa])

  const desfazer = useCallback(() => {
    if (travado) return
    ultimoGrupo.current = null
    setEstado(e => e.passado.length ? { arvore: e.passado[e.passado.length - 1], passado: e.passado.slice(0, -1), futuro: [e.arvore, ...e.futuro] } : e)
  }, [travado])

  const refazer = useCallback(() => {
    if (travado) return
    ultimoGrupo.current = null
    setEstado(e => e.futuro.length ? { arvore: e.futuro[0], passado: [...e.passado, e.arvore].slice(-LIMITE_HISTORICO), futuro: e.futuro.slice(1) } : e)
  }, [travado])

  // Salvamento automático depois de uma pausa; edições feitas durante o envio ficam para o próximo.
  const salvar = useCallback(async (conteudo: string) => {
    setEnviando(true)
    const r = await semQueda(salvarMapaMentalAction(projetoId, mapaId, JSON.parse(conteudo), versao.current))
    setEnviando(false)
    if ('error' in r) {
      setFalha(r.conflito ? 'conflito' : 'erro')
      if (r.conflito) toast(r.error ?? 'O mapa foi alterado por outra pessoa.', 'warning')
      else if ('semResposta' in r) toast(`Suas mudanças ainda não foram salvas. ${r.error}`, 'error')
      else if (r.error) toast(r.error, 'error')
      return
    }
    versao.current = r.versao
    if (r.decisoes && Object.keys(r.decisoes).length) setCarimbos(c => ({ ...c, ...r.decisoes }))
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

  const abrirTopico = (id: string) => {
    ultimoGrupo.current = null
    setSelecionado(id)
    setTopico(id)
    setFormato(false)
    setConversa(false)
    void colab.recarregar()
  }
  /** Com o painel aberto, ele acompanha o tópico escolhido. */
  const selecionar = (id: string | null) => {
    setSelecionado(id)
    if (id && topico && id !== topico) { ultimoGrupo.current = null; setTopico(id) }
  }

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
    if (travado || !provedor) return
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
        else if (acao === 'pedido') {
          setEstado(e => ({ ...e, arvore: base }))
          if (semDiferencas(compararArvores(base, final))) toast('A IA não propôs mudanças para este pedido.', 'warning')
          else { setTopico(null); setFormato(false); setPrevia({ base, nova: final }) }
        } else {
          setEstado(e => ({ arvore: final, passado: [...e.passado, base].slice(-LIMITE_HISTORICO), futuro: [] }))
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

  const aplicarPrevia = () => {
    if (!previa) return
    setEstado(e => ({ arvore: previa.nova, passado: [...e.passado, previa.base].slice(-LIMITE_HISTORICO), futuro: [] }))
    setPrevia(null)
    setPedidoMudanca('')
    toast('Mudança aplicada. Use Desfazer (Ctrl+Z) para voltar.', 'success')
  }

  const abrirConversa = () => {
    setTopico(null)
    setFormato(false)
    setConversa(true)
    void chat.abrir()
  }
  const perguntar = (texto: string) => {
    setPergunta('')
    void chat.perguntar(texto, arvoreParaMarkdown(arvore)).then(ok => { if (!ok) setPergunta(atual => atual || texto) })
  }
  const adicionarSugestao = (sugestao: Sugestao) => {
    const { pai: destino } = lugarDaSugestao(arvore, sugestao)
    const novo: NoMapa = { id: novoId(), texto: sugestao.texto, refs: sugestao.refs.filter(r => titulosFontes[r]), filhos: [] }
    aplicar(a => anexarFilhos(a, destino.id, [novo]))
    setSelecionado(novo.id)
  }

  const onTecla = (e: KeyboardEvent, no: NoPosicionado | null): boolean => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'z') { if (e.shiftKey) refazer(); else desfazer(); return true }
    if (mod && e.key.toLowerCase() === 'y') { refazer(); return true }
    if (ia) return e.key === 'Escape' ? (cancelarIa.current?.abort(), true) : false
    if (previa) return e.key === 'Escape' ? (setPrevia(null), true) : false
    if (!no) return false
    const marca = mod ? ({ b: 'negrito', i: 'italico', u: 'sublinhado' } as const)[e.key.toLowerCase() as 'b' | 'i' | 'u'] : undefined
    if (marca) { aplicar(a => definirDestaque(a, no.id, { [marca]: !buscar(a, no.id)?.[marca] })); return true }
    if (e.key === 'Tab') { criar('filho', no.id); return true }
    if (e.key === 'Enter') { criar(no.nivel === 0 ? 'filho' : 'irmao', no.id); return true }
    if (e.key === 'F2' || e.key === ' ') { setEditando(no.id); return true }
    if (!mod && !e.altKey && e.key.toLowerCase() === 'n') { abrirTopico(no.id); return true }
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
        aria-pressed={marcado} disabled={travado} onClick={() => triar(no.id, situacao)}>
        <Icone size={15} aria-hidden="true" />
      </GlassButton>
    )
  }

  const barra = (no: NoPosicionado) => {
    const raiz = no.nivel === 0
    const bloqueado = travado
    const botao = (rotulo: string, Icone: typeof Plus, acao: () => void, desabilitado = bloqueado) => (
      <GlassButton key={rotulo} variant="icon" className="h-8 w-8" aria-label={rotulo} title={rotulo} disabled={desabilitado} onClick={acao}>
        <Icone size={15} aria-hidden="true" />
      </GlassButton>
    )
    return (
      <>
        {botao('Editar texto (F2)', Pencil, () => setEditando(no.id))}
        {botao('Nota, comentários e responsável (N)', StickyNote, () => abrirTopico(no.id))}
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
        {!raiz && no.situacao && botao('Anotar o motivo da decisão', MessageSquarePlus, () => { setMotivo(buscar(arvore, no.id)?.motivo ?? ''); setAnotando(no.id) })}
        {!raiz && <span className="mm-barra__divisor" aria-hidden="true" />}
        {!raiz && botao('Excluir tópico (Delete)', Trash2, () => excluir(no.id))}
      </>
    )
  }

  const noIa = ia ? buscar(arvore, ia.noId) : null
  const IconeSalvamento = salvamento === 'salvo' ? Check : salvamento === 'erro' || salvamento === 'conflito' ? TriangleAlert : CloudUpload
  const comProblema = salvamento === 'erro' || salvamento === 'conflito'

  return (
    <div className="mm-editor">
      {/* Faixa fina acima do mapa: o essencial à vista, o restante no "⋯". */}
      <div className="mm-topo">
        {cabecalho}
        <span role="status" className="mm-salvo" data-estado={salvamento} title={TEXTO_SALVAMENTO[salvamento]}>
          <IconeSalvamento size={14} aria-hidden="true" />
          <span className={comProblema ? undefined : 'sr-only'}>{TEXTO_SALVAMENTO[salvamento]}</span>
        </span>
        {salvamento === 'conflito' && onRecarregar && <GlassButton variant="ghost" className="glass-button--small" onClick={onRecarregar}>Recarregar</GlassButton>}
        {salvamento === 'erro' && <GlassButton variant="ghost" className="glass-button--small" onClick={() => { setFalha(null); void salvar(serializada) }}>Tentar de novo</GlassButton>}
        {ia ? (
          <span role="status" className="mm-topo__aviso">
            {ia.mapaInteiro ? `${ROTULO_MAPA[ia.acao] ?? ACOES_RAMO[ia.acao]}: a IA está refazendo o mapa…` : `${ACOES_RAMO[ia.acao]} com IA: “${noIa?.texto}”…`}
            <GlassButton variant="danger" className="glass-button--small ml-2" onClick={() => cancelarIa.current?.abort()}><Square size={12} aria-hidden="true" /> Cancelar</GlassButton>
          </span>
        ) : aviso ? <span role="status" className="mm-topo__aviso">{aviso}</span> : null}
        <span className="flex-1" />
        {(temMeus || soMeus) && (
          <GlassButton variant="ghost" className="glass-button--small" aria-pressed={soMeus} title="Mostrar só os tópicos sob minha responsabilidade" onClick={() => setSoMeus(v => !v)}>
            <UserRound size={14} aria-hidden="true" /> Meus tópicos
          </GlassButton>
        )}
        <SeloTriagem triagem={triagem} ocultar={ocultarDescartados} onOcultar={setOcultarDescartados} filtro={filtro} onFiltro={setFiltro} onResumo={() => setResumoAberto(true)} />
        <GlassButton ref={botaoFormato} variant="ghost" className="glass-button--small" aria-expanded={formato} disabled={!!previa} onClick={() => { setTopico(null); setConversa(false); setFormato(v => !v) }} title="Estrutura, estilo, cores e fonte do mapa">
          <Palette size={14} aria-hidden="true" /> Formato
        </GlassButton>
        <MenuMapa arvore={arvore} telaCheia={telaCheia} onDuplicar={onDuplicar} onIr={setSelecionado} onFontes={Object.keys(titulosFontes).length ? () => setFontesAbertas([]) : undefined} onHistorico={() => setHistorico(versao.current)}
          historicoIndisponivel={travado || salvamento !== 'salvo' ? 'Aguarde o salvamento do mapa' : undefined} />
        {podeLevarEap && (
          <GlassButton variant="primary" className="glass-button--small mm-principal" disabled={travado || salvamento !== 'salvo' || !arvore.filhos.length}
            title={salvamento !== 'salvo' ? 'Aguarde o salvamento do mapa' : 'Criar na EAP o que a equipe aprovou (com prévia)'} onClick={() => setLevando(true)}>
            <Network size={14} aria-hidden="true" /> Levar para a EAP
          </GlassButton>
        )}
      </div>
      <div className="mm-area">
      {resumoAberto && <ResumoTriagemPainel arvore={carimbar(arvore, carimbos)} onFechar={() => setResumoAberto(false)} />}
      <ConfirmDialog isOpen={descartando !== null} onClose={() => setDescartando(null)} onConfirm={confirmarDescarte} confirmLabel="Descartar" cancelAutoFocus={false}
        confirmDisabled={!motivo.trim()} title="Descartar o tópico?" message={`"${(descartando && buscar(arvore, descartando)?.texto) || ''}" e o que está abaixo ficam fora do projeto.`}>
        <Textarea autoFocus aria-label="Motivo do descarte" placeholder="Por que não entra no projeto?" maxLength={LIMITE_MOTIVO} rows={3} value={motivo} onChange={e => setMotivo(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && motivo.trim()) { e.preventDefault(); confirmarDescarte() } }} />
      </ConfirmDialog>
      {fontesAbertas && <FontesDoMapa projetoId={projetoId} mapaId={mapaId} arvore={arvore} destaque={fontesAbertas} onFechar={() => setFontesAbertas(null)} />}
      <ConfirmDialog isOpen={anotando !== null} onClose={() => setAnotando(null)} onConfirm={confirmarAnotacao} confirmLabel="Salvar motivo" cancelAutoFocus={false}
        confirmDisabled={!motivo.trim()} title="Motivo da decisão" message={`"${(anotando && buscar(arvore, anotando)?.texto) || ''}"`}>
        <Textarea autoFocus aria-label="Motivo da decisão" placeholder="Por que a equipe decidiu assim?" maxLength={LIMITE_MOTIVO} rows={3} value={motivo} onChange={e => setMotivo(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && motivo.trim()) { e.preventDefault(); confirmarAnotacao() } }} />
      </ConfirmDialog>
      {historico && <HistoricoVersoes projetoId={projetoId} mapaId={mapaId} versaoMapa={historico} onFechar={() => setHistorico(null)} onRestaurado={() => { setHistorico(null); onRecarregar?.() }} />}
      {formato && <PainelFormato estilo={estiloDoMapa(arvore)} desabilitado={!!ia} onChange={parte => aplicar(a => definirVisual(a, parte))} onFechar={() => { setFormato(false); botaoFormato.current?.focus() }} />}
      {levando && <LevarParaEap projetoId={projetoId} mapaId={mapaId} onFechar={() => setLevando(false)} onLevado={() => onRecarregar?.()} />}
      {topico && buscar(arvore, topico) && (
        <PainelTopico no={buscar(arvore, topico)!} colaboracao={colab.dados} podeComentar={idsSalvos.has(topico)}
          edicao={{
            desabilitado: travado,
            onNota: nota => aplicar(a => definirNota(a, topico, nota), `nota:${topico}`),
            onResponsavel: r => aplicar(a => definirResponsavel(a, topico, r)),
          }}
          onComentar={(texto, mencionados) => colab.comentar(topico, texto, mencionados)} onExcluirComentario={colab.excluir} onFechar={() => setTopico(null)} />
      )}
      {conversa && !topico && !formato && (
        <ChatMapa chat={chat} arvore={arvore} titulosFontes={titulosFontes} bloqueado={travado} rascunho={pergunta} onRascunho={setPergunta}
          onPerguntar={perguntar} onAdicionar={adicionarSugestao} onVerFontes={setFontesAbertas} onFechar={() => setConversa(false)} />
      )}
      <MapaMentalCanvas
        raiz={previa?.nova ?? comCarimbos}
        comentarios={colab.contagem}
        onAbrirTopico={abrirTopico}
        topicoAberto={topicoInicial}
        recolherGrandes
        buscavel
        onVerFontes={setFontesAbertas}
        titulosFontes={titulosFontes}
        className="h-full"
        margens={formato || topico || conversa ? MARGENS_COM_PAINEL : MARGENS_EDITOR}
        edicao={{
          selecionado, onSelecionar: selecionar,
          editando, onEditar: setEditando,
          onConfirmarTexto: (id, texto) => aplicar(a => editarTexto(a, id, texto)),
          onSoltar: (id, destino) => aplicar(a => mover(a, id, destino)),
          onTecla, barra,
          destacados: ia?.destacados ?? novosNaPrevia,
          bloqueado: travado,
        }}
      />
      <div className="mm-desfazer">
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Desfazer (Ctrl+Z)" title="Desfazer (Ctrl+Z)" disabled={!estado.passado.length || travado} onClick={desfazer}><Undo2 size={15} aria-hidden="true" /></GlassButton>
        <GlassButton variant="icon" className="h-8 w-8" aria-label="Refazer (Ctrl+Shift+Z)" title="Refazer (Ctrl+Shift+Z)" disabled={!estado.futuro.length || travado} onClick={refazer}><Redo2 size={15} aria-hidden="true" /></GlassButton>
      </div>
      {previa && diferencas ? <PreviaMudanca diferencas={diferencas} onAplicar={aplicarPrevia} onDescartar={() => setPrevia(null)} /> : provedor && (
        <AssistenteMapa ocupado={!!ia} pedido={pedidoMudanca} onTexto={setPedidoMudanca}
          onAcao={(a, extra) => void acaoRamo(arvore.id, a, extra)}
          onPedido={texto => void acaoRamo(arvore.id, 'pedido', { pedido: texto })}
          onPerguntar={() => { abrirConversa(); const texto = pedidoMudanca.trim(); if (texto) { setPedidoMudanca(''); perguntar(texto) } }} />
      )}
      </div>
    </div>
  )
}

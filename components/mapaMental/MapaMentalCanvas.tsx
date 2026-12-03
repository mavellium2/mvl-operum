'use client'

import './mapa-mental.css'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Check, FileText, MessageSquare, Minus, StickyNote } from 'lucide-react'
import { iniciais } from '@/lib/mapaMental/colaboracao'
import ControleZoom from './ControleZoom'
import BuscaMapa from './BuscaMapa'
import { buscarTexto } from '@/lib/mapaMental/busca'
import { quandoDecidiu } from '@/lib/mapaMental/relatorioTriagem'
import GlassButton from '@/components/ui/GlassButton'
import { Input } from '@/components/ui/Field'
import { buscar, caminho } from '@/lib/mapaMental/edicao'
import { espessuraDaBase, estiloDoMapa, FUNDOS } from '@/lib/mapaMental/estilo'
import { criarMedidor, familiaDaFonte } from './medidor'
import { calcularLayout, estiloDoNivel, type NoPosicionado } from '@/lib/mapaMental/layout'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const PAD = 80
const ZOOM_MIN = 0.2
const ZOOM_MAX = 2.5
/** Mapa que só caberia abaixo deste zoom abre com o 3º nível recolhido, para dar para ler. */
const ZOOM_LEGIVEL = 0.6

/** Edição no canvas (fase 3). Sem ela, o mapa é só leitura. */
export interface EdicaoCanvas {
  selecionado: string | null
  onSelecionar: (id: string | null) => void
  editando: string | null
  onEditar: (id: string | null) => void
  onConfirmarTexto: (id: string, texto: string) => void
  /** Arrastar um ramo e soltar sobre outro: vira o último filho dele. */
  onSoltar: (id: string, destinoId: string) => void
  /** Atalhos do editor (Tab, Enter, Delete, desfazer…). Devolve true se tratou a tecla. */
  onTecla: (e: KeyboardEvent, selecionado: NoPosicionado | null) => boolean
  /** Barra de ações do nó selecionado, desenhada acima dele (fora da escala do zoom). */
  barra?: (no: NoPosicionado) => ReactNode
  /** Nós que a IA está escrevendo agora. */
  destacados?: ReadonlySet<string>
  /** Bloqueia edição e arraste (ex.: durante uma ação da IA). */
  bloqueado?: boolean
}

const MOVER_MIN = 6

interface Margens { topo: number; base: number; direita?: number }

/** Área coberta pelo que fica sobre o mapa (assistente, painel), descontada ao ajustar à tela. */
const MARGENS_PADRAO: Margens = { topo: 24, base: 24 }

/** Dica do tópico: a decisão, o motivo e quem decidiu. */
function dicaDaTriagem(n: NoPosicionado): string | undefined {
  const base = n.situacao === 'descartado' ? 'Descartado: não será implementado' : n.descartadoAcima ? 'Fora do projeto: um ramo acima foi descartado' : n.situacao === 'aceito' ? 'Entra no projeto' : undefined
  if (!base || !n.situacao) return base
  return [base, n.motivo && `Motivo: ${n.motivo}`, n.decisao && `${n.decisao.por} em ${quandoDecidiu(n.decisao)}`].filter(Boolean).join('\n')
}

/** Citação das fontes: um ícone discreto; o nome aparece ao passar o mouse e o clique abre as fontes. */
function Citacao({ refs, titulos, onVer }: { refs: string[]; titulos: Record<string, string>; onVer?: (refs: string[]) => void }) {
  const nomes = refs.map(r => titulos[r] ?? r).join(', ')
  const rotulo = `${refs.length > 1 ? 'Fontes' : 'Fonte'}: ${nomes}`
  const conteudo = <><FileText size={10} aria-hidden="true" />{refs.length > 1 && refs.length}</>
  return onVer
    ? <GlassButton variant="custom" className="mm-ref mm-ref--fonte" aria-label={rotulo} title={rotulo} onClick={() => onVer(refs)}>{conteudo}</GlassButton>
    : <span className="mm-ref mm-ref--fonte" role="img" aria-label={rotulo} title={rotulo}>{conteudo}</span>
}

/** Nota, comentários e responsável do tópico, numa etiqueta que abre o painel. */
function Equipe({ no, onAbrir }: { no: NoPosicionado; onAbrir?: (id: string) => void }) {
  if (!no.nota && !no.comentarios && !no.responsavel) return null
  const rotulo = [no.nota && `Nota: ${no.nota.slice(0, 200)}`, no.comentarios && `${no.comentarios} ${no.comentarios === 1 ? 'comentário' : 'comentários'}`, no.responsavel && `Responsável: ${no.responsavel.nome}`].filter(Boolean).join('\n')
  const conteudo = (
    <>
      {no.nota && <StickyNote size={10} aria-hidden="true" />}
      {no.comentarios > 0 && <><MessageSquare size={10} aria-hidden="true" />{no.comentarios}</>}
      {no.responsavel && <i aria-hidden="true">{iniciais(no.responsavel.nome)}</i>}
    </>
  )
  return onAbrir
    ? <GlassButton variant="custom" className="mm-ref mm-equipe" aria-label={rotulo} title={rotulo} onClick={() => onAbrir(no.id)}>{conteudo}</GlassButton>
    : <span className="mm-ref mm-equipe" role="img" aria-label={rotulo} title={rotulo}>{conteudo}</span>
}

const SEM_COMENTARIOS: Record<string, number> = {}

export default function MapaMentalCanvas({ raiz, titulosFontes = {}, gerando = false, className = '', edicao, margens = MARGENS_PADRAO, recolherGrandes = false, buscavel = false, onVerFontes, comentarios = SEM_COMENTARIOS, onAbrirTopico, topicoAberto }: {
  raiz: NoMapa
  /** "F1" → título da fonte, para a etiqueta de citação. */
  titulosFontes?: Record<string, string>
  /** Durante a geração, o mapa se ajusta à tela até o usuário mexer no zoom ou arrastar. */
  gerando?: boolean
  className?: string
  edicao?: EdicaoCanvas
  margens?: Margens
  /** Ao abrir um mapa grande demais para ler, recolhe o 3º nível. */
  recolherGrandes?: boolean
  /** Mostra a busca dentro do mapa (Ctrl+F). */
  buscavel?: boolean
  /** Clique no ícone de fontes de um tópico; sem isto, o ícone só informa. */
  onVerFontes?: (refs: string[]) => void
  /** Quantos comentários há em cada tópico. */
  comentarios?: Record<string, number>
  /** Abre o painel do tópico (etiqueta da equipe e, na leitura, clique no tópico). */
  onAbrirTopico?: (id: string) => void
  /** Tópico a deixar visível na abertura (ex.: veio de uma notificação). */
  topicoAberto?: string | null
}) {
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set())
  const { formato, fonte, estrutura, fundo } = estiloDoMapa(raiz)
  // A medida depende da fonte: quando o arquivo dela chega, o mapa é medido de novo.
  const [fonteCarregada, setFonteCarregada] = useState('')
  useEffect(() => {
    const familia = familiaDaFonte(fonte)
    if (!familia || !document.fonts?.load) return
    let ativo = true
    void Promise.all([500, 600, 700].map(peso => document.fonts.load(`${peso} 13px ${familia}`))).then(() => { if (ativo) setFonteCarregada(fonte) }, () => {})
    return () => { ativo = false }
  }, [fonte])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fonteCarregada invalida o cache de medidas
  const medir = useMemo(() => criarMedidor(formato, fonte), [formato, fonte, fonteCarregada])
  const layout = useMemo(() => calcularLayout(raiz, { medir, recolhidos, comentarios }), [raiz, medir, recolhidos, comentarios])
  const viewport = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState({ x: 0, y: 0, z: 1 })
  const mexeu = useRef(false)
  const arraste = useRef<{ id: number; x: number; y: number; vx: number; vy: number; noId?: string } | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const arrasteNo = useRef<{ id: number; noId: string; x: number; y: number; ativo: boolean } | null>(null)
  const [fantasma, setFantasma] = useState<{ noId: string; x: number; y: number; alvo: string | null } | null>(null)

  const { minX, minY, maxX, maxY } = layout.limites
  const largura = maxX - minX + PAD * 2
  const altura = maxY - minY + PAD * 2
  const ox = -minX + PAD, oy = -minY + PAD

  const ajustar = useCallback(() => {
    const el = viewport.current
    if (!el) return
    const { clientWidth: W, clientHeight: H } = el
    const util = Math.max(120, H - margens.topo - margens.base)
    const livre = Math.max(200, W - (margens.direita ?? 0))
    const z = Math.max(ZOOM_MIN, Math.min(1, livre / largura, util / altura))
    setVista({ z, x: (livre - largura * z) / 2, y: margens.topo + (util - altura * z) / 2 })
  }, [largura, altura, margens.topo, margens.base, margens.direita])

  /** Tópicos do 2º nível que têm subtópicos (recolhê-los esconde o 3º nível em diante). */
  const doTerceiroNivel = () => raiz.filhos.flatMap(r => r.filhos).filter(n => n.filhos.length).map(n => n.id)

  // Decidido uma vez, na abertura; depois quem manda é o usuário.
  const decidiuRecolher = useRef(false)
  useLayoutEffect(() => {
    const el = viewport.current
    if (!recolherGrandes || gerando || decidiuRecolher.current || !el?.clientWidth || !el.clientHeight) return
    decidiuRecolher.current = true
    const util = Math.max(120, el.clientHeight - margens.topo - margens.base)
    if (Math.min(el.clientWidth / largura, util / altura) >= ZOOM_LEGIVEL) return
    const alvo = topicoAberto ?? edicao?.selecionado
    const acima = new Set(alvo ? caminho(raiz, alvo).map(n => n.id) : [])
    setRecolhidos(new Set(doTerceiroNivel().filter(id => !acima.has(id))))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Trocar a estrutura ou o estilo muda o tamanho do mapa: enquadra de novo.
  const estiloAtual = JSON.stringify(estiloDoMapa(raiz))
  const estiloAnterior = useRef(estiloAtual)
  useEffect(() => {
    if (estiloAnterior.current === estiloAtual) return
    estiloAnterior.current = estiloAtual
    mexeu.current = false
  }, [estiloAtual])

  // Ajusta à tela na abertura e enquanto gera (até o usuário assumir o controle).
  useEffect(() => {
    if (mexeu.current) return
    const quadro = requestAnimationFrame(ajustar)
    return () => cancelAnimationFrame(quadro)
  }, [ajustar, gerando])

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const observar = new ResizeObserver(() => { if (!mexeu.current) ajustar() })
    observar.observe(el)
    return () => observar.disconnect()
  }, [ajustar])

  const zoomEm = useCallback((fator: number, cx?: number, cy?: number) => {
    const el = viewport.current
    if (!el) return
    mexeu.current = true
    setVista(v => {
      const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, v.z * fator))
      const px = cx ?? el.clientWidth / 2, py = cy ?? el.clientHeight / 2
      return { z, x: px - (px - v.x) * (z / v.z), y: py - (py - v.y) * (z / v.z) }
    })
  }, [])

  // Roda: arrasta a vista; Ctrl/⌘ + roda (ou pinça no trackpad): zoom no cursor.
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const roda = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomEm(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top)
      else { mexeu.current = true; setVista(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })) }
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [zoomEm])

  /** Onde o tópico clicado estava na tela, para o mapa não pular ao recolher ou expandir. */
  const ancora = useRef<{ id: string; x: number; y: number } | null>(null)
  const alternar = (id: string) => {
    const n = layout.nos.find(m => m.id === id)
    if (n) ancora.current = { id, x: vista.x + (n.x + ox) * vista.z, y: vista.y + (n.y + oy) * vista.z }
    mexeu.current = true
    setRecolhidos(atual => {
      const prox = new Set(atual)
      if (prox.has(id)) prox.delete(id)
      else prox.add(id)
      return prox
    })
  }
  useLayoutEffect(() => {
    const a = ancora.current
    if (!a) return
    ancora.current = null
    const n = layout.nos.find(m => m.id === a.id)
    if (n) setVista(v => ({ ...v, x: a.x - (n.x + ox) * v.z, y: a.y - (n.y + oy) * v.z }))
  }, [layout, ox, oy])
  const redefinirRecolhidos = (ids: string[]) => { mexeu.current = false; setRecolhidos(new Set(ids)) }

  // Selecionar, editar ou receber tópicos da IA dentro de um ramo recolhido abre o caminho até ele.
  const alvos = [edicao?.editando, edicao?.selecionado, ...(edicao?.destacados ?? [])].filter(Boolean).join('|')
  const [alvosVistos, setAlvosVistos] = useState(alvos)
  if (alvos !== alvosVistos) {
    setAlvosVistos(alvos)
    const acima = alvos.split('|').flatMap(id => caminho(raiz, id).slice(0, -1).map(n => n.id)).filter(id => recolhidos.has(id))
    if (acima.length) setRecolhidos(new Set([...recolhidos].filter(id => !acima.includes(id))))
  }
  // ── Busca no mapa ──
  const [busca, setBusca] = useState<{ aberta: boolean; termo: string; indice: number }>({ aberta: false, termo: '', indice: 0 })
  const achados = useMemo(() => (busca.aberta ? buscarTexto(raiz, busca.termo) : []), [raiz, busca.aberta, busca.termo])
  const indiceBusca = achados.length ? Math.min(busca.indice, achados.length - 1) : 0
  const atualBusca = achados[indiceBusca] ?? null
  /** Resultado a trazer para o centro assim que estiver desenhado. */
  const [centrar, setCentrar] = useState<string | null>(null)
  const mostrarResultado = (id: string | undefined) => {
    if (!id) return
    mexeu.current = true
    const acima = new Set(caminho(raiz, id).slice(0, -1).map(n => n.id))
    setRecolhidos(atual => ([...atual].some(r => acima.has(r)) ? new Set([...atual].filter(r => !acima.has(r))) : atual))
    setCentrar(id)
  }
  useLayoutEffect(() => {
    const el = viewport.current
    const n = centrar ? layout.nos.find(m => m.id === centrar) : null
    if (!el || !n) return
    setVista(v => {
      const z = Math.max(v.z, 0.9)
      return { z, x: el.clientWidth / 2 - (n.x + ox + n.w / 2) * z, y: el.clientHeight / 2 - (n.y + oy + n.h / 2) * z }
    })
    setCentrar(null)
  }, [centrar, layout, ox, oy])
  const abrirBusca = () => setBusca(b => ({ ...b, aberta: true }))
  const fecharBusca = () => { setBusca({ aberta: false, termo: '', indice: 0 }); viewport.current?.focus() }
  const irNaBusca = (passo: 1 | -1) => {
    if (!achados.length) return
    const i = (indiceBusca + passo + achados.length) % achados.length
    setBusca(b => ({ ...b, indice: i }))
    mostrarResultado(achados[i])
  }
  const mudarTermo = (termo: string) => { setBusca(b => ({ ...b, termo, indice: 0 })); mostrarResultado(buscarTexto(raiz, termo)[0]) }

  // ── Zoom com pinça (dois dedos) ──
  const dedos = useRef(new Map<number, { x: number; y: number }>())
  const pinca = useRef<{ distancia: number; x: number; y: number; vista: { x: number; y: number; z: number } } | null>(null)
  const medirDedos = (el: HTMLElement) => {
    const [a, b] = [...dedos.current.values()]
    const r = el.getBoundingClientRect()
    return { distancia: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }
  }
  const soltarDedo = (id: number) => { dedos.current.delete(id); if (dedos.current.size < 2) pinca.current = null }

  const contarDescendentes = (id: string) => {
    const no = buscar(raiz, id)
    let total = 0
    const pilha = [...(no?.filhos ?? [])]
    while (pilha.length) { const n = pilha.pop()!; total++; pilha.push(...n.filhos) }
    return total
  }

  const porId = useMemo(() => new Map(layout.nos.map(n => [n.id, n])), [layout.nos])
  const selecionado = edicao?.selecionado ? porId.get(edicao.selecionado) ?? null : null
  const domId = (id: string) => `mm-no-${id.replace(/[^\w-]/g, '_')}`

  // Mantém o nó selecionado à vista quando a seleção muda pelo teclado.
  useEffect(() => {
    const el = viewport.current
    if (!el || !selecionado) return
    setVista(v => {
      const x1 = v.x + (selecionado.x + ox) * v.z, x2 = x1 + selecionado.w * v.z
      const y1 = v.y + (selecionado.y + oy) * v.z, y2 = y1 + selecionado.h * v.z
      const m = 40
      const dx = x1 < m ? m - x1 : x2 > el.clientWidth - m ? el.clientWidth - m - x2 : 0
      const dy = y1 < margens.topo + 48 ? margens.topo + 48 - y1 : y2 > el.clientHeight - margens.base - m ? el.clientHeight - margens.base - m - y2 : 0
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v
    })
    // Só quando muda o nó selecionado, não a cada redesenho.
  }, [selecionado?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Setas com um nó selecionado: ↑↓ irmãos, ← → pai e filhos conforme o lado do mapa. */
  const navegar = (tecla: string, atual: NoPosicionado): string | null => {
    const trilha = caminho(raiz, atual.id)
    const no = trilha[trilha.length - 1]
    const paiNo = trilha.length >= 2 ? trilha[trilha.length - 2] : null
    const visiveis = (ns: NoMapa[]) => ns.map(n => porId.get(n.id)).filter((n): n is NoPosicionado => !!n)
    if (estrutura !== 'mapa' && estrutura !== 'logico') {
      // Estruturas em lista: os ramos principais andam com ← →; o restante, com ↑↓ entre irmãos.
      if (atual.lado === 'centro') return visiveis(no.filhos)[0]?.id ?? null
      const ramo = atual.nivel === 1
      const irmaos = visiveis(paiNo ? paiNo.filhos : [])
      const i = irmaos.findIndex(n => n.id === atual.id)
      const [antes, depois, sobe, desce] = ramo ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] : ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
      if (tecla === antes) return irmaos[i - 1]?.id ?? null
      if (tecla === depois) return irmaos[i + 1]?.id ?? null
      if (tecla === sobe) return paiNo?.id ?? null
      return tecla === desce ? visiveis(no.filhos)[0]?.id ?? null : null
    }
    if (tecla === 'ArrowUp' || tecla === 'ArrowDown') {
      const irmaos = visiveis(paiNo ? paiNo.filhos : []).filter(n => n.lado === atual.lado).sort((a, b) => a.y - b.y)
      const i = irmaos.findIndex(n => n.id === atual.id)
      return irmaos[i + (tecla === 'ArrowUp' ? -1 : 1)]?.id ?? null
    }
    const paraFora = (atual.lado === 'direita' && tecla === 'ArrowRight') || (atual.lado === 'esquerda' && tecla === 'ArrowLeft')
    if (atual.lado === 'centro') {
      const lado = tecla === 'ArrowRight' ? 'direita' : 'esquerda'
      return visiveis(no.filhos).filter(n => n.lado === lado).sort((a, b) => a.y - b.y)[0]?.id ?? null
    }
    if (paraFora) return visiveis(no.filhos).sort((a, b) => a.y - b.y)[0]?.id ?? null
    return paiNo?.id ?? null
  }

  const alvoNoPonto = (x: number, y: number, origem: string): string | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-no-id]')
    const alvo = el?.dataset.noId ?? null
    if (!alvo || alvo === origem) return null
    const origemNo = buscar(raiz, origem)
    return origemNo && buscar(origemNo, alvo) ? null : alvo
  }

  return (
    <div
      ref={viewport}
      className={`mm-viewport ${className}`}
      data-arrastando={arrastando || undefined}
      data-formato={formato}
      style={{ fontFamily: familiaDaFonte(fonte) ?? undefined, '--mm-fundo': FUNDOS[fundo].cor } as CSSProperties}
      tabIndex={0}
      role={edicao ? 'tree' : 'region'}
      aria-label={edicao
        ? `Mapa mental: ${raiz.texto}. Setas escolhem o tópico, Tab cria um filho, Enter um irmão, F2 edita, Delete exclui; Ctrl+Z desfaz.`
        : `Mapa mental: ${raiz.texto}. Use as setas para mover, + e − para zoom e 0 para ajustar à tela.`}
      aria-activedescendant={selecionado ? domId(selecionado.id) : undefined}
      onKeyDown={e => {
        // Teclas em painéis abertos sobre o mapa ou em botões da barra não são atalhos do mapa.
        if (!e.currentTarget.contains(e.target as Node)) return
        if (buscavel && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); abrirBusca(); return }
        if (e.target !== e.currentTarget && (e.target as HTMLElement).closest('button') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return
        if (edicao && (e.target as HTMLElement).tagName === 'INPUT') return
        if (edicao && edicao.onTecla(e, selecionado)) { e.preventDefault(); return }
        if (edicao && selecionado && e.key.startsWith('Arrow') && !e.altKey) {
          // A seta "para dentro" de um ramo recolhido o expande.
          const paraDentro = estrutura === 'mapa' || estrutura === 'logico' ? (selecionado.lado === 'esquerda' ? 'ArrowLeft' : 'ArrowRight') : selecionado.nivel === 1 ? 'ArrowDown' : 'ArrowRight'
          if (selecionado.recolhido && e.key === paraDentro) { alternar(selecionado.id); e.preventDefault(); return }
          const prox = navegar(e.key, selecionado)
          if (prox) edicao.onSelecionar(prox)
          e.preventDefault()
          return
        }
        const passo = 60
        if (e.key === '+' || e.key === '=') zoomEm(1.2)
        else if (e.key === '-') zoomEm(1 / 1.2)
        else if (e.key === '0') { mexeu.current = false; ajustar() }
        else if (e.key.startsWith('Arrow')) {
          mexeu.current = true
          const dx = e.key === 'ArrowLeft' ? passo : e.key === 'ArrowRight' ? -passo : 0
          const dy = e.key === 'ArrowUp' ? passo : e.key === 'ArrowDown' ? -passo : 0
          setVista(v => ({ ...v, x: v.x + dx, y: v.y + dy }))
        } else return
        e.preventDefault()
      }}
      onPointerDown={e => {
        const alvo = e.target as HTMLElement
        if (!e.currentTarget.contains(alvo)) return
        if (e.pointerType === 'touch') {
          dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (dedos.current.size === 2) {
            // Segundo dedo: vira pinça; o arraste do primeiro é abandonado.
            arraste.current = null; arrasteNo.current = null; setFantasma(null); setArrastando(false)
            mexeu.current = true
            pinca.current = { ...medirDedos(e.currentTarget), vista }
            return
          }
        }
        if (e.button !== 0 || alvo.closest('button, input, .mm-barra')) return
        const noEl = edicao ? alvo.closest<HTMLElement>('[data-no-id]') : null
        if (noEl && edicao) {
          const noId = noEl.dataset.noId!
          edicao.onSelecionar(noId)
          if (!edicao.bloqueado && noId !== raiz.id) {
            arrasteNo.current = { id: e.pointerId, noId, x: e.clientX, y: e.clientY, ativo: false }
          }
          return
        }
        // Qualquer área vazia (inclusive entre os tópicos) tira a seleção e fecha a barra do tópico.
        edicao?.onSelecionar(null)
        // Na leitura, um clique sem arrastar sobre o tópico abre o painel dele.
        const tocado = !edicao && onAbrirTopico ? alvo.closest<HTMLElement>('[data-no-id]')?.dataset.noId : undefined
        arraste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: vista.x, vy: vista.y, noId: tocado }
        e.currentTarget.setPointerCapture(e.pointerId)
        setArrastando(true)
      }}
      onPointerMove={e => {
        if (dedos.current.has(e.pointerId)) dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const p = pinca.current
        if (p && dedos.current.size === 2) {
          const agora = medirDedos(e.currentTarget)
          const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, p.vista.z * (agora.distancia / p.distancia)))
          setVista({ z, x: agora.x - (p.x - p.vista.x) * (z / p.vista.z), y: agora.y - (p.y - p.vista.y) * (z / p.vista.z) })
          return
        }
        const d = arrasteNo.current
        if (d && d.id === e.pointerId) {
          if (!d.ativo && Math.hypot(e.clientX - d.x, e.clientY - d.y) < MOVER_MIN) return
          if (!d.ativo) { d.ativo = true; e.currentTarget.setPointerCapture(e.pointerId) }
          const r = e.currentTarget.getBoundingClientRect()
          setFantasma({ noId: d.noId, x: e.clientX - r.left, y: e.clientY - r.top, alvo: alvoNoPonto(e.clientX, e.clientY, d.noId) })
          return
        }
        const a = arraste.current
        if (!a || a.id !== e.pointerId) return
        mexeu.current = true
        setVista(v => ({ ...v, x: a.vx + e.clientX - a.x, y: a.vy + e.clientY - a.y }))
      }}
      onPointerUp={e => {
        soltarDedo(e.pointerId)
        const d = arrasteNo.current
        if (d && d.id === e.pointerId) {
          arrasteNo.current = null
          const alvo = d.ativo ? alvoNoPonto(e.clientX, e.clientY, d.noId) : null
          setFantasma(null)
          if (alvo) edicao?.onSoltar(d.noId, alvo)
          return
        }
        const a = arraste.current
        if (a?.id === e.pointerId) {
          arraste.current = null; setArrastando(false)
          if (a.noId && Math.hypot(e.clientX - a.x, e.clientY - a.y) < MOVER_MIN) onAbrirTopico?.(a.noId)
        }
      }}
      onPointerCancel={e => { soltarDedo(e.pointerId); arraste.current = null; arrasteNo.current = null; setFantasma(null); setArrastando(false) }}
      onDoubleClick={e => {
        const noId = (e.target as HTMLElement).closest<HTMLElement>('[data-no-id]')?.dataset.noId
        if (edicao && noId && !edicao.bloqueado) edicao.onEditar(noId)
      }}
    >
      <div className="mm-plano" style={{ width: largura, height: altura, transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
        <svg className="mm-ligacoes" width={largura} height={altura} aria-hidden="true">
          <g transform={`translate(${ox} ${oy})`}>
            {layout.molduras.map(m => <rect key={m.id} className="mm-moldura" x={m.x} y={m.y} width={m.w} height={m.h} rx={12} style={{ fill: m.cor, stroke: m.cor }} />)}
            {layout.ligacoes.map(l => {
              const alvo = porId.get(l.para)
              return <path key={l.id} className="mm-ligacao" d={l.d} stroke={l.cor} strokeWidth={l.espessura}
                data-descartado={alvo && (alvo.situacao === 'descartado' || alvo.descartadoAcima) || undefined} />
            })}
          </g>
        </svg>
        {layout.nos.map(n => {
          const e = estiloDoNivel(n.nivel, formato)
          const estilo = { left: n.x + ox, top: n.y + oy, width: n.w, height: n.h, '--mm-cor': n.cor, '--mm-fonte': `${e.fonte * n.escala}px`, '--mm-linha': `${e.linha * n.escala}px`, '--mm-base': `${espessuraDaBase(formato, n.aparencia)}px` } as CSSProperties
          const marcas = [n.sublinhado && 'underline', (n.riscado || n.situacao === 'descartado' || n.descartadoAcima) && 'line-through'].filter(Boolean).join(' ')
          const ocultos = n.recolhido ? contarDescendentes(n.id) : 0
          return (
            <div key={n.id} id={domId(n.id)} data-no-id={n.id} className={`mm-no mm-no--${Math.min(n.nivel, 2)}`} style={estilo}
              role={edicao ? 'treeitem' : undefined} aria-level={edicao ? n.nivel + 1 : undefined} aria-selected={edicao ? edicao.selecionado === n.id : undefined}
              aria-expanded={edicao && n.temFilhos ? !n.recolhido : undefined}
              data-selecionado={edicao?.selecionado === n.id || undefined}
              data-alvo={fantasma?.alvo === n.id || undefined}
              data-arrastado={fantasma?.noId === n.id || undefined}
              data-ia={edicao?.destacados?.has(n.id) || undefined}
              data-situacao={n.situacao}
              data-achado={achados.includes(n.id) || undefined}
              data-achado-atual={atualBusca === n.id || undefined}
              data-negrito={n.negrito || undefined}
              data-italico={n.italico || undefined}
              data-maiusculas={n.maiusculas || undefined}
              data-aparencia={n.aparencia}
              data-lado={n.lado}
              data-bola={n.temFilhos && n.nivel > 0 ? n.lado : undefined}
              data-descartado={n.situacao === 'descartado' || n.descartadoAcima || undefined}
              title={dicaDaTriagem(n)}>
              {edicao?.editando === n.id ? (
                <Input
                  autoFocus
                  defaultValue={n.texto}
                  aria-label="Texto do tópico"
                  maxLength={500}
                  className="mm-no__campo"
                  onFocus={e => e.currentTarget.select()}
                  onKeyDown={e => {
                    e.stopPropagation()
                    if (e.key === 'Enter') { e.preventDefault(); edicao.onConfirmarTexto(n.id, e.currentTarget.value); edicao.onEditar(null); viewport.current?.focus() }
                    else if (e.key === 'Escape') { e.preventDefault(); edicao.onEditar(null); viewport.current?.focus() }
                  }}
                  onBlur={e => { edicao.onConfirmarTexto(n.id, e.currentTarget.value); edicao.onEditar(null) }}
                />
              ) : (
                <span className="mm-no__texto" style={marcas ? { textDecorationLine: marcas } : undefined}>
                  {n.situacao === 'aceito' && <Check size={13} strokeWidth={3} className="mm-no__aceito" aria-label="Entra no projeto" />}
                  {n.situacao === 'descartado' && <span className="sr-only">Descartado: </span>}
                  {n.numero && <span className="mm-numero">{n.numero} </span>}
                  {n.exibido}
                  {n.refs.length > 0 && <Citacao refs={n.refs} titulos={titulosFontes} onVer={onVerFontes} />}
                  {n.naEap && <span className="mm-ref" title="Já está na EAP">EAP</span>}
                  <Equipe no={n} onAbrir={onAbrirTopico} />
                </span>
              )}
              {n.temFilhos && n.nivel > 0 && (
                <GlassButton
                  variant="custom"
                  className="mm-alternar"
                  data-lado={n.lado}
                  aria-expanded={!n.recolhido}
                  aria-label={`${n.recolhido ? 'Expandir' : 'Recolher'} o ramo "${n.texto}"${n.recolhido ? ` (${ocultos} itens)` : ''}`}
                  onClick={() => alternar(n.id)}
                >
                  {n.recolhido ? ocultos : <Minus size={n.nivel >= 2 ? 10 : 12} strokeWidth={3} aria-hidden="true" />}
                </GlassButton>
              )}
            </div>
          )
        })}
      </div>
      {edicao?.barra && selecionado && !edicao.editando && !fantasma && (
        <div className="mm-barra" style={{ left: vista.x + (selecionado.x + ox + selecionado.w / 2) * vista.z, top: vista.y + (selecionado.y + oy) * vista.z - 8 }}>
          {edicao.barra(selecionado)}
        </div>
      )}
      {fantasma && (
        <div className="mm-fantasma" style={{ left: fantasma.x + 12, top: fantasma.y + 12 }} aria-hidden="true">
          {porId.get(fantasma.noId)?.texto}
        </div>
      )}
      {buscavel && <BuscaMapa aberta={busca.aberta} termo={busca.termo} indice={indiceBusca} total={achados.length} onAbrir={abrirBusca} onFechar={fecharBusca} onTermo={mudarTermo} onIr={irNaBusca} />}
      <ControleZoom zoom={vista.z} onExpandir={recolhidos.size ? () => redefinirRecolhidos([]) : undefined} onRecolher={!recolhidos.size && doTerceiroNivel().length ? () => redefinirRecolhidos(doTerceiroNivel()) : undefined} direita={margens.direita} onFator={zoomEm} onZoom={z => zoomEm(z / vista.z)} onAjustar={() => { mexeu.current = false; ajustar() }} />
    </div>
  )
}

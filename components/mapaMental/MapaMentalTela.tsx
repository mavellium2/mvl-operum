'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Maximize2, Minimize2, PanelLeftOpen, Square, SquarePen, UserRound } from 'lucide-react'
import PainelTopico from './PainelTopico'
import { useColaboracao } from './useColaboracao'
import { filtrarMeus, temResponsavel } from '@/lib/mapaMental/colaboracao'
import GlassButton from '@/components/ui/GlassButton'
import EmptyState from '@/components/ui/EmptyState'
import HistoricoMapas, { useHistoricoAberto } from './HistoricoMapas'
import { useToast } from '@/components/ui/Toast'
import { useMenuRecolhidoNaTela } from '@/hooks/useSidebarMode'
import { semQueda } from './semQueda'
import SeloTriagem from './SeloTriagem'
import MenuMapa from './MenuMapa'
import HistoricoVersoes from './HistoricoVersoes'
import ResumoTriagemPainel from './ResumoTriagemPainel'
import { enviarArquivoDoProjeto } from '@/lib/enviarArquivoProjeto'
import ImportarMapa from './ImportarMapa'
import { filtrarTriagem, type FiltroTriagem } from '@/lib/mapaMental/filtros'
import FontesDoMapa from './FontesDoMapa'
import { buscar, resumoTriagem, semDescartados } from '@/lib/mapaMental/edicao'
import MapaMentalCanvas from './MapaMentalCanvas'
import MapaMentalEditor from './MapaMentalEditor'
import FormNovoMapa, { type PedidoNovoMapa } from './FormNovoMapa'
import { markdownParaArvore, type NoMapa } from '@/lib/mapaMental/markdown'
import { excluirMapaMentalAction, listarMapasMentaisAction, obterMapaMentalAction, importarMapaAction, duplicarMapaAction } from '@/app/actions/mapaMental'
import type { FonteDisponivel, FonteUsada, MapaMentalResumo } from '@/services/mapaMentalService'
import type { OpcaoModeloIa } from '@/services/iaConfigService'
import type { EventoGeracao } from '@/app/api/projetos/[projetoId]/mapas-mentais/route'


interface Aberto { id: string | null; markdown: string; fontes: FonteUsada[]; erro: string | null; situacao: MapaMentalResumo['situacao']; versao?: string; arvore?: NoMapa }

export default function MapaMentalTela({ projetoId, fontes, mapasIniciais, podeGerar, provedor, modelos = [], podeLevarEap = false, mapaInicial, topicoInicial }: {
  projetoId: string
  fontes: FonteDisponivel[]
  mapasIniciais: MapaMentalResumo[]
  podeGerar: boolean
  /** Provedor configurado ("Anthropic (Claude) · modelo"); null = IA desligada. */
  provedor: string | null
  /** Conexões de IA para o seletor de modelo (a padrão primeiro). */
  modelos?: OpcaoModeloIa[]
  podeLevarEap?: boolean
  /** Mapa e tópico vindos do endereço (link de uma notificação). */
  mapaInicial?: string
  topicoInicial?: string
}) {
  const { toast } = useToast()
  const [mapas, setMapas] = useState(mapasIniciais)
  const [modo, setModo] = useState<'novo' | 'mapa'>(mapaInicial || (mapasIniciais.length && mapasIniciais[0].situacao !== 'GERANDO') ? 'mapa' : 'novo')
  const [aberto, setAberto] = useState<Aberto | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [aviso, setAviso] = useState('')
  const cancelar = useRef<AbortController | null>(null)

  useEffect(() => () => cancelar.current?.abort(), [])

  const atualizarLista = useCallback(async () => {
    const r = await semQueda(listarMapasMentaisAction(projetoId))
    if ('mapas' in r) setMapas(r.mapas)
  }, [projetoId])

  const abrir = useCallback(async (id: string) => {
    if (gerando) return
    setModo('mapa'); setCarregando(true); setAviso('')
    const r = await semQueda(obterMapaMentalAction(projetoId, id))
    setCarregando(false)
    if ('error' in r) { toast(r.error ?? 'Erro ao abrir o mapa mental', 'error'); return }
    setAberto({ id: r.mapa.id, markdown: r.mapa.markdown, arvore: r.mapa.arvore, fontes: r.mapa.fontes, erro: r.mapa.erro, situacao: r.mapa.situacao, versao: r.mapa.versao })
  }, [gerando, projetoId, toast])

  // Abre o mapa mais recente ao entrar na tela.
  const abriuInicial = useRef(false)
  useEffect(() => {
    const inicial = mapaInicial ?? mapasIniciais[0]?.id
    if (abriuInicial.current || modo !== 'mapa' || !inicial) return
    abriuInicial.current = true
    void abrir(inicial)
  }, [abrir, mapaInicial, mapasIniciais, modo])

  /** Pedido que o servidor não aceitou, para o formulário voltar como estava. */
  const [recusado, setRecusado] = useState<PedidoNovoMapa | null>(null)
  const gerar = async (pedido: PedidoNovoMapa) => {
    if (gerando) return
    const controle = new AbortController()
    cancelar.current = controle
    let idGerado: string | null = null
    setRecusado(null)
    setGerando(true); setAviso(''); setModo('mapa')
    setAberto({ id: null, markdown: '', fontes: [], erro: null, situacao: 'GERANDO' })
    try {
      const res = await fetch(`/api/projetos/${projetoId}/mapas-mentais`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pedido), signal: controle.signal,
      })
      if (!res.ok || !res.body) {
        const msg = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Não foi possível gerar o mapa mental.'
        setRecusado(pedido); setAberto(null); setModo('novo'); toast(msg, 'error')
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
          } else if (e.t === 'aviso') {
            setAviso(e.v)
            toast(e.v, 'warning')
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
        const r = await semQueda(obterMapaMentalAction(projetoId, mapaId))
        if ('mapa' in r) setAberto(a => a && a.id === mapaId ? { ...a, markdown: r.mapa.markdown, arvore: r.mapa.arvore, situacao: r.mapa.situacao, erro: r.mapa.erro, versao: r.mapa.versao } : a)
      }
    }
  }

  const excluir = async (id: string) => {
    const r = await semQueda(excluirMapaMentalAction(projetoId, id))
    if ('error' in r) { toast(r.error ?? 'Erro ao excluir', 'error'); return }
    setMapas(m => m.filter(x => x.id !== id))
    if (aberto?.id === id) { setAberto(null); setModo('novo') }
  }

  // Durante a geração, o mapa vem do texto que chega; depois, da árvore gravada (com estilo e triagem).
  const [enviadas, setEnviadas] = useState<FonteDisponivel[]>([])
  const enviarPdf = async (arquivo: File): Promise<string | null> => {
    if (arquivo.size > 20 * 1024 * 1024 || !/\.pdf$/i.test(arquivo.name)) { toast('Envie um PDF de até 20 MB.', 'error'); return null }
    try {
      const id = `arquivo:${await enviarArquivoDoProjeto(projetoId, 'PESQUISAS', arquivo, 'application/pdf')}`
      setEnviadas(f => [...f, { id, tipo: 'ARQUIVO', grupo: 'PDFs de Pesquisas', titulo: arquivo.name, padrao: false, caracteres: 0, tamanho: arquivo.size }])
      toast('PDF enviado para Pesquisas.', 'success')
      return id
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível enviar o PDF.', 'error')
      return null
    }
  }

  const importar = async (markdown: string) => {
    const r = await semQueda(importarMapaAction(projetoId, markdown))
    if (!('mapaId' in r) || !r.mapaId) { toast(('error' in r && r.error) || 'Erro ao importar o mapa', 'error'); return }
    await atualizarLista()
    await abrir(r.mapaId)
    toast('Mapa importado.', 'success')
  }
  const duplicar = async (id: string) => {
    const r = await semQueda(duplicarMapaAction(projetoId, id))
    if (!('mapaId' in r) || !r.mapaId) { toast(('error' in r && r.error) || 'Erro ao duplicar o mapa', 'error'); return }
    await atualizarLista()
    await abrir(r.mapaId)
    toast('Cópia criada.', 'success')
  }
  const botaoImportar = (className: string) => podeGerar ? <ImportarMapa variant="ghost" className={className} disabled={gerando} onTexto={t => void importar(t)} onErro={m => toast(m, 'error')} /> : null

  const raiz = useMemo(() => aberto ? (!gerando && aberto.arvore) || markdownParaArvore(aberto.markdown, gerando ? 'Lendo as fontes…' : 'Mapa mental') : null, [aberto, gerando])
  const [ocultarDescartados, setOcultarDescartados] = useState(false)
  const [filtro, setFiltro] = useState<FiltroTriagem>('tudo')
  const [painelLeitura, setPainelLeitura] = useState<'historico' | 'resumo' | 'fontes' | null>(null)
  const [fontesDestaque, setFontesDestaque] = useState<string[]>([])
  const titulosFontes = useMemo(() => Object.fromEntries((aberto?.fontes ?? []).map(f => [f.ref, f.titulo])), [aberto?.fontes])

  // Tela cheia: o mapa cobre a janela (esconde o menu do Operum) e o navegador entra em tela
  // cheia na página inteira, para os menus em portal (seletor, idiomas) continuarem visíveis.
  const [foco, setFoco] = useState(false)
  useEffect(() => {
    const sair = () => { if (!document.fullscreenElement) setFoco(false) }
    document.addEventListener('fullscreenchange', sair)
    return () => document.removeEventListener('fullscreenchange', sair)
  }, [])
  useEffect(() => {
    if (!foco) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement && !e.defaultPrevented) setFoco(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [foco])
  const alternarFoco = () => {
    if (foco) { setFoco(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) }
    else { setFoco(true); void document.documentElement.requestFullscreen?.().catch(() => {}) }
  }

  const editando = modo === 'mapa' && !carregando && !gerando && podeGerar && !!aberto?.id && !!aberto.versao && !!aberto.arvore
  // Na leitura (sem edição), a pessoa vê notas e responsáveis e pode comentar; o editor tem o próprio painel.
  const colab = useColaboracao(projetoId, modo === 'mapa' && !gerando && !editando ? aberto?.id ?? null : null)
  const [topicoLeitura, setTopicoLeitura] = useState<string | null>(topicoInicial ?? null)
  const [soMeus, setSoMeus] = useState(false)
  const usuarioId = colab.dados?.usuarioId
  const visivelLeitura = useMemo(() => {
    if (!raiz) return null
    const triada = filtrarTriagem(ocultarDescartados ? semDescartados(raiz) : raiz, filtro)
    return soMeus && usuarioId ? filtrarMeus(triada, usuarioId) : triada
  }, [raiz, ocultarDescartados, filtro, soMeus, usuarioId])
  const noLeitura = raiz && topicoLeitura && !gerando ? buscar(raiz, topicoLeitura) : null

  // O mapa precisa de largura: o menu do Operum fica recolhido enquanto esta tela está aberta.
  useMenuRecolhidoNaTela()

  const tituloAtual = modo === 'novo' ? 'Novo mapa' : mapas.find(m => m.id === aberto?.id)?.titulo ?? (gerando ? 'Gerando…' : 'Mapa mental')
  // Histórico lateral (como o do ChatGPT e do Gemini), que se recolhe como o menu do Operum.
  const [historicoAberto, setHistoricoAberto] = useHistoricoAberto()
  const podeCriar = podeGerar && !!provedor
  const novoMapa = () => { setModo('novo'); setAberto(null) }
  /** Início da barra do topo: com o histórico recolhido, abrir e Novo mapa ficam aqui. */
  const seletor = (
    <span className="flex min-w-0 items-center gap-1">
      {!historicoAberto && (
        <>
          <GlassButton variant="icon" className="h-8 w-8" aria-label="Abrir a lista de mapas" title="Abrir a lista de mapas" aria-expanded={false} aria-controls="mm-historico" onClick={() => setHistoricoAberto(true)}>
            <PanelLeftOpen size={16} aria-hidden="true" />
          </GlassButton>
          {podeCriar && modo !== 'novo' && (
            <GlassButton variant="icon" className="h-8 w-8" aria-label="Novo mapa" title="Novo mapa" disabled={gerando} onClick={novoMapa}>
              <SquarePen size={15} aria-hidden="true" />
            </GlassButton>
          )}
        </>
      )}
      <span className="mm-topo__titulo" title={tituloAtual}>{tituloAtual}</span>
    </span>
  )
  const botaoFoco = (
    <GlassButton variant="icon" className="h-8 w-8" aria-pressed={foco} aria-label={foco ? 'Sair da tela cheia' : 'Tela cheia'} title={foco ? 'Sair da tela cheia (Esc)' : 'Tela cheia'} onClick={alternarFoco}>
      {foco ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
    </GlassButton>
  )
  const aviso_ = gerando ? `Gerando com ${provedor ?? 'a IA'}… os ramos aparecem conforme chegam.${aviso ? ` ${aviso}` : ''}`
    : aberto?.erro ? `A geração falhou: ${aberto.erro}`
    : aberto?.situacao === 'CANCELADO' ? 'Geração cancelada: o mapa mostra só o que chegou.'
    : aviso

  return (
    <section className={`mm-tela ${foco ? 'mm-tela--foco' : ''}`} aria-label="Mapa mental">
      {/* Um só card: histórico e mapa dividem a moldura, separados por uma linha (como no ChatGPT). */}
      <div className="mm-tela__card">
      {historicoAberto && (
        <HistoricoMapas
          mapas={mapas} atualId={modo === 'mapa' ? aberto?.id ?? null : null} bloqueado={gerando} podeCriar={podeCriar}
          onAbrir={id => void abrir(id)} onNovo={novoMapa} onExcluir={podeGerar ? excluir : undefined}
          onFechar={() => setHistoricoAberto(false)}
          importar={botaoImportar('glass-button--small mb-2 justify-start')}
        />
      )}
      <div className="mm-tela__principal">
      {modo === 'novo' ? (
        <div className="mm-tela-novo">
          <div className="mm-tela-novo__topo">
            {seletor}
            {mapas.length > 0 && (
              <GlassButton variant="ghost" className="glass-button--small" onClick={() => void abrir(mapas[0].id)}><ArrowLeft size={14} aria-hidden="true" /> Voltar ao mapa</GlassButton>
            )}
            <span className="flex-1" />
            {!historicoAberto && botaoImportar('glass-button--small')}
            {botaoFoco}
          </div>
          {!provedor ? (
            <div className="grid flex-1 place-items-center"><EmptyState heading="A IA não está configurada" subtext="Peça ao administrador ou ao gerente do projeto para conectar um provedor (Claude, OpenAI, Gemini, Ollama…) no menu Inteligência artificial do projeto." /></div>
          ) : !podeGerar ? (
            <div className="grid flex-1 place-items-center"><EmptyState heading="Sem permissão para gerar mapas" subtext="Gerar mapas mentais exige a permissão de editar documentos do projeto." /></div>
          ) : (
            <FormNovoMapa fontes={[...fontes, ...enviadas]} modelos={modelos} gerando={gerando} onGerar={p => void gerar(p)} onEnviarPdf={enviarPdf} inicial={recusado} />
          )}
        </div>
      ) : carregando || !raiz ? (
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 px-3 py-2">{seletor}<span className="flex-1" />{botaoFoco}</div>
          <p className="grid flex-1 place-items-center text-sm text-[var(--ap-muted,#64748b)]">{carregando ? 'Abrindo o mapa…' : 'Escolha um mapa.'}</p>
        </div>
      ) : !gerando && podeGerar && aberto?.id && aberto.versao && aberto.arvore ? (
        <MapaMentalEditor
          key={`${aberto.id}:${aberto.versao}`}
          projetoId={projetoId}
          mapaId={aberto.id}
          arvoreInicial={aberto.arvore}
          versaoInicial={aberto.versao}
          titulosFontes={titulosFontes}
          provedor={provedor}
          cabecalho={seletor}
          telaCheia={{ ativa: foco, alternar: alternarFoco }}
          podeLevarEap={podeLevarEap}
          aviso={aviso_ || undefined}
          onTituloAlterado={titulo => setMapas(ms => ms.map(m => (m.id === aberto.id ? { ...m, titulo } : m)))}
          onRecarregar={() => void abrir(aberto.id!)}
          onDuplicar={() => void duplicar(aberto.id!)}
          topicoInicial={aberto.id === mapaInicial ? topicoInicial : null}
        />
      ) : (
        <div className="mm-editor">
          <div className="mm-topo">
            {seletor}
            {aviso_ && <span role="status" className="mm-topo__aviso">{aviso_}</span>}
            {gerando && (
              <GlassButton variant="danger" className="glass-button--small" onClick={() => cancelar.current?.abort()}>
                <Square size={13} aria-hidden="true" /> Cancelar
              </GlassButton>
            )}
            <span className="flex-1" />
            {gerando || !aberto?.id ? botaoFoco : (
              <>
                {usuarioId && temResponsavel(raiz, usuarioId) && (
                  <GlassButton variant="ghost" className="glass-button--small" aria-pressed={soMeus} title="Mostrar só os tópicos sob minha responsabilidade" onClick={() => setSoMeus(v => !v)}>
                    <UserRound size={14} aria-hidden="true" /> Meus tópicos
                  </GlassButton>
                )}
                <SeloTriagem triagem={resumoTriagem(raiz)} ocultar={ocultarDescartados} onOcultar={setOcultarDescartados} filtro={filtro} onFiltro={setFiltro} onResumo={() => setPainelLeitura('resumo')} />
                <MenuMapa arvore={raiz} telaCheia={{ ativa: foco, alternar: alternarFoco }} onHistorico={() => setPainelLeitura('historico')} onFontes={aberto.fontes.length ? () => { setFontesDestaque([]); setPainelLeitura('fontes') } : undefined} />
              </>
            )}
          </div>
          {painelLeitura === 'fontes' && aberto?.id && <FontesDoMapa projetoId={projetoId} mapaId={aberto.id} arvore={raiz} destaque={fontesDestaque} onFechar={() => setPainelLeitura(null)} />}
          {painelLeitura === 'resumo' && <ResumoTriagemPainel arvore={raiz} onFechar={() => setPainelLeitura(null)} />}
          {painelLeitura === 'historico' && aberto?.id && <HistoricoVersoes projetoId={projetoId} mapaId={aberto.id} versaoMapa={aberto.versao ?? ''} onFechar={() => setPainelLeitura(null)} onRestaurado={() => { setPainelLeitura(null); void abrir(aberto.id!) }} />}
          <div className="mm-area">
            {noLeitura && (
              <PainelTopico no={noLeitura} colaboracao={colab.dados} onComentar={(texto, mencionados) => colab.comentar(noLeitura.id, texto, mencionados)} onExcluirComentario={colab.excluir} onFechar={() => setTopicoLeitura(null)} />
            )}
            <MapaMentalCanvas key={aberto?.id ?? 'gerando'} recolherGrandes buscavel={!gerando} onVerFontes={!gerando && aberto?.id ? refs => { setFontesDestaque(refs); setPainelLeitura('fontes') } : undefined} raiz={visivelLeitura!} comentarios={colab.contagem} topicoAberto={topicoLeitura} onAbrirTopico={!gerando && aberto?.id ? id => { setPainelLeitura(null); setTopicoLeitura(id); void colab.recarregar() } : undefined} titulosFontes={titulosFontes} gerando={gerando} className="h-full" />
          </div>
        </div>
      )}
      </div>
      </div>
    </section>
  )
}

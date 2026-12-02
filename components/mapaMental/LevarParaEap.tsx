'use client'

import './levar-eap.css'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, CircleCheck, CornerDownRight, FolderTree, Info, Layers, ListChecks, SquareKanban, TriangleAlert, Undo2 } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import GlassButton from '@/components/ui/GlassButton'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import Select from '@/components/ui/Select'
import { levarMapaParaEapAction, previaEapMapaAction } from '@/app/actions/mapaMental'
import { semQueda } from './semQueda'
import { OPCOES_PADRAO, type ItemPlano, type OpcoesEap } from '@/lib/mapaMental/eapPlano'
import type { PreviaEap, ResultadoEap } from '@/services/mapaEapService'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const contarCards = (i: ItemPlano): number => (i.acao === 'card' ? 1 : 0) + i.filhos.reduce((s, f) => s + contarCards(f), 0)

const TIPO = {
  item: { Icone: FolderTree, rotulo: 'Item da EAP' },
  card: { Icone: SquareKanban, rotulo: 'Vira card' },
  existente: { Icone: CircleCheck, rotulo: 'Já existe na EAP' },
  fase: { Icone: Layers, rotulo: 'Fase e sprint' },
} as const

/**
 * "Levar para a EAP": prévia do que será criado e confirmação (SDD mapa-mental-eap, E1).
 * Só acrescenta; a IA não participa.
 */
export default function LevarParaEap({ projetoId, mapaId, onFechar, onLevado }: {
  projetoId: string
  mapaId: string
  onFechar: () => void
  /** Depois de levar, ao fechar: o mapa precisa ser recarregado (ganhou o vínculo com a EAP). */
  onLevado: () => void
}) {
  const [opcoes, setOpcoes] = useState<OpcoesEap>(OPCOES_PADRAO)
  const [tirados, setTirados] = useState<{ id: string; titulo: string }[]>([])
  const [fechadas, setFechadas] = useState<Set<string>>(() => new Set())
  const [previa, setPrevia] = useState<PreviaEap | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState<ResultadoEap | null>(null)
  const pedido = useRef(0)

  const carregar = useCallback(async (o: OpcoesEap) => {
    const meu = ++pedido.current
    const r = await semQueda(previaEapMapaAction(projetoId, mapaId, o))
    if (meu !== pedido.current) return
    setCarregando(false)
    if ('previa' in r) setPrevia(r.previa)
    else { setPrevia(null); setErro(r.error ?? 'Não foi possível montar a prévia.') }
  }, [projetoId, mapaId])

  const abriu = useRef(false)
  useEffect(() => {
    if (abriu.current) return
    abriu.current = true
    void carregar(OPCOES_PADRAO)
  }, [carregar])

  const mudar = (parte: Partial<OpcoesEap>) => {
    const novas = { ...opcoes, ...parte }
    setOpcoes(novas); setCarregando(true); setErro('')
    void carregar(novas)
  }

  const tirar = (item: ItemPlano) => {
    setTirados(t => [...t, { id: item.mapaId, titulo: item.titulo }])
    mudar({ excluidos: [...opcoes.excluidos, item.mapaId] })
  }
  const devolver = (id: string) => {
    setTirados(t => t.filter(x => x.id !== id))
    mudar({ excluidos: opcoes.excluidos.filter(x => x !== id) })
  }

  const itens = previa?.plano.itens ?? []
  const fasesNovas = itens.filter(i => i.acao === 'fase')
  const moverFase = (id: string, delta: -1 | 1) => {
    const ids = fasesNovas.map(f => f.mapaId)
    const i = ids.indexOf(id), j = i + delta
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    mudar({ ordemFases: ids })
  }
  const alternarFase = (id: string) => setFechadas(atual => {
    const novas = new Set(atual)
    if (novas.has(id)) novas.delete(id)
    else novas.add(id)
    return novas
  })
  const todasFechadas = itens.length > 0 && itens.every(i => fechadas.has(i.mapaId))

  const levar = async () => {
    if (!previa || enviando) return
    setEnviando(true); setErro('')
    const r = await semQueda(levarMapaParaEapAction(projetoId, mapaId, opcoes, previa.versaoEap, previa.versaoMapa))
    setEnviando(false)
    if ('resultado' in r && r.resultado) { setResultado(r.resultado); return }
    setErro(r.error ?? 'Não foi possível levar para a EAP.')
    if (r.conflito) { setCarregando(true); void carregar(opcoes) }
  }

  const fechar = () => { if (enviando) return; if (resultado) onLevado(); onFechar() }

  const marcador = (item: ItemPlano) => item.acao !== 'existente'
    // checkbox nativo: controle de outra natureza (exceção prevista em AGENTS.md)
    ? <input type="checkbox" className="le-check" checked aria-label={`Levar "${item.titulo}"`} disabled={carregando || enviando} onChange={() => tirar(item)} />
    : <span className="le-check le-check--vazio" aria-hidden="true" />

  const etiquetas = (item: ItemPlano) => (
    <>
      {item.estrutura && item.acao !== 'existente' && <span className="le-selo le-selo--estrutura" title="Não foi aprovado: entra para manter a hierarquia">estrutura</span>}
      {item.checklist && <span className="le-selo le-selo--checklist" title={item.checklist}><ListChecks size={11} aria-hidden="true" /> checklist</span>}
      {item.acao === 'existente' && <span className="le-selo">{item.jaLevado ? 'já levado' : 'já existe'}</span>}
    </>
  )

  const renderItem = (item: ItemPlano) => {
    const { Icone, rotulo } = TIPO[item.acao]
    return (
      <li key={item.mapaId} role="treeitem" aria-selected={false} aria-level={item.nivel - 1}>
        <div className="le-linha" data-acao={item.acao}>
          {marcador(item)}
          <span className="le-tipo" data-acao={item.acao} title={rotulo}><Icone size={13} aria-hidden="true" /><span className="sr-only">{rotulo}</span></span>
          <code className="le-codigo">{item.codigo}</code>
          <span className="le-titulo">{item.titulo}</span>
          {etiquetas(item)}
        </div>
        {item.filhos.length > 0 && <ul role="group">{item.filhos.map(renderItem)}</ul>}
      </li>
    )
  }

  const renderFase = (fase: ItemPlano) => {
    const posicao = fasesNovas.findIndex(f => f.mapaId === fase.mapaId)
    const aberta = !fechadas.has(fase.mapaId)
    const cards = contarCards(fase)
    return (
      <li key={fase.mapaId} role="treeitem" aria-selected={false} aria-level={1} aria-expanded={aberta} className="le-fase" data-acao={fase.acao}>
        <div className="le-fase__topo">
          {marcador(fase)}
          <code className="le-codigo le-codigo--fase">{fase.codigo}</code>
          <div className="le-fase__nome">
            <p>{fase.titulo}</p>
            <span>{fase.acao === 'fase' ? 'Fase nova com sprint' : 'Fase que já existe: os itens entram nela'} · {plural(cards, 'card novo', 'cards novos')}</span>
          </div>
          {etiquetas(fase)}
          {fase.filhos.length > 0 && (
            <GlassButton variant="icon" className="le-botao" aria-label={`${aberta ? 'Recolher' : 'Expandir'} "${fase.titulo}"`} onClick={() => alternarFase(fase.mapaId)}>
              <ChevronDown size={15} aria-hidden="true" className="le-seta" data-aberta={aberta || undefined} />
            </GlassButton>
          )}
        </div>
        {fase.acao === 'fase' && previa && (
          <div className="le-fase__posicao">
            <CornerDownRight size={13} aria-hidden="true" />
            <div className="le-fase__select">
              <Select compact searchable={false} ariaLabel={`Onde inserir "${fase.titulo}"`} value={opcoes.inserirDepois[fase.mapaId] ?? 'fim'} disabled={carregando || enviando}
                onChange={v => {
                  const inserirDepois = { ...opcoes.inserirDepois }
                  if (!v || v === 'fim') delete inserirDepois[fase.mapaId]
                  else inserirDepois[fase.mapaId] = v
                  mudar({ inserirDepois })
                }}
                options={[{ value: 'fim', label: 'Entra no fim da EAP' }, ...previa.fasesExistentes.map(f => ({ value: f.id, label: `Entra depois de ${f.codigo} ${f.titulo}` }))]} />
            </div>
            <GlassButton variant="icon" className="le-botao" aria-label={`Subir "${fase.titulo}" entre as fases novas`} title="Subir" disabled={carregando || enviando || posicao <= 0} onClick={() => moverFase(fase.mapaId, -1)}><ArrowUp size={13} aria-hidden="true" /></GlassButton>
            <GlassButton variant="icon" className="le-botao" aria-label={`Descer "${fase.titulo}" entre as fases novas`} title="Descer" disabled={carregando || enviando || posicao >= fasesNovas.length - 1} onClick={() => moverFase(fase.mapaId, 1)}><ArrowDown size={13} aria-hidden="true" /></GlassButton>
          </div>
        )}
        {aberta && fase.filhos.length > 0 && <ul role="group" className="le-fase__itens">{fase.filhos.map(renderItem)}</ul>}
      </li>
    )
  }

  const r = previa?.plano.resumo
  return (
    <Drawer isOpen onClose={fechar} title="Levar para a EAP" width="w-[720px]">
      {resultado ? (
        <div className="le-sucesso" role="status">
          <span className="le-sucesso__icone" aria-hidden="true"><CircleCheck size={30} /></span>
          <p className="le-sucesso__titulo">Levado para a EAP</p>
          <p className="le-sucesso__texto">{plural(resultado.criacoes, 'item criado', 'itens criados')}: {plural(resultado.fases, 'fase', 'fases')}, {plural(resultado.cards, 'card', 'cards')}.</p>
          {!resultado.sincronizado && <p className="le-aviso"><TriangleAlert size={15} aria-hidden="true" /> Os itens estão na EAP, mas as sprints e os cards ainda não foram criados. Abra a EAP e use &quot;Sincronizar agora&quot;.</p>}
          <div className="le-sucesso__acoes">
            <Link href={`/projetos/${projetoId}/wbs`} className="le-link">Abrir a EAP</Link>
            <Link href={`/projetos/${projetoId}/sprints`} className="le-link le-link--secundario">Abrir as sprints</Link>
            <GlassButton variant="ghost" onClick={fechar}>Voltar ao mapa</GlassButton>
          </div>
        </div>
      ) : (
        <form className="form-layout le-form" aria-busy={carregando || enviando} onSubmit={e => { e.preventDefault(); void levar() }}>
          <FormBody>
            {/* O respiro fica neste contêiner: FormBody define o próprio padding. */}
            <div className="le-corpo">
              <p className="le-intro">Os ramos principais viram <strong>fases</strong> (cada uma com sua sprint) e as folhas viram <strong>cards</strong>. Nada que já existe é apagado ou alterado.</p>

              <section className="le-opcoes" aria-label="Opções">
                <GlassSegmentedControl variant="compact" className="!mb-0" label="O que incluir" value={opcoes.incluir} onChange={v => mudar({ incluir: v })}
                  options={[{ value: 'aprovados', label: 'Só os marcados "entra"' }, { value: 'todos', label: 'Também os não analisados' }]} />
                <div className="le-opcoes__nivel">
                  <span>Detalhar até</span>
                  <div className="w-48">
                    <Select compact searchable={false} ariaLabel="Nível máximo do mapa" value={String(opcoes.nivelMaximo)} onChange={v => mudar({ nivelMaximo: Number(v ?? 0) })}
                      options={[{ value: '0', label: 'o último nível' }, { value: '2', label: 'o 2º nível do mapa' }, { value: '3', label: 'o 3º nível do mapa' }, { value: '4', label: 'o 4º nível do mapa' }]} />
                  </div>
                  {opcoes.nivelMaximo > 0 && <span className="le-opcoes__dica">o que passar vira checklist no card</span>}
                </div>
              </section>

              {r && r.criacoes > 0 && (
                <dl className="le-resumo">
                  <div><dt>Fases e sprints</dt><dd>{r.fases}</dd></div>
                  <div><dt>Cards</dt><dd>{r.cards}</dd></div>
                  <div><dt>Itens intermediários</dt><dd>{r.itens}</dd></div>
                  <div data-apagado={!r.existentes || undefined}><dt>Já existem</dt><dd>{r.existentes}</dd></div>
                </dl>
              )}

              {previa?.plano.bloqueio && <p role="alert" className="le-aviso le-aviso--erro"><TriangleAlert size={15} aria-hidden="true" /> {previa.plano.bloqueio}</p>}
              {erro && <p role="alert" className="le-aviso le-aviso--erro"><TriangleAlert size={15} aria-hidden="true" /> {erro}</p>}
              {r && r.renumerados > 0 && previa?.plano.avisos.filter(a => a.includes('de código')).map(a => <p key={a} className="le-aviso"><TriangleAlert size={15} aria-hidden="true" /> {a}</p>)}
              {!!previa?.plano.avisos.filter(a => !a.includes('de código')).length && (
                <details className="le-observacoes">
                  <summary><Info size={14} aria-hidden="true" /> {plural(previa.plano.avisos.filter(a => !a.includes('de código')).length, 'observação', 'observações')} sobre esta importação</summary>
                  <ul>{previa.plano.avisos.filter(a => !a.includes('de código')).map(a => <li key={a}>{a}</li>)}</ul>
                </details>
              )}

              {carregando && !previa ? <p className="le-carregando">Montando a prévia…</p>
                : previa && (itens.length ? (
                  <section>
                    <div className="le-cabecalho">
                      <h3>Como vai ficar na EAP</h3>
                      <GlassButton variant="ghost" className="glass-button--small" onClick={() => setFechadas(todasFechadas ? new Set() : new Set(itens.map(i => i.mapaId)))}>
                        {todasFechadas ? 'Expandir tudo' : 'Recolher tudo'}
                      </GlassButton>
                    </div>
                    <ul role="tree" aria-label="Prévia do que vai para a EAP" className="le-arvore" data-carregando={carregando || undefined}>{itens.map(renderFase)}</ul>
                  </section>
                ) : (
                  <div className="le-vazio">
                    <span aria-hidden="true"><ListChecks size={28} /></span>
                    <p className="le-vazio__titulo">Nada marcado para levar ainda</p>
                    <p>Marque no mapa o que entra no projeto (clique no tópico e use ✓ ou a tecla M; marcar um ramo leva o que está abaixo), ou leve também o que ainda não foi analisado.</p>
                    {opcoes.incluir === 'aprovados' && <GlassButton variant="primary" onClick={() => mudar({ incluir: 'todos' })} disabled={carregando}>Incluir os não analisados</GlassButton>}
                  </div>
                ))}

              {tirados.length > 0 && (
                <div className="le-tirados">
                  <p>Tirados desta importação</p>
                  <ul>{tirados.map(t => <li key={t.id}><GlassButton variant="ghost" className="glass-button--small" onClick={() => devolver(t.id)}><Undo2 size={12} aria-hidden="true" /> {t.titulo}</GlassButton></li>)}</ul>
                </div>
              )}
            </div>
          </FormBody>
          <FormActions className="le-rodape">
            <p className="le-rodape__legenda" aria-hidden="true">
              <span><FolderTree size={12} /> item</span><span><SquareKanban size={12} /> card</span>
            </p>
            <GlassButton variant="ghost" onClick={fechar} disabled={enviando}>Cancelar</GlassButton>
            <GlassButton type="submit" variant="primary" disabled={!r?.criacoes || !!previa?.plano.bloqueio || carregando || enviando}>
              {enviando ? 'Levando…' : r?.criacoes ? `Levar ${plural(r.criacoes, 'item', 'itens')}` : 'Levar para a EAP'}
            </GlassButton>
          </FormActions>
        </form>
      )}
    </Drawer>
  )
}

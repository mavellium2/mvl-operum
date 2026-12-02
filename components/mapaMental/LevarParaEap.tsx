'use client'

import './levar-eap.css'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CircleCheck, TriangleAlert, Undo2 } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import GlassButton from '@/components/ui/GlassButton'
import GlassSegmentedControl from '@/components/ui/GlassSegmentedControl'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import Select from '@/components/ui/Select'
import { levarMapaParaEapAction, previaEapMapaAction } from '@/app/actions/mapaMental'
import { OPCOES_PADRAO, type ItemPlano, type OpcoesEap } from '@/lib/mapaMental/eapPlano'
import type { PreviaEap, ResultadoEap } from '@/services/mapaEapService'

const ROTULO_ACAO: Record<ItemPlano['acao'], string> = { fase: 'nova fase e sprint', item: 'novo item', card: 'novo card', existente: 'já existe' }
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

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
  const [previa, setPrevia] = useState<PreviaEap | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState<ResultadoEap | null>(null)
  const pedido = useRef(0)

  const carregar = useCallback(async (o: OpcoesEap) => {
    const meu = ++pedido.current
    const r = await previaEapMapaAction(projetoId, mapaId, o)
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

  const fasesNovas = previa?.plano.itens.filter(i => i.acao === 'fase') ?? []
  const moverFase = (id: string, delta: -1 | 1) => {
    const ids = fasesNovas.map(f => f.mapaId)
    const i = ids.indexOf(id), j = i + delta
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    mudar({ ordemFases: ids })
  }

  const levar = async () => {
    if (!previa || enviando) return
    setEnviando(true); setErro('')
    const r = await levarMapaParaEapAction(projetoId, mapaId, opcoes, previa.versaoEap, previa.versaoMapa)
    setEnviando(false)
    if ('resultado' in r && r.resultado) { setResultado(r.resultado); return }
    setErro(r.error ?? 'Não foi possível levar para a EAP.')
    if (r.conflito) { setCarregando(true); void carregar(opcoes) }
  }

  const fechar = () => { if (enviando) return; if (resultado) onLevado(); onFechar() }

  const renderItem = (item: ItemPlano) => {
    const posicao = fasesNovas.findIndex(f => f.mapaId === item.mapaId)
    return (
      <li key={item.mapaId} role="treeitem" aria-selected={false} aria-level={item.nivel - 1}>
        <div className="le-item" data-acao={item.acao}>
          {item.acao !== 'existente' ? (
            // checkbox nativo: controle de outra natureza (exceção prevista em AGENTS.md)
            <input type="checkbox" checked aria-label={`Levar "${item.titulo}"`} disabled={carregando || enviando} onChange={() => tirar(item)} />
          ) : <span className="le-item__vazio" aria-hidden="true" />}
          <code className="le-item__codigo">{item.codigo}</code>
          <span className="le-item__titulo">{item.titulo}</span>
          {item.estrutura && item.acao !== 'existente' && <span className="le-selo le-selo--estrutura" title="Não foi aprovado: entra para manter a hierarquia">estrutura</span>}
          {item.checklist && <span className="le-selo" title={item.checklist}>com checklist</span>}
          <span className="le-selo" data-acao={item.acao}>{item.acao === 'existente' && item.jaLevado ? 'já levado' : ROTULO_ACAO[item.acao]}</span>
        </div>
        {item.acao === 'fase' && previa && (
          <div className="le-fase">
            <div className="le-fase__select">
              <Select compact searchable={false} ariaLabel={`Onde inserir "${item.titulo}"`} value={opcoes.inserirDepois[item.mapaId] ?? 'fim'} disabled={carregando || enviando}
                onChange={v => {
                  const inserirDepois = { ...opcoes.inserirDepois }
                  if (!v || v === 'fim') delete inserirDepois[item.mapaId]
                  else inserirDepois[item.mapaId] = v
                  mudar({ inserirDepois })
                }}
                options={[{ value: 'fim', label: 'Inserir no fim' }, ...previa.fasesExistentes.map(f => ({ value: f.id, label: `Inserir depois de ${f.codigo} ${f.titulo}` }))]} />
            </div>
            <GlassButton variant="icon" className="h-7 w-7" aria-label={`Subir "${item.titulo}" entre as fases novas`} title="Subir" disabled={carregando || enviando || posicao <= 0} onClick={() => moverFase(item.mapaId, -1)}><ArrowUp size={13} aria-hidden="true" /></GlassButton>
            <GlassButton variant="icon" className="h-7 w-7" aria-label={`Descer "${item.titulo}" entre as fases novas`} title="Descer" disabled={carregando || enviando || posicao >= fasesNovas.length - 1} onClick={() => moverFase(item.mapaId, 1)}><ArrowDown size={13} aria-hidden="true" /></GlassButton>
          </div>
        )}
        {item.filhos.length > 0 && <ul role="group">{item.filhos.map(renderItem)}</ul>}
      </li>
    )
  }

  const r = previa?.plano.resumo
  return (
    <Drawer isOpen onClose={fechar} title="Levar para a EAP" width="w-[640px]">
      {resultado ? (
        <div className="grid gap-4 p-6" role="status">
          <p className="flex items-center gap-2 text-base font-semibold text-emerald-700"><CircleCheck size={20} aria-hidden="true" /> Levado para a EAP</p>
          <p className="text-sm text-slate-700">{plural(resultado.criacoes, 'item criado', 'itens criados')}: {plural(resultado.fases, 'fase', 'fases')}, {plural(resultado.cards, 'card', 'cards')}.</p>
          {!resultado.sincronizado && <p className="le-aviso"><TriangleAlert size={15} aria-hidden="true" /> Os itens estão na EAP, mas as sprints e os cards ainda não foram criados. Abra a EAP e use &quot;Sincronizar agora&quot;.</p>}
          <div className="flex flex-wrap gap-2">
            <Link href={`/projetos/${projetoId}/wbs`} className="le-link">Abrir a EAP</Link>
            <Link href={`/projetos/${projetoId}/sprints`} className="le-link">Abrir as sprints</Link>
            <GlassButton variant="ghost" onClick={fechar}>Voltar ao mapa</GlassButton>
          </div>
        </div>
      ) : (
        <form className="form-layout h-full" aria-busy={carregando || enviando} onSubmit={e => { e.preventDefault(); void levar() }}>
          <FormBody className="space-y-4 px-5 pt-4">
            <p className="text-sm text-slate-600">Os ramos principais viram fases (cada uma com sua sprint) e as folhas viram cards. Nada que já existe é apagado ou alterado.</p>
            <GlassSegmentedControl variant="compact" label="O que incluir" value={opcoes.incluir} onChange={v => mudar({ incluir: v })}
              options={[{ value: 'aprovados', label: 'Só os marcados "entra"' }, { value: 'todos', label: 'Também os não analisados' }]} />
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span>Levar até o</span>
              <div className="w-44">
                <Select compact searchable={false} ariaLabel="Nível máximo do mapa" value={String(opcoes.nivelMaximo)} onChange={v => mudar({ nivelMaximo: Number(v ?? 0) })}
                  options={[{ value: '0', label: 'último nível' }, { value: '2', label: '2º nível do mapa' }, { value: '3', label: '3º nível do mapa' }, { value: '4', label: '4º nível do mapa' }]} />
              </div>
              {opcoes.nivelMaximo > 0 && <span className="text-xs text-slate-500">O que passar vira checklist no card.</span>}
            </div>

            {previa?.plano.bloqueio && <p role="alert" className="le-aviso le-aviso--erro"><TriangleAlert size={15} aria-hidden="true" /> {previa.plano.bloqueio}</p>}
            {previa?.plano.avisos.map(a => <p key={a} className="le-aviso"><TriangleAlert size={15} aria-hidden="true" /> {a}</p>)}
            {erro && <p role="alert" className="le-aviso le-aviso--erro"><TriangleAlert size={15} aria-hidden="true" /> {erro}</p>}

            {carregando && !previa ? <p className="text-sm text-slate-500">Montando a prévia…</p>
              : previa && (previa.plano.itens.length ? (
                <ul role="tree" aria-label="Prévia do que vai para a EAP" className="le-arvore" data-carregando={carregando || undefined}>{previa.plano.itens.map(renderItem)}</ul>
              ) : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">Nenhum tópico para levar. Marque no mapa o que entra no projeto (tecla M) ou inclua os não analisados.</p>)}

            {tirados.length > 0 && (
              <div className="text-xs text-slate-500">
                <p className="mb-1 font-semibold">Tirados desta importação</p>
                <ul className="flex flex-wrap gap-1.5">
                  {tirados.map(t => <li key={t.id}><GlassButton variant="ghost" className="glass-button--small" onClick={() => devolver(t.id)}><Undo2 size={12} aria-hidden="true" /> {t.titulo}</GlassButton></li>)}
                </ul>
              </div>
            )}
          </FormBody>
          <FormActions className="px-5">
            <p className="mr-auto text-xs text-slate-500" role="status">
              {r ? `${plural(r.fases, 'fase nova', 'fases novas')}, ${plural(r.cards, 'card', 'cards')}, ${plural(r.existentes, 'já existente', 'já existentes')}` : ''}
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

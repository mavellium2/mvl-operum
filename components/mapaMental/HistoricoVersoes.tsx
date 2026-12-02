'use client'

import './historico-versoes.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Eye, EyeOff, History, RotateCcw, Save, X } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import GlassButton from '@/components/ui/GlassButton'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import { Input } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import MapaMentalCanvas from './MapaMentalCanvas'
import { listarVersoesMapaAction, restaurarVersaoMapaAction, revisarVersaoMapaAction, salvarVersaoMapaAction } from '@/app/actions/mapaMental'
import { semQueda } from './semQueda'
import type { VersaoMapa } from '@/services/mapaVersaoService'

const SITUACAO = { PENDING: 'Pendente', APPROVED: 'Aprovada', REJECTED: 'Rejeitada' } as const
const ORIGEM = { original: 'original', geracao: 'IA', edicao: 'automática', manual: 'salva', eap: 'EAP', restauracao: 'restauração' } as const
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function Detalhes({ versao }: { versao: VersaoMapa }) {
  const d = versao.diferencas
  if (!d) return null
  const grupos: [string, string[]][] = [
    ['Novos', d.adicionados], ['Removidos', d.removidos], ['Renomeados', d.renomeados.map(r => `${r.de} → ${r.para}`)], ['Movidos', d.movidos], ['Triagem', d.triagem],
  ]
  return (
    <dl className="hv-mudancas">
      {grupos.filter(([, itens]) => itens.length).map(([nome, itens]) => (
        <div key={nome}><dt>{nome}</dt><dd>{itens.slice(0, 8).join(' · ')}{itens.length > 8 ? ` · e mais ${itens.length - 8}` : ''}</dd></div>
      ))}
    </dl>
  )
}

/** Histórico do mapa, no padrão dos documentos: versões, comparação, aprovação e restauração. */
export default function HistoricoVersoes({ projetoId, mapaId, versaoMapa, onFechar, onRestaurado }: {
  projetoId: string
  mapaId: string
  /** updatedAt do mapa aberto: restaurar não sobrescreve mudanças que a pessoa não viu. */
  versaoMapa: string
  onFechar: () => void
  onRestaurado: () => void
}) {
  const { toast } = useToast()
  const [dados, setDados] = useState<{ versoes: VersaoMapa[]; podeEditar: boolean; podeAprovar: boolean } | null>(null)
  const [erro, setErro] = useState('')
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [vendo, setVendo] = useState<string | null>(null)
  const [restaurar, setRestaurar] = useState<VersaoMapa | null>(null)

  const carregar = useCallback(async () => {
    const r = await semQueda(listarVersoesMapaAction(projetoId, mapaId))
    if ('versoes' in r && r.versoes) setDados({ versoes: r.versoes, podeEditar: !!r.podeEditar, podeAprovar: !!r.podeAprovar })
    else setErro(('error' in r && r.error) || 'Erro ao abrir o histórico')
  }, [projetoId, mapaId])
  const abriu = useRef(false)
  useEffect(() => {
    if (abriu.current) return
    abriu.current = true
    void carregar()
  }, [carregar])

  const executar = async (acao: () => Promise<{ success?: boolean; error?: string }>, ok: string, depois?: () => void) => {
    if (ocupado) return
    setOcupado(true)
    const r = await semQueda(acao())
    setOcupado(false)
    if (r.error) { toast(r.error, 'error'); return }
    toast(ok, 'success')
    if (depois) depois()
    else await carregar()
  }

  return (
    <Drawer isOpen onClose={onFechar} title="Histórico do mapa" width="w-[640px]">
      <form className="form-layout hv-form" aria-busy={ocupado} onSubmit={e => {
        e.preventDefault()
        if (!nome.trim()) return
        void executar(() => salvarVersaoMapaAction(projetoId, mapaId, nome.trim()), 'Versão salva.', () => { setNome(''); void carregar() })
      }}>
        <FormBody>
          <div className="hv-corpo">
            <p className="hv-intro">As modificações ficam guardadas aqui. Salve uma versão com nome para marcar um momento; restaurar não apaga nenhuma.</p>
            {erro && <p role="alert" className="hv-erro">{erro}</p>}
            {!dados && !erro && <p className="hv-vazio">Abrindo o histórico…</p>}
            {dados && dados.versoes.length === 0 && <p className="hv-vazio"><History size={22} aria-hidden="true" /> Ainda não há versões. Elas aparecem conforme o mapa é editado.</p>}
            <ol className="hv-lista" aria-label="Versões do mapa">
              {dados?.versoes.map((v, i) => (
                <li key={v.id} className="hv-versao" data-situacao={v.status ?? undefined}>
                  <div className="hv-topo">
                    <span className="hv-numero">v{v.numero}</span>
                    <div className="hv-nome">
                      <p>{v.titulo}</p>
                      <span>{quando(v.criadaEm)}{v.autor ? ` · ${v.autor}` : ''} · {v.resumo}</span>
                    </div>
                    {i === 0 && <span className="hv-selo hv-selo--atual">Mais recente</span>}
                    {v.status ? <span className="hv-selo" data-situacao={v.status}>{SITUACAO[v.status]}</span> : <span className="hv-selo">{ORIGEM[v.origem]}</span>}
                  </div>
                  {v.status === 'APPROVED' && v.aprovadoPor && <p className="hv-aprovacao">Aprovada por {v.aprovadoPor}</p>}
                  <div className="hv-acoes">
                    <GlassButton variant="ghost" className="glass-button--small" aria-expanded={vendo === v.id} onClick={() => setVendo(a => (a === v.id ? null : v.id))}>
                      {vendo === v.id ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />} {vendo === v.id ? 'Fechar' : 'Ver'} a v{v.numero}
                    </GlassButton>
                    {dados.podeEditar && i > 0 && <GlassButton variant="ghost" className="glass-button--small" disabled={ocupado} onClick={() => setRestaurar(v)}><RotateCcw size={13} aria-hidden="true" /> Restaurar a v{v.numero}</GlassButton>}
                    {dados.podeAprovar && v.status === 'PENDING' && (
                      <>
                        <GlassButton variant="primary" className="glass-button--small" disabled={ocupado} onClick={() => void executar(() => revisarVersaoMapaAction(projetoId, mapaId, v.id, 'APPROVED'), 'Versão aprovada.')}><Check size={13} aria-hidden="true" /> Aprovar</GlassButton>
                        <GlassButton variant="danger" className="glass-button--small" disabled={ocupado} onClick={() => void executar(() => revisarVersaoMapaAction(projetoId, mapaId, v.id, 'REJECTED'), 'Versão rejeitada.')}><X size={13} aria-hidden="true" /> Rejeitar</GlassButton>
                      </>
                    )}
                  </div>
                  {vendo === v.id && (
                    <div className="hv-previa">
                      <Detalhes versao={v} />
                      <MapaMentalCanvas raiz={v.arvore} margens={{ topo: 10, base: 10 }} className="hv-canvas" />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </FormBody>
        {dados?.podeEditar && (
          <FormActions className="hv-rodape">
            <Input aria-label="Nome da versão" placeholder={'Nome da versão (ex.: "Depois da reunião de triagem")'} maxLength={200} value={nome} onChange={e => setNome(e.target.value)} className="hv-campo" />
            <GlassButton type="submit" variant="primary" disabled={ocupado || !nome.trim()}><Save size={15} aria-hidden="true" /> Salvar versão</GlassButton>
          </FormActions>
        )}
      </form>
      <ConfirmDialog isOpen={!!restaurar} onClose={() => setRestaurar(null)} confirmLabel="Restaurar" title={`Restaurar a versão ${restaurar?.numero}?`}
        message="O mapa volta a ficar como nesta versão. O estado atual continua no histórico, e os vínculos com a EAP são mantidos."
        onConfirm={() => {
          const v = restaurar!
          setRestaurar(null)
          void executar(() => restaurarVersaoMapaAction(projetoId, mapaId, v.id, versaoMapa), `Versão ${v.numero} restaurada.`, onRestaurado)
        }} />
    </Drawer>
  )
}

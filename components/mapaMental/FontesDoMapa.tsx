'use client'

import './historico-versoes.css'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ExternalLink, TriangleAlert } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import { obterFontesDoMapaAction } from '@/app/actions/mapaMental'
import { contarCitacoes, enderecoDaFonte } from '@/lib/mapaMental/fontes'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import type { FonteDoMapa } from '@/services/mapaMentalService'
import { semQueda } from './semQueda'

const AVISO = { alterada: 'Alterada depois da geração', removida: 'Não está mais disponível' } as const

/** As fontes que a IA citou: quantos tópicos, se mudaram desde a geração e onde abrir. */
export default function FontesDoMapa({ projetoId, mapaId, arvore, destaque = [], onFechar }: {
  projetoId: string
  mapaId: string
  arvore: NoMapa
  /** Fontes do tópico clicado ("F1"). */
  destaque?: string[]
  onFechar: () => void
}) {
  const [fontes, setFontes] = useState<FonteDoMapa[] | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let ativo = true
    void semQueda(obterFontesDoMapaAction(projetoId, mapaId)).then(r => {
      if (!ativo) return
      if ('fontes' in r && r.fontes) setFontes(r.fontes)
      else setErro(('error' in r && r.error) || 'Erro ao abrir as fontes')
    })
    return () => { ativo = false }
  }, [projetoId, mapaId])
  const citacoes = contarCitacoes(arvore)
  const defasado = fontes?.some(f => f.situacao === 'alterada' || f.situacao === 'removida')
  return (
    <Drawer isOpen onClose={onFechar} title="Fontes do mapa" width="w-[520px]">
      <div className="hv-corpo hv-corpo--rolavel">
        {erro && <p role="alert" className="hv-erro">{erro}</p>}
        {!fontes && !erro && <p className="hv-vazio">Abrindo as fontes…</p>}
        {fontes && !fontes.length && <p className="hv-vazio">Este mapa foi gerado sem documentos do projeto.</p>}
        {defasado && <p className="hv-alerta"><TriangleAlert size={15} aria-hidden="true" /> O mapa pode estar desatualizado: há fontes que mudaram desde a geração.</p>}
        <ol className="hv-lista" aria-label="Fontes citadas">
          {fontes?.map(f => {
            const n = citacoes[f.ref] ?? 0
            const endereco = f.situacao === 'removida' ? null : enderecoDaFonte(projetoId, f.id)
            return (
              <li key={f.ref} className="hv-versao" data-destaque={destaque.includes(f.ref) || undefined} aria-current={destaque.includes(f.ref) || undefined}>
                <div className="hv-topo">
                  <span className="hv-numero">{f.ref}</span>
                  <div className="hv-nome">
                    <p>{f.titulo}</p>
                    <span>{n} {n === 1 ? 'tópico cita' : 'tópicos citam'} esta fonte</span>
                  </div>
                  {(f.situacao === 'alterada' || f.situacao === 'removida') && <span className="hv-selo" data-situacao={f.situacao === 'removida' ? 'REJECTED' : 'PENDING'}>{AVISO[f.situacao]}</span>}
                </div>
                {f.url && <div className="hv-acoes"><a href={f.url} target="_blank" rel="noopener noreferrer" className="hv-abrir"><ExternalLink size={13} aria-hidden="true" /> Abrir a página<span className="sr-only"> (nova aba): {f.titulo}</span></a></div>}
                {f.trecho && <details className="hv-trecho"><summary>{f.url ? 'Ver o texto lido da página' : 'Ver o texto colado'}</summary><p>{f.trecho}{f.trecho.length >= 2000 ? '…' : ''}</p></details>}
                {endereco && <div className="hv-acoes"><Link href={endereco} target="_blank" className="hv-abrir"><ExternalLink size={13} aria-hidden="true" /> Abrir no Operum<span className="sr-only"> (nova aba): {f.titulo}</span></Link></div>}
              </li>
            )
          })}
        </ol>
      </div>
    </Drawer>
  )
}

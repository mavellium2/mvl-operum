'use client'

import './historico-versoes.css'
import Drawer from '@/components/ui/Drawer'
import GlassButton from '@/components/ui/GlassButton'
import type { NoMapa } from '@/lib/mapaMental/markdown'

const MARCA = { aceito: 'entra no projeto', descartado: 'descartado' } as const

function Itens({ nos, onIr }: { nos: NoMapa[]; onIr?: (id: string) => void }) {
  return (
    <ul className="mm-lista">
      {nos.map(n => {
        const conteudo = <><span data-situacao={n.situacao}>{n.texto}</span>{n.situacao && <em data-situacao={n.situacao}>{MARCA[n.situacao]}</em>}</>
        return (
          <li key={n.id}>
            {onIr ? <GlassButton variant="custom" className="mm-lista__item" onClick={() => onIr(n.id)}>{conteudo}</GlassButton> : <span className="mm-lista__item">{conteudo}</span>}
            {n.filhos.length > 0 && <Itens nos={n.filhos} onIr={onIr} />}
          </li>
        )
      })}
    </ul>
  )
}

/** O mapa como lista de tópicos: leitura em ordem, também para leitores de tela. */
export default function ListaMapa({ arvore, onIr, onFechar }: { arvore: NoMapa; onIr?: (id: string) => void; onFechar: () => void }) {
  return (
    <Drawer isOpen onClose={onFechar} title="Mapa em lista" width="w-[520px]">
      <div className="hv-corpo hv-corpo--rolavel">
        <h3 className="mm-lista__tema">{arvore.texto}</h3>
        <Itens nos={arvore.filhos} onIr={onIr && (id => { onIr(id); onFechar() })} />
      </div>
    </Drawer>
  )
}

import { Server } from 'lucide-react'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import { LOGOS_PROVEDORES } from '@/lib/ia/logos'

/** Selo do provedor: o logo em branco sobre a cor da marca (sem logo: inicial ou servidor). */
export default function MarcaProvedor({ provedor, tamanho = 40 }: { provedor: string; tamanho?: number }) {
  const p = provedorDoCatalogo(provedor)
  const logo = LOGOS_PROVEDORES[provedor]
  const icone = Math.round(tamanho * 0.58)
  return (
    <span className="ia-marca" aria-hidden="true" data-provedor={provedor} style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42, ['--ia-cor' as string]: p?.cor ?? '#64748b' }}>
      {logo ? (
        <svg viewBox={logo.viewBox} width={icone} height={icone} fill="currentColor" focusable="false">
          {logo.elementos.map((e, i) => <path key={i} d={e.d} fillRule={e.fillRule} />)}
        </svg>
      ) : p?.urlPersonalizada ? <Server size={icone} /> : (p?.rotulo ?? provedor).replace(/[^A-Za-zÀ-ú]/g, '').slice(0, 1).toUpperCase()}
    </span>
  )
}

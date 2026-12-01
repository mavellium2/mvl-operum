import { Server } from 'lucide-react'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'

/** Selo do provedor (cor e inicial), para reconhecer a conexão de relance. */
export default function MarcaProvedor({ provedor, tamanho = 40 }: { provedor: string; tamanho?: number }) {
  const p = provedorDoCatalogo(provedor)
  const cor = p?.cor ?? '#64748b'
  const inicial = (p?.rotulo ?? provedor).replace(/[^A-Za-zÀ-ú]/g, '').slice(0, 1).toUpperCase()
  return (
    <span className="ia-marca" aria-hidden="true" style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42, ['--ia-cor' as string]: cor }}>
      {p?.local ? <Server size={tamanho * 0.45} /> : inicial}
    </span>
  )
}

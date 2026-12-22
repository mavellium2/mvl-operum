import { ExternalLink } from 'lucide-react'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'

/**
 * Passo a passo para conseguir a chave de API (ou o endereço, nos provedores locais) do provedor
 * escolhido. Expansível e nativo (`details`): funciona por teclado e sem script.
 */
export default function GuiaChaveIa({ provedor }: { provedor: string }) {
  const p = provedorDoCatalogo(provedor)
  if (!p) return null
  const { guia } = p
  const titulo = p.exigeChave || provedor === 'openai-compativel' ? `Como gerar a chave de API do ${p.rotulo}` : `Como configurar ${p.rotulo}`
  return (
    <details className="ia-guia">
      <summary>{titulo}</summary>
      <ol>
        {guia.passos.map(passo => <li key={passo}>{passo}</li>)}
      </ol>
      <a href={guia.link} target="_blank" rel="noopener noreferrer" className="ia-guia-link">
        Abrir {new URL(guia.link).host}<ExternalLink size={12} aria-hidden="true" /><span className="sr-only"> (abre em outra aba)</span>
      </a>
      {guia.aviso && <p className="ia-guia-aviso">{guia.aviso}</p>}
    </details>
  )
}

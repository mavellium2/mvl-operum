'use client'

import { useRef, type ComponentProps } from 'react'
import { FileUp } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'

export const LIMITE_IMPORTACAO = 400_000

/** Importar um mapa de um arquivo Markdown (por exemplo, um exportado pelo Operum). */
export default function ImportarMapa({ onTexto, onErro, ...botao }: { onTexto: (markdown: string) => void; onErro: (mensagem: string) => void } & Omit<ComponentProps<typeof GlassButton>, 'onClick' | 'onError'>) {
  const campo = useRef<HTMLInputElement>(null)
  return (
    <>
      <GlassButton {...botao} onClick={() => campo.current?.click()}><FileUp size={15} aria-hidden="true" /> Importar Markdown</GlassButton>
      {/* Campo de arquivo nativo (escondido): não há componente equivalente na base. */}
      <input ref={campo} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="sr-only" tabIndex={-1} aria-label="Arquivo Markdown"
        onChange={async e => {
          const arquivo = e.target.files?.[0]
          e.target.value = ''
          if (!arquivo) return
          if (arquivo.size > LIMITE_IMPORTACAO) { onErro('O arquivo é grande demais para um mapa (limite de 400 KB).'); return }
          try { onTexto(await arquivo.text()) } catch { onErro('Não foi possível ler o arquivo.') }
        }} />
    </>
  )
}

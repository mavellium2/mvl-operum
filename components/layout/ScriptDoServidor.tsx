'use client'

/**
 * Script inline que só existe no HTML do servidor (ex.: cor inicial da aparência, antes da
 * hidratação). No navegador o componente não renderiza nada: o React 19 tolera o elemento a
 * mais no <head> e nunca cria a tag no cliente. Assim não aparece o aviso "Encountered a script
 * tag while rendering React component", que surgia quando o <head> era redesenhado no cliente
 * (recarregamento do next dev ou divergência de hidratação em outra parte da página).
 */
export default function ScriptDoServidor({ id, codigo }: { id: string; codigo: string }) {
  if (typeof window !== 'undefined') return null
  return <script id={id} dangerouslySetInnerHTML={{ __html: codigo }} />
}

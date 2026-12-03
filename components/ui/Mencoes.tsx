'use client'

import { useId, useState, type KeyboardEvent, type RefObject, type SyntheticEvent, type ChangeEvent } from 'react'
import UserAvatar from '@/components/user/UserAvatar'

/** "@nome" em um campo de texto: sugestões, teclado e inserção. Usado nos comentários de cards e do mapa mental. */

export interface PessoaMencionavel { id: string; name: string }

const normalizar = (v: string) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function useMencoes({ texto, onTexto, pessoas, campo, onMencionar }: {
  texto: string
  onTexto: (texto: string) => void
  pessoas: PessoaMencionavel[]
  campo: RefObject<HTMLTextAreaElement | null>
  onMencionar: (id: string) => void
}) {
  const listaId = useId()
  const [cursor, setCursor] = useState<number | null>(null)
  const [indice, setIndice] = useState(0)
  const trecho = cursor === null ? null : /(?:^|\s)@([^@\n]{0,60})$/.exec(texto.slice(0, cursor))
  const opcoes = trecho ? pessoas.filter(p => normalizar(p.name).includes(normalizar(trecho[1]))).slice(0, 8) : []

  const inserir = (pessoa: PessoaMencionavel) => {
    if (!trecho || cursor === null) return
    const inicio = cursor - trecho[1].length - 1
    const nome = `@${pessoa.name} `
    onMencionar(pessoa.id)
    onTexto(texto.slice(0, inicio) + nome + texto.slice(cursor))
    setCursor(null)
    requestAnimationFrame(() => {
      campo.current?.focus()
      campo.current?.setSelectionRange(inicio + nome.length, inicio + nome.length)
      setCursor(null)
    })
  }

  return {
    lista: { id: listaId, opcoes, indice, inserir },
    campoProps: {
      'aria-autocomplete': 'list' as const,
      'aria-controls': opcoes.length ? listaId : undefined,
      'aria-activedescendant': opcoes[indice] ? `${listaId}-${indice}` : undefined,
      onChange: (e: ChangeEvent<HTMLTextAreaElement>) => { onTexto(e.target.value); setCursor(e.target.selectionStart); setIndice(0) },
      onSelect: (e: SyntheticEvent<HTMLTextAreaElement>) => setCursor(e.currentTarget.selectionStart),
      onBlur: () => setCursor(null),
    },
    /** Trata setas, Enter e Esc enquanto há sugestões; devolve true se tratou. */
    tecla(e: KeyboardEvent): boolean {
      if (!opcoes.length) return false
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setCursor(null); return true }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setIndice(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + opcoes.length) % opcoes.length)
        return true
      }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); inserir(opcoes[indice] ?? opcoes[0]); return true }
      return false
    },
  }
}

export function ListaMencoes({ id, opcoes, indice, inserir, className }: ReturnType<typeof useMencoes>['lista'] & { className: string }) {
  if (!opcoes.length) return null
  return (
    <ul id={id} role="listbox" aria-label="Pessoas do projeto" className={className}>
      {opcoes.map((p, i) => (
        <li key={p.id} id={`${id}-${i}`} role="option" aria-label={p.name} aria-selected={i === indice}
          onMouseDown={e => e.preventDefault()} onClick={() => inserir(p)}>
          <UserAvatar name={p.name} size="xs" />{p.name}
        </li>
      ))}
    </ul>
  )
}

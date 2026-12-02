'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { colaboracaoDoMapaAction, comentarTopicoAction, excluirComentarioMapaAction } from '@/app/actions/mapaColaboracao'
import { contarComentarios, type Colaboracao } from '@/lib/mapaMental/colaboracao'
import { semQueda } from './semQueda'

/** Pessoas e comentários de um mapa. Recarrega ao abrir o mapa, o painel e depois de cada comentário. */
export function useColaboracao(projetoId: string, mapaId: string | null) {
  const { toast } = useToast()
  const [carregado, setCarregado] = useState<{ mapaId: string; dados: Colaboracao } | null>(null)
  const dados = carregado && carregado.mapaId === mapaId ? carregado.dados : null

  const recarregar = useCallback(async () => {
    if (!mapaId) return
    const r = await semQueda(colaboracaoDoMapaAction(projetoId, mapaId))
    if (r && 'colaboracao' in r && r.colaboracao) setCarregado({ mapaId, dados: r.colaboracao })
  }, [projetoId, mapaId])

  useEffect(() => {
    const quadro = setTimeout(() => void recarregar(), 0)
    return () => clearTimeout(quadro)
  }, [recarregar])

  const concluir = useCallback(async (acao: Promise<{ success?: true; error?: string }>) => {
    const r = await semQueda(acao)
    if (!r || 'error' in r && r.error) { toast(r?.error ?? 'Não foi possível concluir.', 'error'); return false }
    await recarregar()
    return true
  }, [recarregar, toast])

  const contagem = useMemo(() => contarComentarios(dados?.comentarios ?? []), [dados])

  return {
    dados,
    contagem,
    recarregar,
    comentar: (topicoId: string, texto: string, mencionados: string[]) => concluir(comentarTopicoAction(projetoId, mapaId!, topicoId, texto, mencionados)),
    excluir: (comentarioId: string) => concluir(excluirComentarioMapaAction(projetoId, mapaId!, comentarioId)),
  }
}

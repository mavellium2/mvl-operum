'use client'

import OperumButton from '@/components/ui/GlassButton'
import ElaboradoresSelect from './ElaboradoresSelect'

interface Props {
  quantidade: number
  /** Pessoas que já estão em todas as atividades selecionadas. */
  emTodas: string[]
  /** Pessoas que estão em parte das selecionadas (aparecem no resumo). */
  emAlgumas: string[]
  options: { userId: string; name: string }[]
  /** Marcar adiciona a pessoa em todas as selecionadas; desmarcar tira de todas. */
  onAlternarElaborador: (userId: string, adicionar: boolean) => void
  onLimpar: () => void
}

/**
 * Barra das atividades selecionadas na planilha (círculo da linha; Shift marca um
 * intervalo). Atribui o elaborador a várias atividades de uma vez, sem mexer nos
 * outros elaboradores de cada linha. Vira um passo só do Ctrl+Z.
 */
export default function AcoesEmLotePlanilha({ quantidade, emTodas, emAlgumas, options, onAlternarElaborador, onLimpar }: Props) {
  const rotulo = `${quantidade} ${quantidade === 1 ? 'atividade selecionada' : 'atividades selecionadas'}`
  const parciais = emAlgumas.map(id => options.find(o => o.userId === id)?.name).filter(Boolean)
  return (
    <div role="toolbar" aria-label="Ações para as atividades selecionadas" className="planilha-lote">
      <span className="planilha-lote-contagem" aria-live="polite">{rotulo}</span>
      <span className="planilha-lote-campo">
        <span className="planilha-lote-rotulo">Elaborado por</span>
        <ElaboradoresSelect
          tarefa={rotulo}
          value={emTodas}
          options={options}
          onChange={ids => {
            const adicionado = ids.find(id => !emTodas.includes(id))
            if (adicionado) return onAlternarElaborador(adicionado, true)
            const removido = emTodas.find(id => !ids.includes(id))
            if (removido) onAlternarElaborador(removido, false)
          }}
        />
      </span>
      {parciais.length > 0 && <span className="planilha-lote-parcial" title="Estão só em parte das atividades selecionadas">Em parte: {parciais.join(', ')}</span>}
      <OperumButton variant="default" type="button" onClick={onLimpar} className="planilha-lote-limpar rounded-lg" title="Limpar seleção (Esc)">Limpar seleção</OperumButton>
    </div>
  )
}

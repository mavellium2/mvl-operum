/**
 * Navegação por teclado na Planilha de Custos, no estilo do Excel. As células
 * editáveis são os `td[data-coluna]` das linhas de atividade que têm um controle
 * focável (campo ou botão); células calculadas ou sem permissão ficam de fora.
 */

export type Direcao = 'cima' | 'baixo' | 'esquerda' | 'direita'

const FOCAVEL = 'input:not([type="hidden"]):not([disabled]), button:not([disabled])'

function controleDa(celula: Element | null | undefined): HTMLElement | null {
  return celula?.querySelector<HTMLElement>(FOCAVEL) ?? null
}

function linhas(tabela: HTMLElement): HTMLTableRowElement[] {
  return Array.from(tabela.querySelectorAll<HTMLTableRowElement>('tr.planilha-activity-row'))
}

function celulasDa(linha: Element): HTMLElement[] {
  return Array.from(linha.querySelectorAll<HTMLElement>('td[data-coluna]')).filter(td => controleDa(td))
}

/**
 * Próximo controle a partir da célula atual. Na vertical, mantém a coluna e pula
 * linhas sem aquela coluna editável; na horizontal com `quebrar` (Tab), passa
 * para a linha seguinte/anterior como no Excel. Sem destino, devolve null.
 */
export function proximoControle(tabela: HTMLElement, celula: HTMLElement, direcao: Direcao, quebrar = false): HTMLElement | null {
  const linha = celula.closest('tr')
  if (!linha) return null
  const todas = linhas(tabela)
  const iLinha = todas.indexOf(linha as HTMLTableRowElement)
  if (direcao === 'cima' || direcao === 'baixo') {
    const coluna = celula.dataset.coluna
    const passo = direcao === 'baixo' ? 1 : -1
    for (let i = iLinha + passo; i >= 0 && i < todas.length; i += passo) {
      const alvo = controleDa(todas[i].querySelector(`td[data-coluna="${coluna}"]`))
      if (alvo) return alvo
    }
    return null
  }
  const celulas = celulasDa(linha)
  const passo = direcao === 'direita' ? 1 : -1
  const vizinha = celulas[celulas.indexOf(celula) + passo]
  if (vizinha) return controleDa(vizinha)
  if (!quebrar) return null
  for (let i = iLinha + passo; i >= 0 && i < todas.length; i += passo) {
    const daLinha = celulasDa(todas[i])
    const alvo = passo > 0 ? daLinha[0] : daLinha.at(-1)
    if (alvo) return controleDa(alvo)
  }
  return null
}

/** Setas ← → só saem do campo com o cursor na borda do texto ou com o texto todo selecionado. */
export function cursorNaBorda(input: HTMLInputElement, direcao: 'esquerda' | 'direita'): boolean {
  const { selectionStart: ini, selectionEnd: fim, value } = input
  if (ini === null || fim === null) return true
  if (ini === 0 && fim === value.length) return true
  if (ini !== fim) return false
  return direcao === 'esquerda' ? ini === 0 : fim === value.length
}

export function focarControle(alvo: HTMLElement) {
  alvo.focus()
  alvo.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

/** Campo da planilha que cada coluna altera (Horas e Dias gravam em minutos). */
export const CAMPO_DA_COLUNA = {
  elaborador: 'elaboradoPorUserIds',
  minOrcado: 'minOrcado', horasOrcado: 'minOrcado', diasOrcado: 'minOrcado',
  materiaisOrcado: 'materiaisOrcado', dataPrevista: 'dataPrevista',
  minReal: 'minReal', horasReal: 'minReal', diasReal: 'minReal',
  materiaisReal: 'materiaisReal', dataRealizacao: 'dataRealizacao',
} as const

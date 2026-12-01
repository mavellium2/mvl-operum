import { describe, expect, it } from 'vitest'
import { agruparPorData } from '@/components/mapaMental/HistoricoMapas'

const mapa = (id: string, createdAt: string) => ({ id, titulo: id, situacao: 'PRONTO' as const, criadoPor: null, createdAt, provedor: 'fake', modelo: '' })

describe('histórico de mapas por data', () => {
  it('agrupa em Hoje, Ontem, Últimos 7 e 30 dias e Mais antigos, sem grupos vazios', () => {
    const agora = new Date(2026, 11, 1, 15, 0)
    const grupos = agruparPorData([
      mapa('hoje', new Date(2026, 11, 1, 9).toISOString()),
      mapa('ontem', new Date(2026, 10, 30, 22).toISOString()),
      mapa('semana', new Date(2026, 10, 27).toISOString()),
      mapa('mes', new Date(2026, 10, 10).toISOString()),
      mapa('antigo', new Date(2026, 5, 1).toISOString()),
    ], agora)
    expect(grupos.map(g => [g.rotulo, g.mapas.map(m => m.id)])).toEqual([
      ['Hoje', ['hoje']], ['Ontem', ['ontem']], ['Últimos 7 dias', ['semana']], ['Últimos 30 dias', ['mes']], ['Mais antigos', ['antigo']],
    ])
    expect(agruparPorData([], agora)).toEqual([])
  })
})

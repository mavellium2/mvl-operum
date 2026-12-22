import { describe, expect, it } from 'vitest'
import { CATALOGO_PROVEDORES } from '@/lib/ia/catalogo'

describe('passo a passo da chave de API', () => {
  it.each(CATALOGO_PROVEDORES.map(p => [p.nome, p] as const))('%s tem guia com passos e link seguro', (_nome, p) => {
    expect(p.guia.passos.length).toBeGreaterThanOrEqual(4)
    expect(new URL(p.guia.link).protocol).toBe('https:')
    expect(p.guia.passos.every(passo => passo.trim().length > 10)).toBe(true)
  })

  it('provedores com chave avisam que ela aparece uma vez e que gera custo', () => {
    for (const p of CATALOGO_PROVEDORES.filter(x => x.exigeChave)) expect(p.guia.aviso).toMatch(/uma única vez/)
  })

  it('provedores locais ou com URL própria lembram de liberar o host no servidor', () => {
    for (const p of CATALOGO_PROVEDORES.filter(x => x.urlPersonalizada)) expect(p.guia.aviso).toMatch(/IA_HOSTS_PERMITIDOS/)
  })

  it('o domínio de "onde obter a chave" é o mesmo do link do guia', () => {
    for (const p of CATALOGO_PROVEDORES.filter(x => x.ondeObterChave)) expect(new URL(p.guia.link).host).toBe(p.ondeObterChave)
  })
})

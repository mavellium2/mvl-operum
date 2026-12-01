/* eslint-disable @next/next/no-head-element -- <head> real: o teste reproduz o documento do layout raiz. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { renderToString } from 'react-dom/server'
import { createRoot, hydrateRoot } from 'react-dom/client'
import ScriptDoServidor from '@/components/layout/ScriptDoServidor'

const Pagina = () => (
  <html lang="pt-BR">
    <head><ScriptDoServidor id="operum-appearance-initial" codigo="window.__aparencia = 1" /></head>
    <body><main>Operum</main></body>
  </html>
)

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('ScriptDoServidor (cor inicial da aparência)', () => {
  it('o servidor envia o script no <head>', () => {
    vi.stubGlobal('window', undefined)
    const html = renderToString(<Pagina />)
    expect(html).toContain('<script id="operum-appearance-initial">window.__aparencia = 1</script>')
  })

  it('o navegador hidrata sem erro e sem recriar a tag (sem o aviso de script)', async () => {
    vi.stubGlobal('window', undefined)
    const html = renderToString(<Pagina />)
    vi.unstubAllGlobals()
    document.documentElement.innerHTML = html.replace(/^<html[^>]*>|<\/html>$/g, '')
    document.documentElement.setAttribute('lang', 'pt-BR')
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {})
    const raiz = await act(async () => hydrateRoot(document, <Pagina />))
    expect(erros).not.toHaveBeenCalled()
    expect(document.querySelectorAll('#operum-appearance-initial')).toHaveLength(1)
    await act(async () => raiz.unmount())
  })

  it('render só no cliente (o caso que gerava o aviso) não cria a tag', async () => {
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {})
    const container = document.createElement('div')
    const raiz = createRoot(container)
    await act(async () => raiz.render(<ScriptDoServidor id="x" codigo="1" />))
    expect(container.querySelector('script')).toBeNull()
    expect(erros).not.toHaveBeenCalled()
    await act(async () => raiz.unmount())
  })
})

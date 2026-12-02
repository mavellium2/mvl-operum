// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { conteudoXmind, crc32, nomeDoArquivo, paraMarkdown, paraSvg, paraXmind, prepararArvore } from '@/lib/mapaMental/exportar'
import { arvoreNova } from '@/lib/mapaMental/arvore'

const MD = '# Horta <comunitária> & cia\n## [x] Aplicativo [F1]\n### Tela de canteiros com um nome bem comprido para quebrar em mais de uma linha no desenho\n## [-] Manual impresso\n## Riscos\n'

describe('exportação do mapa (E2)', () => {
  it('por padrão sem descartados nem citações; opções incluem', () => {
    const r = arvoreNova(MD)
    const limpo = paraMarkdown(prepararArvore(r, { descartados: false, citacoes: false }))
    expect(limpo).not.toMatch(/Manual impresso|\[F1\]/)
    expect(limpo).toContain('## [x] Aplicativo')
    const tudo = paraMarkdown(prepararArvore(r, { descartados: true, citacoes: true }))
    expect(tudo).toContain('## [-] Manual impresso')
    expect(tudo).toContain('[F1]')
  })

  it('SVG autônomo, com texto escapado, quebrado em linhas, e descartado riscado', () => {
    const { svg, largura, altura } = paraSvg(arvoreNova(MD))
    expect(svg).toMatch(/^<svg xmlns=/)
    expect(svg).toContain('&lt;comunitária&gt;')
    expect(svg).toContain('&amp;')
    expect(svg).not.toContain('<comunitária>')
    expect((svg.match(/<tspan/g) ?? []).length).toBeGreaterThan(5)
    expect(svg).toContain('text-decoration="line-through"')
    expect(largura).toBeGreaterThan(200)
    expect(altura).toBeGreaterThan(50)
  })

  it('xmind: ZIP válido (conferido pelo zipfile do Python) com a mesma hierarquia e rótulos', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    const r = arvoreNova(MD)
    const pasta = mkdtempSync(join(tmpdir(), 'xmind-'))
    try {
      const arquivo = join(pasta, 'm.xmind')
      writeFileSync(arquivo, paraXmind(r))
      const saida = execFileSync('python3', ['-I', '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(z.read("content.json").decode())', arquivo]).toString()
      const conteudo = JSON.parse(saida)
      expect(conteudo[0].rootTopic.title).toBe('Horta <comunitária> & cia')
      const [app, manual] = conteudo[0].rootTopic.children.attached
      expect(app).toMatchObject({ title: 'Aplicativo [F1]', labels: ['Entra no projeto'] })
      expect(app.children.attached).toHaveLength(1)
      expect(manual.labels).toEqual(['Descartado'])
      expect(Object.keys(conteudoXmind(r))).toEqual(['content.json', 'metadata.json', 'manifest.json'])
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })

  it('nome do arquivo saneado com a data', () => {
    expect(nomeDoArquivo('Pizza de calabresa: 2º semestre/ok', 'png', new Date(2026, 11, 2))).toBe('Pizza_de_calabresa_2_semestre_ok_2026-12-02.png')
    expect(nomeDoArquivo('???', 'md', new Date(2026, 0, 5))).toBe('mapa_2026-01-05.md')
  })
})

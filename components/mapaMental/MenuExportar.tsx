'use client'

import { useRef, useState } from 'react'
import { Download, FileCode2, FileImage, FileText, FileType2, Network } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import Switch from '@/components/ui/Switch'
import { useToast } from '@/components/ui/Toast'
import { nomeDoArquivo, paraMarkdown, paraSvg, paraXmind, prepararArvore } from '@/lib/mapaMental/exportar'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import { criarMedidor, familiaDaFonte } from './medidor'
import { incorporarFonte } from './fonteEmbutida'
import { estiloDoMapa } from '@/lib/mapaMental/estilo'

type Formato = 'md' | 'png' | 'svg' | 'pdf' | 'xmind'

const FORMATOS: { id: Formato; rotulo: string; dica: string; Icone: typeof Download }[] = [
  { id: 'png', rotulo: 'Imagem (PNG)', dica: 'Para apresentações e mensagens', Icone: FileImage },
  { id: 'pdf', rotulo: 'PDF', dica: 'Abre a impressão: escolha "Salvar como PDF"', Icone: FileType2 },
  { id: 'svg', rotulo: 'Vetor (SVG)', dica: 'Amplia sem perder qualidade', Icone: FileCode2 },
  { id: 'md', rotulo: 'Texto (Markdown)', dica: 'Tópicos em lista, com a triagem', Icone: FileText },
  { id: 'xmind', rotulo: 'Xmind', dica: 'Para abrir e continuar no Xmind', Icone: Network },
]

export function baixar(nome: string, conteudo: BlobPart, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** SVG → PNG no próprio navegador; a escala é reduzida em mapas enormes (limite do canvas). */
async function svgParaPng(svg: string, largura: number, altura: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const imagem = new Image()
    await new Promise((resolver, falhar) => { imagem.onload = resolver; imagem.onerror = () => falhar(new Error('Não foi possível desenhar o mapa.')); imagem.src = url })
    const escala = Math.min(2, 16000 / largura, 16000 / altura, Math.sqrt(60_000_000 / (largura * altura)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(largura * escala)
    canvas.height = Math.round(altura * escala)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('O navegador não permitiu gerar a imagem.')
    ctx.drawImage(imagem, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolver, falhar) => canvas.toBlob(b => (b ? resolver(b) : falhar(new Error('Não foi possível gerar a imagem.'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}

function imprimir(svg: string, largura: number, altura: number) {
  const quadro = document.createElement('iframe')
  quadro.setAttribute('aria-hidden', 'true')
  quadro.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(quadro)
  const doc = quadro.contentDocument
  if (!doc || !quadro.contentWindow) { quadro.remove(); throw new Error('O navegador não permitiu abrir a impressão.') }
  doc.open()
  doc.write(`<!doctype html><title>Mapa mental</title><style>@page{size:${largura}px ${altura}px;margin:0}html,body{margin:0;padding:0}svg{display:block;width:100%;height:auto}</style>${svg}`)
  doc.close()
  quadro.contentWindow.focus()
  quadro.contentWindow.print()
  setTimeout(() => quadro.remove(), 60_000)
}

/** Opções de exportação: formatos e o que incluir. */
export function OpcoesExportar({ arvore, onPronto }: { arvore: NoMapa; onPronto: () => void }) {
  const { toast } = useToast()
  const [descartados, setDescartados] = useState(false)
  const [citacoes, setCitacoes] = useState(false)
  const [gerando, setGerando] = useState(false)

  const exportar = async (formato: Formato) => {
    if (gerando) return
    setGerando(true)
    try {
      const raiz = prepararArvore(arvore, { descartados, citacoes })
      if (formato === 'md') baixar(nomeDoArquivo(raiz.texto, 'md'), paraMarkdown(raiz), 'text/markdown;charset=utf-8')
      else if (formato === 'xmind') baixar(nomeDoArquivo(raiz.texto, 'xmind'), new Uint8Array(paraXmind(raiz)), 'application/vnd.xmind.workbook')
      else {
        const estilo = estiloDoMapa(raiz)
        const familia = familiaDaFonte(estilo.fonte)
        const { svg, largura, altura } = paraSvg(raiz, criarMedidor(estilo.formato, estilo.fonte), familia ? { familia, css: await incorporarFonte(familia) } : {})
        if (formato === 'svg') baixar(nomeDoArquivo(raiz.texto, 'svg'), svg, 'image/svg+xml;charset=utf-8')
        else if (formato === 'png') baixar(nomeDoArquivo(raiz.texto, 'png'), await svgParaPng(svg, largura, altura), 'image/png')
        else imprimir(svg, largura, altura)
      }
      onPronto()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível exportar o mapa.', 'error')
    } finally {
      setGerando(false)
    }
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm font-semibold text-slate-800">Exportar o mapa</p>
      <div className="grid gap-1">
        {FORMATOS.map(f => (
          <GlassButton key={f.id} variant="custom" disabled={gerando} onClick={() => void exportar(f.id)}
            className="flex items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-violet-50">
            <f.Icone size={17} aria-hidden="true" className="shrink-0 text-violet-600" />
            <span><span className="block text-sm font-medium text-slate-800">{f.rotulo}</span><span className="block text-xs text-slate-500">{f.dica}</span></span>
          </GlassButton>
        ))}
      </div>
      <div className="grid gap-2 border-t border-slate-200 pt-3">
        <Switch label="Incluir tópicos descartados" checked={descartados} onCheckedChange={setDescartados} />
        <Switch label="Incluir as citações das fontes" checked={citacoes} onCheckedChange={setCitacoes} />
      </div>
    </div>
  )
}

export default function MenuExportar({ arvore }: { arvore: NoMapa }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  return (
    <>
      <GlassButton ref={gatilho} variant="ghost" className="glass-button--small" aria-haspopup="dialog" aria-expanded={aberto} onClick={() => setAberto(v => !v)} title="Exportar o mapa">
        <Download size={14} aria-hidden="true" /> Exportar
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Exportar o mapa">
        <OpcoesExportar arvore={arvore} onPronto={() => setAberto(false)} />
      </GlassPopover>
    </>
  )
}

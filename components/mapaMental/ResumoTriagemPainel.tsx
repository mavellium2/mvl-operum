'use client'

import './historico-versoes.css'
import { Download } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import GlassButton from '@/components/ui/GlassButton'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import { quandoDecidiu, relatorioEmMarkdown, relatorioTriagem } from '@/lib/mapaMental/relatorioTriagem'
import { nomeDoArquivo } from '@/lib/mapaMental/exportar'
import type { NoMapa } from '@/lib/mapaMental/markdown'
import { baixar } from './MenuExportar'

/** Resumo da triagem por ramo, com os descartados e os motivos. */
export default function ResumoTriagemPainel({ arvore, onFechar }: { arvore: NoMapa; onFechar: () => void }) {
  const ramos = relatorioTriagem(arvore)
  return (
    <Drawer isOpen onClose={onFechar} title="Análise da equipe" width="w-[560px]">
      <div className="form-layout hv-form">
        <FormBody>
          <div className="hv-corpo">
            {!ramos.length && <p className="hv-vazio">O mapa ainda não tem ramos.</p>}
            <ol className="hv-lista" aria-label="Triagem por ramo">
              {ramos.map(r => (
                <li key={r.id} className="hv-versao">
                  <div className="hv-nome">
                    <p>{r.titulo}</p>
                    <span>{r.entram} {r.entram === 1 ? 'entra' : 'entram'} · {r.descartados} {r.descartados === 1 ? 'descartado' : 'descartados'} · {r.pendentes} a analisar</span>
                  </div>
                  {r.lista.length > 0 && (
                    <ul className="hv-descartes">
                      {r.lista.map(d => (
                        <li key={d.id}>
                          <strong>{d.caminho}</strong>
                          <span>{d.motivo ?? 'Motivo não informado'}</span>
                          {d.decisao && <em>{d.decisao.por} · {quandoDecidiu(d.decisao)}</em>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </FormBody>
        <FormActions className="hv-rodape">
          <GlassButton variant="primary" disabled={!ramos.length} onClick={() => baixar(nomeDoArquivo(`Analise ${arvore.texto}`, 'md'), relatorioEmMarkdown(arvore), 'text/markdown;charset=utf-8')}>
            <Download size={15} aria-hidden="true" /> Baixar resumo
          </GlassButton>
        </FormActions>
      </div>
    </Drawer>
  )
}

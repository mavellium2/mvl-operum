'use client'

import { useState } from 'react'
import { Plug } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import Select from '@/components/ui/Select'
import { CATALOGO_PROVEDORES, provedorDoCatalogo } from '@/lib/ia/catalogo'
import type { ConexaoIaVisao } from '@/services/iaConfigService'
import MarcaProvedor from './MarcaProvedor'
import CamposConexaoIa from './CamposConexaoIa'
import GuiaChaveIa from './GuiaChaveIa'
import type { DadosConexaoIa } from './utilIa'

/**
 * Linha de adicionar no fim da ordem de uso: provedor, modelo e chave, e Conectar (salva e testa).
 * Se o provedor já tem conexão com chave, a nova (outro modelo) pode usar a mesma chave.
 */
export default function NovaConexaoIa({ conexoes, provedorInicial, ocupado, onConectar, onCancelar }: {
  conexoes: ConexaoIaVisao[]
  provedorInicial?: string
  ocupado: boolean
  onConectar: (dados: DadosConexaoIa) => void
  onCancelar?: () => void
}) {
  const [provedor, setProvedor] = useState(provedorInicial ?? '')
  const p = provedor ? provedorDoCatalogo(provedor) : null
  const usados = new Set(conexoes.map(c => c.modelo))
  // Primeiro modelo ainda não conectado (o recomendado, se for o caso).
  const sugestao = (nome: string) => provedorDoCatalogo(nome)?.modelos.find(m => !usados.has(m.id))?.id ?? ''
  const [modelo, setModelo] = useState(provedorInicial ? sugestao(provedorInicial) : '')
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  // Outra conexão do mesmo provedor com chave salva: o modelo novo pode reaproveitá-la.
  const comChave = conexoes.find(c => c.provedor === provedor && c.temChave)
  const completa = !!p && !!modelo.trim() && (!p.urlPersonalizada || !!baseUrl.trim()) && (!p.exigeChave || !!apiKey.trim() || !!comChave)

  return (
    <form className="ia-nova" aria-label="Adicionar conexão de IA" onSubmit={e => {
      e.preventDefault()
      if (!completa || ocupado) return
      onConectar({ provedor, modelo: modelo.trim(), apiKey: apiKey.trim() || undefined, copiarChaveDe: !apiKey.trim() && comChave ? comChave.id : undefined, baseUrl: p?.urlPersonalizada ? baseUrl.trim() : undefined })
    }}>
      <p className="ia-nova__titulo">{comChave ? `Outro modelo de ${p?.rotulo}` : 'Conectar provedor'}</p>
      {p ? <MarcaProvedor provedor={provedor} tamanho={34} /> : <span className="ia-nova__vazio" aria-hidden="true"><Plug size={16} /></span>}
      <div className="ia-campo ia-nova__provedor">
        <span className="ia-campo__rotulo" id="ia-nova-provedor">Provedor</span>
        <Select ariaLabel="Provedor" searchable={false} value={provedor} placeholder="Escolha o provedor" disabled={ocupado}
          onChange={v => { if (!v) return; setProvedor(v); setModelo(sugestao(v)); setApiKey('') }}
          options={CATALOGO_PROVEDORES.map(c => ({ value: c.nome, label: c.rotulo, description: c.descricao, icone: <MarcaProvedor provedor={c.nome} tamanho={18} /> }))} />
      </div>
      {p ? (
        <CamposConexaoIa idBase="ia-nova" provedor={provedor} modelo={modelo} onModelo={setModelo} apiKey={apiKey} onApiKey={setApiKey} baseUrl={baseUrl} onBaseUrl={setBaseUrl} desabilitado={ocupado}
          placeholderChave={comChave ? 'Usar a chave já salva deste provedor' : undefined} />
      ) : (
        <p className="ia-nova__dica">Escolha o provedor para informar o modelo e a chave.</p>
      )}
      <div className="ia-nova__acoes">
        {onCancelar && <GlassButton variant="ghost" className="glass-button--small" onClick={onCancelar} disabled={ocupado}>Cancelar</GlassButton>}
        <GlassButton type="submit" variant="primary" className="glass-button--small" disabled={!completa || ocupado}>{ocupado ? 'Testando…' : 'Conectar'}</GlassButton>
      </div>
      {p && <GuiaChaveIa provedor={provedor} />}
    </form>
  )
}

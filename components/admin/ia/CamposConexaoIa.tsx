'use client'

import { Input } from '@/components/ui/Field'
import PasswordInput from '@/components/ui/PasswordInput'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'

/** Modelo e chave (ou URL) de uma conexão: usados na linha nova e na edição. */
export default function CamposConexaoIa({ provedor, modelo, onModelo, apiKey, onApiKey, baseUrl, onBaseUrl, placeholderChave, desabilitado, idBase }: {
  provedor: string
  modelo: string
  onModelo: (v: string) => void
  apiKey: string
  onApiKey: (v: string) => void
  baseUrl: string
  onBaseUrl: (v: string) => void
  placeholderChave?: string
  desabilitado?: boolean
  idBase: string
}) {
  const p = provedorDoCatalogo(provedor)
  if (!p) return null
  const lista = `${idBase}-modelos`
  return (
    <>
      <div className="ia-campo">
        <label htmlFor={`${idBase}-modelo`}>Modelo</label>
        <Input id={`${idBase}-modelo`} list={lista} value={modelo} onChange={e => onModelo(e.target.value)} maxLength={200} placeholder="Nome do modelo" disabled={desabilitado} />
        <datalist id={lista}>{p.modelosSugeridos.map(m => <option key={m} value={m} />)}</datalist>
      </div>
      {p.urlPersonalizada && (
        <div className="ia-campo">
          <label htmlFor={`${idBase}-url`}>URL do serviço</label>
          <Input id={`${idBase}-url`} type="url" value={baseUrl} onChange={e => onBaseUrl(e.target.value)} maxLength={500} disabled={desabilitado}
            placeholder={provedor === 'ollama' ? 'http://localhost:11434/v1' : provedor === 'lmstudio' ? 'http://localhost:1234/v1' : 'https://…/v1'} />
        </div>
      )}
      {(!p.urlPersonalizada || provedor === 'openai-compativel') && (
        <div className="ia-campo">
          <label htmlFor={`${idBase}-chave`}>Chave de API{!p.exigeChave && ' (opcional)'}</label>
          <PasswordInput id={`${idBase}-chave`} autoComplete="off" value={apiKey} onChange={e => onApiKey(e.target.value)} maxLength={500} disabled={desabilitado}
            placeholder={placeholderChave ?? (p.ondeObterChave ? `Crie em ${p.ondeObterChave}` : 'Cole a chave')} />
        </div>
      )}
    </>
  )
}

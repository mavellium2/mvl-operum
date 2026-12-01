'use client'

import { useState } from 'react'
import { PlugZap, Star } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import Switch from '@/components/ui/Switch'
import { Input } from '@/components/ui/Field'
import PasswordInput from '@/components/ui/PasswordInput'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import type { ConexaoIaVisao } from '@/services/iaConfigService'
import MarcaProvedor from './MarcaProvedor'

/** "há 3 min", "há 2 h", "em 01/12". */
export function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.round((agora - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`
  return `em ${new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
}

export interface DadosLinhaIa { id?: string; nome?: string; provedor: string; modelo: string; apiKey?: string; baseUrl?: string; maxTokens?: number | null; ativo?: boolean }

/**
 * Uma linha por provedor (como as listas de chaves do Cursor e do Raycast): modelo e chave na
 * própria linha; Enter ou "Conectar" salva e testa. Conectada, mostra o último teste, a estrela
 * de padrão, liga/desliga e excluir.
 */
export default function LinhaProvedorIa({ provedor, conexao, ocupado, onConectar, onTestar, onPadrao, onAtivo, onExcluir }: {
  provedor: string
  conexao?: ConexaoIaVisao
  /** Uma ação desta linha está em andamento. */
  ocupado: boolean
  onConectar: (dados: DadosLinhaIa) => void
  onTestar?: () => void
  onPadrao?: () => void
  onAtivo?: () => void
  onExcluir?: () => Promise<void>
}) {
  const p = provedorDoCatalogo(provedor)!
  const [modelo, setModelo] = useState(conexao?.modelo ?? p.modelosSugeridos[0] ?? '')
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState(conexao?.baseUrl ?? '')
  const conectada = !!conexao
  const alterada = conectada && (modelo.trim() !== conexao.modelo || !!apiKey.trim() || (p.urlPersonalizada && baseUrl.trim() !== (conexao.baseUrl ?? '')))
  const completa = !!modelo.trim() && (!p.urlPersonalizada || !!baseUrl.trim()) && (!p.exigeChave || !!apiKey.trim() || (conectada && conexao.temChave))
  const listaModelos = `ia-modelos-${conexao?.id ?? provedor}`

  const enviar = () => {
    if (ocupado || !completa || (conectada && !alterada)) return
    onConectar({ id: conexao?.id, nome: conexao?.nome, provedor, modelo: modelo.trim(), apiKey: apiKey.trim() || undefined,
      baseUrl: p.urlPersonalizada ? baseUrl.trim() : undefined, maxTokens: conexao?.maxTokens ?? null, ativo: conexao?.ativo ?? true })
    setApiKey('')
  }

  const status = conexao?.ultimoTeste
    ? <span className="ia-teste" data-estado={conexao.ultimoTeste.ok ? 'ok' : 'erro'} title={conexao.ultimoTeste.erro ?? undefined}>
        {conexao.ultimoTeste.ok ? `Funcionando · testada ${haQuanto(conexao.ultimoTeste.em)}` : `Falhou ${haQuanto(conexao.ultimoTeste.em)}: ${conexao.ultimoTeste.erro ?? 'erro'}`}
      </span>
    : conectada ? <span className="ia-teste">Ainda não testada</span> : null

  return (
    <li className="ia-linha" data-conectada={conectada || undefined} data-padrao={conexao?.padrao || undefined} data-ativo={conexao ? conexao.ativo : undefined}>
      <form className="ia-linha__form" aria-label={conectada ? conexao.nome : `Conectar ${p.rotulo}`} onSubmit={e => { e.preventDefault(); enviar() }}>
        <MarcaProvedor provedor={provedor} tamanho={34} />
        <div className="ia-linha__info">
          <p className="ia-linha__nome">
            <span>{conectada ? conexao.nome : p.rotulo}</span>
            {p.local && <span className="ia-etiqueta-local">Local</span>}
            {conexao?.padrao && <span className="ia-selo ia-selo--padrao">Padrão</span>}
            {conexao && !conexao.ativo && <span className="ia-selo ia-selo--inativo">Desativada</span>}
          </p>
          <p className="ia-linha__sub">{status ?? p.descricao}</p>
        </div>

        <div className="ia-linha__campo">
          <Input aria-label={`Modelo (${p.rotulo})`} list={listaModelos} value={modelo} onChange={e => setModelo(e.target.value)} maxLength={200} placeholder="Modelo" disabled={ocupado} />
          <datalist id={listaModelos}>{p.modelosSugeridos.map(m => <option key={m} value={m} />)}</datalist>
        </div>

        <div className="ia-linha__campo ia-linha__campo--chave">
          {p.urlPersonalizada && (
            <Input aria-label={`URL do serviço (${p.rotulo})`} type="url" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} maxLength={500} disabled={ocupado}
              placeholder={provedor === 'ollama' ? 'http://localhost:11434/v1' : provedor === 'lmstudio' ? 'http://localhost:1234/v1' : 'https://…/v1'} />
          )}
          {(!p.urlPersonalizada || provedor === 'openai-compativel') && (
            <PasswordInput aria-label={`Chave de API (${p.rotulo})`} autoComplete="off" value={apiKey} onChange={e => setApiKey(e.target.value)} maxLength={500} disabled={ocupado}
              placeholder={conexao?.temChave ? `Salva …${conexao.finalChave}` : p.exigeChave ? `Cole a chave${p.ondeObterChave ? ` (${p.ondeObterChave})` : ''}` : 'Chave (opcional)'} />
          )}
        </div>

        <div className="ia-linha__acoes">
          {(!conectada || alterada) && (
            <GlassButton type="submit" variant={conectada ? 'default' : 'primary'} className="glass-button--small" disabled={ocupado || !completa}>
              {ocupado ? 'Testando…' : conectada ? 'Salvar' : 'Conectar'}
            </GlassButton>
          )}
          {conectada && !alterada && (
            <>
              <GlassButton variant="icon" className="h-8 w-8" aria-label={`Testar "${conexao.nome}"`} title="Testar de novo" disabled={ocupado} onClick={onTestar}>
                <PlugZap size={15} aria-hidden="true" />
              </GlassButton>
              <GlassButton variant="icon" className="ia-estrela h-8 w-8" aria-pressed={conexao.padrao} disabled={ocupado || conexao.padrao || !conexao.ativo}
                aria-label={conexao.padrao ? 'É a conexão padrão' : `Tornar "${conexao.nome}" a conexão padrão`} title={conexao.padrao ? 'Conexão padrão' : 'Tornar padrão'} onClick={onPadrao}>
                <Star size={15} aria-hidden="true" fill={conexao.padrao ? 'currentColor' : 'none'} />
              </GlassButton>
              <Switch compact label={conexao.ativo ? `Desativar "${conexao.nome}"` : `Ativar "${conexao.nome}"`} checked={conexao.ativo} disabled={ocupado} onCheckedChange={() => onAtivo?.()} />
              {onExcluir && <AnimatedTrashButton effect="button" label={`Excluir "${conexao.nome}"`} disabled={ocupado} onDelete={onExcluir} />}
            </>
          )}
        </div>
      </form>
    </li>
  )
}

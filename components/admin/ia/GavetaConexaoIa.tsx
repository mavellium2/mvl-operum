'use client'

import { useState } from 'react'
import { ArrowLeft, CheckCircle2, PlugZap, XCircle } from 'lucide-react'
import Drawer from '@/components/ui/Drawer'
import GlassButton from '@/components/ui/GlassButton'
import FormActions, { FormBody } from '@/components/ui/FormActions'
import { Input } from '@/components/ui/Field'
import PasswordInput from '@/components/ui/PasswordInput'
import { CATALOGO_PROVEDORES, provedorDoCatalogo } from '@/lib/ia/catalogo'
import { salvarConexaoIaAction, testarEntradaIaAction } from '@/app/actions/iaConfig'
import type { ConexaoIaVisao, VisaoConfigIa } from '@/services/iaConfigService'
import MarcaProvedor from './MarcaProvedor'

/** Galeria de provedores (também usada no estado vazio da página). */
export function GaleriaProvedores({ onEscolher, apenas }: { onEscolher: (provedor: string) => void; apenas?: string[] }) {
  const lista = apenas ? CATALOGO_PROVEDORES.filter(p => apenas.includes(p.nome)) : CATALOGO_PROVEDORES
  return (
    <ul className="ia-galeria" aria-label="Provedores de IA">
      {lista.map(p => (
        <li key={p.nome}>
          <GlassButton variant="custom" className="ia-provedor" onClick={() => onEscolher(p.nome)}>
            <MarcaProvedor provedor={p.nome} tamanho={36} />
            <span className="min-w-0">
              <span className="ia-provedor__nome">{p.rotulo}{p.local && <span className="ia-etiqueta-local">Local</span>}</span>
              <span className="ia-provedor__descricao block">{p.descricao}</span>
            </span>
          </GlassButton>
        </li>
      ))}
    </ul>
  )
}

type Resultado = { ok: boolean; mensagem: string; ms?: number } | null

export default function GavetaConexaoIa({ aberta, conexao, provedorInicial, hostsLiberados, onFechar, onSalvo }: {
  aberta: boolean
  /** Conexão em edição; ausente = nova. */
  conexao?: ConexaoIaVisao | null
  /** Nova conexão já com o provedor escolhido (ex.: pela galeria do estado vazio). */
  provedorInicial?: string | null
  hostsLiberados: string[]
  onFechar: () => void
  onSalvo: (visao: VisaoConfigIa, mensagem: string) => void
}) {
  const [provedor, setProvedor] = useState<string | null>(conexao?.provedor ?? provedorInicial ?? null)
  const catalogo = provedor ? provedorDoCatalogo(provedor) : null
  const [nome, setNome] = useState(conexao?.nome ?? '')
  const [modelo, setModelo] = useState(conexao?.modelo ?? catalogo?.modelosSugeridos[0] ?? '')
  const [apiKey, setApiKey] = useState('')
  const [removerChave, setRemoverChave] = useState(false)
  const [baseUrl, setBaseUrl] = useState(conexao?.baseUrl ?? '')
  const [maxTokens, setMaxTokens] = useState(conexao?.maxTokens ? String(conexao.maxTokens) : '')
  const [resultado, setResultado] = useState<Resultado>(null)
  const [testando, setTestando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const mesmoProvedor = conexao?.provedor === provedor
  const temChaveSalva = !!conexao?.temChave && mesmoProvedor && !removerChave

  const escolher = (nomeProvedor: string) => {
    setProvedor(nomeProvedor)
    const novo = provedorDoCatalogo(nomeProvedor)
    setModelo(nomeProvedor === conexao?.provedor ? conexao.modelo : novo?.modelosSugeridos[0] ?? '')
    setResultado(null); setErro('')
  }

  const dados = () => ({
    id: conexao?.id, nome: nome.trim() || undefined, provedor: provedor!, modelo, apiKey: apiKey.trim() || undefined,
    removerChave: removerChave || undefined, baseUrl: catalogo?.urlPersonalizada ? baseUrl.trim() : undefined,
    maxTokens: maxTokens.trim() ? Number(maxTokens) : null, ativo: conexao?.ativo ?? true,
  })

  const testar = async () => {
    setTestando(true); setResultado(null); setErro('')
    setResultado(await testarEntradaIaAction(dados()))
    setTestando(false)
  }

  const salvar = async () => {
    if (salvando || !provedor) return
    setSalvando(true); setErro('')
    const r = await salvarConexaoIaAction(dados())
    setSalvando(false)
    if ('error' in r) { setErro(r.error ?? 'Não foi possível salvar.'); return }
    onSalvo(r.config, conexao ? 'Conexão atualizada.' : 'Conexão adicionada.')
  }

  return (
    <Drawer isOpen={aberta} onClose={onFechar} title={conexao ? 'Editar conexão de IA' : 'Adicionar provedor de IA'} width="w-[520px]">
      {!catalogo ? (
        <div className="overflow-y-auto p-5">
          <p className="mb-4 text-sm text-[var(--ap-muted,#5b6478)]">Escolha o provedor. Você pode conectar quantos quiser e escolher qual usar em cada mapa.</p>
          <GaleriaProvedores onEscolher={escolher} />
        </div>
      ) : (
        <form className="form-layout h-full" onSubmit={e => { e.preventDefault(); void salvar() }}>
          <FormBody className="space-y-5 px-5 pt-4">
            <div className="ia-form-topo">
              <MarcaProvedor provedor={catalogo.nome} tamanho={44} />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-[var(--ap-text,#141726)]">{catalogo.rotulo}</p>
                <p className="ia-dica">{catalogo.descricao}</p>
              </div>
              <GlassButton variant="ghost" className="glass-button--small" onClick={() => setProvedor(null)}><ArrowLeft size={14} aria-hidden="true" /> Trocar</GlassButton>
            </div>

            <div className="ia-campo">
              <label htmlFor="ia-modelo">Modelo</label>
              <Input id="ia-modelo" value={modelo} onChange={e => { setModelo(e.target.value); setResultado(null) }} maxLength={200} required placeholder="Nome do modelo" />
              {catalogo.modelosSugeridos.length > 0 && (
                <div className="ia-sugestoes" aria-label="Modelos sugeridos">
                  {catalogo.modelosSugeridos.map(m => (
                    <GlassButton key={m} variant="custom" className="opcoes-multiplas-opcao" aria-pressed={modelo === m} onClick={() => { setModelo(m); setResultado(null) }}>{m}</GlassButton>
                  ))}
                </div>
              )}
            </div>

            {catalogo.urlPersonalizada && (
              <div className="ia-campo">
                <label htmlFor="ia-url">URL do serviço</label>
                <Input id="ia-url" type="url" value={baseUrl} onChange={e => { setBaseUrl(e.target.value); setResultado(null) }} maxLength={500}
                  placeholder={catalogo.nome === 'ollama' ? 'http://localhost:11434/v1' : catalogo.nome === 'lmstudio' ? 'http://localhost:1234/v1' : 'https://ia.exemplo.com/v1'} aria-describedby="ia-url-dica" />
                <p id="ia-url-dica" className="ia-dica">
                  {hostsLiberados.length ? `Hosts liberados neste servidor: ${hostsLiberados.join(', ')}.` : 'Nenhum host liberado neste servidor: o operador da plataforma precisa definir IA_HOSTS_PERMITIDOS.'}
                </p>
              </div>
            )}

            <div className="ia-campo">
              <label htmlFor="ia-chave">Chave de API {!catalogo.exigeChave && <span className="font-normal text-[var(--ap-muted,#5b6478)]">(opcional)</span>}</label>
              <PasswordInput id="ia-chave" autoComplete="off" value={apiKey} onChange={e => { setApiKey(e.target.value); setResultado(null) }} maxLength={500}
                placeholder={temChaveSalva ? `Salva, termina em …${conexao?.finalChave ?? ''}. Deixe em branco para manter.` : 'Cole a chave aqui'} aria-describedby="ia-chave-dica" />
              <div id="ia-chave-dica" className="ia-dica flex flex-wrap items-center gap-2">
                {catalogo.ondeObterChave && <span>Crie a chave em <strong>{catalogo.ondeObterChave}</strong>. Ela fica cifrada e não aparece de novo.</span>}
                {conexao?.temChave && mesmoProvedor && (removerChave
                  ? <span>A chave salva será apagada. <GlassButton variant="ghost" className="glass-button--small" onClick={() => setRemoverChave(false)}>Desfazer</GlassButton></span>
                  : <GlassButton variant="ghost" className="glass-button--small" onClick={() => { setRemoverChave(true); setApiKey('') }}>Apagar chave salva</GlassButton>)}
              </div>
            </div>

            <div className="ia-campo">
              <label htmlFor="ia-nome">Nome da conexão <span className="font-normal text-[var(--ap-muted,#5b6478)]">(opcional)</span></label>
              <Input id="ia-nome" value={nome} onChange={e => setNome(e.target.value)} maxLength={80} placeholder={`${catalogo.rotulo} · ${modelo || 'modelo'}`} />
              <p className="ia-dica">Aparece no seletor de modelo do Mapa mental.</p>
            </div>

            <details className="ia-avancado">
              <summary>Avançado</summary>
              <div className="ia-campo mt-3">
                <label htmlFor="ia-max">Limite de tokens por resposta</label>
                <Input id="ia-max" type="number" inputMode="numeric" min={256} max={64000} step={256} value={maxTokens} onChange={e => setMaxTokens(e.target.value)} placeholder="8000" />
              </div>
            </details>

            {resultado && (
              <p role="status" className="ia-resultado" data-ok={resultado.ok}>
                {resultado.ok ? <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> : <XCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />}
                <span>{resultado.mensagem}{resultado.ok && resultado.ms ? ` (${(resultado.ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s)` : ''}</span>
              </p>
            )}
            {erro && <p role="alert" className="ia-resultado" data-ok="false"><XCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" /><span>{erro}</span></p>}
          </FormBody>
          <FormActions className="px-5">
            <GlassButton onClick={() => void testar()} disabled={testando || salvando || !modelo.trim()}><PlugZap size={16} aria-hidden="true" /> {testando ? 'Testando…' : 'Testar conexão'}</GlassButton>
            <GlassButton type="submit" variant="primary" disabled={salvando || !modelo.trim()}>{salvando ? 'Salvando…' : conexao ? 'Salvar' : 'Adicionar'}</GlassButton>
          </FormActions>
        </form>
      )}
    </Drawer>
  )
}

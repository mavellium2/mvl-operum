'use client'

import { useState } from 'react'
import { CheckCircle2, KeyRound, PlugZap, Server, Sparkles, XCircle } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import SettingsCard from '@/components/configuracoes/SettingsCard'
import FormActions from '@/components/ui/FormActions'
import { Input } from '@/components/ui/Field'
import PasswordInput from '@/components/ui/PasswordInput'
import Select from '@/components/ui/Select'
import Switch from '@/components/ui/Switch'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { CATALOGO_PROVEDORES, provedorDoCatalogo } from '@/lib/ia/catalogo'
import { removerConfigIaAction, salvarConfigIaAction, testarConfigIaAction } from '@/app/actions/iaConfig'
import type { VisaoConfigIa } from '@/services/iaConfigService'

type Teste = { ok: boolean; mensagem: string; ms?: number } | null

export default function ConfigIaClient({ inicial, hostsLiberados }: { inicial: VisaoConfigIa; hostsLiberados: string[] }) {
  const { toast } = useToast()
  const [visao, setVisao] = useState(inicial)
  const salvo = visao.instituicao
  const [provedor, setProvedor] = useState(salvo?.provedor ?? 'anthropic')
  const [modelo, setModelo] = useState(salvo?.modelo ?? provedorDoCatalogo('anthropic')!.modelosSugeridos[0])
  const [apiKey, setApiKey] = useState('')
  const [removerChave, setRemoverChave] = useState(false)
  const [baseUrl, setBaseUrl] = useState(salvo?.baseUrl ?? '')
  const [maxTokens, setMaxTokens] = useState(salvo?.maxTokens ? String(salvo.maxTokens) : '')
  const [ativo, setAtivo] = useState(salvo?.ativo ?? true)
  const [salvando, setSalvando] = useState(false)
  const [testando, setTestando] = useState(false)
  const [teste, setTeste] = useState<Teste>(null)
  const [confirmarRemocao, setConfirmarRemocao] = useState(false)

  const catalogo = provedorDoCatalogo(provedor)!
  const mesmoProvedor = salvo?.provedor === provedor
  const temChaveSalva = !!salvo?.temChave && mesmoProvedor && !removerChave
  const dados = () => ({
    provedor, modelo, apiKey: apiKey.trim() || undefined, removerChave: removerChave || (!mesmoProvedor && !apiKey.trim()) || undefined,
    baseUrl: catalogo.urlPersonalizada ? baseUrl.trim() : undefined,
    maxTokens: maxTokens.trim() ? Number(maxTokens) : null, ativo,
  })

  const trocarProvedor = (nome: string) => {
    setProvedor(nome)
    const novo = provedorDoCatalogo(nome)
    if (novo && !novo.modelosSugeridos.includes(modelo)) setModelo(nome === salvo?.provedor ? salvo.modelo : novo.modelosSugeridos[0] ?? '')
    setTeste(null)
  }

  const testar = async () => {
    setTestando(true); setTeste(null)
    setTeste(await testarConfigIaAction(dados()))
    setTestando(false)
  }

  const salvar = async () => {
    if (salvando) return
    setSalvando(true)
    const r = await salvarConfigIaAction(dados())
    setSalvando(false)
    if ('error' in r) { toast(r.error ?? 'Erro ao salvar', 'error'); return }
    setVisao(r.config); setApiKey(''); setRemoverChave(false)
    toast('Configuração de IA salva.', 'success')
  }

  const remover = async () => {
    setConfirmarRemocao(false)
    const r = await removerConfigIaAction()
    if ('error' in r) { toast(r.error ?? 'Erro ao remover', 'error'); return }
    setVisao(r.config); setApiKey(''); setRemoverChave(false); setTeste(null)
    toast('A instituição voltou a usar a IA do servidor.', 'success')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-8">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-[var(--ap-text,#141726)]"><Sparkles size={22} aria-hidden="true" className="text-[var(--ap-accent,#7c5cc4)]" /> Inteligência artificial</h1>
        <p className="mt-1 text-sm text-[var(--ap-muted,#5b6478)]">Escolha o provedor de IA usado pela instituição no Mapa mental. A chave fica guardada cifrada e nunca é mostrada de novo.</p>
      </header>

      <SettingsCard as="section" aria-labelledby="ia-em-uso">
        <h2 id="ia-em-uso" className="text-xs font-bold uppercase tracking-wider text-[var(--ap-muted,#5b6478)]">Em uso agora</h2>
        {visao.emUso ? (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--ap-text,#141726)]">
            {visao.emUso.origem === 'instituicao' ? <KeyRound size={16} aria-hidden="true" /> : <Server size={16} aria-hidden="true" />}
            <strong>{visao.emUso.rotulo}</strong>{visao.emUso.modelo && <> · {visao.emUso.modelo}</>}
            <span className="rounded-full bg-[color-mix(in_srgb,var(--ap-muted,#64748b)_14%,transparent)] px-2 py-0.5 text-xs text-[var(--ap-muted,#5b6478)]">
              {visao.emUso.origem === 'instituicao' ? 'configuração da instituição' : 'padrão do servidor'}
            </span>
          </p>
        ) : (
          <p className="mt-2 text-sm text-[var(--ap-text,#141726)]">Nenhuma IA configurada: o Mapa mental fica desligado até você salvar um provedor abaixo.</p>
        )}
      </SettingsCard>

      <SettingsCard as="section" aria-labelledby="ia-instituicao">
        <form className="form-layout" onSubmit={e => { e.preventDefault(); void salvar() }}>
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="ia-instituicao" className="text-base font-semibold text-[var(--ap-text,#141726)]">Provedor da instituição</h2>
              <p className="mt-0.5 text-sm text-[var(--ap-muted,#5b6478)]">
                {visao.servidor ? `Desligado, vale o padrão do servidor (${visao.servidor.rotulo}${visao.servidor.modelo ? ` · ${visao.servidor.modelo}` : ''}).` : 'Desligado, a IA fica indisponível (o servidor não tem padrão).'}
              </p>
            </div>
            <Switch label="Usar este provedor" checked={ativo} onCheckedChange={setAtivo} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-sm font-medium text-[var(--ap-text,#141726)]" aria-hidden="true">Provedor</p>
              <Select ariaLabel="Provedor" searchable={false} value={provedor} onChange={v => { if (v) trocarProvedor(v) }}
                options={CATALOGO_PROVEDORES.map(p => ({ value: p.nome, label: p.rotulo, description: p.urlPersonalizada ? 'Endereço próprio' : undefined }))} />
            </div>
            <div>
              <label htmlFor="ia-modelo" className="mb-1.5 block text-sm font-medium text-[var(--ap-text,#141726)]">Modelo</label>
              <Input id="ia-modelo" list="ia-modelos" value={modelo} onChange={e => { setModelo(e.target.value); setTeste(null) }} maxLength={200} required className="w-full" placeholder="Nome do modelo" />
              <datalist id="ia-modelos">{catalogo.modelosSugeridos.map(m => <option key={m} value={m} />)}</datalist>
            </div>
          </div>

          {catalogo.urlPersonalizada && (
            <div>
              <label htmlFor="ia-url" className="mb-1.5 block text-sm font-medium text-[var(--ap-text,#141726)]">URL do serviço</label>
              <Input id="ia-url" type="url" value={baseUrl} onChange={e => { setBaseUrl(e.target.value); setTeste(null) }} maxLength={500} className="w-full"
                placeholder={provedor === 'ollama' ? 'http://ollama.interno:11434/v1' : 'https://ia.exemplo.com/v1'} aria-describedby="ia-url-dica" />
              <p id="ia-url-dica" className="mt-1 text-xs text-[var(--ap-muted,#5b6478)]">
                {hostsLiberados.length ? `Hosts liberados neste servidor: ${hostsLiberados.join(', ')}.` : 'Nenhum host liberado neste servidor: o operador da plataforma precisa definir IA_HOSTS_PERMITIDOS.'}
              </p>
            </div>
          )}

          <div>
            <label htmlFor="ia-chave" className="mb-1.5 block text-sm font-medium text-[var(--ap-text,#141726)]">
              Chave de API {!catalogo.exigeChave && <span className="font-normal text-[var(--ap-muted,#5b6478)]">(opcional)</span>}
            </label>
            <PasswordInput id="ia-chave" autoComplete="off" value={apiKey} onChange={e => { setApiKey(e.target.value); setTeste(null) }} maxLength={500}
              placeholder={temChaveSalva ? `Chave salva terminando em …${salvo?.finalChave ?? ''}. Deixe em branco para manter.` : 'Cole a chave aqui'}
              aria-describedby="ia-chave-dica" />
            <div id="ia-chave-dica" className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ap-muted,#5b6478)]">
              {catalogo.ondeObterChave && <span>Crie a chave em {catalogo.ondeObterChave}.</span>}
              {salvo?.temChave && mesmoProvedor && (
                removerChave
                  ? <span>A chave salva será apagada ao salvar. <GlassButton variant="ghost" className="glass-button--small" onClick={() => setRemoverChave(false)}>Desfazer</GlassButton></span>
                  : <GlassButton variant="ghost" className="glass-button--small" onClick={() => { setRemoverChave(true); setApiKey('') }}>Apagar chave salva</GlassButton>
              )}
            </div>
          </div>

          <div className="sm:w-1/2">
            <label htmlFor="ia-max" className="mb-1.5 block text-sm font-medium text-[var(--ap-text,#141726)]">Limite de tokens por resposta <span className="font-normal text-[var(--ap-muted,#5b6478)]">(opcional)</span></label>
            <Input id="ia-max" type="number" inputMode="numeric" min={256} max={64000} step={256} value={maxTokens} onChange={e => setMaxTokens(e.target.value)} placeholder="8000" className="w-full" />
          </div>

          {teste && (
            <p role="status" className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${teste.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
              {teste.ok ? <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> : <XCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />}
              <span>{teste.mensagem}{teste.ok && teste.ms ? ` (${(teste.ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s)` : ''}</span>
            </p>
          )}
          {salvo && (
            <p className="text-xs text-[var(--ap-muted,#5b6478)]">
              Última alteração em {new Date(salvo.atualizadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{salvo.atualizadoPor ? ` por ${salvo.atualizadoPor}` : ''}.
            </p>
          )}
        </div>
        <FormActions className="mt-5">
          {salvo && <GlassButton variant="danger" className="mr-auto" onClick={() => setConfirmarRemocao(true)}>Remover configuração</GlassButton>}
          <GlassButton onClick={() => void testar()} disabled={testando || salvando}><PlugZap size={16} aria-hidden="true" /> {testando ? 'Testando…' : 'Testar conexão'}</GlassButton>
          <GlassButton type="submit" variant="primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</GlassButton>
        </FormActions>
        </form>
      </SettingsCard>

      <ConfirmDialog isOpen={confirmarRemocao} onClose={() => setConfirmarRemocao(false)} onConfirm={() => void remover()}
        title="Remover a configuração de IA?" confirmLabel="Remover"
        message={visao.servidor ? `A chave salva é apagada e a instituição volta a usar o padrão do servidor (${visao.servidor.rotulo}).` : 'A chave salva é apagada e o Mapa mental fica sem IA até uma nova configuração.'} />
    </div>
  )
}

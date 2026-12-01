'use client'

import './config-ia.css'
import { useState } from 'react'
import { Pencil, PlugZap, Plus, Server, Sparkles, Star } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import Switch from '@/components/ui/Switch'
import { useToast } from '@/components/ui/Toast'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import { definirPadraoIaAction, excluirConexaoIaAction, salvarConexaoIaAction, testarConexaoSalvaIaAction } from '@/app/actions/iaConfig'
import type { ConexaoIaVisao, VisaoConfigIa } from '@/services/iaConfigService'
import MarcaProvedor from './MarcaProvedor'
import GavetaConexaoIa, { GaleriaProvedores } from './GavetaConexaoIa'

/** "há 3 min", "há 2 h", "em 01/12". */
function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.round((agora - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`
  return `em ${new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
}

type Gaveta = { conexao: ConexaoIaVisao | null; provedor: string | null } | null

export default function ConfigIaClient({ inicial, hostsLiberados }: { inicial: VisaoConfigIa; hostsLiberados: string[] }) {
  const { toast } = useToast()
  const [visao, setVisao] = useState(inicial)
  const [gaveta, setGaveta] = useState<Gaveta>(null)
  const [testando, setTestando] = useState<string | null>(null)

  const aplicar = (r: { success: true; config: VisaoConfigIa } | { error?: string }, ok?: string) => {
    if (!('config' in r)) { toast(r.error ?? 'Não foi possível concluir.', 'error'); return }
    setVisao(r.config)
    if (ok) toast(ok, 'success')
  }

  const testar = async (c: ConexaoIaVisao) => {
    setTestando(c.id)
    const r = await testarConexaoSalvaIaAction(c.id)
    setTestando(null)
    if ('error' in r) { toast(r.error ?? 'Erro ao testar.', 'error'); return }
    setVisao(r.visao)
    toast(r.resultado.mensagem, r.resultado.ok ? 'success' : 'error')
  }

  const alternarAtivo = async (c: ConexaoIaVisao) => {
    aplicar(await salvarConexaoIaAction({ id: c.id, nome: c.nome, provedor: c.provedor, modelo: c.modelo, baseUrl: c.baseUrl ?? undefined, maxTokens: c.maxTokens, ativo: !c.ativo }),
      c.ativo ? 'Conexão desativada.' : 'Conexão ativada.')
  }

  return (
    <div className="ia-pagina">
      <header className="ia-cabecalho">
        <div>
          <h1><span className="ia-icone-titulo"><Sparkles size={19} aria-hidden="true" /></span> Inteligência artificial</h1>
          <p>Conecte um ou mais provedores de IA para o Mapa mental. A conexão padrão é usada quando ninguém escolhe outra.</p>
        </div>
        {visao.conexoes.length > 0 && (
          <GlassButton variant="primary" onClick={() => setGaveta({ conexao: null, provedor: null })}><Plus size={16} aria-hidden="true" /> Adicionar provedor</GlassButton>
        )}
      </header>

      {visao.conexoes.length === 0 ? (
        <section className="ia-vazio" aria-labelledby="ia-vazio-titulo">
          <h2 id="ia-vazio-titulo">Conecte o primeiro provedor de IA</h2>
          <p>Escolha um provedor, cole a chave de API e teste. Depois você pode adicionar outros e escolher qual usar em cada mapa.</p>
          <GaleriaProvedores apenas={['anthropic', 'openai', 'gemini', 'ollama']} onEscolher={p => setGaveta({ conexao: null, provedor: p })} />
          <GlassButton variant="ghost" className="mt-4" onClick={() => setGaveta({ conexao: null, provedor: null })}>Ver todos os provedores</GlassButton>
        </section>
      ) : (
        <section aria-labelledby="ia-conexoes">
          <h2 id="ia-conexoes" className="ia-secao-titulo">Conexões ({visao.conexoes.length})</h2>
          <ul className="ia-lista">
            {visao.conexoes.map(c => {
              const p = provedorDoCatalogo(c.provedor)
              return (
                <li key={c.id} className="ia-cartao" data-padrao={c.padrao} data-ativo={c.ativo}>
                  <MarcaProvedor provedor={c.provedor} />
                  <div className="ia-cartao__corpo">
                    <p className="ia-cartao__nome">
                      <span>{c.nome}</span>
                      {c.padrao && <span className="ia-selo ia-selo--padrao">Padrão</span>}
                      {!c.ativo && <span className="ia-selo ia-selo--inativo">Desativada</span>}
                    </p>
                    <p className="ia-cartao__detalhes">
                      <span>{p?.rotulo ?? c.provedor}</span>
                      <code>{c.modelo}</code>
                      {c.temChave ? <span>chave …{c.finalChave}</span> : p?.exigeChave ? <span className="text-red-700">sem chave</span> : null}
                      {c.ultimoTeste
                        ? <span className="ia-teste" data-estado={c.ultimoTeste.ok ? 'ok' : 'erro'} title={c.ultimoTeste.erro ?? undefined}>
                            {c.ultimoTeste.ok ? `Funcionando · testada ${haQuanto(c.ultimoTeste.em)}` : `Falhou ${haQuanto(c.ultimoTeste.em)}`}
                          </span>
                        : <span className="ia-teste">Ainda não testada</span>}
                    </p>
                  </div>
                  <div className="ia-cartao__acoes">
                    <GlassButton variant="ghost" className="glass-button--small" disabled={testando === c.id} onClick={() => void testar(c)}>
                      <PlugZap size={14} aria-hidden="true" /> {testando === c.id ? 'Testando…' : 'Testar'}
                    </GlassButton>
                    <GlassButton variant="icon" className="ia-estrela h-8 w-8" aria-pressed={c.padrao} disabled={c.padrao || !c.ativo}
                      aria-label={c.padrao ? 'É a conexão padrão' : `Tornar "${c.nome}" a conexão padrão`} title={c.padrao ? 'Conexão padrão' : 'Tornar padrão'}
                      onClick={async () => aplicar(await definirPadraoIaAction(c.id), `"${c.nome}" agora é a conexão padrão.`)}>
                      <Star size={15} aria-hidden="true" fill={c.padrao ? 'currentColor' : 'none'} />
                    </GlassButton>
                    <Switch compact label={c.ativo ? `Desativar "${c.nome}"` : `Ativar "${c.nome}"`} checked={c.ativo} onCheckedChange={() => void alternarAtivo(c)} />
                    <GlassButton variant="icon" className="h-8 w-8" aria-label={`Editar "${c.nome}"`} title="Editar" onClick={() => setGaveta({ conexao: c, provedor: c.provedor })}>
                      <Pencil size={15} aria-hidden="true" />
                    </GlassButton>
                    <AnimatedTrashButton effect="button" label={`Excluir "${c.nome}"`} onDelete={async () => aplicar(await excluirConexaoIaAction(c.id), 'Conexão excluída.')} />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <p className="ia-servidor">
        <Server size={16} aria-hidden="true" className="shrink-0" />
        {visao.servidor
          ? <span>Padrão do servidor: <strong>{visao.servidor.rotulo}{visao.servidor.modelo ? ` · ${visao.servidor.modelo}` : ''}</strong>. Usado quando a instituição não tem conexão ativa.</span>
          : <span>O servidor não tem IA padrão: sem conexão ativa aqui, o Mapa mental fica desligado.</span>}
      </p>

      {gaveta && (
        <GavetaConexaoIa
          key={gaveta.conexao?.id ?? `nova:${gaveta.provedor ?? ''}`}
          aberta
          conexao={gaveta.conexao}
          provedorInicial={gaveta.provedor}
          hostsLiberados={hostsLiberados}
          onFechar={() => setGaveta(null)}
          onSalvo={(v, msg) => { setVisao(v); setGaveta(null); toast(msg, 'success') }}
        />
      )}
    </div>
  )
}

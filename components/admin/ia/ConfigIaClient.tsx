'use client'

import './config-ia.css'
import { useState } from 'react'
import { Plus, Server } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import { useToast } from '@/components/ui/Toast'
import { conectarIaAction, excluirConexaoIaAction, reordenarIaAction, salvarConexaoIaAction, testarConexaoSalvaIaAction } from '@/app/actions/iaConfig'
import type { ConexaoIaVisao, VisaoConfigIa } from '@/services/iaConfigService'
import LinhaConexaoIa from './LinhaConexaoIa'
import NovaConexaoIa from './NovaConexaoIa'
import type { DadosConexaoIa } from './utilIa'

/**
 * Projeto → Inteligência artificial (ADR-118, ADR-133): a ordem de uso das conexões de IA do projeto.
 * O Mapa mental usa a 1ª ativa; se ela falhar, a próxima; por último, o padrão do servidor.
 */
export default function ConfigIaClient({ projetoId, inicial, hostsLiberados }: { projetoId: string; inicial: VisaoConfigIa; hostsLiberados: string[] }) {
  const { toast } = useToast()
  const [visao, setVisao] = useState(inicial)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [adicionando, setAdicionando] = useState<{ provedor?: string } | null>(inicial.conexoes.length ? null : {})
  const [arrastado, setArrastado] = useState<string | null>(null)
  const conexoes = visao.conexoes
  const ativas = conexoes.filter(c => c.ativo)
  // A primeira que de fato é usada: ativa e sem falha no último teste.
  const primeiraEfetiva = ativas.find(c => c.ultimoTeste?.ok !== false)?.id

  const aplicar = (r: { config?: VisaoConfigIa; error?: string }, ok?: string) => {
    if (!r.config) { toast(r.error ?? 'Não foi possível concluir.', 'error'); return false }
    setVisao(r.config)
    if (ok) toast(ok, 'success')
    return true
  }

  const conectar = async (chave: string, dados: DadosConexaoIa) => {
    setOcupado(chave)
    const r = await conectarIaAction(projetoId, dados)
    setOcupado(null)
    if (!('config' in r)) { toast(r.error ?? 'Não foi possível conectar.', 'error'); return }
    setVisao(r.config)
    if (chave === 'nova') setAdicionando(null)
    if (r.resultado) toast(r.resultado.ok ? r.resultado.mensagem : `Salvo, mas o teste falhou: ${r.resultado.mensagem}`, r.resultado.ok ? 'success' : 'error')
  }

  const reordenar = async (ids: string[]) => {
    // Otimista: a lista muda na hora; se o servidor recusar, volta.
    const anterior = visao
    setVisao(v => ({ ...v, conexoes: ids.map((id, ordem) => ({ ...v.conexoes.find(c => c.id === id)!, ordem })) }))
    const r = await reordenarIaAction(projetoId, ids)
    if (!('config' in r)) { setVisao(anterior); toast(r.error ?? 'Não foi possível reordenar.', 'error'); return }
    setVisao(r.config)
  }
  const mover = (id: string, delta: -1 | 1) => {
    const ids = conexoes.map(c => c.id)
    const i = ids.indexOf(id), j = i + delta
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    void reordenar(ids)
  }
  const soltarSobre = (destino: string) => {
    if (!arrastado || arrastado === destino) return
    const ids = conexoes.map(c => c.id).filter(id => id !== arrastado)
    ids.splice(ids.indexOf(destino), 0, arrastado)
    setArrastado(null)
    void reordenar(ids)
  }

  const testar = async (c: ConexaoIaVisao) => {
    setOcupado(c.id)
    const r = await testarConexaoSalvaIaAction(projetoId, c.id)
    setOcupado(null)
    if (!('visao' in r)) { toast(r.error ?? 'Erro ao testar.', 'error'); return }
    setVisao(r.visao)
    toast(r.resultado.mensagem, r.resultado.ok ? 'success' : 'error')
  }

  return (
    <div className="ia-pagina">
      <div className="ia-barra">
        <div className="min-w-0">
          <h1 className="ia-barra__titulo">Ordem de uso da IA</h1>
          <p className="ia-barra__dica">Vale só para este projeto: o Mapa mental usa a 1ª conexão; se ela falhar, tenta a próxima. Arraste para mudar a ordem.</p>
        </div>
      </div>

      <div className="ia-tabela">
        {conexoes.length === 0 && <p className="ia-vazio">Nenhum provedor conectado ainda. Escolha um abaixo, cole a chave e conecte.</p>}
        {conexoes.length > 0 && (
          <>
          <div className="ia-grade ia-cabecalho-tabela" aria-hidden="true">
            <span>Ordem</span><span>Conexão</span><span>Modelo</span><span>Chave</span><span>Último teste</span><span className="ia-cabecalho-tabela__acoes">Ações</span>
          </div>
          <ol className="ia-ordem" aria-label="Conexões de IA em ordem de uso">
            {conexoes.map(c => (
              <LinhaConexaoIa key={`${c.id}:${c.atualizadoEm}`} conexao={c} posicao={c.ativo ? ativas.indexOf(c) + 1 : null} usadaPrimeiro={c.id === primeiraEfetiva} total={conexoes.length}
                ocupado={ocupado === c.id} arrastando={arrastado === c.id}
                onArrastar={setArrastado} onSoltar={soltarSobre} onMover={d => mover(c.id, d)}
                onSalvar={dados => void conectar(c.id, dados)}
                onTestar={() => void testar(c)}
                onAtivo={async () => { setOcupado(c.id); aplicar(await salvarConexaoIaAction(projetoId, { id: c.id, nome: c.nome, provedor: c.provedor, modelo: c.modelo, baseUrl: c.baseUrl ?? undefined, maxTokens: c.maxTokens, ativo: !c.ativo }), c.ativo ? 'Conexão desativada: sai da ordem de uso.' : 'Conexão ativada.'); setOcupado(null) }}
                onExcluir={async () => { aplicar(await excluirConexaoIaAction(projetoId, c.id), 'Conexão excluída.') }}
              />
            ))}
          </ol>
          </>
        )}
        {!adicionando && (
          <GlassButton variant="custom" className="ia-adicionar" onClick={() => setAdicionando({})}>
            <Plus size={16} aria-hidden="true" /> Adicionar provedor ou modelo
          </GlassButton>
        )}
        {adicionando && (
          <NovaConexaoIa key={adicionando.provedor ?? 'nova'} conexoes={conexoes} provedorInicial={adicionando.provedor} ocupado={ocupado === 'nova'}
            onConectar={dados => void conectar('nova', dados)} onCancelar={conexoes.length ? () => setAdicionando(null) : undefined} />
        )}
        <p className="ia-servidor">
          <Server size={15} aria-hidden="true" className="shrink-0" />
          {visao.servidor
            ? <span>Por último: <strong>padrão do servidor</strong> · {visao.servidor.rotulo}{visao.servidor.modelo ? ` · ${visao.servidor.modelo}` : ''}</span>
            : <span>Sem padrão do servidor: se nenhuma conexão acima funcionar, o Mapa mental fica sem IA.</span>}
        </p>
      </div>

      <p className="ia-rodape">
        Chaves cifradas e nunca exibidas.{' '}
        {hostsLiberados.length ? `Hosts liberados para Ollama, LM Studio e serviço próprio: ${hostsLiberados.join(', ')}.` : 'Ollama, LM Studio e serviço próprio exigem o host liberado em IA_HOSTS_PERMITIDOS.'}
      </p>
    </div>
  )
}

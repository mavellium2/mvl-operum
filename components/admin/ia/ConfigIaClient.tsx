'use client'

import './config-ia.css'
import { useState } from 'react'
import { Server, Sparkles } from 'lucide-react'
import { useToast } from '@/components/ui/Toast'
import { CATALOGO_PROVEDORES } from '@/lib/ia/catalogo'
import { conectarIaAction, definirPadraoIaAction, excluirConexaoIaAction, salvarConexaoIaAction, testarConexaoSalvaIaAction } from '@/app/actions/iaConfig'
import type { ConexaoIaVisao, VisaoConfigIa } from '@/services/iaConfigService'
import LinhaProvedorIa, { type DadosLinhaIa } from './LinhaProvedorIa'

/**
 * Administração → Inteligência artificial (ADR-118): uma linha por provedor. Colar a chave e
 * Enter conecta (salva e testa); os conectados ficam em cima, com padrão, liga/desliga e excluir.
 */
export default function ConfigIaClient({ inicial, hostsLiberados }: { inicial: VisaoConfigIa; hostsLiberados: string[] }) {
  const { toast } = useToast()
  const [visao, setVisao] = useState(inicial)
  const [ocupado, setOcupado] = useState<string | null>(null)

  const executar = async <T extends { config?: VisaoConfigIa; error?: string }>(chave: string, acao: () => Promise<T>, ok?: (r: T) => string | null) => {
    setOcupado(chave)
    const r = await acao()
    setOcupado(null)
    if (!r.config) { toast(r.error ?? 'Não foi possível concluir.', 'error'); return }
    setVisao(r.config)
    const msg = ok?.(r)
    if (msg) toast(msg, 'success')
  }

  const conectar = (chave: string, dados: DadosLinhaIa) => {
    setOcupado(chave)
    void conectarIaAction(dados).then(r => {
      setOcupado(null)
      if (!('config' in r)) { toast(r.error ?? 'Não foi possível conectar.', 'error'); return }
      setVisao(r.config)
      if (r.resultado) toast(r.resultado.ok ? `Conectado: ${r.resultado.mensagem.replace(/^Conectado: /, '')}` : `Salvo, mas o teste falhou: ${r.resultado.mensagem}`, r.resultado.ok ? 'success' : 'error')
    })
  }

  const testar = async (c: ConexaoIaVisao) => {
    setOcupado(c.id)
    const r = await testarConexaoSalvaIaAction(c.id)
    setOcupado(null)
    if (!('visao' in r)) { toast(r.error ?? 'Erro ao testar.', 'error'); return }
    setVisao(r.visao)
    toast(r.resultado.mensagem, r.resultado.ok ? 'success' : 'error')
  }

  const conectados = new Set(visao.conexoes.map(c => c.provedor))
  const disponiveis = CATALOGO_PROVEDORES.filter(p => !conectados.has(p.nome))
  const padrao = visao.conexoes.find(c => c.padrao)

  return (
    <div className="ia-pagina">
      <div className="ia-cabecalho">
        <span className="ia-icone-titulo" aria-hidden="true"><Sparkles size={18} /></span>
        <div className="min-w-0 flex-1">
          <h1>Inteligência artificial</h1>
          <p>Provedores usados pelo Mapa mental. Cole a chave e aperte Enter para conectar e testar.</p>
        </div>
        <p className="ia-em-uso" role="status">
          {padrao ? <>Padrão: <strong>{padrao.nome}</strong></>
            : visao.servidor ? <><Server size={13} aria-hidden="true" /> Usando o padrão do servidor: <strong>{visao.servidor.rotulo}</strong></>
            : 'Nenhuma IA ativa'}
        </p>
      </div>

      {visao.conexoes.length > 0 && (
        <section aria-labelledby="ia-conectados">
          <h2 id="ia-conectados" className="ia-secao-titulo">Conectados</h2>
          <ul className="ia-tabela">
            {visao.conexoes.map(c => (
              <LinhaProvedorIa key={`${c.id}:${c.atualizadoEm}`} provedor={c.provedor} conexao={c} ocupado={ocupado === c.id}
                onConectar={dados => conectar(c.id, dados)}
                onTestar={() => void testar(c)}
                onPadrao={() => void executar(c.id, () => definirPadraoIaAction(c.id), () => `"${c.nome}" agora é a padrão.`)}
                onAtivo={() => void executar(c.id, () => salvarConexaoIaAction({ id: c.id, nome: c.nome, provedor: c.provedor, modelo: c.modelo, baseUrl: c.baseUrl ?? undefined, maxTokens: c.maxTokens, ativo: !c.ativo }), () => (c.ativo ? 'Conexão desativada.' : 'Conexão ativada.'))}
                onExcluir={() => executar(c.id, () => excluirConexaoIaAction(c.id), () => 'Conexão excluída.')}
              />
            ))}
          </ul>
        </section>
      )}

      {disponiveis.length > 0 && (
        <section aria-labelledby="ia-disponiveis">
          <h2 id="ia-disponiveis" className="ia-secao-titulo">{visao.conexoes.length ? 'Adicionar provedor' : 'Conecte um provedor'}</h2>
          <ul className="ia-tabela">
            {disponiveis.map(p => (
              <LinhaProvedorIa key={p.nome} provedor={p.nome} ocupado={ocupado === p.nome} onConectar={dados => conectar(p.nome, dados)} />
            ))}
          </ul>
        </section>
      )}

      <p className="ia-rodape">
        A chave fica cifrada e só o final aparece aqui.{' '}
        {hostsLiberados.length ? `Ollama, LM Studio e serviços próprios: hosts liberados ${hostsLiberados.join(', ')}.` : 'Para Ollama, LM Studio ou serviço próprio, o operador precisa liberar o host em IA_HOSTS_PERMITIDOS.'}
        {visao.servidor && ` Sem conexão ativa, vale o padrão do servidor (${visao.servidor.rotulo}).`}
      </p>
    </div>
  )
}

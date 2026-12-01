'use client'

import { useState, type DragEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Pencil, PlugZap } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import Switch from '@/components/ui/Switch'
import { Input } from '@/components/ui/Field'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import type { ConexaoIaVisao } from '@/services/iaConfigService'
import MarcaProvedor from './MarcaProvedor'
import CamposConexaoIa from './CamposConexaoIa'
import { haQuanto, nomeExibicao, type DadosConexaoIa } from './utilIa'

/**
 * Uma conexão na ordem de uso, em colunas com os rótulos do cabeçalho da lista: posição, conexão
 * (provedor), modelo, chave, último teste (com o motivo se falhou) e ações (↑↓ ou arrastar,
 * testar, editar na própria linha, liga/desliga e excluir).
 */
export default function LinhaConexaoIa({ conexao, posicao, total, ocupado, arrastando, onArrastar, onSoltar, onMover, onSalvar, onTestar, onAtivo, onExcluir }: {
  conexao: ConexaoIaVisao
  /** Posição entre as ativas (1 = usada primeiro); null se desativada. */
  posicao: number | null
  total: number
  ocupado: boolean
  arrastando: boolean
  onArrastar: (id: string | null) => void
  onSoltar: (destinoId: string) => void
  onMover: (delta: -1 | 1) => void
  onSalvar: (dados: DadosConexaoIa) => void
  onTestar: () => void
  onAtivo: () => void
  onExcluir: () => Promise<void>
}) {
  const p = provedorDoCatalogo(conexao.provedor)
  const rotulo = p?.rotulo ?? conexao.provedor
  const [editando, setEditando] = useState(false)
  const [modelo, setModelo] = useState(conexao.modelo)
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState(conexao.baseUrl ?? '')
  const [nome, setNome] = useState(conexao.nome)
  const [sobre, setSobre] = useState(false)
  const indice = conexao.ordem
  const t = conexao.ultimoTeste
  const titulo = nomeExibicao(conexao.nome, rotulo, conexao.modelo)

  const arrastar = {
    draggable: !editando && !ocupado,
    onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', conexao.id); onArrastar(conexao.id) },
    onDragEnd: () => { onArrastar(null); setSobre(false) },
    onDragOver: (e: DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setSobre(true) },
    onDragLeave: () => setSobre(false),
    onDrop: (e: DragEvent) => { e.preventDefault(); setSobre(false); onSoltar(conexao.id) },
  }

  return (
    <li className="ia-conexao" data-ativo={conexao.ativo} data-primeira={posicao === 1 || undefined} data-arrastando={arrastando || undefined} data-sobre={sobre || undefined} {...arrastar}>
      <div className="ia-grade ia-conexao__linha">
        <div className="ia-ordem-celula" data-rotulo="Ordem">
          <span className="ia-arrastar" aria-hidden="true" title="Arraste para mudar a ordem"><GripVertical size={16} /></span>
          <span className="ia-posicao" aria-label={posicao ? `${posicao}ª na ordem de uso` : 'Desativada'}>{posicao ?? '–'}</span>
        </div>
        <div className="ia-celula ia-celula--conexao" data-rotulo="Conexão">
          <MarcaProvedor provedor={conexao.provedor} tamanho={34} />
          <div className="min-w-0">
            <p className="ia-conexao__nome">
              <span>{titulo}</span>
              {posicao === 1 && <span className="ia-selo ia-selo--padrao">Usada primeiro</span>}
              {!conexao.ativo && <span className="ia-selo ia-selo--inativo">Desativada</span>}
            </p>
            {(titulo !== rotulo || conexao.baseUrl) && <p className="ia-conexao__sub">{titulo !== rotulo ? rotulo : conexao.baseUrl}</p>}
          </div>
        </div>
        <div className="ia-celula" data-rotulo="Modelo"><span className="sr-only">Modelo: </span><code className="ia-codigo" title={conexao.modelo}>{conexao.modelo}</code></div>
        <div className="ia-celula" data-rotulo="Chave">
          <span className="sr-only">Chave: </span>
          {conexao.temChave ? <code className="ia-codigo">…{conexao.finalChave}</code> : p?.exigeChave ? <span className="ia-sem-chave">Sem chave</span> : <span className="ia-nulo">Não precisa</span>}
        </div>
        <div className="ia-celula ia-celula--teste" data-rotulo="Último teste">
          <span className="sr-only">Último teste: </span>
          {t ? (
            <>
              <span className="ia-teste" data-estado={t.ok ? 'ok' : 'erro'}>{t.ok ? 'Funcionando' : 'Falhou'} · {haQuanto(t.em)}</span>
              {!t.ok && t.erro && <span className="ia-teste__erro" title={t.erro}>{t.erro}</span>}
            </>
          ) : <span className="ia-teste">Não testada</span>}
        </div>
        <div className="ia-conexao__acoes">
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Subir "${titulo}" na ordem`} title="Subir" disabled={ocupado || indice === 0} onClick={() => onMover(-1)}><ArrowUp size={15} aria-hidden="true" /></GlassButton>
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Descer "${titulo}" na ordem`} title="Descer" disabled={ocupado || indice >= total - 1} onClick={() => onMover(1)}><ArrowDown size={15} aria-hidden="true" /></GlassButton>
          <span className="ia-divisor" aria-hidden="true" />
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Testar "${titulo}"`} title="Testar" disabled={ocupado} onClick={onTestar}><PlugZap size={15} aria-hidden="true" /></GlassButton>
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Editar "${titulo}"`} title="Editar" aria-expanded={editando} disabled={ocupado} onClick={() => setEditando(v => !v)}><Pencil size={15} aria-hidden="true" /></GlassButton>
          <Switch compact label={conexao.ativo ? `Desativar "${titulo}"` : `Ativar "${titulo}"`} checked={conexao.ativo} disabled={ocupado} onCheckedChange={onAtivo} />
          <AnimatedTrashButton effect="button" label={`Excluir "${titulo}"`} disabled={ocupado} onDelete={onExcluir} />
        </div>
      </div>
      {editando && (
        <form className="ia-edicao" aria-label={`Editar ${titulo}`} onSubmit={e => {
          e.preventDefault()
          onSalvar({ id: conexao.id, nome: nome.trim() || undefined, provedor: conexao.provedor, modelo: modelo.trim(), apiKey: apiKey.trim() || undefined,
            baseUrl: p?.urlPersonalizada ? baseUrl.trim() : undefined, maxTokens: conexao.maxTokens, ativo: conexao.ativo })
          setEditando(false); setApiKey('')
        }}>
          <div className="ia-campo">
            <label htmlFor={`ia-${conexao.id}-nome`}>Nome</label>
            <Input id={`ia-${conexao.id}-nome`} value={nome} onChange={e => setNome(e.target.value)} maxLength={80} />
          </div>
          <CamposConexaoIa idBase={`ia-${conexao.id}`} provedor={conexao.provedor} modelo={modelo} onModelo={setModelo} apiKey={apiKey} onApiKey={setApiKey} baseUrl={baseUrl} onBaseUrl={setBaseUrl}
            placeholderChave={conexao.temChave ? `Salva …${conexao.finalChave}. Em branco mantém.` : undefined} />
          <div className="ia-nova__acoes">
            <GlassButton variant="ghost" className="glass-button--small" onClick={() => { setEditando(false); setModelo(conexao.modelo); setNome(conexao.nome); setApiKey(''); setBaseUrl(conexao.baseUrl ?? '') }}>Cancelar</GlassButton>
            <GlassButton type="submit" variant="primary" className="glass-button--small" disabled={!modelo.trim() || ocupado}>Salvar e testar</GlassButton>
          </div>
        </form>
      )}
    </li>
  )
}

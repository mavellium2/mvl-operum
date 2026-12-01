'use client'

import { useState, type DragEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Pencil, PlugZap, Plus } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import Switch from '@/components/ui/Switch'
import { Input } from '@/components/ui/Field'
import { provedorDoCatalogo } from '@/lib/ia/catalogo'
import type { ConexaoIaVisao } from '@/services/iaConfigService'
import MarcaProvedor from './MarcaProvedor'
import CamposConexaoIa from './CamposConexaoIa'
import { haQuanto, type DadosConexaoIa } from './utilIa'

/**
 * Uma conexão na ordem de uso: posição, arrastar (ou ↑↓ pelo teclado), situação do último teste,
 * testar, liga/desliga, outro modelo do mesmo provedor, editar na própria linha e excluir.
 */
export default function LinhaConexaoIa({ conexao, posicao, total, ocupado, arrastando, onArrastar, onSoltar, onMover, onSalvar, onTestar, onAtivo, onOutroModelo, onExcluir }: {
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
  onOutroModelo: () => void
  onExcluir: () => Promise<void>
}) {
  const p = provedorDoCatalogo(conexao.provedor)
  const [editando, setEditando] = useState(false)
  const [modelo, setModelo] = useState(conexao.modelo)
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState(conexao.baseUrl ?? '')
  const [nome, setNome] = useState(conexao.nome)
  const [sobre, setSobre] = useState(false)
  const indice = conexao.ordem
  const t = conexao.ultimoTeste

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
      <div className="ia-conexao__linha">
        <span className="ia-arrastar" aria-hidden="true" title="Arraste para mudar a ordem"><GripVertical size={16} /></span>
        <span className="ia-posicao" aria-label={posicao ? `${posicao}ª na ordem de uso` : 'Desativada'}>{posicao ?? '–'}</span>
        <MarcaProvedor provedor={conexao.provedor} tamanho={34} />
        <div className="ia-conexao__info">
          <p className="ia-conexao__nome">
            <span>{conexao.nome}</span>
            {posicao === 1 && <span className="ia-selo ia-selo--padrao">Usada primeiro</span>}
            {!conexao.ativo && <span className="ia-selo ia-selo--inativo">Desativada</span>}
          </p>
          <p className="ia-conexao__sub">
            <span>{p?.rotulo ?? conexao.provedor}</span>
            <code>{conexao.modelo}</code>
            {conexao.temChave && <span>chave …{conexao.finalChave}</span>}
            {t
              ? <span className="ia-teste" data-estado={t.ok ? 'ok' : 'erro'} title={t.erro ?? undefined}>{t.ok ? `Funcionando · ${haQuanto(t.em)}` : `Falhou ${haQuanto(t.em)}`}</span>
              : <span className="ia-teste">Não testada</span>}
          </p>
        </div>
        <div className="ia-conexao__acoes">
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Subir "${conexao.nome}" na ordem`} title="Subir" disabled={ocupado || indice === 0} onClick={() => onMover(-1)}><ArrowUp size={15} aria-hidden="true" /></GlassButton>
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Descer "${conexao.nome}" na ordem`} title="Descer" disabled={ocupado || indice >= total - 1} onClick={() => onMover(1)}><ArrowDown size={15} aria-hidden="true" /></GlassButton>
          <span className="ia-divisor" aria-hidden="true" />
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Testar "${conexao.nome}"`} title="Testar" disabled={ocupado} onClick={onTestar}><PlugZap size={15} aria-hidden="true" /></GlassButton>
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Adicionar outro modelo de ${p?.rotulo ?? conexao.provedor}`} title="Outro modelo deste provedor" disabled={ocupado} onClick={onOutroModelo}><Plus size={15} aria-hidden="true" /></GlassButton>
          <GlassButton variant="icon" className="h-8 w-8" aria-label={`Editar "${conexao.nome}"`} title="Editar" aria-expanded={editando} disabled={ocupado} onClick={() => setEditando(v => !v)}><Pencil size={15} aria-hidden="true" /></GlassButton>
          <Switch compact label={conexao.ativo ? `Desativar "${conexao.nome}"` : `Ativar "${conexao.nome}"`} checked={conexao.ativo} disabled={ocupado} onCheckedChange={onAtivo} />
          <AnimatedTrashButton effect="button" label={`Excluir "${conexao.nome}"`} disabled={ocupado} onDelete={onExcluir} />
        </div>
      </div>
      {t && !t.ok && t.erro && <p className="ia-conexao__erro">{t.erro}</p>}
      {editando && (
        <form className="ia-edicao" aria-label={`Editar ${conexao.nome}`} onSubmit={e => {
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

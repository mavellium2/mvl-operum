'use client'


import DetailPanel from '@/components/ui/DetailPanel'
import GlassCloseButton from '@/components/ui/GlassCloseButton'
import FormActions from '@/components/ui/FormActions'
import OperumButton from '@/components/ui/GlassButton'
import { Input as OperumInput, Textarea as OperumTextarea } from '@/components/ui/Field'
import MoedaInput from '@/components/ui/MoedaInput'
import { erroMoeda, parseMoeda } from '@/lib/dinheiro'
import { useProjectPermissions } from '@/components/permissoes/ProjectPermissions'

import PermissoesUsuario from '@/components/permissoes/PermissoesUsuario'

import { Fragment, useState, useTransition, useRef } from 'react'
import {
  Plus,
  Pencil,
  UserPlus,
  Building2,
  Mail,
  Phone,
  BookUser,
  Users,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Power,
  ArrowUpDown,
  ArrowLeftRight,
  X,
} from 'lucide-react'
import AvatarUpload from '@/components/profile/AvatarUpload'
import AddressFields, { type AddressValues, emptyAddress } from '@/components/ui/AddressFields'
import { useToast } from '@/components/ui/Toast'
import {
  createStakeholderAction,
  updateStakeholderAction,
  bindStakeholderAction,
  unbindStakeholderAction,
  reorderStakeholdersAction,
  reorderMembersAction,
  uploadMemberSignatureAction,
  setStakeholderAtivoAction,
  adicionarUsuarioComoExternoAction,
  tornarExternoAction,
  tornarInternoAction,
  salvarDadosDoExternoAction,
  salvarEmpresaDoMembroAction,
} from '@/app/actions/stakeholders'
import { carregarCadastroStakeholdersAction } from '@/app/actions/cadastroStakeholders'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { addMemberAction, removeMemberAction } from '@/app/actions/projects'
import { EmailInput, TelefoneInput } from '@/components/ui/ContatoInputs'
import { erroEmail, erroTelefone } from '@/lib/contato'
import { updateProjetoMemberAction, setMembroAtivoAction } from '@/app/actions/projetos'
import { gerenteCreateUserAction } from '@/app/actions/admin'
import { parseHoras, formatHoras } from '@/lib/validation/horas'
import { separarFuncoes } from '@/lib/funcoes'
import { funcaoKey } from '@/lib/utils/normalize'
import PasswordInput from '@/components/ui/PasswordInput'
import RedefinirSenhaEquipe from '@/components/projetos/RedefinirSenhaEquipe'
import SearchInput from '@/components/ui/SearchInput'
import MultiCreatableSelect from '@/components/ui/MultiCreatableSelect'
import GlassCard from '@/components/ui/GlassCard'
import Switch from '@/components/ui/Switch'
import Tooltip from '@/components/ui/Tooltip'
import AnimatedEditButton from '@/components/ui/AnimatedEditButton'
import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import EmptyState from '@/components/ui/EmptyState'
import UserAvatar from '@/components/user/UserAvatar'
import FiltroPessoas, { contarFiltrosPessoas, FILTROS_PESSOAS_VAZIOS, type FiltrosPessoas } from './FiltroPessoas'
import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import '@/components/arquivos/ListaArquivos.css'
import './stakeholders.css'

// ─── Types ────────────────────────────────────────────────────────────────────

export type StakeholderUnificado = {
  id: string
  tipo: 'interno' | 'externo'
  name: string
  email: string | null
  avatarUrl: string | null
  phone: string | null
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  estado: string | null
  notes: string | null
  // Interno (UserProject + User)
  userId?: string
  cargos?: string[]
  departamento?: string[]
  isGerente?: boolean
  hourlyRate?: number | null
  remuneracao?: number | null
  horasDiarias?: number | null
  startDate?: string
  userRole?: string
  forcePasswordChange?: boolean
  signatureUrl?: string | null
  // Externo (Stakeholder)
  stakeholderId?: string
  tenantId?: string
  company?: string | null
  competence?: string | null
  /** Externo com login no sistema (pode virar interno sem criar conta). */
  contaId?: string | null
  /** Interno: inativo no projeto (sem acesso). Externo: inativo no cadastro global. */
  isActive?: boolean
  /** Motivo informado ao inativar; só existe com isActive === false. */
  inactiveReason?: string | null
  inactivatedAt?: string | null
}

export type UsuarioDisponivel = {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  role: string
  /** Contato (sem login) oferecido na lista de internos: `id` é "contato:<stakeholderId>". */
  stakeholderId?: string
  semConta?: boolean
}

export type StakeholderExterno = {
  id: string
  tenantId: string
  name: string
  logoUrl: string | null
  company: string | null
  competence: string | null
  email: string | null
  phone: string | null
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  estado: string | null
  notes: string | null
  isActive: boolean
  /** Conta do sistema da mesma pessoa; em contas sem contato, `id` é "usuario:<userId>". */
  userId?: string | null
}

interface Props {
  projetoId: string
  stakeholders: StakeholderUnificado[]
  stakeholdersDisponiveis: StakeholderExterno[]
  usuariosDisponiveis: UsuarioDisponivel[]
  funcoesExistentes?: string[]
  departamentosExistentes?: string[]
  userRole: 'admin' | 'gerente'
  /**
   * Modo painel: só o diretório e o formulário do cadastro, abertos à direita
   * (usado pelo "Adicionar parte interessada" do documento). `onAlterado` avisa
   * quando alguém foi vinculado/criado/salvo; `onFechar` fecha o painel.
   */
  painel?: { modo: 'interno' | 'externo'; onFechar: () => void; onAlterado: () => void; iniciarCriacao?: boolean; onSelecionado?: (pessoa: StakeholderUnificado) => void }
}

type FormState = {
  avatarUrl: string
  name: string
  company: string
  competence: string
  email: string
  phone: string
  address: AddressValues
  notes: string
  cargos: string[]
  departamento: string[]
  isGerente: boolean
  remuneracao: string
  horasDiarias: string
  password: string
  forcePasswordChange: boolean
}

/** Formato mínimo retornado pela criação de um stakeholder externo (POST /stakeholders) */
type StakeholderCriado = {
  id: string
  tenantId: string
  name: string
  logoUrl?: string | null
  company?: string | null
  competence?: string | null
  email?: string | null
  phone?: string | null
  cep?: string | null
  logradouro?: string | null
  numero?: string | null
  complemento?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
  notes?: string | null
  isActive?: boolean
}

// ─── Constants ────────────────────────────────────────────────────────────────

const emptyForm: FormState = {
  avatarUrl: '',
  name: '',
  company: '',
  competence: '',
  email: '',
  phone: '',
  address: emptyAddress,
  notes: '',
  cargos: [],
  departamento: [],
  isGerente: false,
  remuneracao: '',
  horasDiarias: '',
  password: '',
  forcePasswordChange: true,
}

const inputCls =
  'w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow'
const disabledCls =
  'disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase()
}

const avatarColors = [
  'bg-blue-500', 'bg-violet-500', 'bg-emerald-500', 'bg-amber-500',
  'bg-rose-500', 'bg-cyan-500', 'bg-indigo-500', 'bg-teal-500',
]

function colorForName(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return avatarColors[Math.abs(hash) % avatarColors.length]
}

/** Valor em reais do formulário ("1.234,56" ou o salvo "1234.56") → número; null se vazio/inválido. */
function parseBRLFloat(value: string): number | null {
  const n = parseMoeda(value)
  return n === null || Number.isNaN(n) ? null : n
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Avatar({ name, url, size = 'md' }: { name: string; url: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const dims = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs'
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={name}
        className={`${dims} rounded-full object-cover shrink-0 border border-gray-100 shadow-sm`}
        onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
      />
    )
  }
  return (
    <div className={`${dims} ${colorForName(name)} rounded-full shrink-0 flex items-center justify-center font-semibold text-white shadow-sm`}>
      {getInitials(name)}
    </div>
  )
}

function Spinner() {
  return <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
}

// ─── MemberSignatureUpload ────────────────────────────────────────────────────

function MemberSignatureUpload({
  userId,
  projectId,
  initialUrl,
  onUpdate,
}: {
  userId: string
  projectId: string
  initialUrl: string | null
  onUpdate: (url: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState(initialUrl)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const ALLOWED = ['image/png', 'image/jpeg', 'image/jpg']
    if (!ALLOWED.includes(file.type)) {
      setError('Apenas PNG e JPEG são aceitos')
      e.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Arquivo excede 2 MB')
      e.target.value = ''
      return
    }

    setUploading(true)
    setError(null)
    const fd = new FormData()
    fd.append('file', file)
    const result = await uploadMemberSignatureAction(fd, userId, projectId)
    if ('signatureUrl' in result && result.signatureUrl) {
      setUrl(result.signatureUrl)
      onUpdate(result.signatureUrl)
    } else if ('error' in result) {
      setError(result.error ?? 'Erro ao enviar')
    }
    setUploading(false)
    e.target.value = ''
  }

  return (
    <div data-testid="member-signature-upload" className="flex flex-col gap-2">
      <label className="block text-xs font-medium text-gray-600">Assinatura Digital</label>
      <p className="text-[11px] text-gray-400">
        Aparecerá na documentação do projeto. PNG ou JPEG, máx. 2 MB.
      </p>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt="Assinatura atual"
          className="max-h-12 max-w-[180px] object-contain border border-gray-100 rounded p-1 bg-gray-50"
        />
      )}
      <OperumButton variant="primary"
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-700 disabled:opacity-50 transition-colors self-start"
      >
        {uploading ? 'Enviando…' : url ? 'Alterar assinatura' : 'Enviar assinatura'}
      </OperumButton>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={handleChange}
      />
      {error && <p className="text-xs text-red-500 font-medium">{error}</p>}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ProjetoStakeholdersClient({
  projetoId,
  stakeholders: initialStakeholders,
  stakeholdersDisponiveis: initialDispExterno,
  usuariosDisponiveis: initialDispInterno,
  funcoesExistentes = [],
  departamentosExistentes = [],
  userRole,
  painel,
}: Props) {
  const permissions = useProjectPermissions()
  const isAdmin = userRole === 'admin'
  const canManage = permissions.has('projeto:equipe')
  const { toast } = useToast()

  // Data state
  const [projeto, setProjeto] = useState<StakeholderUnificado[]>(initialStakeholders)
  const [dispExterno, setDispExterno] = useState<StakeholderExterno[]>(initialDispExterno)
  const [dispInterno, setDispInterno] = useState<UsuarioDisponivel[]>(initialDispInterno)

  // UI state
  const [addMode, setAddMode] = useState<null | 'interno' | 'externo'>(painel?.modo ?? null)
  const avisarAlteracao = () => painel?.onAlterado()
  /**
   * Modo painel: depois de salvar, avisa o documento, mostra o sucesso e fecha
   * o painel. Fora dele não faz nada (a tela Stakeholders segue como antes).
   */
  function concluirNoPainel(mensagem?: string, pessoa?: StakeholderUnificado): boolean {
    if (!painel) return false
    if (mensagem) toast(mensagem, 'success')
    painel.onAlterado()
    const salva = pessoa ?? (selected ? { ...selected, name: formState.name.trim() || selected.name, cargos: formState.cargos, departamento: formState.departamento } : null)
    if (salva) painel.onSelecionado?.(salva)
    painel.onFechar()
    return true
  }
  /** Campo único "Adicionar integrante" (tela Stakeholders): busca, vincula ou cria sem trocar de tela. */
  const [termoAdd, setTermoAdd] = useState('')
  const [ativoAdd, setAtivoAdd] = useState(0)
  const [abertoAdd, setAbertoAdd] = useState(false)
  const campoAddRef = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<StakeholderUnificado | null>(null)
  const [isCreating, setIsCreating] = useState(!!painel?.iniciarCriacao)

  const [formState, setFormState] = useState<FormState>(painel?.iniciarCriacao ? { ...emptyForm, forcePasswordChange: true } : emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)

  const [searchProjeto, setSearchProjeto] = useState('')
  const [filtrosPessoas, setFiltrosPessoas] = useState<FiltrosPessoas>(FILTROS_PESSOAS_VAZIOS)
  const [reorderMode, setReorderMode] = useState(false)
  const [searchDir, setSearchDir] = useState('')
  /** Criação/vínculo rápida a partir das buscas (Col 1 projeto / Col 2 diretório externo) */
  const [quickLoading, setQuickLoading] = useState<null | 'col1' | 'dir'>(null)

  const [, startTransition] = useTransition()
  /**
   * Executa uma ação do servidor sem `startTransition`: numa transição assíncrona, o `setLoadingId` feito antes do `await`
   * só aparece quando a ação termina (a tela parecia travada) e um erro lançado vai para o limite de erro da página.
   * Aqui o "carregando" aparece na hora e, se a ação falhar, a tela é liberada com um aviso.
   */
  function iniciar(acao: () => Promise<void>) {
    acao().catch(() => {
      setLoadingId(null)
      setQuickLoading(null)
      toast('Não foi possível concluir agora. Tente novamente.', 'error')
    })
  }
  /** Contato que está ganhando login para virar interno (criação de membro a partir dele). */
  const [contatoOrigem, setContatoOrigem] = useState<string | null>(null)
  /** Pessoa aguardando a confirmação de "Mudar para externo/interno". */
  const contaDe = (p: StakeholderUnificado | null) => (p ? (p.tipo === 'interno' ? p.userId : p.contaId) ?? null : null)
  const [redefinindoSenha, setRedefinindoSenha] = useState<StakeholderUnificado | null>(null)
  const [trocando, setTrocando] = useState<StakeholderUnificado | null>(null)

  /** Listas do cadastro vindas do servidor (depois de cada operação que mexe nas duas). */
  type Cadastro = { stakeholders: StakeholderUnificado[]; stakeholdersDisponiveis: StakeholderExterno[]; usuariosDisponiveis: UsuarioDisponivel[] }
  function aplicarCadastro(c: Cadastro | null | undefined) {
    if (!c) return
    setProjeto(c.stakeholders)
    setDispExterno(c.stakeholdersDisponiveis)
    setDispInterno(c.usuariosDisponiveis)
  }
  /** Interno e externo usam o mesmo cadastro: quem entra ou sai de uma lista muda a outra. */
  async function recarregar() {
    const r = await carregarCadastroStakeholdersAction(projetoId)
    if ('dados' in r && r.dados) aplicarCadastro(r.dados)
  }

  // Drag and drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const [isReordering, setIsReordering] = useState(false)
  const [reorderError, setReorderError] = useState<string | null>(null)

  // ── Layout
  const showCol3 = selected !== null || isCreating
  // O diretório (coluna 2) só existe no painel do documento; na tela Stakeholders o
  // campo "Adicionar integrante" faz o mesmo em um passo.
  const col2Active = addMode !== null && canManage && !!painel
  const col3Width = painel ? 'min-w-0' : 'xl:w-[30rem] xl:shrink-0'

  // ── Filtered lists
  const normalizarBusca = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  const areas = [...new Set(projeto.flatMap(s => s.tipo === 'interno' ? s.departamento ?? [] : s.company ? [s.company] : []))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const hasFilters = Boolean(searchProjeto.trim() || contarFiltrosPessoas(filtrosPessoas))
  const canReorder = canManage && reorderMode && !hasFilters && !isReordering
  const filteredProjeto = projeto.filter(s => {
    const q = normalizarBusca(searchProjeto)
    const f = filtrosPessoas
    return (!f.vinculos.length || f.vinculos.includes(s.tipo))
      && (!f.situacoes.length || f.situacoes.includes(s.isActive === false ? 'inativo' : 'ativo'))
      && (!f.areas.length || (s.tipo === 'interno' ? (s.departamento ?? []).some(d => f.areas.includes(d)) : !!s.company && f.areas.includes(s.company)))
      && [s.name, s.email ?? '', s.company ?? ''].some(value => normalizarBusca(value).includes(q))
  })

  function clearFilters() {
    setSearchProjeto('')
    setFiltrosPessoas(FILTROS_PESSOAS_VAZIOS)
  }

  // Equipe primeiro, externos depois, cada grupo com o seu cabeçalho. A ordem de cada
  // grupo é salva separadamente (reorderMembers / reorderStakeholders), então misturar
  // os dois na lista não tinha significado.
  const exibidos = [...filteredProjeto].sort((a, b) => Number(a.tipo === 'externo') - Number(b.tipo === 'externo'))
  const totalEquipe = exibidos.filter(s => s.tipo === 'interno').length
  const totalExternos = exibidos.length - totalEquipe

  const filteredDispExterno = dispExterno.filter(s => {
    const q = searchDir.toLowerCase()
    return s.name.toLowerCase().includes(q) || (s.company ?? '').toLowerCase().includes(q)
  })

  const filteredDispInterno = dispInterno.filter(u => {
    const q = searchDir.toLowerCase()
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  })

  // ── Campo "Adicionar integrante": quem já existe (equipe e diretório) e a opção de criar.
  const nAdd = normalizarBusca(termoAdd)
  const MAX_SUGESTOES = 6
  // Todos os termos precisam aparecer (em qualquer ordem): "silva dyonisio" acha "Mirian Silva Ponsiliaque Dyonisio".
  const termosAdd = nAdd.split(/\s+/).filter(Boolean)
  const casaBusca = (...campos: string[]) => {
    const texto = normalizarBusca(campos.join(' '))
    return termosAdd.every(t => texto.includes(t))
  }
  // Campo vazio e em foco: mostra todos os usuários e contatos disponíveis (a lista rola).
  const listarTodos = abertoAdd && !nAdd
  const limite = listarTodos ? Number.MAX_SAFE_INTEGER : MAX_SUGESTOES
  const sugestoesInternos = nAdd || listarTodos
    ? dispInterno.filter(u => casaBusca(u.name, u.email)).slice(0, limite)
    : []
  const sugestoesExternos = nAdd || listarTodos
    ? dispExterno.filter(s => casaBusca(s.name, s.company ?? '', s.email ?? '')).slice(0, limite)
    : []
  const jaNoProjeto = nAdd ? projeto.find(p => normalizarBusca(p.name) === nAdd) : undefined
  const nomeExistente = Boolean(jaNoProjeto) || [...dispInterno, ...dispExterno].some(p => normalizarBusca(p.name) === nAdd)
  // Uma pessoa pode existir como usuário (equipe) e como contato (externo): aparece uma vez só, com as duas escolhas.
  type Candidato = { key: string; nome: string; detalhe: string | null; avatarUrl: string | null; semLogin: boolean; interno?: UsuarioDisponivel; externo?: StakeholderExterno }
  type OpcaoAdd =
    | { key: string; tipo: 'equipe'; nome: string; c: Candidato }
    | { key: string; tipo: 'externo'; nome: string; c: Candidato }
    | { key: string; tipo: 'criar-equipe'; nome: string }
    | { key: string; tipo: 'criar-externo'; nome: string }
  type GrupoAdd = { key: string; nome: string; c?: Candidato; opcoes: OpcaoAdd[] }
  const externosUsados = new Set<string>()
  const candidatos: Candidato[] = sugestoesInternos.map(u => {
    const externo = u.stakeholderId ? dispExterno.find(x => x.id === u.stakeholderId) : dispExterno.find(x => x.userId === u.id)
    if (externo) externosUsados.add(externo.id)
    return { key: `i:${u.id}`, nome: u.name, detalhe: u.email || null, avatarUrl: u.avatarUrl, semLogin: Boolean(u.semConta), interno: u, externo }
  })
  for (const x of sugestoesExternos) {
    if (externosUsados.has(x.id)) continue
    candidatos.push({ key: `e:${x.id}`, nome: x.name, detalhe: [x.company, x.email].filter(Boolean).join(' · ') || null, avatarUrl: x.logoUrl, semLogin: false, externo: x })
  }
  const gruposAdd: GrupoAdd[] = candidatos.slice(0, listarTodos ? candidatos.length : 8).map(c => ({
    key: c.key, nome: c.nome, c,
    opcoes: [
      ...(c.interno ? [{ key: `${c.key}:equipe`, tipo: 'equipe' as const, nome: c.nome, c }] : []),
      ...(c.externo ? [{ key: `${c.key}:externo`, tipo: 'externo' as const, nome: c.nome, c }] : []),
    ],
  }))
  // Nome que ainda não existe em lugar nenhum: criar já na equipe ou como externo (só administrador).
  // Gerente e administrador criam na equipe (com login) ou como externo.
  if (nAdd && canManage && !nomeExistente) {
    const nome = termoAdd.trim()
    gruposAdd.push({ key: 'criar', nome, opcoes: [{ key: 'criar:equipe', tipo: 'criar-equipe', nome }, { key: 'criar:externo', tipo: 'criar-externo', nome }] })
  }
  const opcoesAdd: OpcaoAdd[] = gruposAdd.flatMap(g => g.opcoes)
  const ativoAddIdx = Math.min(ativoAdd, Math.max(opcoesAdd.length - 1, 0))

  // ── Form helpers
  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setFormState(f => ({ ...f, [key]: value }))
  }

  function populateFromExterno(s: StakeholderUnificado) {
    setFormState({
      avatarUrl: s.avatarUrl ?? '',
      name: s.name,
      company: s.company ?? '',
      competence: s.competence ?? '',
      email: s.email ?? '',
      phone: s.phone ?? '',
      address: {
        cep: s.cep ?? '',
        logradouro: s.logradouro ?? '',
        numero: s.numero ?? '',
        complemento: s.complemento ?? '',
        bairro: s.bairro ?? '',
        cidade: s.cidade ?? '',
        estado: s.estado ?? '',
      },
      notes: s.notes ?? '',
      // Mesmos dados do membro da equipe, guardados no vínculo do externo com o projeto.
      cargos: s.cargos ?? [],
      departamento: s.departamento ?? [],
      isGerente: false,
      remuneracao:
        s.remuneracao != null
          ? s.remuneracao.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : '',
      horasDiarias: s.horasDiarias != null ? formatHoras(s.horasDiarias) : '',
      password: '',
      forcePasswordChange: false,
    })
  }

  function populateFromInterno(s: StakeholderUnificado) {
    setFormState({
      avatarUrl: s.avatarUrl ?? '',
      name: s.name,
      company: s.company ?? '',
      competence: s.competence ?? '',
      email: s.email ?? '',
      phone: s.phone ?? '',
      address: {
        cep: s.cep ?? '',
        logradouro: s.logradouro ?? '',
        numero: s.numero ?? '',
        complemento: s.complemento ?? '',
        bairro: s.bairro ?? '',
        cidade: s.cidade ?? '',
        estado: s.estado ?? '',
      },
      notes: s.notes ?? '',
      cargos: s.cargos ?? [],
      departamento: s.departamento ?? [],
      isGerente: s.isGerente ?? false,
      remuneracao:
        s.remuneracao != null
          ? s.remuneracao.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : '',
      horasDiarias: s.horasDiarias != null ? formatHoras(s.horasDiarias) : '',
      password: '',
      forcePasswordChange: false,
    })
  }

  function handleClearSelection() {
    setSelected(null)
    setIsCreating(false)
    setFormError(null)
    setContatoOrigem(null)
  }

  function handleOpenEdit(s: StakeholderUnificado) {
    setIsCreating(false)
    setFormError(null)
    if (s.tipo === 'interno') populateFromInterno(s)
    else populateFromExterno(s)
    setSelected(s)
  }

  function handleOpenCreateExterno() {
    if (!isAdmin) return
    setSelected(null)
    setIsCreating(true)
    setFormError(null)
    setFormState(emptyForm)
  }

  function handleOpenCreateInterno() {
    if (!canManage) return
    setSelected(null)
    setIsCreating(true)
    setFormError(null)
    setContatoOrigem(null)
    setFormState({ ...emptyForm, forcePasswordChange: true })
  }

  function handleOpenAddMode(mode: 'interno' | 'externo') {
    if (!canManage) return
    setAddMode(mode)
    setSearchDir('')
  }

  function handleCloseAddMode() {
    if (painel) { painel.onFechar(); return }
    setAddMode(null)
    setSearchDir('')
  }

  // ── Campo "Adicionar integrante" ──
  function escolherOpcaoAdd(o: OpcaoAdd) {
    setTermoAdd('')
    setAtivoAdd(0)
    // Sem abrir o cadastro: o campo segue aberto para a próxima pessoa.
    if (o.tipo === 'criar-equipe') handleCreateMembroDeNome(o.nome)
    else if (o.tipo === 'criar-externo') handleQuickCreateProjeto(o.nome)
    else if (o.tipo === 'equipe') handleAddInterno(o.c.interno!, false)
    else handleBindExterno(o.c.externo!, false)
    campoAddRef.current?.focus()
  }

  function teclaCampoAdd(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && opcoesAdd.length) { e.preventDefault(); setAtivoAdd((ativoAddIdx + 1) % opcoesAdd.length) }
    else if (e.key === 'ArrowUp' && opcoesAdd.length) { e.preventDefault(); setAtivoAdd((ativoAddIdx - 1 + opcoesAdd.length) % opcoesAdd.length) }
    else if (e.key === 'Enter') { e.preventDefault(); if (opcoesAdd[ativoAddIdx]) escolherOpcaoAdd(opcoesAdd[ativoAddIdx]) }
    else if (e.key === 'Escape' && (termoAdd || abertoAdd)) { e.preventDefault(); setTermoAdd(''); setAbertoAdd(false) }
  }

  // ── Criação como MEMBRO DA EQUIPE a partir das buscas ──
  // Abre o fluxo de criação de usuário interno (Col 2 interno + Col 3) com o
  // nome preenchido — o usuário informa e-mail/senha e o membro fica PENDENTE
  // (troca de senha no 1º acesso), igual ao "Criar e adicionar" do modo interno.
  function handleCreateMembroDeNome(nome: string) {
    if (!canManage) return
    const name = nome.trim()
    if (!name) return
    handleOpenAddMode('interno')
    handleOpenCreateInterno()
    setFormState(f => ({ ...f, name }))
  }

  function handleCreateMembroDoDiretorio() {
    if (!canManage) return
    const name = searchDir.trim()
    if (!name) return
    handleOpenAddMode('interno')
    handleOpenCreateInterno()
    setFormState(f => ({ ...f, name }))
  }

  // ── Quick-create a partir das buscas (cria o stakeholder se não existir)
  // Col 1 — "Stakeholders do Projeto": cria externo + vincula ao projeto.
  function handleQuickCreateProjeto(nome: string) {
    if (!canManage) return
    const name = nome.trim()
    if (!name) return
    // Se já existe no diretório disponível, apenas vincula (evita duplicata).
    const candidatoDiretorio = dispExterno.find(s => s.name.toLowerCase() === name.toLowerCase())
    if (candidatoDiretorio) {
      handleBindExterno(candidatoDiretorio)
      setTermoAdd('')
      return
    }
    setQuickLoading('col1')
    iniciar(async () => {
      const result = await createStakeholderAction({ name }, projetoId)
      setQuickLoading(null)
      if ('error' in result) {
        toast(result.error ?? 'Erro ao criar stakeholder.', 'error')
        return
      }
      const raw = result.stakeholder as StakeholderCriado
      const unified: StakeholderUnificado = {
        id: raw.id,
        tipo: 'externo',
        stakeholderId: raw.id,
        tenantId: raw.tenantId,
        name: raw.name,
        email: raw.email ?? null,
        avatarUrl: raw.logoUrl ?? null,
        phone: raw.phone ?? null,
        cep: raw.cep ?? null,
        logradouro: raw.logradouro ?? null,
        numero: raw.numero ?? null,
        complemento: raw.complemento ?? null,
        bairro: raw.bairro ?? null,
        cidade: raw.cidade ?? null,
        estado: raw.estado ?? null,
        notes: raw.notes ?? null,
        company: raw.company ?? null,
        competence: raw.competence ?? null,
        isActive: raw.isActive ?? true,
      }
      setProjeto(prev => (prev.some(x => x.id === unified.id) ? prev : [...prev, unified]))
      setTermoAdd('')
      toast(`Stakeholder "${raw.name}" criado e adicionado ao projeto!`, 'success')
      // Criado só com o nome: abre o cadastro para completar os dados (SDD 4.4).
      handleOpenEdit(unified)
    })
  }

  // Col 2 — Diretório externo: cria no diretório do tenant (sem auto-vínculo).
  function handleQuickCreateExterno() {
    if (!isAdmin) return
    const name = searchDir.trim()
    if (!name) return
    setQuickLoading('dir')
    iniciar(async () => {
      const result = await createStakeholderAction({ name })
      setQuickLoading(null)
      if ('error' in result) {
        toast(result.error ?? 'Erro ao criar stakeholder.', 'error')
        return
      }
      const raw = result.stakeholder as StakeholderCriado
      const novoExterno: StakeholderExterno = {
        id: raw.id,
        tenantId: raw.tenantId,
        name: raw.name,
        logoUrl: raw.logoUrl ?? null,
        company: raw.company ?? null,
        competence: raw.competence ?? null,
        email: raw.email ?? null,
        phone: raw.phone ?? null,
        cep: raw.cep ?? null,
        logradouro: raw.logradouro ?? null,
        numero: raw.numero ?? null,
        complemento: raw.complemento ?? null,
        bairro: raw.bairro ?? null,
        cidade: raw.cidade ?? null,
        estado: raw.estado ?? null,
        notes: raw.notes ?? null,
        isActive: raw.isActive ?? true,
      }
      setDispExterno(prev => (prev.some(x => x.id === novoExterno.id) ? prev : [novoExterno, ...prev]))
      setSearchDir('')
      toast(`Stakeholder "${raw.name}" criado no diretório!`, 'success')
    })
  }

  // ── Bind external stakeholder
  function handleBindExterno(s: StakeholderExterno, abrirCadastro = true) {
    if (!canManage) return
    // Conta do sistema sem contato: cria o contato da mesma pessoa e vincula como externa.
    if (s.id.startsWith('usuario:') && s.userId) {
      const userId = s.userId
      iniciar(async () => {
        setLoadingId(s.id)
        const result = await adicionarUsuarioComoExternoAction(projetoId, userId)
        setLoadingId(null)
        if ('error' in result) { toast(result.error ?? 'Erro ao adicionar como externo.', 'error'); return }
        aplicarCadastro(result.cadastro)
        const nova = result.cadastro?.stakeholders.find(x => x.tipo === 'externo' && x.contaId === userId)
        if (nova && abrirCadastro) handleOpenEdit(nova)
        toast(`"${s.name}" adicionado como externo neste projeto.`, 'success')
        avisarAlteracao()
      })
      return
    }
    const unified: StakeholderUnificado = {
      id: s.id,
      tipo: 'externo',
      stakeholderId: s.id,
      tenantId: s.tenantId,
      name: s.name,
      email: s.email,
      avatarUrl: s.logoUrl,
      phone: s.phone,
      cep: s.cep,
      logradouro: s.logradouro,
      numero: s.numero,
      complemento: s.complemento,
      bairro: s.bairro,
      cidade: s.cidade,
      estado: s.estado,
      notes: s.notes,
      company: s.company,
      competence: s.competence,
      isActive: s.isActive,
    }
    setDispExterno(prev => prev.filter(x => x.id !== s.id))
    setProjeto(prev => [...prev, unified])
    if (abrirCadastro) handleOpenEdit(unified)

    iniciar(async () => {
      setLoadingId(s.id)
      const result = await bindStakeholderAction(projetoId, s.id)
      setLoadingId(null)
      if ('error' in result) {
        setProjeto(prev => prev.filter(x => x.id !== s.id))
        setDispExterno(prev => [...prev, s])
        if (abrirCadastro) handleClearSelection()
        toast(result.error ?? 'Erro ao vincular stakeholder.', 'error')
      } else {
        toast(`Stakeholder "${s.name}" vinculado ao projeto!`, 'success')
        avisarAlteracao()
        void recarregar()
      }
    })
  }

  // ── Add internal member
  function handleAddInterno(u: UsuarioDisponivel, abrirCadastro = true) {
    if (!canManage) return
    // Contato sem login: interno precisa de conta. O administrador cria o login já
    // preenchido com os dados do contato; para os demais, explica o que fazer.
    if (u.semConta && u.stakeholderId) {
      abrirCriacaoDeLogin(u.stakeholderId)
      return
    }
    const unified: StakeholderUnificado = {
      id: u.id,
      tipo: 'interno',
      userId: u.id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      phone: null,
      cep: null,
      logradouro: null,
      numero: null,
      complemento: null,
      bairro: null,
      cidade: null,
      estado: null,
      notes: null,
      cargos: [],
      departamento: [],
      isGerente: false,
      hourlyRate: null,
      startDate: new Date().toISOString(),
      userRole: u.role,
    }
    setDispInterno(prev => prev.filter(x => x.id !== u.id))
    setProjeto(prev => [...prev, unified])
    if (abrirCadastro) handleOpenEdit(unified)

    iniciar(async () => {
      setLoadingId(u.id)
      const result = await addMemberAction(projetoId, u.id)
      setLoadingId(null)
      if ('error' in result) {
        setProjeto(prev => prev.filter(x => x.id !== u.id))
        setDispInterno(prev => [...prev, u])
        if (abrirCadastro) handleClearSelection()
        toast(result.error ?? 'Erro ao adicionar ao projeto.', 'error')
      } else {
        toast(`"${u.name}" adicionado ao projeto.`, 'success')
        avisarAlteracao()
        void recarregar()
      }
    })
  }

  /** Abre "Novo membro" preenchido com os dados do contato; ao salvar, a conta fica ligada a ele. */
  function abrirCriacaoDeLogin(stakeholderId: string) {
    const contato = dispExterno.find(x => x.id === stakeholderId) ?? null
    const doProjeto = projeto.find(x => x.tipo === 'externo' && x.stakeholderId === stakeholderId) ?? null
    handleOpenAddMode('interno')
    handleOpenCreateInterno()
    setContatoOrigem(stakeholderId)
    const base = doProjeto ?? (contato ? {
      name: contato.name, email: contato.email, avatarUrl: contato.logoUrl, phone: contato.phone, company: contato.company, competence: contato.competence,
      cep: contato.cep, logradouro: contato.logradouro, numero: contato.numero, complemento: contato.complemento, bairro: contato.bairro, cidade: contato.cidade, estado: contato.estado, notes: contato.notes,
    } : null)
    if (base) setFormState(f => ({
      ...f, name: base.name, email: base.email ?? '', avatarUrl: base.avatarUrl ?? '', phone: base.phone ?? '',
      company: base.company ?? '', competence: base.competence ?? '', notes: base.notes ?? '',
      address: { cep: base.cep ?? '', logradouro: base.logradouro ?? '', numero: base.numero ?? '', complemento: base.complemento ?? '', bairro: base.bairro ?? '', cidade: base.cidade ?? '', estado: base.estado ?? '' },
      ...(doProjeto ? {
        cargos: doProjeto.cargos ?? [], departamento: doProjeto.departamento ?? [],
        remuneracao: doProjeto.remuneracao != null ? doProjeto.remuneracao.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
        horasDiarias: doProjeto.horasDiarias != null ? formatHoras(doProjeto.horasDiarias) : '',
      } : {}),
    }))
  }

  /** Muda a pessoa de lado neste projeto (depois da confirmação). */
  function confirmarTroca(s: StakeholderUnificado) {
    setTrocando(null)
    iniciar(async () => {
      setLoadingId(s.id)
      const result = s.tipo === 'interno'
        ? await tornarExternoAction(projetoId, s.userId!)
        : await tornarInternoAction(projetoId, s.stakeholderId!)
      setLoadingId(null)
      if ('semConta' in result && result.semConta) {
        abrirCriacaoDeLogin(s.stakeholderId!)
        return
      }
      if ('error' in result) { toast(result.error ?? 'Não foi possível mudar.', 'error'); return }
      aplicarCadastro(result.cadastro)
      const nova = s.tipo === 'interno'
        ? result.cadastro?.stakeholders.find(x => x.tipo === 'externo' && x.contaId === s.userId)
        : result.cadastro?.stakeholders.find(x => x.tipo === 'interno' && x.userId === (s.contaId ?? undefined))
      if (nova) handleOpenEdit(nova); else handleClearSelection()
      toast(s.tipo === 'interno' ? `"${s.name}" agora é externo neste projeto.` : `"${s.name}" agora é interno neste projeto.`, 'success')
      avisarAlteracao()
    })
  }

  // ── Inativar / reativar stakeholder (com motivo). Externo: cadastro global.
  // Membro da equipe: perde o acesso ao projeto, mas continua listado e nos cards.
  const [inativando, setInativando] = useState<StakeholderUnificado | null>(null)
  const [motivoInativo, setMotivoInativo] = useState('')
  const [erroInativo, setErroInativo] = useState<string | null>(null)

  function abrirInativacao(s: StakeholderUnificado) {
    setMotivoInativo('')
    setErroInativo(null)
    setInativando(s)
  }

  function aplicarSituacao(s: StakeholderUnificado, ativo: boolean, motivo: string | null) {
    const novo: StakeholderUnificado = {
      ...s,
      isActive: ativo,
      inactiveReason: ativo ? null : motivo,
      inactivatedAt: ativo ? null : new Date().toISOString(),
    }
    setProjeto(prev => prev.map(x => (x.id === s.id ? novo : x)))
    setSelected(prev => (prev && prev.id === s.id ? novo : prev))
  }

  function podeAlterarSituacao(s: StakeholderUnificado): boolean {
    return canManage && (s.tipo === 'externo' ? Boolean(s.stakeholderId) : Boolean(s.userId))
  }

  async function gravarSituacao(s: StakeholderUnificado, ativo: boolean, motivo?: string) {
    if (s.tipo === 'interno') {
      return ativo ? setMembroAtivoAction(projetoId, s.userId!, true) : setMembroAtivoAction(projetoId, s.userId!, false, motivo)
    }
    return ativo ? setStakeholderAtivoAction(projetoId, s.stakeholderId!, true) : setStakeholderAtivoAction(projetoId, s.stakeholderId!, false, motivo)
  }

  function confirmarInativacao() {
    const alvo = inativando
    if (!alvo || !podeAlterarSituacao(alvo)) return
    const motivo = motivoInativo.trim()
    if (motivo.length < 3) {
      setErroInativo('Informe o motivo da inativação.')
      return
    }
    iniciar(async () => {
      setLoadingId(alvo.id)
      let r: Awaited<ReturnType<typeof gravarSituacao>>
      try {
        r = await gravarSituacao(alvo, false, motivo)
      } catch {
        // Falha de rede ou do servidor: a tela volta a responder e o motivo digitado é preservado.
        setLoadingId(null)
        setErroInativo('Não foi possível inativar agora. Tente novamente.')
        return
      }
      setLoadingId(null)
      if ('error' in r) { setErroInativo(r.error ?? 'Erro ao inativar.'); return }
      aplicarSituacao(alvo, false, motivo)
      setInativando(null)
      const pendentes = 'pendentes' in r ? r.pendentes ?? 0 : 0
      toast(
        pendentes > 0
          ? `"${alvo.name}" foi inativado. ${pendentes} card(s) precisam de outro responsável; o gerente foi avisado.`
          : `"${alvo.name}" foi inativado.`,
        'success',
      )
    })
  }

  function reativar(s: StakeholderUnificado) {
    if (!podeAlterarSituacao(s)) return
    iniciar(async () => {
      setLoadingId(s.id)
      let r: Awaited<ReturnType<typeof gravarSituacao>>
      try {
        r = await gravarSituacao(s, true)
      } catch {
        setLoadingId(null)
        toast('Não foi possível reativar agora. Tente novamente.', 'error')
        return
      }
      setLoadingId(null)
      if ('error' in r) { toast(r.error ?? 'Erro ao reativar.', 'error'); return }
      aplicarSituacao(s, true, null)
      toast(`"${s.name}" foi reativado.`, 'success')
    })
  }

  // Excluir do projeto: só sem tarefas no projeto (o servidor confere). Com tarefas, inativar.
  const [excluindo, setExcluindo] = useState<StakeholderUnificado | null>(null)
  const [erroExclusao, setErroExclusao] = useState<string | null>(null)
  function handleUnlink(s: StakeholderUnificado) {
    setErroExclusao(null)
    setExcluindo(s)
  }
  function confirmarExclusao(s: StakeholderUnificado) {
    iniciar(async () => {
      setLoadingId(s.id)
      let result: Awaited<ReturnType<typeof removeMemberAction>> | Awaited<ReturnType<typeof unbindStakeholderAction>>
      try {
        result = s.tipo === 'interno'
          ? await removeMemberAction(projetoId, s.userId!)
          : await unbindStakeholderAction(projetoId, s.stakeholderId!)
      } catch {
        setLoadingId(null)
        setErroExclusao('Não foi possível excluir agora. Tente novamente.'); setExcluindo(s)
        return
      }
      setLoadingId(null)
      // O diálogo fecha ao confirmar: reabre com o motivo da recusa.
      if ('error' in result) { setErroExclusao(result.error ?? 'Não foi possível excluir do projeto.'); setExcluindo(s); return }
      setExcluindo(null)
      if (selected?.id === s.id) handleClearSelection()
      setProjeto(prev => prev.filter(x => x.id !== s.id))
      toast(`"${s.name}" foi excluído deste projeto.`, 'success')
      avisarAlteracao()
      void recarregar()
    })
  }

  // A ordem é independente por vínculo. Filtros não podem salvar uma ordem parcial.
  function movePerson(from: number, to: number) {
    if (!canReorder || from === to || !projeto[from] || projeto[from].tipo !== projeto[to]?.tipo) return
    const previous = projeto
    const newOrder = [...projeto]
    const [moved] = newOrder.splice(from, 1)
    newOrder.splice(to, 0, moved)
    setProjeto(newOrder)
    setIsReordering(true)
    setReorderError(null)
    startTransition(async () => {
      try {
        const group = newOrder.filter(s => s.tipo === moved.tipo)
        const result = moved.tipo === 'interno'
          ? await reorderMembersAction(projetoId, group.map(s => s.userId!))
          : await reorderStakeholdersAction(projetoId, group.map(s => s.stakeholderId!))
        if ('error' in result) throw new Error('reorder failed')
      } catch {
        setProjeto(previous)
        setReorderError('Falha ao salvar a nova ordem. A ordenação foi revertida. Tente mover a pessoa novamente.')
      } finally {
        setIsReordering(false)
      }
    })
  }

  function handleDragStart(index: number) {
    if (canReorder) setDraggedIndex(index)
  }

  function handleDragOver(e: React.DragEvent, index: number) {
    e.preventDefault()
    if (canReorder && draggedIndex !== null && projeto[draggedIndex]?.tipo === projeto[index]?.tipo) setDragOverIndex(index)
  }

  function handleDrop(e: React.DragEvent, dropIndex: number) {
    e.preventDefault()
    if (draggedIndex !== null) movePerson(draggedIndex, dropIndex)
    handleDragEnd()
  }

  function handleDragEnd() {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // ── Save
  async function handleSave() {
    setFormError(null)

    // Horas por dia inválidas nunca são descartadas em silêncio (SDD 4.5). Interno e
    // externo têm os mesmos dados do projeto (remuneração, horas, funções, departamentos).
    const ehMembro = true
    if (horasCheck.erro) { setFormError(horasCheck.erro); return }
    const dadosDoExterno = () => ({
      remuneracao: formState.remuneracao.trim() ? formState.remuneracao : null,
      horasDiarias: formState.horasDiarias.trim() ? formState.horasDiarias : null,
      funcoes: formState.cargos,
      departamentos: formState.departamento,
    })

    const erroRemuneracao = ehMembro ? erroMoeda(formState.remuneracao, { rotulo: 'Remuneração mensal' }) : null
    if (erroRemuneracao) { setFormError(erroRemuneracao); return }

    // E-mail e telefone só são editáveis pelo admin; o servidor ignora o que não mudou.
    if (isAdmin) {
      const emailObrigatorio = isCreating && !selected && addMode === 'interno'
      const erroContato = erroEmail(formState.email, emailObrigatorio) ?? erroTelefone(formState.phone)
      if (erroContato) { setFormError(erroContato); return }
    }

    // Create new internal user (tenant member)
    if (isCreating && !selected && addMode === 'interno') {
      if (!canManage) return
      if (!formState.name.trim() || !formState.email.trim() || !formState.password.trim()) {
        setFormError('Nome, e-mail e senha são obrigatórios.')
        return
      }
      setLoadingId('form')
      const result = await gerenteCreateUserAction(projetoId, {
        name: formState.name.trim(),
        email: formState.email.trim(),
        password: formState.password,
        avatarUrl: formState.avatarUrl || undefined,
        phone: formState.phone || undefined,
        cep: formState.address.cep || undefined,
        logradouro: formState.address.logradouro || undefined,
        numero: formState.address.numero || undefined,
        complemento: formState.address.complemento || undefined,
        bairro: formState.address.bairro || undefined,
        cidade: formState.address.cidade || undefined,
        estado: formState.address.estado || undefined,
        notes: formState.notes || undefined,
        forcePasswordChange: formState.forcePasswordChange,
      })
      setLoadingId(null)
      if ('error' in result) { setFormError(result.error ?? 'Erro ao criar usuário'); return }
      const novoUsuario: UsuarioDisponivel = {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        avatarUrl: result.user.avatarUrl ?? null,
        role: result.user.role,
      }
      setDispInterno(prev => [novoUsuario, ...prev])
      
      // Auto-vincular ao projeto. Login criado para um contato: a conta fica ligada a ele
      // (uma pessoa, um cadastro) e, se ele era externo aqui, passa a interno.
      setLoadingId('form')
      const addResult = contatoOrigem
        ? await tornarInternoAction(projetoId, contatoOrigem, novoUsuario.id)
        : await addMemberAction(projetoId, novoUsuario.id)
      setLoadingId(null)
      if ('error' in addResult) {
        toast(addResult.error ?? 'Erro ao vincular usuário ao projeto', 'error')
        handleClearSelection()
        return
      }
      if (formState.company.trim() || formState.competence.trim()) {
        const emp = await salvarEmpresaDoMembroAction(projetoId, novoUsuario.id, { company: formState.company, competence: formState.competence })
        if ('error' in emp) toast(`Membro criado, mas empresa/competência não foram salvas: ${emp.error}`, 'error')
      }

      // Dados do projeto preenchidos no formulário (cargos, departamento,
      // remuneração, horas/dia, gerente): antes eram descartados na criação e
      // era preciso editar de novo (SDD 4.4). Mesmo caminho da edição.
      const dadosProjeto = {
        remuneracao: parseBRLFloat(formState.remuneracao) ?? undefined,
        horasDiarias: parseHoras(formState.horasDiarias).valor ?? undefined,
        cargos: formState.cargos,
        departamento: formState.departamento,
        isGerente: isAdmin ? formState.isGerente : undefined,
      }
      const temDadosProjeto =
        dadosProjeto.remuneracao !== undefined || dadosProjeto.horasDiarias !== undefined ||
        (dadosProjeto.cargos?.length ?? 0) > 0 || dadosProjeto.departamento.length > 0 || dadosProjeto.isGerente
      let dadosGravados = true
      if (temDadosProjeto) {
        setLoadingId('form')
        const upd = await updateProjetoMemberAction(novoUsuario.id, projetoId, dadosProjeto)
        setLoadingId(null)
        if ('error' in upd) {
          dadosGravados = false
          toast(`Membro criado, mas os dados do projeto não foram salvos: ${upd.error}`, 'error')
        }
      }

      const unified: StakeholderUnificado = {
        id: novoUsuario.id,
        tipo: 'interno',
        userId: novoUsuario.id,
        name: novoUsuario.name,
        email: novoUsuario.email,
        avatarUrl: novoUsuario.avatarUrl,
        phone: formState.phone || null,
        cep: formState.address.cep || null,
        logradouro: formState.address.logradouro || null,
        numero: formState.address.numero || null,
        complemento: formState.address.complemento || null,
        bairro: formState.address.bairro || null,
        cidade: formState.address.cidade || null,
        estado: formState.address.estado || null,
        notes: formState.notes || null,
        cargos: dadosGravados ? formState.cargos : [],
        departamento: dadosGravados ? formState.departamento : [],
        isGerente: dadosGravados ? formState.isGerente : false,
        remuneracao: dadosGravados ? (dadosProjeto.remuneracao ?? null) : null,
        horasDiarias: dadosGravados ? (dadosProjeto.horasDiarias ?? null) : null,
        hourlyRate: null,
        startDate: new Date().toISOString(),
        userRole: novoUsuario.role,
        forcePasswordChange: formState.forcePasswordChange,
      }
      setProjeto(prev => [...prev, unified])
      if (contatoOrigem) { setContatoOrigem(null); void recarregar() }
      toast('Usuário criado e vinculado ao projeto!', 'success')
      if (concluirNoPainel(undefined, unified)) return
      // Já abre o cadastro do membro, com o que foi salvo, em vez de fechar o formulário.
      handleOpenEdit(unified)
      return
    }

    // Create new external stakeholder
    if (isCreating && !selected) {
      if (!isAdmin) return
      if (!formState.name.trim()) { setFormError('O nome é obrigatório.'); return }

      setLoadingId('form')
      // O formulário é aberto pelo "Adicionar ao projeto": cria já vinculado ao
      // projeto e abre o cadastro em edição (SDD 4.4). Antes criava só no
      // diretório e fechava, e era preciso achar, vincular e editar de novo.
      // Quem quiser só o diretório usa a criação rápida da busca do diretório.
      const result = await createStakeholderAction({
        name: formState.name.trim(),
        logoUrl: formState.avatarUrl || undefined,
        company: formState.company || undefined,
        competence: formState.competence || undefined,
        email: formState.email || undefined,
        phone: formState.phone || undefined,
        cep: formState.address.cep || undefined,
        logradouro: formState.address.logradouro || undefined,
        numero: formState.address.numero || undefined,
        complemento: formState.address.complemento || undefined,
        bairro: formState.address.bairro || undefined,
        cidade: formState.address.cidade || undefined,
        estado: formState.address.estado || undefined,
        notes: formState.notes || undefined,
      }, projetoId)
      setLoadingId(null)

      if ('error' in result) { setFormError(result.error ?? 'Erro ao criar stakeholder'); return }
      const raw = result.stakeholder as { id: string; tenantId: string }
      const dadosNovos = dadosDoExterno()
      const salvouDados = await salvarDadosDoExternoAction(projetoId, raw.id, dadosNovos)
      if ('error' in salvouDados) toast(`Stakeholder criado, mas os dados do projeto não foram salvos: ${salvouDados.error}`, 'error')
      const unified: StakeholderUnificado = {
        id: raw.id,
        tipo: 'externo',
        stakeholderId: raw.id,
        tenantId: raw.tenantId,
        name: formState.name.trim(),
        avatarUrl: formState.avatarUrl || null,
        company: formState.company || null,
        competence: formState.competence || null,
        email: formState.email || null,
        phone: formState.phone || null,
        cep: formState.address.cep || null,
        logradouro: formState.address.logradouro || null,
        numero: formState.address.numero || null,
        complemento: formState.address.complemento || null,
        bairro: formState.address.bairro || null,
        cidade: formState.address.cidade || null,
        estado: formState.address.estado || null,
        notes: formState.notes || null,
        isActive: true,
        cargos: formState.cargos,
        departamento: formState.departamento,
        remuneracao: parseBRLFloat(formState.remuneracao),
        horasDiarias: parseHoras(formState.horasDiarias).valor,
      }
      setProjeto(prev => (prev.some(x => x.id === unified.id) ? prev : [...prev, unified]))
      toast(`Stakeholder "${unified.name}" criado e adicionado ao projeto!`, 'success')
      if (concluirNoPainel(undefined, unified)) return
      handleOpenEdit(unified)
      return
    }

    if (!selected) return

    // Update external stakeholder
    if (selected.tipo === 'externo') {
      if (!canManage) return
      if (!formState.name.trim()) { setFormError('O nome é obrigatório.'); return }

      const updated: StakeholderUnificado = {
        ...selected,
        avatarUrl: formState.avatarUrl || null,
        name: formState.name.trim(),
        company: formState.company || null,
        competence: formState.competence || null,
        email: formState.email || null,
        phone: formState.phone || null,
        cep: formState.address.cep || null,
        logradouro: formState.address.logradouro || null,
        numero: formState.address.numero || null,
        complemento: formState.address.complemento || null,
        bairro: formState.address.bairro || null,
        cidade: formState.address.cidade || null,
        estado: formState.address.estado || null,
        notes: formState.notes || null,
      }

      setLoadingId('form')
      const result = await updateStakeholderAction(selected.stakeholderId!, {
        name: formState.name.trim(),
        logoUrl: formState.avatarUrl || undefined,
        company: formState.company || undefined,
        competence: formState.competence || undefined,
        email: formState.email || undefined,
        phone: formState.phone || undefined,
        cep: formState.address.cep || undefined,
        logradouro: formState.address.logradouro || undefined,
        numero: formState.address.numero || undefined,
        complemento: formState.address.complemento || undefined,
        bairro: formState.address.bairro || undefined,
        cidade: formState.address.cidade || undefined,
        estado: formState.address.estado || undefined,
        notes: formState.notes || undefined,
      }, projetoId)
      setLoadingId(null)

      if ('error' in result) { setFormError(result.error ?? 'Erro ao atualizar stakeholder'); return }
      setLoadingId('form')
      const dados = await salvarDadosDoExternoAction(projetoId, selected.stakeholderId!, dadosDoExterno())
      setLoadingId(null)
      if ('error' in dados) { setFormError(dados.error ?? 'Erro ao salvar os dados do projeto'); return }
      updated.cargos = formState.cargos
      updated.departamento = formState.departamento
      updated.remuneracao = parseBRLFloat(formState.remuneracao)
      updated.horasDiarias = parseHoras(formState.horasDiarias).valor
      setProjeto(prev => prev.map(x => x.id === updated.id ? updated : x))
      if (concluirNoPainel(`Dados de "${updated.name}" salvos!`)) return
      handleClearSelection()
      return
    }

    // Update internal member
    if (selected.tipo === 'interno' && selected.userId) {
      setLoadingId('form')
      const result = await updateProjetoMemberAction(selected.userId, projetoId, {
        ...(podeEditarCampos && formState.name.trim() && { name: formState.name.trim() }),
        ...(isAdmin && formState.email.trim() && { email: formState.email.trim() }),
        avatarUrl: formState.avatarUrl || undefined,
        phone: formState.phone || undefined,
        cep: formState.address.cep || undefined,
        logradouro: formState.address.logradouro || undefined,
        numero: formState.address.numero || undefined,
        complemento: formState.address.complemento || undefined,
        bairro: formState.address.bairro || undefined,
        cidade: formState.address.cidade || undefined,
        estado: formState.address.estado || undefined,
        notes: formState.notes || undefined,
        remuneracao: parseBRLFloat(formState.remuneracao) ?? undefined,
        horasDiarias: parseHoras(formState.horasDiarias).valor ?? undefined,
        cargos: formState.cargos,
        departamento: formState.departamento,
        isGerente: isAdmin ? formState.isGerente : undefined,
      })
      setLoadingId(null)

      if ('error' in result) { setFormError(result.error ?? 'Erro ao salvar'); return }
      if ((formState.company || '') !== (selected.company ?? '') || (formState.competence || '') !== (selected.competence ?? '')) {
        setLoadingId('form')
        const emp = await salvarEmpresaDoMembroAction(projetoId, selected.userId, { company: formState.company, competence: formState.competence })
        setLoadingId(null)
        if ('error' in emp) { setFormError(emp.error ?? 'Erro ao salvar empresa e competência'); return }
      }
      setProjeto(prev =>
        prev.map(x =>
          x.id === selected.id
            ? {
                ...x,
                company: formState.company || null,
                competence: formState.competence || null,
                ...(podeEditarCampos && formState.name.trim() && { name: formState.name.trim() }),
                ...(isAdmin && formState.email.trim() && { email: formState.email.trim() }),
                avatarUrl: formState.avatarUrl || x.avatarUrl,
                phone: formState.phone || null,
                cep: formState.address.cep || null,
                logradouro: formState.address.logradouro || null,
                numero: formState.address.numero || null,
                complemento: formState.address.complemento || null,
                bairro: formState.address.bairro || null,
                cidade: formState.address.cidade || null,
                estado: formState.address.estado || null,
                notes: formState.notes || null,
                cargos: formState.cargos,
                departamento: formState.departamento,
                isGerente: isAdmin ? formState.isGerente : undefined,
                remuneracao: parseBRLFloat(formState.remuneracao) ?? x.remuneracao,
                horasDiarias: parseHoras(formState.horasDiarias).valor ?? x.horasDiarias,
              }
            : x,
        ),
      )
      if (concluirNoPainel(`Dados de "${selected.name}" salvos!`)) return
      handleClearSelection()
    }
  }

  // Admin edita tudo. O gerente (projeto:equipe) edita o cadastro da equipe e dos externos
  // deste projeto, com remuneração e horas, menos a conta de um administrador. E-mail de
  // login e papel de gerente continuam só do administrador (o servidor também barra).
  const podeEditarCampos = isAdmin || (canManage && !(selected?.tipo === 'interno' && selected.userRole === 'admin'))
  const horasCheck = parseHoras(formState.horasDiarias)
  // Admin ajusta qualquer membro; o gerente, os membros ativos que não são admin (o servidor confere).
  const podeEditarPermissoes = isAdmin || (canManage && !!selected && selected.userRole !== 'admin')

  const col3Title = isCreating && addMode === 'interno'
    ? 'Novo Membro da Equipe'
    : isCreating
    ? 'Novo Stakeholder Externo'
    : selected?.tipo === 'interno'
    ? 'Editar Membro'
    : 'Editar Stakeholder'

  // Colunas 2 (diretório) e 3 (formulário): na tela de Stakeholders ficam ao lado
  // da lista; no modo painel (documento Partes Interessadas) abrem à direita.
  const coluna2 = (
    <>
      {/* ── COLUMN 2 — Diretório (addMode) ── */}
      {col2Active && (
        <div className={`${painel ? 'min-w-0' : 'xl:w-1/3'} w-full bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden animate-in slide-in-from-left-4 duration-300`}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gray-50/50">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                {addMode === 'interno' ? 'Membros da equipe' : 'Diretório de Stakeholders'}
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                {addMode === 'interno' ? `${dispInterno.length} disponíveis` : `${dispExterno.length} disponíveis`}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {addMode === 'interno' && (
                <OperumButton variant="custom" type="button"
                  onClick={handleOpenCreateInterno}
                  title="Novo usuário"
                  className="p-2 rounded-xl text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </OperumButton>
              )}
              {addMode === 'externo' && (
                <OperumButton variant="custom" type="button"
                  onClick={handleOpenCreateExterno}
                  title="Novo stakeholder"
                  className="p-2 rounded-xl text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </OperumButton>
              )}
              <GlassCloseButton type="button" onClick={handleCloseAddMode} className="p-2 rounded-xl    transition-colors" label="Fechar" />
            </div>
          </div>

          <div className="px-4 py-3 border-b border-gray-100">
  <OperumInput
    type="search"
    placeholder={addMode === 'interno' ? 'Buscar usuário…' : 'Buscar no diretório…'}
    value={searchDir}
    autoFocus
    onChange={e => setSearchDir(e.target.value)}
    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
  />
</div>


          {/* Externo directory */}
          {addMode === 'externo' && (
            filteredDispExterno.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-gray-400">
                  {searchDir.trim().length > 0
                    ? 'Nenhum resultado no diretório.'
                    : dispExterno.length === 0
                    ? 'Todos os stakeholders já estão vinculados.'
                    : 'Nenhum resultado.'}
                </p>
                {searchDir.trim().length > 0 && (
                  <div className="mt-4 flex flex-col gap-2 items-stretch">
                    <OperumButton variant="default" type="button"
                      onClick={handleQuickCreateExterno}
                      disabled={quickLoading === 'dir'}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-xl hover:bg-blue-100 transition-colors disabled:opacity-50"
                    >
                      {quickLoading === 'dir' ? <Spinner /> : <Building2 className="w-4 h-4" />}
                      Criar &quot;{searchDir.trim()}&quot; no diretório
                    </OperumButton>
                    <OperumButton variant="default" type="button"
                      onClick={handleCreateMembroDoDiretorio}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-xl hover:bg-blue-100 transition-colors"
                    >
                      <Users className="w-4 h-4" />
                      Criar &quot;{searchDir.trim()}&quot; como membro da equipe
                    </OperumButton>
                  </div>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-gray-50/80 p-2 space-y-1">
                {filteredDispExterno.map(s => (
                  <li key={s.id} className="group flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 hover:shadow-sm transition-all">
                    <Avatar name={s.name} url={s.logoUrl} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{s.name}</p>
                      {s.userId && <p className="text-[11px] text-blue-700 mt-0.5">Tem login no sistema · entra como externo, sem acesso a este projeto</p>}
                      {s.company && (
                        <p className="text-xs text-gray-400 truncate flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3 h-3 shrink-0" />{s.company}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      <OperumButton variant="default" type="button"
                        onClick={() => handleBindExterno(s)}
                        disabled={loadingId === s.id}
                        title="Vincular ao projeto"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-green-600 hover:bg-green-50 disabled:opacity-40 transition-colors"
                      >
                        {loadingId === s.id ? <Spinner /> : <UserPlus className="w-4 h-4" />}
                      </OperumButton>
                      {!s.id.startsWith('usuario:') && <OperumButton variant="custom" type="button"
                        onClick={() => handleOpenEdit({
                          id: s.id, tipo: 'externo', stakeholderId: s.id, tenantId: s.tenantId,
                          name: s.name, email: s.email, avatarUrl: s.logoUrl, phone: s.phone,
                          cep: s.cep, logradouro: s.logradouro, numero: s.numero,
                          complemento: s.complemento, bairro: s.bairro, cidade: s.cidade,
                          estado: s.estado, notes: s.notes, company: s.company,
                          competence: s.competence, isActive: s.isActive,
                        })}
                        title="Editar dados"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </OperumButton>}
                    </div>
                  </li>
                ))}
              </ul>
            )
          )}

          {/* Internal users list */}
          {addMode === 'interno' && (
            <>
              {filteredDispInterno.length > 0 && (
                <ul className="divide-y divide-gray-50/80 p-2 space-y-1">
                  {filteredDispInterno.map(u => (
                    <li key={u.id} className="group flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 hover:shadow-sm transition-all">
                      <Avatar name={u.name} url={u.avatarUrl} size="sm" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{u.name}</p>
                        {u.email && <p className="text-xs text-gray-400 truncate flex items-center gap-1 mt-0.5">
                          <Mail className="w-3 h-3 shrink-0" />{u.email}
                        </p>}
                        {u.semConta && <p className="text-[11px] text-amber-700 mt-0.5">Sem login · ao adicionar, você cria o login dessa pessoa</p>}
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <OperumButton variant="default" type="button"
                          onClick={() => handleAddInterno(u)}
                          disabled={loadingId === u.id}
                          title="Adicionar ao projeto"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-green-600 hover:bg-green-50 disabled:opacity-40 transition-colors"
                        >
                          {loadingId === u.id ? <Spinner /> : <UserPlus className="w-4 h-4" />}
                        </OperumButton>
                    </div>
                  </li>
                ))}
              </ul>
              )}
              
              {/* Create & Add option when search has no results */}
              {searchDir.trim().length > 0 && filteredDispInterno.length === 0 && (
                <OperumButton variant="default" type="button"
                  onClick={() => {
                    setFormState(f => ({ ...f, name: searchDir.trim() }))
                    handleOpenCreateInterno()
                  }}
                  className="w-full flex items-center gap-2 px-4 py-3 text-sm text-blue-700 font-medium bg-blue-50/50 hover:bg-blue-50 transition-colors border-t border-gray-50 mx-2 rounded-xl"
                >
                  <UserPlus className="w-4 h-4" /> Criar e adicionar &quot;{searchDir.trim()}&quot;
                </OperumButton>
              )}
              
              {/* Empty state when no search term */}
              {searchDir.trim().length === 0 && filteredDispInterno.length === 0 && (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm text-gray-400">
                    {dispInterno.length === 0 ? 'Todos os usuários já estão no projeto.' : 'Digite um nome para buscar ou criar.'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}

    </>
  )
  const coluna3 = (
    <>
      {/* ── COLUMN 3 — Formulário de Edição ── */}
      {showCol3 && (
        <GlassCard as="section" aria-label={col3Title} className={`${col3Width} stk-painel w-full animate-in slide-in-from-right-4 duration-300 xl:max-h-full`}>
          <div className="stk-painel-cab">
            {selected && !isCreating && <UserAvatar name={selected.name} avatarUrl={formState.avatarUrl || null} size="lg" />}
            <div className="min-w-0 flex-1">
              <h2>{selected && !isCreating ? selected.name : col3Title}</h2>
              {selected && !isCreating && <p><span>{col3Title}</span> · {selected.tipo === 'interno' ? 'Equipe do projeto' : 'Externo'}</p>}
            </div>
            <GlassCloseButton type="button" onClick={handleClearSelection} label="Fechar" />
          </div>

          <div className="stk-painel-corpo">

            {podeEditarPermissoes && selected?.tipo === 'interno' && selected.userId && !isCreating && (
              <details className="stk-config mt-4 !block">
                <summary className="cursor-pointer text-sm font-medium" style={{ color: 'var(--arq-sel)' }}>Permissões neste projeto</summary>
                <div className="pt-3"><PermissoesUsuario key={`${selected.userId}:${projetoId}`} userId={selected.userId} projectId={projetoId} /></div>
              </details>
            )}
            <section className="stk-secao">
              <h3>Perfil</h3>
              <div className="stk-campos">
            {/* Avatar */}
            <div className="flex justify-center pb-2">
              <AvatarUpload
                name={formState.name || 'S'}
                avatarUrl={formState.avatarUrl || null}
                onChange={url => setField('avatarUrl', url)}
                disabled={!podeEditarCampos}
              />
            </div>

            {/* Nome */}
            <div>
              <label className="stk-rotulo">
                Nome <span className="text-red-400">*</span>
              </label>
              <OperumInput
                type="text"
                autoFocus
                value={formState.name}
                onChange={e => setField('name', e.target.value)}
                disabled={!podeEditarCampos}
                placeholder="Nome completo ou razão social"
                className={`${inputCls} ${disabledCls}`}
              />
            </div>

            {/* Campos específicos de criação de usuário interno */}
            {isCreating && addMode === 'interno' && (
              <>
                <div>
                  <label className="stk-rotulo">
                    E-mail <span className="text-red-400">*</span>
                  </label>
                  <EmailInput
                    value={formState.email}
                    onValueChange={v => setField('email', v)}
                    required
                    placeholder="usuario@empresa.com.br"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="stk-rotulo">
                    Senha <span className="text-red-400">*</span>
                  </label>
                  <PasswordInput
                    value={formState.password}
                    onChange={e => setField('password', e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className={inputCls}
                  />
                </div>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.forcePasswordChange}
                    onChange={e => setField('forcePasswordChange', e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-amber-500 focus:ring-amber-500"
                  />
                  <span className="text-sm text-gray-700">Obrigar atualizar a senha no 1º acesso</span>
                </label>
              </>
            )}

            {/* Empresa e competência: para interno e externo (uma pessoa, um cadastro). */}
            {(
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="stk-rotulo">Empresa / Instituição</label>
                  <OperumInput
                    type="text"
                    value={formState.company}
                    onChange={e => setField('company', e.target.value)}
                    disabled={!podeEditarCampos}
                    placeholder="Ex: Universidade Federal"
                    className={`${inputCls} ${disabledCls}`}
                  />
                </div>
                <div>
                  <label className="stk-rotulo">Competência</label>
                  <OperumInput
                    type="text"
                    value={formState.competence}
                    onChange={e => setField('competence', e.target.value)}
                    disabled={!podeEditarCampos}
                    placeholder="Ex: Educação, TI"
                    className={`${inputCls} ${disabledCls}`}
                  />
                </div>
              </div>
            )}

              </div>
            </section>

            {/* Dados do projeto: os mesmos para interno e externo (remuneração, horas, valores,
                funções e departamentos). Também na criação (SDD 4.4). Gerente e assinatura
                são só do interno, porque dependem de acesso ao sistema. */}
            <section className="stk-secao">
              <h3>Função no projeto</h3>
              <div className="stk-campos">
                {(selected?.tipo === 'interno' || (isCreating && !selected && addMode === 'interno')) && <div className="stk-config">
                    <p>Gerente do projeto<small>Concede acesso de gerência</small></p>
                    <Switch
                      compact
                      label="Gerente do projeto"
                      checked={formState.isGerente}
                      disabled={!isAdmin}
                      onCheckedChange={() => {
                        if (!isAdmin) return
                        const GERENTE_LABEL = 'Gerente de Projeto'
                        setFormState(f => {
                          const next = !f.isGerente
                          const cargos = next
                            ? f.cargos.includes(GERENTE_LABEL) ? f.cargos : [...f.cargos, GERENTE_LABEL]
                            : f.cargos.filter(c => c !== GERENTE_LABEL)
                          return { ...f, isGerente: next, cargos }
                        })
                      }}
                    />
                  </div>}

                <div>
                  <label className="stk-rotulo">Cargos / Funções</label>
                  <MultiCreatableSelect
                    values={formState.cargos}
                    onChange={v => setField('cargos', v)}
                    options={funcoesExistentes}
                    placeholder="Adicionar cargo..."
                    ariaLabel="Cargos / Funções"
                    separar={separarFuncoes}
                    chave={funcaoKey}
                    disabled={!podeEditarCampos}
                  />
                </div>

                <div>
                  <label className="stk-rotulo">Departamentos</label>
                  <MultiCreatableSelect
                    values={formState.departamento}
                    onChange={v => setField('departamento', v)}
                    options={departamentosExistentes}
                    placeholder="Adicionar departamento..."
                    ariaLabel="Departamentos"
                    separar={separarFuncoes}
                    chave={funcaoKey}
                    disabled={!podeEditarCampos}
                  />
                </div>

                {selected?.isGerente && selected.userId && (
                  <MemberSignatureUpload
                    userId={selected.userId}
                    projectId={projetoId}
                    initialUrl={selected.signatureUrl ?? null}
                    onUpdate={url => {
                      setSelected(prev => prev ? { ...prev, signatureUrl: url } : prev)
                      setProjeto(prev =>
                        prev.map(x => x.id === selected.id ? { ...x, signatureUrl: url } : x),
                      )
                    }}
                  />
                )}
              </div>
            </section>

            <section className="stk-secao">
              <h3>Remuneração e horas</h3>
              <div className="stk-campos">
                {/* Remuneração + Horas por dia */}
                <div className="stk-campos stk-campos--2">
                  <div>
                    <label htmlFor="field-remuneracao" className="stk-rotulo">Remuneração mensal</label>
                    <MoedaInput
                      id="field-remuneracao"
                      value={formState.remuneracao}
                      onValueChange={texto => setField('remuneracao', texto)}
                      disabled={!podeEditarCampos}
                      rotulo="Remuneração mensal"
                      adorno={<span className="absolute inset-y-0 left-0 pl-3 flex items-center text-sm font-medium text-gray-500 pointer-events-none">R$</span>}
                      className={`${inputCls} pl-10 ${disabledCls}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="field-horas-diarias" className="stk-rotulo">Horas por dia</label>
                    {/* Texto, não type="number": no Firefox o number com vírgula ("8,5") chegava vazio. */}
                    <OperumInput
                      id="field-horas-diarias"
                      type="text"
                      inputMode="decimal"
                      value={formState.horasDiarias}
                      onChange={e => setField('horasDiarias', e.target.value)}
                      disabled={!podeEditarCampos}
                      placeholder="ex.: 8, 8,5 ou 8:30"
                      aria-invalid={horasCheck.erro ? true : undefined}
                      aria-describedby="field-horas-diarias-ajuda"
                      className={`${inputCls} ${disabledCls} ${horasCheck.erro ? 'border-red-400 focus:ring-red-300' : ''}`}
                    />
                    <p id="field-horas-diarias-ajuda" className="mt-1 text-[11px]" style={{ color: horasCheck.erro ? 'var(--stk-vermelho)' : 'var(--arq-suave)' }}>
                      {horasCheck.erro
                        ?? (horasCheck.valor !== null && formState.horasDiarias.includes(':')
                          ? `= ${formatHoras(horasCheck.valor)} h`
                          : null)}
                    </p>
                  </div>
                </div>

                {/* Valores calculados */}
                {(() => {
                  const remNum = parseBRLFloat(formState.remuneracao) ?? 0
                  const horasNum = parseHoras(formState.horasDiarias).valor ?? 0
                  const valid = horasNum > 0
                  const fmtBRL = (v: number) =>
                    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  const valorDia = valid ? remNum / 30 : null
                  const valorHora = valid ? (remNum / 30) / horasNum : null
                  const valorMinuto = valid ? (remNum / 30) / horasNum / 60 : null
                  return (
                    <div className="stk-valores">
                      <div className="stk-valor">
                        <span>Valor/dia</span>
                        <strong data-testid="valor-dia">{valorDia !== null ? fmtBRL(valorDia) : '—'}</strong>
                      </div>
                      <div className="stk-valor">
                        <span>Valor/hora</span>
                        <strong data-testid="valor-hora">{valorHora !== null ? fmtBRL(valorHora) : '—'}</strong>
                      </div>
                      <div className="stk-valor">
                        <span>Valor/minuto</span>
                        <strong data-testid="valor-minuto">{valorMinuto !== null ? fmtBRL(valorMinuto) : '—'}</strong>
                      </div>
                    </div>
                  )
                })()}

              </div>
            </section>


            <section className="stk-secao">
              <h3>Contato</h3>
              <div className="stk-campos">

            {/* E-mail — oculto ao criar usuário (já aparece no bloco de criação acima) */}
            {!(isCreating && addMode === 'interno') && (
              <div>
                <label className="stk-rotulo">
                  <Mail className="w-3.5 h-3.5" /> E-mail
                </label>
                <EmailInput
                  value={formState.email}
                  onValueChange={v => setField('email', v)}
                  disabled={!isAdmin}
                  placeholder="contato@empresa.com.br"
                  className={`${inputCls} ${disabledCls}`}
                />
              </div>
            )}

            {/* Telefone */}
            <div>
              <label className="stk-rotulo">
                <Phone className="w-3.5 h-3.5" /> Telefone
              </label>
              <TelefoneInput
                value={formState.phone}
                onValueChange={v => setField('phone', v)}
                disabled={!podeEditarCampos}
                className={`${inputCls} ${disabledCls}`}
              />
            </div>

            {/* Endereço */}
            <AddressFields
              values={formState.address}
              onChange={(field, value) => setFormState(f => ({ ...f, address: { ...f.address, [field]: value } }))}
              disabled={!podeEditarCampos}
            />

              </div>
            </section>

            <section className="stk-secao">
              <h3>Observações</h3>
              <div className="stk-campos">
            <div>
              <label className="stk-rotulo">Observações</label>
              <OperumTextarea
                value={formState.notes}
                onChange={e => setField('notes', e.target.value)}
                disabled={!podeEditarCampos}
                rows={3}
                placeholder="Anotações internas…"
                className={`${inputCls} ${disabledCls} resize-none`}
              />
            </div>

              </div>
            </section>

            {selected && !isCreating && (podeAlterarSituacao(selected) || canManage) && (
              <section className="stk-secao">
                <h3>Situação no projeto</h3>
            {selected && !isCreating && podeAlterarSituacao(selected) && (
              <div className={`stk-config ${selected.isActive === false ? 'stk-config--inativo' : ''}`}>
                <p>
                  {selected.isActive === false
                    ? <>Inativo{selected.inactiveReason ? <small style={{ color: 'var(--stk-vermelho)' }}>Motivo: {selected.inactiveReason}</small> : null}</>
                    : selected.tipo === 'interno' ? 'Ativo no projeto' : 'Stakeholder ativo'}
                </p>
                <SituacaoButton
                  ativo={selected.isActive !== false}
                  nome={selected.name}
                  disabled={loadingId === selected.id}
                  onClick={() => (selected.isActive === false ? reativar(selected) : abrirInativacao(selected))}
                />
              </div>
            )}

            {selected && !isCreating && canManage && contaDe(selected) && (isAdmin || selected.userRole !== 'admin') && (
              <div className="stk-config">
                <p>Senha de acesso. Use quando a pessoa não consegue recuperar a conta (e-mail perdido ou fora do projeto).</p>
                <OperumButton variant="default" type="button" onClick={() => setRedefinindoSenha(selected)} className="shrink-0 px-3 py-1.5 text-xs">
                  Redefinir senha
                </OperumButton>
              </div>
            )}

            {selected && !isCreating && canManage && (
              <div className="stk-config">
                <p>
                  {selected.tipo === 'interno' ? 'Interno neste projeto (equipe, com acesso)' : 'Externo neste projeto (sem acesso)'}
                </p>
                <OperumButton variant="default" type="button" disabled={loadingId === selected.id}
                  onClick={() => setTrocando(selected)}
                  className="shrink-0 px-3 py-1.5 text-xs">
                  {loadingId === selected.id ? <Spinner /> : null}
                  {selected.tipo === 'interno' ? 'Mudar para externo' : 'Mudar para interno'}
                </OperumButton>
              </div>
            )}

              </section>
            )}

          </div>

          {/* Rodapé fixo — sempre visível, mesmo com o formulário rolando por dentro */}
          <div className="stk-painel-rodape">
            {!podeEditarCampos && (
              <p className="stk-nota stk-nota--aviso">
                Você está em modo somente leitura. Apenas administradores podem editar.
              </p>
            )}
            {podeEditarCampos && !isAdmin && (
              <p className="stk-nota stk-nota--info">
                Como gerente, você edita os dados cadastrais, os cargos, a remuneração e as horas. E-mail de login e o papel de gerente ficam com o administrador.
              </p>
            )}

            {formError && (
              <p role="alert" className="stk-nota stk-nota--erro">{formError}</p>
            )}

            <FormActions surface="none" className="flex gap-2">
              <OperumButton variant="default"
                type="button"
                onClick={handleClearSelection}
                className="flex-1 px-4 py-2.5 text-sm"
              >
                Cancelar
              </OperumButton>
              {canManage && (
                <OperumButton variant="primary"
                  type="button"
                  onClick={handleSave}
                  disabled={loadingId === 'form' || Boolean(horasCheck.erro)}
                  className="flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm"
                >
                  {loadingId === 'form' && <Spinner />}
                  {isCreating ? 'Criar Stakeholder' : 'Salvar Dados'}
                </OperumButton>
              )}
            </FormActions>
          </div>
        </GlassCard>
      )}
    </>
  )

  const dialogoExclusao = (
    <ConfirmDialog
      isOpen={excluindo !== null}
      onClose={() => { if (loadingId === null) setExcluindo(null) }}
      onConfirm={() => { if (excluindo) confirmarExclusao(excluindo) }}
      title="Excluir do projeto"
      confirmLabel={excluindo && loadingId === excluindo.id ? 'Excluindo…' : 'Excluir do projeto'}
      confirmDisabled={loadingId !== null}
      message={`${excluindo?.name ?? ''} sai deste projeto de vez. Só é possível sem tarefas aqui (responsável, horas ou comentários em cards). Com tarefas, use Inativar: tira o acesso e mantém o histórico.${excluindo?.tipo === 'interno' ? ' A conta continua no sistema.' : ' O contato continua no cadastro.'}`}
    >
      {erroExclusao && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{erroExclusao}</p>}
    </ConfirmDialog>
  )
  const dialogoSenha = redefinindoSenha && contaDe(redefinindoSenha) ? (
    <RedefinirSenhaEquipe projectId={projetoId} alvoUserId={contaDe(redefinindoSenha)!} nome={redefinindoSenha.name} isOpen onClose={() => setRedefinindoSenha(null)} />
  ) : null
  const semLoginParaInterno = trocando?.tipo === 'externo' && !trocando.contaId
  const dialogoTroca = (
    <ConfirmDialog
      isOpen={trocando !== null}
      onClose={() => setTrocando(null)}
      onConfirm={() => { if (trocando) confirmarTroca(trocando) }}
      title={trocando?.tipo === 'interno' ? 'Mudar para externo' : 'Mudar para interno'}
      confirmLabel={trocando?.tipo === 'interno' ? 'Mudar para externo' : semLoginParaInterno ? 'Criar login e mudar' : 'Mudar para interno'}
      message={trocando?.tipo === 'interno'
        ? `${trocando.name} sai da equipe deste projeto e perde o acesso a ele. Continua nas partes interessadas como externo, com remuneração, horas, funções e departamento. Os cards em que é responsável continuam com essa pessoa.`
        : semLoginParaInterno
          ? `${trocando?.name ?? ''} ainda não tem login. Você vai criar o login (e-mail e senha) e a pessoa entra na equipe deste projeto.`
          : `${trocando?.name ?? ''} entra na equipe deste projeto e passa a ter acesso a ele, com a remuneração e as horas que já estavam no cadastro.`}
    />
  )

  if (painel) {
    return (
      <DetailPanel floating label={painel.modo === 'interno' ? 'Adicionar membro da equipe' : 'Adicionar stakeholder externo'} className="arq gap-3 [&>*]:!w-full">
        {inativando === null && (showCol3 ? coluna3 : coluna2)}
        {dialogoTroca}
        {dialogoExclusao}
        {dialogoSenha}
      </DetailPanel>
    )
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  const etiquetasFiltro: { chave: string; rotulo: string; remover: () => void }[] = [
    ...filtrosPessoas.vinculos.map(v => ({ chave: `v:${v}`, rotulo: v === 'interno' ? 'Equipe' : 'Externos', remover: () => setFiltrosPessoas(f => ({ ...f, vinculos: f.vinculos.filter(x => x !== v) })) })),
    ...filtrosPessoas.situacoes.map(v => ({ chave: `s:${v}`, rotulo: v === 'ativo' ? 'Ativos' : 'Inativos', remover: () => setFiltrosPessoas(f => ({ ...f, situacoes: f.situacoes.filter(x => x !== v) })) })),
    ...filtrosPessoas.areas.map(a => ({ chave: `a:${a}`, rotulo: a, remover: () => setFiltrosPessoas(f => ({ ...f, areas: f.areas.filter(x => x !== a) })) })),
  ]
  /** Função da pessoa: até duas etiquetas e "+N" para o resto. */
  const etiquetasFuncao = (s: StakeholderUnificado) => {
    const funcoes = s.cargos?.length ? s.cargos : s.competence ? [s.competence] : []
    return funcoes.length
      ? <span className="stk-chips">{funcoes.slice(0, 2).map(f => <span key={f} className="stk-chip stk-chip--neutro" title={f}>{f}</span>)}{funcoes.length > 2 && <span className="stk-chip stk-chip--neutro" title={funcoes.slice(2).join(', ')}>+{funcoes.length - 2}</span>}</span>
      : <span className="arq-meta">—</span>
  }

  return (
    <div className="arq flex h-full min-h-0 flex-col overflow-y-auto px-3 py-3 sm:px-5 sm:py-4 xl:overflow-hidden">
      {/* Título só para leitores de tela: a seção já aparece no menu do projeto. */}
      <h1 className="sr-only">Stakeholders do projeto</h1>
      <Modal isOpen={inativando !== null} onClose={() => setInativando(null)} title="Inativar stakeholder">
        <p className="text-sm text-gray-600 mb-3">
          {inativando ? <>Informe por que <strong>{inativando.name}</strong> foi inativado. O motivo fica registrado e aparece no cadastro.</> : null}
        </p>
        {inativando?.tipo === 'interno' && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">
            O membro perde o acesso ao projeto. Os cards em que ele é responsável continuam com ele, mas precisam de outro responsável para serem concluídos, e o gerente do projeto recebe essa pendência.
          </p>
        )}
        <label htmlFor="motivo-inativo" className="block text-xs font-medium text-gray-600 mb-1">Motivo da inativação</label>
        <OperumTextarea
          id="motivo-inativo"
          value={motivoInativo}
          onChange={e => { setMotivoInativo(e.target.value); setErroInativo(null) }}
          rows={3}
          maxLength={500}
          autoFocus
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Ex.: saiu do projeto, empresa encerrou o contrato…"
        />
        {erroInativo && <p role="alert" className="mt-1 text-xs text-red-600">{erroInativo}</p>}
        <div className="flex justify-end gap-3 mt-4">
          <Button variant="secondary" onClick={() => setInativando(null)}>Cancelar</Button>
          <Button variant="danger" onClick={confirmarInativacao} disabled={inativando !== null && loadingId === inativando.id} aria-busy={inativando !== null && loadingId === inativando.id}>
            {inativando !== null && loadingId === inativando.id ? 'Inativando…' : 'Inativar'}
          </Button>
        </div>
      </Modal>

      <div className="flex min-h-0 flex-1 flex-col gap-4 xl:flex-row">
        {/* Lista: barra de ferramentas e cabeçalho da tabela ficam parados; só as pessoas rolam. */}
        <div className="arq-fixa min-h-[26rem] min-w-0 xl:min-h-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="min-w-[12rem] flex-1">
              <SearchInput label="Buscar pessoa" placeholder="Buscar por nome, e-mail ou empresa…" value={searchProjeto} onChange={e => { setSearchProjeto(e.target.value); setReorderMode(false) }} />
            </div>
            <FiltroPessoas filtros={filtrosPessoas} onChange={f => { setFiltrosPessoas(f); setReorderMode(false) }} areas={areas} compacto={showCol3} />
            {canManage && projeto.length > 1 && (
              <OperumButton variant="default" type="button" disabled={hasFilters || isReordering} aria-pressed={reorderMode} aria-label={reorderMode ? 'Finalizar ordenação' : 'Reordenar'} title={reorderMode ? 'Finalizar ordenação' : 'Reordenar'} onClick={() => setReorderMode(v => !v)} className="inline-flex h-10 items-center gap-2 px-3.5 text-sm">
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" /><span aria-hidden="true" className={showCol3 ? 'hidden' : 'hidden sm:inline'}>{reorderMode ? 'Finalizar ordenação' : 'Reordenar'}</span>
              </OperumButton>
            )}
            {canManage && (
              <div className={`stk-adicionar w-full ${showCol3 ? 'sm:w-[15rem]' : 'sm:w-[21rem]'}`}>
                <UserPlus className="stk-adicionar-icone" aria-hidden="true" />
                <OperumInput
                  id="adicionar-integrante"
                  ref={campoAddRef}
                  type="text"
                  role="combobox"
                  aria-label="Adicionar integrante"
                  aria-describedby="adicionar-integrante-ajuda"
                  aria-expanded={abertoAdd && opcoesAdd.length > 0}
                  aria-controls="adicionar-integrante-lista"
                  aria-autocomplete="list"
                  aria-activedescendant={opcoesAdd.length ? `adicionar-opcao-${ativoAddIdx}` : undefined}
                  autoComplete="off"
                  placeholder="Adicionar pessoa: nome, sobrenome ou e-mail…"
                  value={termoAdd}
                  onChange={e => { setTermoAdd(e.target.value); setAtivoAdd(0); setAbertoAdd(true) }}
                  onFocus={() => setAbertoAdd(true)}
                  onBlur={() => setAbertoAdd(false)}
                  onKeyDown={teclaCampoAdd}
                  className="w-full rounded-xl border border-gray-200 py-2.5 pl-9 pr-3 text-sm"
                />
                <p id="adicionar-integrante-ajuda" className="sr-only">Ao focar, a lista mostra todos. Digite para filtrar por nome ou sobrenome, ou criar alguém novo. Para cada pessoa, escolha Equipe (com acesso ao projeto) ou Externo (parte interessada, sem acesso). Enter escolhe a opção marcada.</p>
                {abertoAdd && opcoesAdd.length > 0 && (
                  <ul id="adicionar-integrante-lista" role="listbox" aria-label="Pessoas para adicionar ao projeto" className="stk-sugestoes">
                    {gruposAdd.map(g => {
                      const rotuloOpcao = (o: OpcaoAdd) =>
                        o.tipo === 'equipe' ? `Adicionar ${o.nome} à equipe`
                          : o.tipo === 'externo' ? `Adicionar ${o.nome} como externo`
                            : o.tipo === 'criar-equipe' ? `Criar «${o.nome}» na equipe`
                              : `Criar «${o.nome}» como externo`
                      const textoOpcao = (o: OpcaoAdd) => (o.tipo === 'equipe' || o.tipo === 'criar-equipe' ? 'Equipe' : 'Externo')
                      return (
                        <li key={g.key} role="group" aria-label={g.c ? g.nome : `Criar «${g.nome}»`} className="stk-opcao-grupo">
                          {g.c
                            ? <UserAvatar name={g.nome} avatarUrl={g.c.avatarUrl} size="sm" />
                            : <span className="stk-opcao-icone"><UserPlus className="h-4 w-4" aria-hidden="true" /></span>}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{g.c ? g.nome : <>Criar «{g.nome}»</>}</span>
                            {g.c?.detalhe && <span className="stk-sub block">{g.c.detalhe}</span>}
                            {!g.c && <span className="stk-sub block">Ainda não existe. Escolha como entra neste projeto.</span>}
                            {g.c?.semLogin && <span className="block text-xs" style={{ color: 'var(--stk-ambar)' }}>Sem login · para entrar na equipe, você cria o login dessa pessoa</span>}
                          </span>
                          <span className="stk-opcao-botoes">
                            {g.opcoes.map(o => {
                              const idx = opcoesAdd.indexOf(o)
                              return (
                                <span key={o.key} id={`adicionar-opcao-${idx}`} role="option" aria-selected={idx === ativoAddIdx} aria-label={rotuloOpcao(o)}
                                  onMouseDown={e => e.preventDefault()} onMouseEnter={() => setAtivoAdd(idx)} onClick={() => escolherOpcaoAdd(o)} className="stk-opcao">
                                  {textoOpcao(o)}
                                </span>
                              )
                            })}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
                {abertoAdd && nAdd && opcoesAdd.length === 0 && (
                  <p role="status" className="stk-aviso">{jaNoProjeto ? `«${jaNoProjeto.name}» já está no projeto.` : 'Nenhuma pessoa encontrada.'}</p>
                )}
              </div>
            )}
          </div>

          {/* Linha de estado: contador, filtros ativos e dica da reordenação. */}
          <div className="mb-2 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1.5">
            <p role="status" className="arq-meta px-1 text-sm">
              {isReordering ? 'Salvando ordem…' : `${filteredProjeto.length} ${filteredProjeto.length === 1 ? 'pessoa' : 'pessoas'}${hasFilters ? ` de ${projeto.length} (filtrado)` : ''}`}
            </p>
            {etiquetasFiltro.length > 0 && (
              <ul aria-label="Filtros ativos" className="flex flex-wrap items-center gap-1.5">
                {etiquetasFiltro.map(e => (
                  <li key={e.chave}>
                    <OperumButton variant="custom" type="button" className="arq-etiqueta pressionavel" aria-label={`Remover filtro: ${e.rotulo}`} onClick={e.remover}>
                      {e.rotulo}<X className="h-3 w-3" aria-hidden="true" />
                    </OperumButton>
                  </li>
                ))}
              </ul>
            )}
            {hasFilters && <OperumButton variant="ghost" type="button" className="px-2 py-1 text-xs" onClick={clearFilters}>Limpar filtros</OperumButton>}
            {reorderMode && <p className="arq-meta text-sm">Arraste ou use as setas para mover pessoas dentro do mesmo grupo. Cada movimento é salvo automaticamente.</p>}
          </div>

          {reorderError && <p role="alert" className="arq-erro mb-2 rounded-lg px-1 text-sm">{reorderError}</p>}

          {filteredProjeto.length === 0 ? (
            <EmptyState
              className="rounded-2xl"
              icon={<BookUser className="mx-auto mb-4 h-12 w-12 opacity-40" aria-hidden="true" />}
              heading={projeto.length === 0 ? 'Este projeto ainda não tem pessoas' : 'Nenhuma pessoa encontrada'}
              subtext={projeto.length === 0 ? (canManage ? 'Use o campo Adicionar integrante para vincular ou criar a primeira pessoa.' : 'Peça ao gerente para vincular as pessoas do projeto.') : 'Tente outro termo ou limpe os filtros para ver todas as pessoas.'}
              action={hasFilters ? { label: 'Limpar filtros', onClick: clearFilters } : undefined}
            />
          ) : (
            <div className="arq-quadro arq-rolagem stk-quadro rounded-2xl">
              <table className="stk-tabela" aria-label="Pessoas do projeto" aria-busy={isReordering}>
                <thead className="arq-cabecalho">
                  <tr>
                    {reorderMode && <th className="px-2 py-2.5" style={{ width: 36 }}><span className="sr-only">Mover</span></th>}
                    <th className="px-3 py-2.5">Pessoa</th>
                    <th className="stk-col-funcao px-3 py-2.5" style={{ width: '24%' }}>Função</th>
                    <th className="stk-col-area px-3 py-2.5" style={{ width: '20%' }}>Área / empresa</th>
                    <th className="stk-col-remun px-3 py-2.5" style={{ width: 150, textAlign: 'right' }}>Remuneração</th>
                    <th className="px-3 py-2.5" style={{ width: 150 }}><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody aria-busy={isReordering} className={isReordering ? 'opacity-70' : undefined}>
                  {exibidos.map((s, posicao) => {
                    // Índice real em `projeto`: o arrastar reordena essa lista, não a filtrada/agrupada.
                    const index = projeto.indexOf(s)
                    const novoGrupo = s.tipo !== exibidos[posicao - 1]?.tipo
                    const inativo = s.isActive === false
                    const salario = s.remuneracao ?? s.hourlyRate
                    return (
                      <Fragment key={s.id}>
                        {novoGrupo && (
                          <tr role="presentation" data-testid={`grupo-${s.tipo}`} className="stk-grupo">
                            {/* Uma célula por coluna (e não colSpan): o colSpan criaria colunas fantasma quando as colunas se escondem. */}
                            {reorderMode && <td />}
                            <td style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>{s.tipo === 'interno' ? 'Membros da equipe' : 'Stakeholders externos'}<span>{s.tipo === 'interno' ? totalEquipe : totalExternos}</span></td>
                            <td className="stk-col-funcao" />
                            <td className="stk-col-area" />
                            <td className="stk-col-remun" />
                            <td />
                          </tr>
                        )}
                        <tr
                          aria-selected={selected?.id === s.id}
                          data-inativo={inativo ? '' : undefined}
                          draggable={canReorder}
                          onDragStart={() => handleDragStart(index)}
                          onDragOver={e => handleDragOver(e, index)}
                          onDrop={e => handleDrop(e, index)}
                          onDragEnd={handleDragEnd}
                          className={`arq-linha stk-linha ${draggedIndex === index ? 'stk-linha--arrastando' : ''} ${dragOverIndex === index && draggedIndex !== index ? 'stk-linha--alvo' : ''}`}
                        >
                          {reorderMode && <td className="stk-celula"><GripVertical className="stk-alca h-4 w-4" aria-hidden="true" /></td>}
                          <td className="stk-celula">
                            <div className="stk-pessoa">
                              <span className="stk-avatar shrink-0"><UserAvatar name={s.name} avatarUrl={s.avatarUrl} size="md" /></span>
                              <div className="min-w-0">
                                <p className="stk-nome">
                                  <span title={s.name}>{s.name}</span>
                                  {s.isGerente && <span className="stk-chip">Gerente</span>}
                                  {inativo && <span className="stk-chip stk-chip--inativo">Inativo</span>}
                                </p>
                                {s.email && <p className="stk-sub" title={s.email}>{s.email}</p>}
                                {inativo && s.inactiveReason && <p className="stk-motivo">Motivo: {s.inactiveReason}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="stk-celula stk-col-funcao">{etiquetasFuncao(s)}</td>
                          <td className="stk-celula stk-col-area"><span className="arq-meta block truncate" title={[s.departamento?.join(', '), s.company].filter(Boolean).join(' · ')}>{[s.departamento?.join(', '), s.company].filter(Boolean).join(' · ') || '—'}</span></td>
                          <td className="stk-celula stk-col-remun stk-remun">
                            {salario != null
                              ? <>{salario.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}<small>{s.remuneracao != null ? '/mês' : '/h'}</small></>
                              : <span className="arq-meta" aria-label="Não informada">—</span>}
                          </td>
                          <td className="stk-celula">
                            <div className={`stk-acoes ${reorderMode ? 'stk-acoes--fixas' : ''}`}>
                              {reorderMode ? <>
                                <OperumButton variant="icon" type="button" disabled={!canReorder || posicao === 0 || exibidos[posicao - 1]?.tipo !== s.tipo} onClick={() => movePerson(index, projeto.indexOf(exibidos[posicao - 1]))} aria-label={`Mover ${s.name} para cima`} title="Mover para cima"><ArrowUp className="h-4 w-4" aria-hidden="true" /></OperumButton>
                                <OperumButton variant="icon" type="button" disabled={!canReorder || exibidos[posicao + 1]?.tipo !== s.tipo} onClick={() => movePerson(index, projeto.indexOf(exibidos[posicao + 1]))} aria-label={`Mover ${s.name} para baixo`} title="Mover para baixo"><ArrowDown className="h-4 w-4" aria-hidden="true" /></OperumButton>
                              </> : <>
                                <Tooltip label="Editar"><AnimatedEditButton label={`Editar ${s.name}`} onClick={() => handleOpenEdit(s)} /></Tooltip>
                                {canManage && (s.tipo === 'interno' ? Boolean(s.userId) : Boolean(s.stakeholderId)) && (
                                  <Tooltip label={s.tipo === 'interno' ? 'Mudar para externo' : 'Mudar para interno'}>
                                    <OperumButton variant="icon" type="button" disabled={loadingId === s.id} onClick={() => setTrocando(s)}
                                      aria-label={`Mudar ${s.name} para ${s.tipo === 'interno' ? 'externo' : 'interno'}`}>
                                      <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                                    </OperumButton>
                                  </Tooltip>
                                )}
                                {podeAlterarSituacao(s) && <SituacaoButton ativo={!inativo} nome={s.name} disabled={loadingId === s.id} onClick={() => (inativo ? reativar(s) : abrirInativacao(s))} />}
                                {canManage && <Tooltip label="Excluir do projeto"><AnimatedTrashButton effect="button" label={`Excluir ${s.name} do projeto`} disabled={loadingId === s.id} onDelete={() => handleUnlink(s)} /></Tooltip>}
                              </>}
                            </div>
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {coluna2}
        {coluna3}
      </div>
      {dialogoTroca}
      {dialogoExclusao}
      {dialogoSenha}
    </div>
  )
}

/** Inativar/reativar: botão de ícone com rótulo acessível (o texto está no aria-label e na dica). */
function SituacaoButton({ ativo, nome, disabled, onClick }: { ativo: boolean; nome: string; disabled?: boolean; onClick: () => void }) {
  return (
    <Tooltip label={ativo ? 'Inativar (com motivo)' : 'Reativar'}>
      <OperumButton variant="icon" type="button" onClick={onClick} disabled={disabled}
        aria-label={ativo ? `Inativar ${nome}` : `Reativar ${nome}`}>
        <Power className="h-4 w-4" aria-hidden="true" style={{ color: ativo ? 'var(--stk-ambar)' : '#248a3d' }} />
      </OperumButton>
    </Tooltip>
  )
}

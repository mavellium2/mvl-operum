'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Upload } from 'lucide-react'
import GlassCard from '@/components/ui/GlassCard'
import GlassButton from '@/components/ui/GlassButton'
import Select from '@/components/ui/Select'
import EmptyState from '@/components/ui/EmptyState'
import type { RelatorioImportacao, ResultadoImportacao } from '@/services/pacoteProjeto/importar'

interface Props {
  tenants: { id: string; name: string; ativa: boolean }[]
  origemId: string | null
  projetos: { id: string; nome: string; status: string; cards: number; membros: number }[]
}

const API = '/api/admin/pacotes-projeto'
const tamanho = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

async function lerErro(res: Response): Promise<string> {
  try { return ((await res.json()) as { error?: string }).error ?? 'Não foi possível concluir.' } catch { return 'Não foi possível concluir.' }
}

function Exportar({ tenants, origemId, projetos }: Props) {
  const router = useRouter()
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState(false)
  const [mensagem, setMensagem] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const todos = projetos.length > 0 && marcados.size === projetos.length

  async function exportar() {
    if (!origemId || marcados.size === 0 || ocupado) return
    setOcupado(true)
    setMensagem(null)
    const consulta = new URLSearchParams({ tenantId: origemId, projetos: [...marcados].join(',') })
    try {
      const res = await fetch(`${API}/exportar?${consulta}&verificar=1`)
      if (!res.ok) return setMensagem({ tipo: 'erro', texto: await lerErro(res) })
      const r = await res.json() as { projetos: string[]; arquivos: number; ausentes: number; bytes: number }
      // O download segue pelo navegador (com o próprio progresso): o pacote não passa pela memória da página.
      window.location.assign(`${API}/exportar?${consulta}`)
      setMensagem({ tipo: 'ok', texto: `Baixando ${r.projetos.length} projeto(s) com ${r.arquivos} arquivo(s) (${tamanho(r.bytes)})${r.ausentes ? `. ${r.ausentes} arquivo(s) não foram achados no storage e ficam só como referência` : ''}.` })
    } catch {
      setMensagem({ tipo: 'erro', texto: 'Sem conexão com o servidor. Tente de novo.' })
    } finally {
      setOcupado(false)
    }
  }

  return <GlassCard className="p-4 sm:p-5">
    <h2 className="text-base font-semibold">Exportar projetos</h2>
    <p className="mt-1 text-xs text-gray-500">Gera um pacote (.zip) com o projeto e tudo que depende dele: equipe e contas, partes interessadas, sprints e cards, documentos, atas, EAP, planilha, mapas mentais e arquivos. Senhas e chaves nunca saem.</p>
    <div className="mt-4 max-w-md">
      <span className="mb-1 block text-sm">Instituição de origem</span>
      <Select ariaLabel="Instituição de origem" value={origemId} placeholder="Escolha a instituição"
        options={tenants.map(t => ({ value: t.id, label: t.name, description: t.ativa ? undefined : 'Inativa' }))}
        onChange={id => { setMarcados(new Set()); setMensagem(null); router.push(`/admin/transferencia?instituicao=${id}`) }} />
    </div>
    {origemId && (projetos.length === 0
      ? <EmptyState size="sm" heading="Nenhum projeto nesta instituição" />
      : <>
        <div className="mt-4 flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={todos} onChange={e => setMarcados(e.target.checked ? new Set(projetos.map(p => p.id)) : new Set())} />
            Selecionar todos
          </label>
          <span role="status" className="text-xs text-gray-500">{marcados.size} de {projetos.length} selecionados</span>
        </div>
        <ul className="mt-2 divide-y divide-black/5 rounded-xl border border-black/5">
          {projetos.map(p => <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-black/[0.03]">
              <input type="checkbox" checked={marcados.has(p.id)} onChange={e => setMarcados(m => { const n = new Set(m); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n })} />
              <span className="min-w-0 flex-1 truncate font-medium">{p.nome}</span>
              <span className="shrink-0 text-xs text-gray-500">{p.cards} cards · {p.membros} membros</span>
            </label>
          </li>)}
        </ul>
        <div className="mt-4 flex items-center gap-3">
          <GlassButton variant="primary" disabled={marcados.size === 0 || ocupado} aria-busy={ocupado} onClick={exportar}>
            <Download size={15} aria-hidden="true" className="mr-1.5 inline" />{ocupado ? 'Preparando…' : `Exportar ${marcados.size || ''} ${marcados.size === 1 ? 'projeto' : 'projetos'}`.replace('  ', ' ')}
          </GlassButton>
          {mensagem && <p role={mensagem.tipo === 'erro' ? 'alert' : 'status'} className={`text-sm ${mensagem.tipo === 'erro' ? 'text-red-600' : 'text-green-700'}`}>{mensagem.texto}</p>}
        </div>
      </>)}
  </GlassCard>
}

function Importar({ tenants }: Pick<Props, 'tenants'>) {
  const entrada = useRef<HTMLInputElement>(null)
  const [destino, setDestino] = useState<string | null>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [relatorio, setRelatorio] = useState<RelatorioImportacao | null>(null)
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null)
  const [ocupado, setOcupado] = useState<'analisando' | 'importando' | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(modo: 'analisar' | 'importar') {
    if (!arquivo || !destino || ocupado) return
    setOcupado(modo === 'analisar' ? 'analisando' : 'importando')
    setErro(null)
    try {
      const res = await fetch(`${API}/importar?${new URLSearchParams({ tenantId: destino, modo })}`, { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: arquivo })
      if (!res.ok) return setErro(await lerErro(res))
      const dados = await res.json() as { relatorio?: RelatorioImportacao; resultado?: ResultadoImportacao }
      if (dados.relatorio) setRelatorio(dados.relatorio)
      if (dados.resultado) { setResultado(dados.resultado); setRelatorio(null); setArquivo(null); if (entrada.current) entrada.current.value = '' }
    } catch {
      setErro('O envio foi interrompido. Tente de novo.')
    } finally {
      setOcupado(null)
    }
  }

  return <GlassCard className="p-4 sm:p-5">
    <h2 className="text-base font-semibold">Importar projetos</h2>
    <p className="mt-1 text-xs text-gray-500">Cria os projetos do pacote na instituição escolhida. Nada é sobrescrito: nome repetido ganha “(importado)”. Pessoas são casadas pelo e-mail; quem não existir recebe uma conta nova, sem senha utilizável, e entra por “Esqueci a senha”.</p>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <span className="mb-1 block text-sm">Instituição de destino</span>
        <Select ariaLabel="Instituição de destino" value={destino} placeholder="Escolha a instituição"
          options={tenants.filter(t => t.ativa).map(t => ({ value: t.id, label: t.name }))}
          onChange={id => { setDestino(id); setRelatorio(null); setResultado(null); setErro(null) }} />
      </div>
      <div>
        <label htmlFor="pacote-zip" className="mb-1 block text-sm">Pacote (.zip)</label>
        <input id="pacote-zip" ref={entrada} type="file" accept=".zip,application/zip" className="block w-full text-sm"
          onChange={e => { setArquivo(e.target.files?.[0] ?? null); setRelatorio(null); setResultado(null); setErro(null) }} />
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <GlassButton variant={relatorio ? 'default' : 'primary'} disabled={!arquivo || !destino || !!ocupado} aria-busy={ocupado === 'analisando'} onClick={() => enviar('analisar')}>
        <Upload size={15} aria-hidden="true" className="mr-1.5 inline" />{ocupado === 'analisando' ? 'Analisando…' : 'Analisar pacote'}
      </GlassButton>
      {relatorio && <GlassButton variant="primary" disabled={!!ocupado} aria-busy={ocupado === 'importando'} onClick={() => enviar('importar')}>
        {ocupado === 'importando' ? 'Importando…' : `Importar em ${relatorio.destino}`}
      </GlassButton>}
      {ocupado && <span role="status" className="text-xs text-gray-500">{ocupado === 'importando' ? 'Gravando projetos e arquivos. Pode levar alguns minutos; não feche a página.' : 'Lendo o pacote…'}</span>}
    </div>
    {erro && <p role="alert" className="mt-3 text-sm text-red-600">{erro}</p>}

    {relatorio && <div className="mt-4 space-y-3 rounded-xl border border-black/5 p-4 text-sm">
      <p>Pacote de <strong>{relatorio.origem}</strong> para <strong>{relatorio.destino}</strong>:</p>
      <ul className="space-y-2">
        {relatorio.projetos.map(p => <li key={p.nome}>
          <strong>{p.nomeFinal}</strong>{p.nomeFinal !== p.nome && <span className="text-xs text-gray-500"> (já existe um “{p.nome}” no destino)</span>}
          <p className="text-xs text-gray-500">{p.contagens.map(c => `${c.quantidade} ${c.rotulo}`).join(' · ')}</p>
        </li>)}
      </ul>
      <p><strong>{relatorio.pessoas.existentes.length}</strong> pessoa(s) já existem no destino e serão reaproveitadas; <strong>{relatorio.pessoas.novas.length}</strong> terão conta criada{relatorio.pessoas.novas.length > 0 && <>: <span className="text-xs text-gray-500">{relatorio.pessoas.novas.map(n => n.email).join(', ')}</span></>}.</p>
      {relatorio.funcoesNovas.length > 0 && <p>Funções novas no destino: <span className="text-xs text-gray-500">{relatorio.funcoesNovas.join(', ')}</span></p>}
      {relatorio.departamentosNovos.length > 0 && <p>Departamentos novos no destino: <span className="text-xs text-gray-500">{relatorio.departamentosNovos.join(', ')}</span></p>}
      <p>{relatorio.arquivos.total} arquivo(s), {tamanho(relatorio.arquivos.bytes)}.</p>
      {relatorio.avisos.map(a => <p key={a} className="text-amber-700">{a}</p>)}
    </div>}

    {resultado && <div role="status" className="mt-4 space-y-2 rounded-xl border border-green-600/20 bg-green-600/5 p-4 text-sm">
      <p className="font-semibold">Importação concluída.</p>
      <ul className="list-disc pl-5">{resultado.projetos.map(p => <li key={p.id}>{p.nome}</li>)}</ul>
      <p>{resultado.pessoasNovas} conta(s) criada(s), {resultado.pessoasExistentes} reaproveitada(s), {resultado.arquivos} arquivo(s) copiado(s). Para abrir os projetos, entre na instituição de destino.</p>
      {resultado.avisos.map(a => <p key={a} className="text-amber-700">{a}</p>)}
    </div>}
  </GlassCard>
}

export default function AdminTransferenciaClient(props: Props) {
  return <div className="space-y-5">
    <div>
      <h1 className="text-lg font-semibold">Exportar e importar projetos</h1>
      <p className="mt-1 text-sm text-gray-500">Leve um projeto completo de uma instituição para outra.</p>
    </div>
    <Exportar {...props} />
    <Importar tenants={props.tenants} />
  </div>
}

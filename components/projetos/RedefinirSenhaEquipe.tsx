'use client'

import { useState, useTransition } from 'react'
import { Copy, KeyRound, RefreshCw } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import GlassButton from '@/components/ui/GlassButton'
import PasswordInput from '@/components/ui/PasswordInput'
import FormActions from '@/components/ui/FormActions'
import { useToast } from '@/components/ui/Toast'
import { redefinirSenhaDaEquipeAction } from '@/app/actions/senhaEquipe'
import { gerarSenhaProvisoria } from '@/lib/senhaProvisoria'

/** Administrador ou gerente define a senha de alguém da equipe, sem precisar do e-mail ou da ajuda da pessoa. */
export default function RedefinirSenhaEquipe({ projectId, alvoUserId, nome, isOpen, onClose }: {
  projectId: string
  alvoUserId: string
  nome: string
  isOpen: boolean
  onClose: () => void
}) {
  const { toast } = useToast()
  const [senha, setSenha] = useState('')
  const [trocar, setTrocar] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  function fechar() {
    if (pendente) return
    setSenha(''); setErro(null); setTrocar(true)
    onClose()
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (pendente) return
    setErro(null)
    iniciar(async () => {
      const r = await redefinirSenhaDaEquipeAction({ projectId, alvoUserId, senha, trocarNoProximoAcesso: trocar })
      if ('error' in r) { setErro(r.error); return }
      toast(`Senha de ${nome} redefinida. Ela foi desconectada de todos os acessos.`, 'success')
      setSenha(''); setErro(null); setTrocar(true)
      onClose()
    })
  }

  async function copiar() {
    try { await navigator.clipboard.writeText(senha); toast('Senha copiada.', 'success') } catch { toast('Não foi possível copiar. Selecione e copie o texto.', 'error') }
  }

  return (
    <Modal isOpen={isOpen} onClose={fechar} title={`Redefinir senha de ${nome}`}>
      <form onSubmit={salvar} className="space-y-4">
        <p className="text-sm text-gray-600">
          Define uma nova senha sem precisar da pessoa. As sessões abertas e os acessos por token dela são encerrados na hora. Passe a senha por um canal seguro.
        </p>
        <div>
          <label htmlFor="nova-senha-equipe" className="mb-1 block text-sm font-medium">Nova senha</label>
          <PasswordInput id="nova-senha-equipe" value={senha} onChange={e => setSenha(e.target.value)} autoComplete="new-password" autoFocus required
            placeholder="Mínimo 8, com número e caractere especial" disabled={pendente} className="w-full rounded-xl border px-3 py-2 text-sm" />
          <div className="mt-2 flex gap-2">
            <GlassButton type="button" className="px-3 py-1.5 text-xs" disabled={pendente} onClick={() => setSenha(gerarSenhaProvisoria())}>
              <RefreshCw size={13} aria-hidden="true" className="mr-1 inline" />Gerar senha
            </GlassButton>
            <GlassButton type="button" className="px-3 py-1.5 text-xs" disabled={pendente || !senha} onClick={copiar}>
              <Copy size={13} aria-hidden="true" className="mr-1 inline" />Copiar
            </GlassButton>
          </div>
        </div>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={trocar} onChange={e => setTrocar(e.target.checked)} disabled={pendente} className="mt-0.5 h-4 w-4 rounded border-gray-300" />
          <span className="text-sm text-gray-700">Obrigar a pessoa a criar uma senha nova no próximo acesso</span>
        </label>
        {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
        <FormActions surface="none" className="flex gap-2">
          <GlassButton type="button" className="flex-1 px-4 py-2.5 text-sm" onClick={fechar} disabled={pendente}>Cancelar</GlassButton>
          <GlassButton type="submit" variant="primary" className="flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm" disabled={pendente || !senha} aria-busy={pendente}>
            <KeyRound size={14} aria-hidden="true" />{pendente ? 'Redefinindo…' : 'Redefinir senha'}
          </GlassButton>
        </FormActions>
      </form>
    </Modal>
  )
}

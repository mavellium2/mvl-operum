'use client'

import AnimatedTrashButton from '@/components/ui/AnimatedTrashButton'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteProjetoAction } from '@/app/actions/projetos'
import { useToast } from '@/components/ui/Toast'
import ConfirmDialog from '@/components/ui/ConfirmDialog'

export default function DeleteProjectButton({ id, name }: { id: string; name: string }) {
  const [isPending, startTransition] = useTransition()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deleteProjetoAction(id)
      if ('error' in result) {
        toast(result.error || 'Erro ao excluir projeto', 'error')
        return
      }
      toast('Projeto excluído com sucesso', 'success')
      router.refresh()
    })
  }

  return (
    <>
      <AnimatedTrashButton label={`Excluir projeto ${name}`} disabled={isPending} effect="button" onDelete={() => setConfirmOpen(true)} />

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Excluir projeto"
        message={`Tem certeza que deseja excluir o projeto "${name}"? Ele deixa de aparecer para todos e ninguém mais consegue acessá-lo.`}
      />
    </>
  )
}

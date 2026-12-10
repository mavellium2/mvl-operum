'use client'

import { catchError, type ErrorInfo } from 'next/error'
import OperumButton from '@/components/ui/GlassButton'

/**
 * Um erro ao desenhar um documento fica contido na área dele: o menu continua
 * utilizável, em vez de a página inteira virar "This page couldn't load".
 */
function ErroDocumento(_props: object, { error, retry }: ErrorInfo) {
  console.error('[documentação]', error)
  return (
    <div role="alert" className="m-6 max-w-xl rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
      <p className="font-semibold">Não foi possível abrir este documento.</p>
      <p className="mt-1">Seus dados não foram alterados. Tente de novo ou abra outro documento pelo menu.</p>
      <OperumButton type="button" className="mt-3" onClick={() => retry()}>Tentar novamente</OperumButton>
    </div>
  )
}

export default catchError(ErroDocumento)

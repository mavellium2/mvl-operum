'use client'

import { useRef, useState } from 'react'
import { CircleAlert, CircleCheck, CircleDashed, PlugZap } from 'lucide-react'
import GlassButton from '@/components/ui/GlassButton'
import GlassPopover from '@/components/ui/GlassPopover'
import type { ConexaoIaVisao } from '@/services/iaConfigService'
import { haQuanto } from './utilIa'

/** Dica de como corrigir, a partir do que o provedor respondeu. */
export function dicaDaFalha(erro: string | null): string {
  const e = (erro ?? '').toLowerCase()
  if (/chave de api recusada|invalid.*key|unauthorized|401|403/.test(e)) return 'A chave foi recusada pelo provedor. Confira se ela está correta e ativa no site do provedor e atualize em Editar.'
  if (/limite de uso|429|quota|rate/.test(e)) return 'O limite de uso ou o saldo do provedor acabou. Aguarde ou confira o plano e o saldo da conta.'
  if (/não está liberado|ia_hosts_permitidos/.test(e)) return 'O endereço não está liberado neste servidor. Peça ao operador da plataforma para incluí-lo em IA_HOSTS_PERMITIDOS.'
  if (/sem texto/.test(e)) return 'O provedor respondeu, mas sem texto. Teste de novo; se persistir, tente outro modelo da lista.'
  if (/modelo|model|not found|404/.test(e)) return 'O provedor não reconheceu o modelo. Confira o nome em Editar.'
  if (/não respondeu|timeout|rede|url/.test(e)) return 'O provedor não respondeu. Confira a URL, a rede e se o serviço está no ar.'
  return 'Corrija o que a mensagem indica, edite a conexão e teste de novo.'
}

/**
 * Último teste só com ícone (✓ verde funcionando, ⚠ vermelho falhou, ○ não testada). Clicar abre
 * o painel com o que aconteceu, a mensagem completa, o que fazer e "Testar de novo".
 */
export default function StatusTesteIa({ conexao, ocupado, onTestar }: { conexao: ConexaoIaVisao; ocupado: boolean; onTestar: () => void }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const t = conexao.ultimoTeste
  const estado = !t ? 'nao' : t.ok ? 'ok' : 'erro'
  const Icone = estado === 'ok' ? CircleCheck : estado === 'erro' ? CircleAlert : CircleDashed
  const rotulo = estado === 'ok' ? `Funcionando, testada ${haQuanto(t!.em)}` : estado === 'erro' ? `Falhou ${haQuanto(t!.em)}. Ver o que houve` : 'Ainda não testada'
  return (
    <>
      <GlassButton ref={gatilho} variant="custom" className="ia-status" data-estado={estado} aria-haspopup="dialog" aria-expanded={aberto}
        aria-label={`Último teste de ${conexao.nome}: ${rotulo}`} title={rotulo} onClick={() => setAberto(v => !v)}>
        <Icone size={18} aria-hidden="true" />
        <span className="ia-status__quando">{t ? haQuanto(t.em) : '—'}</span>
      </GlassButton>
      <GlassPopover open={aberto} onClose={() => setAberto(false)} anchor={gatilho} label="Resultado do teste de conexão">
        <div className="ia-status-painel" data-estado={estado}>
          <p className="ia-status-painel__titulo"><Icone size={18} aria-hidden="true" /> {estado === 'ok' ? 'Funcionando' : estado === 'erro' ? 'O teste falhou' : 'Ainda não testada'}</p>
          {t && <p className="ia-status-painel__quando">Testada {haQuanto(t.em)}</p>}
          {estado === 'erro' && (
            <>
              <p className="ia-status-painel__rotulo">O que o provedor respondeu</p>
              <p className="ia-status-painel__erro">{t!.erro ?? 'Erro sem detalhes.'}</p>
              <p className="ia-status-painel__dica">{dicaDaFalha(t!.erro)}</p>
              <p className="ia-status-painel__dica">Enquanto a conexão estiver com falha, ela fica fora de uso e o Mapa mental passa para a próxima. Quando o teste passar, ela volta à posição dela.</p>
            </>
          )}
          {estado === 'ok' && <p className="ia-status-painel__dica">O provedor respondeu ao teste.</p>}
          {estado === 'nao' && <p className="ia-status-painel__dica">Teste para confirmar que a chave e o modelo funcionam.</p>}
          <GlassButton variant="primary" className="glass-button--small mt-3" disabled={ocupado} onClick={() => { setAberto(false); onTestar() }}>
            <PlugZap size={14} aria-hidden="true" /> {ocupado ? 'Testando…' : 'Testar de novo'}
          </GlassButton>
        </div>
      </GlassPopover>
    </>
  )
}

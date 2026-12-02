'use client'

import './historico-versoes.css'
import Drawer from '@/components/ui/Drawer'

const GRUPOS: { titulo: string; atalhos: [string, string][] }[] = [
  { titulo: 'Navegar', atalhos: [['Setas', 'Escolher o tópico'], ['Ctrl + F', 'Buscar no mapa'], ['+ e −', 'Zoom'], ['0', 'Ajustar à tela'], ['Ctrl + roda do mouse', 'Zoom no cursor'], ['Esc', 'Tirar a seleção']] },
  { titulo: 'Editar', atalhos: [['Tab', 'Criar subtópico'], ['Enter', 'Criar tópico ao lado'], ['F2 ou espaço', 'Editar o texto'], ['N', 'Nota, responsável e comentários'], ['Delete', 'Excluir'], ['Alt + ↑ ↓', 'Mudar a ordem'], ['Ctrl + B, I, U', 'Negrito, itálico, sublinhado'], ['Ctrl + Z', 'Desfazer'], ['Ctrl + Shift + Z', 'Refazer']] },
  { titulo: 'Triagem', atalhos: [['M', 'Entra no projeto'], ['D', 'Descartar (pede o motivo)']] },
  { titulo: 'Apresentação', atalhos: [['→ ou espaço', 'Próxima tela'], ['←', 'Tela anterior'], ['Esc', 'Encerrar']] },
]

export default function AtalhosMapa({ onFechar }: { onFechar: () => void }) {
  return (
    <Drawer isOpen onClose={onFechar} title="Atalhos do teclado" width="w-[440px]">
      <div className="hv-corpo hv-corpo--rolavel">
        {GRUPOS.map(g => (
          <section key={g.titulo} aria-label={g.titulo}>
            <h3 className="mm-lista__tema">{g.titulo}</h3>
            <dl className="mm-atalhos">
              {g.atalhos.map(([tecla, acao]) => <div key={tecla}><dt><kbd>{tecla}</kbd></dt><dd>{acao}</dd></div>)}
            </dl>
          </section>
        ))}
      </div>
    </Drawer>
  )
}

import type { FabricaProvedorIa } from '../tipos'

/** Provedor sem rede para desenvolvimento e testes: devolve um mapa de exemplo aos poucos. */
export const criarFake: FabricaProvedorIa = config => ({
  id: config.provedor,
  modelo: config.modelo || 'exemplo',
  async *gerarTexto(pedido) {
    const texto = pedido.sistema.includes('SUGESTÕES:') ? 'Resposta de exemplo: o mapa ainda não detalha a divulgação.\n\nSUGESTÕES:\n- Riscos :: Falta de orçamento\n- :: Divulgação\n' : `# Mapa de exemplo
## Entregas [F1]
### Planejamento
- Termo de Abertura aprovado
- Cronograma inicial
### Execução
- Protótipo
- Testes com usuários
## Riscos
- Atraso de fornecedores [F1]
## Partes interessadas
- Cliente
- Equipe do projeto
`
    for (const linha of texto.split(/(?<=\n)/)) {
      if (pedido.signal?.aborted) return
      await new Promise(r => setTimeout(r, 40))
      yield linha
    }
  },
})

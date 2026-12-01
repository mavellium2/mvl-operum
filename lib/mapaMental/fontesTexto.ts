/**
 * Conversão de conteúdo dos documentos do projeto em texto legível para a IA
 * (SDD mapa-mental-ia, seção 4). Funções puras.
 */

export const LIMITE_CONTEXTO = 150_000

const ROTULOS: Record<string, string> = {
  descricao: 'Descrição', justificativa: 'Justificativa', objetivos: 'Objetivos', metodologia: 'Metodologia',
  descricaoProduto: 'Descrição do produto', premissas: 'Premissas', restricoes: 'Restrições',
  limitesAutoridade: 'Limites de autoridade', principaisEnvolvidos: 'Principais envolvidos', macroFases: 'Macrofases',
  fase: 'Fase', dataLimite: 'Data limite', custo: 'Custo', escopo: 'Escopo', escopoNaoIncluido: 'Fora do escopo',
  estrategia: 'Estratégia de condução', stakeholders: 'Partes interessadas', comunicacao: 'Comunicação',
  riscos: 'Riscos', fases: 'Fases', cronograma: 'Cronograma', orcamento: 'Orçamento', solicitante: 'Solicitante',
  gerente: 'Gerente', projeto: 'Projeto', denominacao: 'Denominação', impacto: 'Impacto', probabilidade: 'Probabilidade',
  estrategias: 'Estratégias', responsavel: 'Responsável', entregas: 'Entregas', requisitos: 'Requisitos',
  categoria: 'Categoria', criteriosAceitacao: 'Critérios de aceitação', exclusoes: 'Exclusões',
}

/** Chaves que nunca vão para a IA: metadados, identificadores, URLs e assinaturas. */
const IGNORAR = /^(id|cabecalho|documentContext|origemEscopo|textoGerencia)$|UserId$|Url$|url$|^logo|signature|assinatura/i

export function rotular(chave: string): string {
  if (ROTULOS[chave]) return ROTULOS[chave]
  const texto = chave.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const ENTIDADES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

/** Repete a substituição até nada mais mudar: uma passada só deixa `<scr<script>ipt>` virar `<script>`. */
function substituirAteEstabilizar(texto: string, padrao: RegExp, por: string): string {
  let atual = texto
  for (let i = 0; i < 20; i++) {
    const proximo = atual.replace(padrao, por)
    if (proximo === atual) return atual
    atual = proximo
  }
  return atual
}

/** HTML dos editores ricos → texto com quebras de linha e marcadores. */
export function htmlParaTexto(html: string): string {
  const semTags = substituirAteEstabilizar(html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n- ')
    .replace(/<\/\s*li\s*>/gi, '')
    .replace(/<\/\s*(p|div|h[1-6]|tr|ul|ol)\s*>/gi, '\n'), /<\/?[a-zA-Z!][^>]*>/g, '')
  return semTags
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, m => ENTIDADES[m] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** JSON de um documento → linhas "Rótulo: valor", com listas e objetos aninhados. */
export function jsonParaTexto(valor: unknown, recuo = '', profundidade = 0): string {
  if (profundidade > 6 || valor === null || valor === undefined) return ''
  if (typeof valor === 'string') return htmlParaTexto(valor)
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor)
  if (Array.isArray(valor)) {
    return valor.map(item => {
      const texto = jsonParaTexto(item, recuo + '  ', profundidade + 1)
      return texto ? `${recuo}- ${texto.replace(/\n/g, `\n${recuo}  `)}` : ''
    }).filter(Boolean).join('\n')
  }
  if (typeof valor === 'object') {
    const linhas: string[] = []
    for (const [chave, v] of Object.entries(valor as Record<string, unknown>)) {
      if (IGNORAR.test(chave)) continue
      const texto = jsonParaTexto(v, recuo + '  ', profundidade + 1)
      if (!texto) continue
      linhas.push(texto.includes('\n') || Array.isArray(v) ? `${rotular(chave)}:\n${texto}` : `${rotular(chave)}: ${texto}`)
    }
    return linhas.join('\n')
  }
  return ''
}

export interface FonteComTexto { ref: string; titulo: string; texto: string }

/** Junta as fontes numeradas, delimitadas como dado, respeitando o limite total. */
export function montarTextoDasFontes(fontes: FonteComTexto[], limite = LIMITE_CONTEXTO): { texto: string; truncado: boolean } {
  let truncado = false
  let total = 0
  const blocos: string[] = []
  for (const f of fontes) {
    const cabecalho = `<fonte ref="${f.ref}" titulo="${f.titulo.replace(/"/g, "'")}">\n`
    const rodape = '\n</fonte>'
    const disponivel = limite - total - cabecalho.length - rodape.length
    if (disponivel <= 200) { truncado = true; break }
    // Sem as marcas <fonte>: o texto de uma fonte não pode fechar nem abrir outra (injeção no prompt).
    let corpo = substituirAteEstabilizar(f.texto, /<\/?\s*fonte[^>]*>/gi, '')
    if (corpo.length > disponivel) { corpo = corpo.slice(0, disponivel) + '\n[…texto cortado pelo limite]'; truncado = true }
    blocos.push(cabecalho + corpo + rodape)
    total += cabecalho.length + corpo.length + rodape.length
  }
  return { texto: blocos.join('\n\n'), truncado }
}

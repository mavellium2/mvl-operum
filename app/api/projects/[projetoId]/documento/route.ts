import { NextResponse } from 'next/server'
import { gerenteDoProjeto } from '@/services/gerenteProjeto'
import { verifySession } from '@/lib/dal'
import prisma from '@/lib/prisma'
import { FUNCOES_ORDENADAS, nomesDasFuncoes } from '@/services/funcoesDaPessoa'
import { CONTA_INATIVADA } from '@/lib/contaInativada'
import { canProjectPermission as can } from '@/services/projectAccess'
import { documentoVigente } from '@/services/documentRevisionService'
import type { ProjetoHeader, Stakeholder } from '@/components/projetos/StakeholderDocument'
import { departamentosDoProjeto } from '@/services/departamentosDoProjeto'
import { linhaDoCabecalho } from '@/lib/linhaInstitucional'
import { acrescentarPartesDoCadastro, identificarPartesDoCadastro, semAlternativos } from '@/lib/partesInteressadas'

function buildAddress(e: {
  logradouro?: string | null
  numero?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
}): string {
  return [
    [e.logradouro, e.numero].filter(Boolean).join(', '),
    e.bairro,
    [e.cidade, e.estado].filter(Boolean).join('/'),
  ]
    .filter(Boolean)
    .join('. ')
}

function formatDate(d: Date): string {
  // startDate é gravado como meia-noite UTC do dia escolhido — usa componentes
  // UTC para evitar "dia anterior" dependendo do TZ do servidor.
  const day = String(d.getUTCDate()).padStart(2, '0')
  const month = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${d.getUTCFullYear()}`
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ projetoId: string }> },
) {
  const { projetoId } = await params

  const { tenantId, role, userId } = await verifySession()
  try {
    const canAccess = await can({ tenantId, role, userId }, projetoId, 'documentos:ver')
    if (!canAccess) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
    }

    const [project, userProjects, projectStakeholders, gerente] = await Promise.all([
      prisma.project.findFirst({
        where: { id: projetoId, tenantId, deletedAt: null },
      }),
      prisma.userProject.findMany({
        // Membros inativados com motivo entram em vermelho; desvinculados não.
        where: { projectId: projetoId, OR: [{ active: true }, { inactiveReason: { not: null } }] },
        include: {
          user: {
            select: {
              name: true,
              email: true,
              phone: true,
              logradouro: true,
              numero: true,
              bairro: true,
              cidade: true,
              estado: true,
              notes: true,
              deletedAt: true,
              isActive: true,
              contato: { select: { id: true } },
            },
          },
          department: { select: { name: true } },
          funcoes: FUNCOES_ORDENADAS,
        },
        orderBy: { order: 'asc' },
      }),
      prisma.projectStakeholder.findMany({
        where: { projectId: projetoId },
        include: { stakeholder: true },
        orderBy: { order: 'asc' },
      }),
      gerenteDoProjeto(projetoId),
    ])

    if (!project) {
      return NextResponse.json({ error: 'Projeto não encontrado' }, { status: 404 })
    }

    const gerenteProjeto = gerente.nome
    const signatureUrl = gerente.signatureUrl

    // Mesma linha do cabeçalho dos outros documentos (Termo, EAP, Ata); sem dados, o aviso para preencher.
    const departamentos = await departamentosDoProjeto(projetoId, tenantId, project.departamentos)
    const categoria = linhaDoCabecalho({ ...project, departamentos })

    const header: ProjetoHeader = {
      categoria,
      nomeProjeto: project.name,
      gerenteProjeto,
      elaboradoPor: '',
      aprovadoPor: '',
      versao: '1.0',
      dataCriacao: project.startDate ? formatDate(project.startDate) : '',
      dataAprovacao: project.startDate ? formatDate(project.startDate) : '',
      logoUrl: project.logoUrl,
      signatureUrl,
    }

    const membros: Stakeholder[] = userProjects
      // Conta desativada no sistema continua no documento, marcada como inativa.
      .filter(up => up.user.deletedAt === null)
      .map((up, i) => ({
        ref: String(i + 1).padStart(2, '0'),
        cadastroId: `interno:${up.userId}`,
        // Mesma pessoa como externa (antes de uma troca): não pode entrar duplicada.
        ...(up.user.contato ? { cadastroAlternativos: [`externo:${up.user.contato.id}`] } : {}),
        nome: up.user.name,
        // A coluna é a equipe do projeto: o departamento do membro (ex.: o curso) não entra.
        empresaEquipe: project.name,
        // Exibição no documento: as funções do cadastro, uma após a outra.
        cargoCompetencia: nomesDasFuncoes(up.funcoes).join(', '),
        email: up.user.email ?? '',
        telefoneFax: up.user.phone ?? '',
        endereco: buildAddress(up.user),
        observacoes: up.user.notes ?? '',
        ...(up.active === false || !up.user.isActive ? { inativo: true, motivoInativo: (up.active ? CONTA_INATIVADA : up.inactiveReason) ?? '' } : {}),
      }))

    const externos: Stakeholder[] = projectStakeholders.map((ps, i) => ({
      ref: String(membros.length + i + 1).padStart(2, '0'),
      cadastroId: `externo:${ps.stakeholder.id}`,
      ...(ps.stakeholder.userId ? { cadastroAlternativos: [`interno:${ps.stakeholder.userId}`] } : {}),
      nome: ps.stakeholder.name,
      empresaEquipe: ps.stakeholder.company?.trim() || project.name,
      cargoCompetencia: ps.stakeholder.competence ?? '',
      email: ps.stakeholder.email ?? '',
      telefoneFax: ps.stakeholder.phone ?? '',
      endereco: buildAddress(ps.stakeholder),
      observacoes: ps.stakeholder.notes ?? '',
      ...(ps.stakeholder.isActive === false
        ? { inativo: true, motivoInativo: ps.stakeholder.inactiveReason ?? '' }
        : {}),
    }))

    // Após adicionar ao projeto, a tabela precisa do cadastro atual, não da versão aprovada antiga.
    if (new URL(request.url).searchParams.get('origem') === 'cadastro') {
      return NextResponse.json({ header, stakeholders: semAlternativos([...membros, ...externos]) })
    }

    // Snapshots antigos não têm a marca de inativo: cruza pelo nome com os inativos atuais.
    const inativosPorNome = new Map([
      ...projectStakeholders
        .filter(ps => ps.stakeholder.isActive === false)
        .map(ps => [ps.stakeholder.name.trim().toLowerCase(), ps.stakeholder.inactiveReason ?? ''] as const),
      ...userProjects
        .filter(up => up.active === false)
        .map(up => [up.user.name.trim().toLowerCase(), up.inactiveReason ?? ''] as const),
    ])

    const vigente = await documentoVigente({ tenantId, role, userId }, projetoId, 'STAKEHOLDER')
    const payload = vigente?.payload as { header?: Partial<ProjetoHeader>; stakeholders?: Stakeholder[]; cadastrosExcluidos?: string[] } | null | undefined
    if (payload && Array.isArray(payload.stakeholders)) {
      payload.stakeholders = payload.stakeholders.map(row =>
        row.inativo === undefined && inativosPorNome.has(row.nome.trim().toLowerCase())
          ? { ...row, inativo: true, motivoInativo: inativosPorNome.get(row.nome.trim().toLowerCase()) }
          : row,
      )
    }
    // A categoria é automática e vem do cadastro atual (inclusive o ano AMS).
    // Atualiza só a leitura de trabalho; os snapshots históricos não são regravados.
    const cadastro = [...membros, ...externos]
    const linhasSalvas = payload?.stakeholders ?? []
    // Versões salvas antes da mudança trazem o departamento (ex.: "ADS") na coluna Empresa/Equipe:
    // na leitura de trabalho ele vira o nome do projeto. Os snapshots históricos não são regravados.
    const departamentoDoMembro = new Map<string, string | undefined>(userProjects.map(up => [`interno:${up.userId}`, up.department?.name]))
    for (const linha of linhasSalvas) {
      const antigo = linha.cadastroId ? departamentoDoMembro.get(linha.cadastroId) : undefined
      if (antigo && linha.empresaEquipe === antigo) linha.empresaEquipe = project.name
    }
    const atuais = acrescentarPartesDoCadastro(identificarPartesDoCadastro(linhasSalvas, cadastro), cadastro, payload?.cadastrosExcluidos)
    return NextResponse.json(payload
      ? { ...payload, header: { ...payload.header, nomeProjeto: header.nomeProjeto, gerenteProjeto: header.gerenteProjeto, logoUrl: header.logoUrl, categoria: header.categoria, signatureUrl: header.signatureUrl }, stakeholders: atuais, cadastroAtualizado: atuais.length > linhasSalvas.length }
      : { header, stakeholders: semAlternativos(cadastro) })
  } catch (err) {
    console.error('[documento/route]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

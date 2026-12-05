'use server'

import { RegistroVersaoSchema } from '@/lib/projetoVersaoSchema'
import { validarProjeto } from '@/lib/validacaoProjeto'
import { erroCustosMacroFases, erroMoeda, parseMoeda } from '@/lib/dinheiro'
import { normalizarContato } from '@/lib/contato'
import { submeterDocumento } from '@/services/documentRevisionService'
import { planilhaDoProjeto } from '@/services/planilhaService'
import { verifySession } from '@/lib/dal'
import { revalidatePath } from 'next/cache'
import { projectsApi } from '@/lib/api-client'
import prisma from '@/lib/prisma'
import { ehFuncaoDeGerente, separarFuncoes } from '@/lib/funcoes'
import { definirFuncoesDoMembro, FUNCOES_ORDENADAS, nomesDasFuncoes } from '@/services/funcoesDaPessoa'
import { funcaoKey } from '@/lib/utils/normalize'
import { setProjectManagerRole, removeProjectRole, isProjectManager } from '@/services/projectRoleService'
import { notificarPendenciasDoMembroInativo } from '@/services/membroInativo'
import { getTree } from '@/services/wbsService'
import { validateAvatarUrl } from '@/lib/validation/avatarUrl'
import { requireProjectPermission } from '@/services/projectAccess'
import { reconcileMacroFases } from '@/services/macroFaseSyncService'
import { type RegistroVersao } from '@/services/projetoVersoes'
import { parseHoras } from '@/lib/validation/horas'
import { dependenciasDoProjeto, mensagemDeBloqueio, type DependenciaProjeto } from '@/services/projetoDependencias'
import { salvarProjetoEditor } from '@/services/projetoEditorService'
import { syncProjetoDepartamentos } from '@/services/projetoDepartamentos'
import { auditarAdmin, dadosDoUsuario, diferencas } from '@/services/auditoriaAdminService'


export async function createProjetoAction(
  _prevState: unknown,
  input: {
    name: string
    description?: string
    initialMemberId?: string
    startDate?: string
    endDate?: string
    location?: string
    logoUrl?: string
    slogan?: string
    justificativa?: string
    objetivos?: string
    metodologia?: string
    descricaoProduto?: string
    premissas?: string
    restricoes?: string
    limitesAutoridade?: string
    anoAms?: string | null
    semestre?: string
    termo?: string
    turno?: string
    ano?: string
    departamentos?: string[]
    macroFases?: Array<{ fase: string; dataLimite: string; custo: string }>
  },
) {
  try {
    const session = await verifySession()
    const { tenantId } = session
    if (session.role !== 'admin') throw new Error('Só o administrador cria projetos')
    const problema = validarProjeto(input)[0]
    if (problema) return { error: problema.mensagem }
    const { initialMemberId, ano: anoStr, macroFases, startDate, endDate, ...rest } = input
    const erroCusto = erroCustosMacroFases(macroFases)
    if (erroCusto) throw new Error(erroCusto)
    const ano = anoStr ? Number(anoStr) : undefined
    const anoAms = rest.semestre === 'ano' ? rest.anoAms || null : null
    const toISO = (d?: string) => d ? new Date(d).toISOString() : undefined

    const projeto = await projectsApi.create({
      ...rest,
      tenantId,
      anoAms,
      macroFases,
      ano,
      startDate: toISO(startDate),
      endDate: toISO(endDate),
    }) as Record<string, unknown>

    if (initialMemberId) {
      await projectsApi.addMember(projeto.id as string, { userId: initialMemberId })
      // Vincula de verdade o papel de Gerente de Projeto (UserProjectRole) —
      // antes só criava o membro e a função desaparecia nos stakeholders.
      await setProjectManagerRole(initialMemberId, projeto.id as string, tenantId)
      // O novo membro pode estar parado em /no-project — libera o gate dele.
      revalidatePath('/no-project')
      revalidatePath('/')
    }

    const macroFasesSync = macroFases !== undefined ? await reconcileMacroFases(projeto.id as string, tenantId, session.userId) : undefined

    if (rest.departamentos && rest.departamentos.length > 0) {
      await syncProjetoDepartamentos(projeto.id as string, tenantId, rest.departamentos)
    }

    revalidatePath('/projetos')
    revalidatePath(`/projetos/${projeto.id}/wbs`)
    revalidatePath(`/projetos/${projeto.id}/planilha-custos`)
    return { projeto, macroFasesSync }
  } catch (err) {
    return { error: err instanceof Error ? (err.message || 'Erro ao criar projeto') : 'Erro ao criar projeto' }
  }
}

export async function getProjetosAction(): Promise<{ id: string; name: string }[]> {
  try {
    const result = await projectsApi.list()
    return result.items
  } catch {
    return []
  }
}

export async function getProjetoAction(id: string) {
  try {
    const session = await verifySession()
    const { tenantId } = session
    await requireProjectPermission(session, id, 'projeto:ver')
    const projeto = await projectsApi.get(id)
    if (!projeto) return { error: 'Projeto não encontrado' }
    const associados = await prisma.projetoDepartamento.findMany({
      where: { projetoId: id },
      select: { department: { select: { id: true, name: true } } },
    })
    const gerente = await prisma.userProjectRole.findFirst({
      where: {
        projectId: id,
        deletedAt: null,
        role: { is: { nameKey: 'gerente', scope: 'PROJETO' } },
      },
      select: { userId: true },
    })
    // Nome e foto do gerente: o seletor do Editar projeto mostra mesmo para quem não lista usuários.
    const gerenteUsuario = gerente
      ? await prisma.user.findFirst({ where: { id: gerente.userId, tenantId }, select: { id: true, name: true, avatarUrl: true } })
      : null

    const macroFasesSyncPending = (projeto.macroFasesRevision ?? 0) > (projeto.macroFasesSyncedRevision ?? 0)

    // Fonte única de macrofases = árvore WBS top-level (EAP/Planilha).
    // Fallback: ProjectMacroFase (projetos legados sem árvore).
    let macroFasesFromTree: Array<{ nodeId: string; fase: string; dataLimite: string; custo: string }> | null = null
    const tree = await getTree(id, tenantId)
    const planilha = await planilhaDoProjeto(id, tenantId)
    const fasesCalculadas = new Map(planilha?.macrofases.map(f => [f.nodeId, f]) ?? [])
    if (tree.rootId && tree.nodes[tree.rootId]) {
      const topLevelIds = tree.nodes[tree.rootId].childrenIds
      if (topLevelIds.length > 0) {
        macroFasesFromTree = topLevelIds.map(faseId => {
          const fase = tree.nodes[faseId]
          const props = (fase?.properties as Record<string, unknown>) ?? {}
          return {
            nodeId: faseId,
            fase: fase?.title ?? '',
            dataLimite: fasesCalculadas.get(faseId)?.dataFim ?? (typeof props.dataLimite === 'string' ? props.dataLimite : ''),
            custo: (fasesCalculadas.get(faseId)?.atividades.some(a => a.totalOrcado !== null) ? fasesCalculadas.get(faseId)!.totalOrcado : typeof props.custo === 'number' ? props.custo : null)?.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? (typeof props.custo === 'string' ? props.custo : ''),
          }
        }).filter(f => f.fase)
      }
    }

    return {
      projeto: {
        ...projeto,
        endDate: planilha?.dataFimProjeto ?? projeto.endDate,
        macroFases: macroFasesSyncPending ? projeto.macroFases ?? [] : macroFasesFromTree ?? projeto.macroFases ?? [],
        macroFasesSyncPending,
      },
      departamentosAssociados: associados.map(a => a.department),
      gerenteId: gerente?.userId ?? '',
      gerente: gerenteUsuario,
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao buscar projeto' }
  }
}

/**
 * Renomeia na EAP as macro fases editadas no formulário (pelo id do item), antes da
 * sincronização por nome. Ignora ids que não são fases do projeto e nomes já usados.
 */
async function renomearFasesDaEap(projetoId: string, tenantId: string, fases: { nodeId: string; titulo: string }[]) {
  await prisma.$transaction(async tx => {
    const raiz = await tx.wbsNode.findFirst({ where: { projectId: projetoId, tenantId, parentId: null }, select: { id: true } })
    if (!raiz) return
    const nivel1 = await tx.wbsNode.findMany({ where: { projectId: projetoId, tenantId, parentId: raiz.id }, select: { id: true, title: true } })
    const porId = new Map(nivel1.map(n => [n.id, n]))
    const norm = (t: string) => t.trim().toLowerCase()
    let mudou = false
    for (const f of fases) {
      const no = porId.get(f.nodeId)
      if (!no || no.title === f.titulo) continue
      if (nivel1.some(n => n.id !== no.id && norm(n.title) === norm(f.titulo))) continue
      await tx.wbsNode.update({ where: { id: no.id }, data: { title: f.titulo } })
      no.title = f.titulo
      mudou = true
    }
    // A versão da EAP fica na raiz: avança para quem está com a aba aberta recarregar.
    if (mudou) await tx.wbsNode.update({ where: { id: raiz.id }, data: { version: { increment: 1 } } })
  }, { isolationLevel: 'Serializable', timeout: 15000 })
}

export async function updateProjetoAction(
  _prevState: unknown,
  id: string,
  data: Record<string, unknown> & { ano?: string | number; macroFases?: Array<{ fase: string; dataLimite: string; custo: string; nodeId?: string }> },
  /** Versão do histórico do Editar projeto (conteúdo do formulário e o que mudou). */
  versao?: RegistroVersao,
) {
  try {
    data = { ...data }
    // Fase já existente na EAP: o id permite renomear o item em vez de criar outro com o nome novo.
    const renomear = (data.macroFases ?? []).filter(f => typeof f.nodeId === 'string' && f.nodeId && f.fase.trim()).map(f => ({ nodeId: f.nodeId as string, titulo: f.fase.trim() }))
    if (!versao && data.macroFases) data.macroFases = data.macroFases.map(({ fase, dataLimite, custo }) => ({ fase, dataLimite, custo }))
    const session = await verifySession()
    const { tenantId } = session
    await requireProjectPermission(session, id, 'projeto:editar')
    if (versao && !RegistroVersaoSchema.safeParse(versao).success) return { error: 'Os dados do histórico excedem os limites permitidos ou estão incompletos. Nenhuma alteração foi gravada. Confira os campos antes de tentar novamente.' }
    const problema = validarProjeto(data)[0]
    if (problema) return { error: problema.mensagem }
    const complementares = Object.fromEntries(['justificativa', 'objetivos', 'metodologia', 'descricaoProduto', 'premissas', 'restricoes', 'limitesAutoridade'].filter(key => key in data).map(key => [key, data[key]]))
    if (Object.keys(complementares).length) {
      await requireProjectPermission(session, id, 'documentos:editar')
      await requireProjectPermission(session, id, 'documentos:aprovar')
      for (const key of Object.keys(complementares)) delete data[key]
    }
    if (data.initialMemberId !== undefined && session.role !== 'admin') {
      const current = await prisma.userProjectRole.findFirst({ where: { projectId: id, deletedAt: null, role: { is: { nameKey: 'gerente', scope: 'PROJETO' } } }, select: { userId: true } })
      if ((data.initialMemberId || '') !== (current?.userId || '')) throw new Error('Só o administrador atribui o papel de gerente')
      delete data.initialMemberId
    }
    if (data.macroFases !== undefined) {
      const erroCusto = erroCustosMacroFases(data.macroFases)
      if (erroCusto) throw new Error(erroCusto)
      await requireProjectPermission(session, id, 'planilha:orcado')
      await requireProjectPermission(session, id, 'planilha:realizado-todos')
    }
    if (Array.isArray(data.departamentos)) await requireProjectPermission(session, id, 'cadastros:gerenciar')
    if (session.role !== 'admin' && Array.isArray(data.departamentos)) {
      for (const name of data.departamentos) {
        if (typeof name !== 'string' || !(await prisma.department.findFirst({ where: { tenantId, name: { equals: name.trim(), mode: 'insensitive' }, deletedAt: null }, select: { id: true } }))) throw new Error('Só o administrador cria departamentos')
      }
    }
    if (versao) {
      const resultado = await salvarProjetoEditor(session, id, data, complementares, versao)
      revalidatePath('/projetos')
      revalidatePath(`/projetos/${id}`, 'layout')
      return resultado
    }
    const { ano: anoRaw, macroFases, startDate, endDate, initialMemberId, ...rest } = data
    const ano = anoRaw !== undefined && anoRaw !== '' ? Number(anoRaw) : undefined
    const toISO = (d: unknown) => (typeof d === 'string' && d) ? new Date(d).toISOString() : undefined
    const projeto = await projectsApi.update(id, {
      ...rest,
      ...(macroFases !== undefined && { macroFases }),
      ...(ano !== undefined && { ano }),
      ...(startDate !== undefined && { startDate: toISO(startDate) }),
      ...(endDate !== undefined && { endDate: toISO(endDate) }),
    })

    if (macroFases !== undefined && renomear.length) await renomearFasesDaEap(id, tenantId, renomear)
    const macroFasesSync = macroFases !== undefined ? await reconcileMacroFases(id, tenantId, session.userId) : undefined

    const departamentos = rest.departamentos as string[] | undefined
    if (departamentos) {
      // Mantém o catálogo e as associações reais em sincronia com o form.
      await syncProjetoDepartamentos(id, tenantId, departamentos)
    }

    // Gerente do Projeto: troca o responsável (ou remove quando "Ainda não definido")
    if (initialMemberId !== undefined) {
      if (initialMemberId) {
        const gerenteUserId = initialMemberId as string
        await projectsApi.addMember(id, { userId: gerenteUserId })
        await setProjectManagerRole(gerenteUserId, id, tenantId)
        revalidatePath('/no-project')
      } else {
        const gerente = await prisma.userProjectRole.findFirst({
          where: {
            projectId: id,
            deletedAt: null,
            role: { is: { nameKey: 'gerente', scope: 'PROJETO' } },
          },
        })
        if (gerente) await removeProjectRole(gerente.userId, id)
      }
    }

    if (Object.keys(complementares).length) {
      const previous = await prisma.documentVersion.findFirst({ where: { projectId: id, documentType: 'CHARTER', status: 'APPROVED' }, orderBy: [{ approvedAt: 'desc' }, { sequence: 'desc' }] })
      await submeterDocumento(session, id, 'CHARTER', { ...((previous?.payload as object) ?? {}), ...complementares }, { commitTitle: 'Dados complementares atualizados na edição do projeto', versao: previous?.versao ?? '1.0', elaboradoPor: '', aprovadoPor: '', dataAprovacao: '' })
    }
    revalidatePath('/projetos')
    revalidatePath(`/projetos/${id}`, 'layout')
    revalidatePath(`/projetos/${id}/wbs`)
    revalidatePath(`/projetos/${id}/planilha-custos`)
    return { projeto, macroFasesSync }
  } catch (err) {
    return { error: err instanceof Error ? (err.message || 'Erro ao atualizar projeto') : 'Erro ao atualizar projeto' }
  }
}

/** Verifica, antes de confirmar, se o projeto pode ser excluído. */
export async function verificarExclusaoProjetoAction(id: string): Promise<{ podeExcluir: boolean; motivo?: string; dependencias?: DependenciaProjeto[] } | { error: string }> {
  try {
    const { tenantId, userId } = await verifySession()
    const dependencias = await dependenciasDoProjeto(id, tenantId, userId)
    return dependencias.length
      ? { podeExcluir: false, motivo: mensagemDeBloqueio(dependencias), dependencias }
      : { podeExcluir: true }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao verificar o projeto' }
  }
}

export async function deleteProjetoAction(id: string) {
  try {
    const { tenantId, userId } = await verifySession()

    // Só exclui quando nada ficaria órfão (sprints, cards, tempo, atas, documentos, membros).
    const dependencias = await dependenciasDoProjeto(id, tenantId, userId)
    if (dependencias.length) return { error: mensagemDeBloqueio(dependencias), dependencias }

    // projectsApi.delete chama o project-service, que escopa por x-tenant-id
    // (project.service.ts remove -> findOne) e lança NotFoundException se o
    // projeto não pertencer ao tenant do usuário — não precisa revalidar aqui.
    await projectsApi.delete(id)

    // O delete do projeto é soft (deletedAt); rascunhos não têm cascade e reapareceriam
    // no formulário de "novo projeto"/edição se não forem limpos aqui. O filtro por
    // tenantId torna essa limpeza inofensiva mesmo que `id` não pertença a este tenant.
    await prisma.projectDraft.deleteMany({ where: { projectId: id, tenantId } })
    revalidatePath('/projetos')
    return { success: true }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao deletar projeto' }
  }
}

export async function addMemberAction(projetoId: string, userId: string) {
  try {
    await verifySession()
    await projectsApi.addMember(projetoId, { userId })
    revalidatePath(`/projetos/${projetoId}/membros`)
    revalidatePath(`/projetos/${projetoId}`)
    // O membro adicionado pode estar parado em /no-project — libera o gate dele.
    revalidatePath('/no-project')
    revalidatePath('/')
    return { success: true }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao adicionar membro' }
  }
}

export async function removeMemberAction(projetoId: string, userId: string) {
  try {
    await verifySession()
    await projectsApi.removeMember(projetoId, userId)
    revalidatePath(`/projetos/${projetoId}/membros`)
    revalidatePath(`/projetos/${projetoId}`)
    return { success: true }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao remover membro' }
  }
}

/**
 * Inativa (com motivo) ou reativa um membro da equipe no projeto. Inativo perde o
 * acesso, mas continua em Stakeholders e em Partes Interessadas, em vermelho com o
 * motivo, e nos cards em que já era responsável. Os gerentes recebem a pendência
 * dos cards que ficaram sem responsável ativo. Exige projeto:equipe (aqui e no gateway).
 */
export async function setMembroAtivoAction(projetoId: string, userId: string, ativo: boolean, motivo?: string) {
  try {
    const session = await verifySession()
    await requireProjectPermission(session, projetoId, 'projeto:equipe')
    const reason = (motivo ?? '').trim()
    if (!ativo) {
      if (reason.length < 3) return { error: 'Informe o motivo da inativação.' }
      if (reason.length > 500) return { error: 'O motivo pode ter no máximo 500 caracteres.' }
      if (userId === session.userId) return { error: 'Você não pode inativar a si mesmo.' }
      if (await isProjectManager(userId, projetoId)) {
        return { error: 'Este membro é gerente do projeto. Tire o papel de gerente antes de inativá-lo.' }
      }
    }
    await projectsApi.setMemberSituacao(projetoId, userId, ativo, ativo ? undefined : reason)
    let pendentes = 0
    if (!ativo) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } })
      try {
        pendentes = (await notificarPendenciasDoMembroInativo(projetoId, user ?? { id: userId, name: 'Membro' }, reason)).pendentes
      } catch { /* best-effort: a inativação já foi gravada */ }
    }
    revalidatePath(`/projetos/${projetoId}/stakeholders`)
    revalidatePath(`/projetos/${projetoId}`, 'layout')
    return { success: true as const, pendentes }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao alterar a situação do membro.' }
  }
}

export async function getMembrosAction(projetoId: string) {
  try {
    await verifySession()
    return await projectsApi.getMembers(projetoId)
  } catch {
    return []
  }
}

export async function updateUsuarioProjetoAction(
  userId: string,
  projetoId: string,
  data: {
    projectRole?: string
    cargos?: string[]
    departamentos?: string[]
    hourlyRate?: number | null
    active?: boolean
  },
) {
  try {
    const { tenantId } = await verifySession()
    if (data.hourlyRate != null) {
      const erroValor = erroMoeda(data.hourlyRate, { rotulo: 'Valor/hora' })
      if (erroValor) throw new Error(erroValor)
    }
    // Só os campos do vínculo; o gateway ainda barra cargos/papéis para não-admins.
    const { projectRole, cargos, departamentos, hourlyRate, active } = data
    await projectsApi.addMember(projetoId, { userId, projectRole, cargos, departamentos, hourlyRate, active, tenantId })
    revalidatePath(`/projetos/${projetoId}/membros`)
    revalidatePath(`/projetos/${projetoId}`)
    revalidatePath('/admin/users')
    // O vínculo do usuário mudou (ativado/desativado) — libera o gate dele.
    revalidatePath('/no-project')
    revalidatePath('/')
    return { membro: { userId, projetoId } }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao atualizar membro' }
  }
}

export async function updateProjetoMemberAction(
  userId: string,
  projetoId: string,
  data: {
    name?: string
    email?: string
    avatarUrl?: string
    phone?: string
    cep?: string
    logradouro?: string
    numero?: string
    complemento?: string
    bairro?: string
    cidade?: string
    estado?: string
    notes?: string
    remuneracao?: number | string
    horasDiarias?: number | string
    hourlyRate?: number
    cargos?: string[]
    departamento?: string[]
    isGerente?: boolean
  },
) {
  try {
    const { role, tenantId, userId: sessionUserId } = await verifySession()
    const isAdmin = role === 'admin'
    data = { ...data }
    await requireProjectPermission({ role, tenantId, userId: sessionUserId }, projetoId, 'projeto:equipe')
    // Quem não é admin (o gerente) só edita membros ATIVOS deste projeto e da mesma
    // instituição, e nunca a conta de um administrador.
    const member = await prisma.userProject.findFirst({
      where: { projectId: projetoId, userId, ...(isAdmin ? {} : { active: true }), user: { tenantId, deletedAt: null } },
      select: { id: true, funcoes: FUNCOES_ORDENADAS, user: { select: { role: true } } },
    })
    if (!member) throw new Error('Membro não encontrado neste projeto')
    if (!isAdmin && member.user?.role === 'admin') throw new Error('Só o administrador edita os dados de um administrador')
    // E-mail só é alterado pelo administrador; para os demais nem é validado.
    if (!isAdmin) delete data.email
    if (typeof data.email === 'string' || typeof data.phone === 'string') {
      const atual = await prisma.user.findFirst({ where: { id: userId, tenantId }, select: { email: true, phone: true } })
      const contato = normalizarContato(data, { atual })
      if (!contato.data) throw new Error(contato.error)
      data = contato.data
    }
    if (!isAdmin) {
      const atuais = nomesDasFuncoes(member.funcoes).map(funcaoKey)
      if (data.cargos !== undefined && separarFuncoes(data.cargos).map(funcaoKey).join('|') !== atuais.join('|')) throw new Error('Só o administrador atribui cargos')
      if (data.isGerente !== undefined && data.isGerente !== Boolean(await prisma.userProjectRole.findFirst({ where: { userId, projectId: projetoId, deletedAt: null, role: { is: { nameKey: 'gerente', scope: 'PROJETO' } } } }))) throw new Error('Só o administrador atribui o papel de gerente')
      delete data.cargos
      delete data.isGerente
    }

    const { isGerente: makeGerente, cargos: cargosInformados, departamento, remuneracao: rawRemuneracao, horasDiarias: rawHorasDiarias, hourlyRate: rawHourlyRate, name, email, ...profileData } = data
    // "Front-End | Redatora" são duas funções: separa e tira equivalentes repetidas.
    const cargos = cargosInformados === undefined ? undefined : separarFuncoes(cargosInformados)

    // Remuneração inválida é recusada; antes "abc" era descartado em silêncio.
    let remuneracao: number | undefined
    if (rawRemuneracao !== undefined && rawRemuneracao !== '') {
      const erroValor = erroMoeda(rawRemuneracao, { rotulo: 'Remuneração' })
      if (erroValor) throw new Error(erroValor)
      remuneracao = parseMoeda(rawRemuneracao) ?? undefined
    }

    // Mesma regra da tela (SDD 4.5): "8,5", "8.5" e "8:30" valem 8,5 h; fora de
    // 0–24 é recusado. Antes Number("8,5") virava NaN e o valor sumia em silêncio.
    let horasDiarias: number | undefined
    if (rawHorasDiarias !== undefined) {
      const { valor, erro } = parseHoras(rawHorasDiarias)
      if (erro) throw new Error(erro)
      if (valor !== null) horasDiarias = valor
    }

    const derivedHourlyRate =
      remuneracao !== undefined && horasDiarias !== undefined
        ? remuneracao / 30 / horasDiarias
        : undefined

    let directHourlyRate: number | undefined
    if (rawHourlyRate !== undefined) {
      const erroValor = erroMoeda(rawHourlyRate, { rotulo: 'Valor/hora' })
      if (erroValor) throw new Error(erroValor)
      if (rawHourlyRate > 0) directHourlyRate = rawHourlyRate
    }
    // Alguns formulários (ex.: edição de membro em ProjetoMembrosClient) enviam
    // hourlyRate direto em vez de remuneracao+horasDiarias — respeita esse valor quando presente.
    const hourlyRate = directHourlyRate !== undefined ? directHourlyRate : derivedHourlyRate

    if (!isAdmin && departamento?.length) {
      const existing = await prisma.department.findFirst({ where: { tenantId, name: { equals: departamento[0].trim(), mode: 'insensitive' }, deletedAt: null }, select: { id: true } })
      if (!existing) throw new Error('Só o administrador cria departamentos')
    }

    // 1. Update User profile via Prisma (name/email only for admin).
    // Allowlist: o restante de `data` vem do cliente (Server Action é um endpoint
    // público) e não pode chegar ao Prisma — role, tenantId, platformOperator...
    const CAMPOS_CONTATO = ['phone', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'estado', 'notes'] as const
    const userUpdateData: Record<string, unknown> = {}
    for (const campo of CAMPOS_CONTATO) {
      const valor = (profileData as Record<string, unknown>)[campo]
      if (typeof valor === 'string') userUpdateData[campo] = valor.slice(0, campo === 'notes' ? 2000 : 200)
    }
    if ('avatarUrl' in profileData) {
      userUpdateData.avatarUrl = validateAvatarUrl(profileData.avatarUrl)
    }
    // Nome: o gerente também edita (não é credencial). E-mail é o login da conta: só o admin.
    if (name?.trim()) userUpdateData.name = name.trim().slice(0, 200)
    if (isAdmin && email?.trim()) userUpdateData.email = email.trim()
    const antes = await dadosDoUsuario(userId, tenantId).catch(() => null)
    await prisma.user.update({
      where: { id: userId, tenantId, deletedAt: null },
      data: userUpdateData,
    })
    const depois = await dadosDoUsuario(userId, tenantId).catch(() => null)
    await auditarAdmin({
      tenantId, autorId: sessionUserId, action: 'USUARIO_EDITAR_NO_PROJETO', entity: 'User', entityId: userId,
      details: { alteracoes: diferencas(antes, depois), projectId: projetoId, porGerente: !isAdmin },
    })

    // 2a. Funções: cada uma um vínculo com o cadastro (reaproveita a equivalente; cria só
    // se faltar). A de gerente acompanha o papel de gerente (passo 3), não entra por aqui.
    if (cargos !== undefined) {
      await definirFuncoesDoMembro(tenantId, member.id, cargos.filter(c => !ehFuncaoDeGerente(c)))
    }

    // 2b. Upsert department — case-insensitive name search, resolve id
    let deptId: string | null | undefined
    if (departamento !== undefined) {
      if (departamento.length > 0) {
        const deptName = departamento[0].trim()
        const byName = await prisma.department.findFirst({
          where: { tenantId, name: { equals: deptName, mode: 'insensitive' } },
          select: { id: true, deletedAt: true },
        })
        if (byName) {
          if (byName.deletedAt !== null) {
            await prisma.department.update({ where: { id: byName.id }, data: { deletedAt: null } })
          }
          deptId = byName.id
        } else {
          const created = await prisma.department.create({
            data: { name: deptName, tenantId },
            select: { id: true },
          })
          deptId = created.id
        }
      } else {
        deptId = null
      }
    }

    // 2c. Update UserProject
    const userProjectData: Record<string, unknown> = {}
    if (remuneracao !== undefined) userProjectData.remuneracao = remuneracao
    if (horasDiarias !== undefined) userProjectData.horasDiarias = horasDiarias
    if (hourlyRate !== undefined) userProjectData.hourlyRate = hourlyRate
    if (deptId !== undefined) userProjectData.departmentId = deptId

    if (Object.keys(userProjectData).length > 0) {
      const valores = () => prisma.userProject.findUnique({
        where: { userId_projectId: { userId, projectId: projetoId } },
        select: { remuneracao: true, horasDiarias: true, hourlyRate: true },
      })
      const valoresAntes = await valores()
      await prisma.userProject.update({
        where: { userId_projectId: { userId, projectId: projetoId } },
        data: userProjectData,
      })
      const mudancas = diferencas(valoresAntes, await valores())
      if (Object.keys(mudancas).length > 0) {
        await auditarAdmin({
          tenantId, autorId: sessionUserId, action: 'REMUNERACAO_EDITAR_NO_PROJETO', entity: 'User', entityId: userId,
          details: { alteracoes: mudancas, projectId: projetoId, porGerente: !isAdmin },
        })
      }
    }

    // 3. Handle gerente role via projectRoleService (uses correct role cuid)
    if (makeGerente === true) {
      await setProjectManagerRole(userId, projetoId, tenantId)
    } else if (makeGerente === false) {
      await removeProjectRole(userId, projetoId)
    } else if (cargos !== undefined && await isProjectManager(userId, projetoId)) {
      // As funções foram trocadas sem mexer no gerente: a função de gerente continua na lista.
      await setProjectManagerRole(userId, projetoId, tenantId)
    }

    revalidatePath(`/projetos/${projetoId}/stakeholders`)
    revalidatePath(`/projetos/${projetoId}/membros`)
    revalidatePath(`/projetos/${projetoId}`)
    return { success: true }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao atualizar membro' }
  }
}

export async function getUserProjetosAction(userId: string) {
  try {
    await verifySession()
    return await projectsApi.getUserProjects(userId)
  } catch {
    return []
  }
}

export async function retryMacroFasesSyncAction(projectId: string) {
  try {
    const session = await verifySession()
    await requireProjectPermission(session, projectId, 'projeto:editar')
    await requireProjectPermission(session, projectId, 'planilha:orcado')
    await requireProjectPermission(session, projectId, 'planilha:realizado-todos')
    const result = await reconcileMacroFases(projectId, session.tenantId, session.userId)
    revalidatePath(`/projetos/${projectId}`)
    revalidatePath(`/projetos/${projectId}/wbs`)
    revalidatePath(`/projetos/${projectId}/planilha-custos`)
    return result
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Erro ao sincronizar macrofases' }
  }
}

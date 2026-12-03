import { z } from 'zod'

/** Opções de "Levar para a EAP" vindas de fora (tela ou MCP). */
export const opcoesEapSchema = z.object({
  incluir: z.enum(['aprovados', 'todos']),
  nivelMaximo: z.number().int().min(0).max(30),
  excluidos: z.array(z.string().max(200)).max(5000),
  inserirDepois: z.record(z.string().max(200), z.string().max(64)),
  ordemFases: z.array(z.string().max(200)).max(1000),
})

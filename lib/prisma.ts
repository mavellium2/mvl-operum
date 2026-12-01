import { PrismaClient } from './generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

function createClient() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL!,
    connectionTimeoutMillis: 30_000,
    idleTimeoutMillis: 10_000,
    max: 10,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  })
  const adapter = new PrismaPg(pool)
  return new PrismaClient({ adapter })
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; prismaClass?: typeof PrismaClient }

// Em desenvolvimento a instância fica em globalThis para sobreviver ao HMR. Depois de um
// `prisma generate` com o servidor rodando, a classe gerada muda e a instância antiga não
// conhece os modelos novos ("Cannot read properties of undefined (reading 'findMany')"):
// nesse caso, descarta a antiga e cria outra com o cliente atual.
const desatualizado = globalForPrisma.prisma && globalForPrisma.prismaClass !== PrismaClient
if (desatualizado) void globalForPrisma.prisma!.$disconnect().catch(() => {})
export const prisma = (!desatualizado && globalForPrisma.prisma) || createClient()
if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
  globalForPrisma.prismaClass = PrismaClient
}

export default prisma

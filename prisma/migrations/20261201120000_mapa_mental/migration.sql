-- Mapa mental com IA (SDD docs/specs/mapa-mental-ia.md): mapas gerados a partir das fontes do projeto.
CREATE TYPE "MapaMentalSituacao" AS ENUM ('GERANDO', 'PRONTO', 'ERRO', 'CANCELADO');

CREATE TABLE "MapaMental" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "titulo" VARCHAR(300) NOT NULL,
    "markdown" TEXT NOT NULL DEFAULT '',
    "situacao" "MapaMentalSituacao" NOT NULL DEFAULT 'GERANDO',
    "erro" VARCHAR(1000),
    "fontes" JSONB NOT NULL,
    "opcoes" JSONB NOT NULL,
    "provedor" VARCHAR(60) NOT NULL,
    "modelo" VARCHAR(200) NOT NULL,
    "criadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MapaMental_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MapaMental_tenantId_projectId_deletedAt_createdAt_idx" ON "MapaMental"("tenantId", "projectId", "deletedAt", "createdAt");
CREATE INDEX "MapaMental_criadoPorId_situacao_idx" ON "MapaMental"("criadoPorId", "situacao");

ALTER TABLE "MapaMental" ADD CONSTRAINT "MapaMental_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MapaMental" ADD CONSTRAINT "MapaMental_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Provedor de IA por instituição (SDD mapa-mental-ia, fase 2; ADR-118). A chave de API fica cifrada.
CREATE TABLE "TenantIaConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "provedor" VARCHAR(60) NOT NULL,
    "modelo" VARCHAR(200) NOT NULL,
    "apiKeyCifrada" TEXT,
    "apiKeyFinal" VARCHAR(8),
    "baseUrl" VARCHAR(500),
    "maxTokens" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantIaConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantIaConfig_tenantId_key" ON "TenantIaConfig"("tenantId");

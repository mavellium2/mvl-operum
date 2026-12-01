-- Várias conexões de IA por instituição (uma padrão), no lugar de uma configuração única.
-- A configuração já salva vira a conexão padrão; a chave cifrada é copiada sem decifrar.
CREATE TABLE "IaConexao" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "provedor" VARCHAR(60) NOT NULL,
    "modelo" VARCHAR(200) NOT NULL,
    "apiKeyCifrada" TEXT,
    "apiKeyFinal" VARCHAR(8),
    "baseUrl" VARCHAR(500),
    "maxTokens" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "padrao" BOOLEAN NOT NULL DEFAULT false,
    "ultimoTesteEm" TIMESTAMP(3),
    "ultimoTesteOk" BOOLEAN,
    "ultimoTesteErro" VARCHAR(500),
    "atualizadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IaConexao_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IaConexao_tenantId_ativo_idx" ON "IaConexao"("tenantId", "ativo");
-- No máximo uma conexão padrão por instituição.
CREATE UNIQUE INDEX "IaConexao_tenantId_padrao_unico" ON "IaConexao"("tenantId") WHERE "padrao";

INSERT INTO "IaConexao" ("id", "tenantId", "nome", "provedor", "modelo", "apiKeyCifrada", "apiKeyFinal", "baseUrl", "maxTokens", "ativo", "padrao", "atualizadoPorId", "createdAt", "updatedAt")
SELECT "id", "tenantId", "provedor", "provedor", "modelo", "apiKeyCifrada", "apiKeyFinal", "baseUrl", "maxTokens", "ativo", true, "atualizadoPorId", "createdAt", "updatedAt"
FROM "TenantIaConfig";

DROP TABLE "TenantIaConfig";
